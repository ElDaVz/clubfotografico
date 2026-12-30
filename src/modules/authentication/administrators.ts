import { and, asc, eq, isNull, ne, sql } from "drizzle-orm";
import { recordAudit } from "../../shared/audit";
import { database, identityTransaction } from "../../shared/db";
import { AppError, text, uuid } from "../../shared/errors";
import { members } from "../membership/schema";
import { makeToken, normalizeUsername, tokenHash } from "./credentials";
import { accounts, invitations } from "./schema";
import {
  assertAdmin,
  identityVerification,
  invitationUrl,
  type Claims,
} from "./service";

const INVITATION_MS = 7 * 86_400_000;
const RECOVERY_MS = 3_600_000;

const visibleName = sql<string>`coalesce(${members.name}, ${accounts.name}, ${accounts.username})`;
const pendingInvitation = and(
  eq(invitations.purpose, "admin"),
  isNull(invitations.consumedAt),
  isNull(invitations.revokedAt),
);

function administratorName(value: unknown) {
  return text(value, "Nombre", 120).normalize("NFKC").replace(/\s+/g, " ");
}

export async function listAdministrators(claims: Claims) {
  await assertAdmin(claims);
  const [administrators, pending] = await Promise.all([
    database()
      .select({
        id: accounts.id,
        username: accounts.username,
        name: visibleName,
        enabled: accounts.enabled,
      })
      .from(accounts)
      .leftJoin(members, eq(accounts.memberId, members.id))
      .where(eq(accounts.role, "admin"))
      .orderBy(asc(visibleName), asc(accounts.username)),
    database()
      .select({
        id: invitations.id,
        name: sql<string>`${invitations.invitedName}`,
        expiresAt: invitations.expiresAt,
        expired: sql<boolean>`${invitations.expiresAt} <= now()`,
      })
      .from(invitations)
      .where(pendingInvitation)
      .orderBy(asc(invitations.expiresAt)),
  ]);
  return { administrators, pending };
}

export async function inviteAdministrator(claims: Claims, input: unknown) {
  const invitedName = administratorName(input);
  const token = makeToken();
  const link = invitationUrl("admin", token);
  const expiresAt = new Date(Date.now() + INVITATION_MS);
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [invitation] = await tx
      .insert(invitations)
      .values({
        purpose: "admin",
        invitedName,
        tokenHash: tokenHash(token),
        expiresAt,
        issuedBy: admin.id,
      })
      .returning({ id: invitations.id });
    await recordAudit(tx, admin.id, "invitation.admin.issued", invitation.id, {
      name: invitedName,
    });
  });
  return { link, expiresAt: expiresAt.toISOString() };
}

/** Replaces the link of a pending invitation; the previous one stops working. */
export async function renewAdministratorInvitation(
  claims: Claims,
  input: unknown,
) {
  const id = uuid(input);
  const token = makeToken();
  const link = invitationUrl("admin", token);
  const expiresAt = new Date(Date.now() + INVITATION_MS);
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [invitation] = await tx
      .update(invitations)
      .set({ tokenHash: tokenHash(token), expiresAt, issuedBy: admin.id })
      .where(and(eq(invitations.id, id), pendingInvitation))
      .returning({ id: invitations.id });
    if (!invitation)
      throw new AppError("La invitación ya no está pendiente.", 409);
    await recordAudit(tx, admin.id, "invitation.admin.issued", id, {
      renewed: true,
    });
  });
  return { link, expiresAt: expiresAt.toISOString() };
}

export async function cancelAdministratorInvitation(
  claims: Claims,
  input: unknown,
) {
  const id = uuid(input);
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [invitation] = await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(and(eq(invitations.id, id), pendingInvitation))
      .returning({ id: invitations.id });
    if (!invitation)
      throw new AppError("La invitación ya no está pendiente.", 409);
    await recordAudit(tx, admin.id, "invitation.admin.revoked", id);
  });
}

/** Corrects visible data only; password, access and sessions stay the same. */
export async function updateAdministrator(
  claims: Claims,
  input: { id: unknown; name: unknown; username: unknown },
) {
  const id = uuid(input.id);
  const name = administratorName(input.name);
  const username = normalizeUsername(input.username);
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [account] = await tx
      .select({ name: accounts.name, username: accounts.username })
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.role, "admin")));
    if (!account) throw new AppError("Administrador no encontrado.", 404);
    if (account.name === name && account.username === username) return;
    const [taken] = await tx
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.username, username), ne(accounts.id, id)));
    if (taken) throw new AppError("Ese usuario ya está en uso.", 409);
    await tx
      .update(accounts)
      .set({ name, username })
      .where(eq(accounts.id, id));
    await recordAudit(tx, admin.id, "admin.updated", id, {
      previousName: account.name ?? "",
      name,
      previousUsername: account.username,
      username,
    });
  });
}

/**
 * Nobody can disable their own access. Because the actor must be an enabled
 * administrator inside the serialized transaction, one always remains.
 */
export async function setAdministratorEnabled(
  claims: Claims,
  input: { id: unknown; enabled: unknown },
) {
  const id = uuid(input.id);
  if (typeof input.enabled !== "boolean")
    throw new AppError("Estado inválido.");
  const enabled = input.enabled;
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    if (admin.id === id)
      throw new AppError("No puedes cambiar tu propio acceso.");
    const [account] = await tx
      .update(accounts)
      .set({
        enabled,
        credentialVersion: sql`${accounts.credentialVersion} + 1`,
      })
      .where(
        and(
          eq(accounts.id, id),
          eq(accounts.role, "admin"),
          ne(accounts.enabled, enabled),
        ),
      )
      .returning({ id: accounts.id });
    if (!account)
      throw new AppError(
        "El acceso de este administrador cambió. Recarga antes de continuar.",
        409,
      );
    if (!enabled) {
      const revoked = { revokedAt: new Date() };
      await tx
        .update(invitations)
        .set(revoked)
        .where(
          and(
            eq(invitations.accountId, id),
            isNull(invitations.consumedAt),
            isNull(invitations.revokedAt),
          ),
        );
      // Links they handed out must not become a way back in.
      await tx
        .update(invitations)
        .set(revoked)
        .where(and(eq(invitations.issuedBy, id), pendingInvitation));
    }
    await recordAudit(
      tx,
      admin.id,
      enabled ? "admin.enabled" : "admin.disabled",
      id,
    );
  });
}

export async function issueAdministratorRecovery(
  claims: Claims,
  input: { id: unknown; verification: unknown },
) {
  const id = uuid(input.id);
  const verification = identityVerification(input.verification);
  const token = makeToken();
  const link = invitationUrl("recovery", token);
  const expiresAt = new Date(Date.now() + RECOVERY_MS);
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [account] = await tx
      .select({ enabled: accounts.enabled })
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.role, "admin")));
    if (!account) throw new AppError("Administrador no encontrado.", 404);
    if (!account.enabled)
      throw new AppError("Reactiva el acceso antes de crear el enlace.");
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(invitations.accountId, id),
          isNull(invitations.consumedAt),
          isNull(invitations.revokedAt),
        ),
      );
    const [invitation] = await tx
      .insert(invitations)
      .values({
        accountId: id,
        purpose: "recovery",
        tokenHash: tokenHash(token),
        expiresAt,
        issuedBy: admin.id,
      })
      .returning({ id: invitations.id });
    await recordAudit(
      tx,
      admin.id,
      "invitation.recovery.issued",
      invitation.id,
      { accountId: id, verification },
    );
  });
  return { link, expiresAt: expiresAt.toISOString() };
}
