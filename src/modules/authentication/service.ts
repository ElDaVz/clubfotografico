import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Connection,
  type Transaction,
} from "../../shared/db";
import { recordAudit } from "../../shared/audit";
import { AppError, uuid } from "../../shared/errors";
import { members } from "../membership/schema";
import { accounts, invitations } from "./schema";
import {
  invitationUsable,
  makeToken,
  normalizeUsername,
  SESSION_SECONDS,
  tokenHash,
  validToken,
} from "./credentials";
import {
  hashPassword,
  readablePassword,
  validatePassword,
  verifyPassword,
} from "./password";
import { throttle } from "./throttle";

export type Claims = { id: string; version: number; issuedAt: number };
export type Actor = Claims & {
  role: "admin" | "member";
  memberId: string | null;
  username: string;
  name: string;
  division: "Master" | "A" | "B" | "C" | null;
};

export async function resolveActor(
  claims: Claims,
  connection: Connection = database(),
): Promise<Actor | null> {
  if (
    !Number.isFinite(claims.issuedAt) ||
    claims.issuedAt > Date.now() ||
    Date.now() - claims.issuedAt >= SESSION_SECONDS * 1000
  )
    return null;
  const [row] = await connection
    .select({ account: accounts, member: members })
    .from(accounts)
    .leftJoin(members, eq(accounts.memberId, members.id))
    .where(eq(accounts.id, claims.id));
  if (
    !row ||
    !row.account.enabled ||
    row.account.credentialVersion !== claims.version
  )
    return null;
  if (row.account.role === "member" && !row.member?.active) return null;
  return {
    ...claims,
    role: row.account.role,
    memberId: row.account.memberId,
    username: row.account.username,
    name: row.member?.name ?? row.account.name ?? row.account.username,
    division: row.member?.division ?? null,
  };
}

export async function assertAdmin(
  claims: Claims,
  connection: Connection = database(),
) {
  const actor = await resolveActor(claims, connection);
  if (actor?.role !== "admin")
    throw new AppError("No tienes permiso para realizar esta acción.", 403);
  return actor;
}

export async function authenticate(
  username: unknown,
  password: unknown,
  source: string,
) {
  await throttle("login-source", source, 300);
  const normalized = normalizeUsername(username);
  await throttle("login-user", normalized, 10);
  readablePassword(password);
  const [account] = await database()
    .select()
    .from(accounts)
    .where(eq(accounts.username, normalized));
  const matched = await verifyPassword(password, account?.passwordHash ?? null);
  if (!matched || !account) return null;
  const claims = {
    id: account.id,
    version: account.credentialVersion,
    issuedAt: Date.now(),
  };
  return await resolveActor(claims);
}

export async function invalidateMemberAccess(
  tx: Transaction,
  memberId: string,
) {
  const rows = await tx
    .update(accounts)
    .set({ credentialVersion: sql`${accounts.credentialVersion} + 1` })
    .where(eq(accounts.memberId, memberId))
    .returning({ id: accounts.id });
  await tx
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(eq(invitations.memberId, memberId));
  if (rows.length)
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        inArray(
          invitations.accountId,
          rows.map((row) => row.id),
        ),
      );
}

export type InvitationPurpose = "activation" | "recovery" | "admin";
const invitationPaths: Record<InvitationPurpose, string> = {
  activation: "/activar",
  recovery: "/recuperar",
  admin: "/activar/administrador",
};
export function invitationPurpose(value: unknown): InvitationPurpose {
  if (value !== "activation" && value !== "recovery" && value !== "admin")
    throw new AppError("Tipo de invitación inválido.");
  return value;
}

export function identityVerification(value: unknown) {
  if (value !== "whatsapp" && value !== "in_person")
    throw new AppError(
      "Confirma la identidad por WhatsApp conocido o en persona.",
    );
  return value;
}

export function invitationUrl(purpose: InvitationPurpose, token: string) {
  const base = process.env.NEXTAUTH_URL;
  if (!base) throw new Error("NEXTAUTH_URL is required");
  const url = new URL(invitationPaths[purpose], base);
  // Fragment keeps the token out of HTTP access logs and referrers.
  url.hash = token;
  return url.toString();
}

export async function issueInvitation(
  claims: Claims,
  memberId: string,
  purpose: "activation" | "recovery",
  verification?: string,
) {
  uuid(memberId);
  if (purpose !== "activation" && purpose !== "recovery")
    throw new AppError("Tipo de invitación inválido.");
  if (purpose === "recovery") identityVerification(verification);
  const token = makeToken();
  const link = invitationUrl(purpose, token);
  const expiresAt = new Date(
    Date.now() + (purpose === "activation" ? 7 * 86_400_000 : 3_600_000),
  );
  await identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    const [member] = await tx
      .select()
      .from(members)
      .where(eq(members.id, memberId));
    if (!member?.active) throw new AppError("El socio no está activo.");
    const [account] = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.memberId, memberId));
    if (purpose === "activation" && account)
      throw new AppError("El socio ya activó su cuenta.");
    if (purpose === "recovery" && !account)
      throw new AppError("La cuenta aún no está activada.");
    const target =
      purpose === "activation"
        ? eq(invitations.memberId, memberId)
        : eq(invitations.accountId, account!.id);
    await tx
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(
        and(
          target,
          eq(invitations.purpose, purpose),
          isNull(invitations.consumedAt),
          isNull(invitations.revokedAt),
        ),
      );
    const [invitation] = await tx
      .insert(invitations)
      .values({
        memberId: purpose === "activation" ? memberId : null,
        accountId: purpose === "recovery" ? account!.id : null,
        purpose,
        tokenHash: tokenHash(token),
        expiresAt,
        issuedBy: admin.id,
      })
      .returning({ id: invitations.id });
    await recordAudit(
      tx,
      admin.id,
      `invitation.${purpose}.issued`,
      invitation.id,
      {
        memberId,
        ...(purpose === "recovery" ? { verification: verification! } : {}),
      },
    );
  });
  return { link, expiresAt: expiresAt.toISOString() };
}

export async function redeemInvitation(
  input: {
    token: unknown;
    purpose: InvitationPurpose;
    username?: unknown;
    password: unknown;
  },
  source: string,
) {
  await throttle("invitation-source", source, 100);
  if (!validToken(input.token))
    throw new AppError("Invitación inválida o vencida.");
  invitationPurpose(input.purpose);
  const hash = tokenHash(input.token);
  // Reject invalid invitations before doing expensive password hashing.
  const [candidate] = await database()
    .select()
    .from(invitations)
    .where(eq(invitations.tokenHash, hash));
  if (
    !candidate ||
    candidate.purpose !== input.purpose ||
    !invitationUsable(candidate)
  ) {
    throw new AppError("Invitación inválida o vencida.");
  }
  const username =
    input.purpose === "recovery" ? null : normalizeUsername(input.username);
  let role: "member" | "admin" = input.purpose === "admin" ? "admin" : "member";
  if (candidate.accountId) {
    const [account] = await database()
      .select({ role: accounts.role })
      .from(accounts)
      .where(eq(accounts.id, candidate.accountId));
    if (account) role = account.role;
  }
  validatePassword(input.password, role);
  const passwordHash = await hashPassword(input.password);
  await identityTransaction(async (tx) => {
    const [invitation] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, hash));
    if (
      !invitation ||
      invitation.purpose !== input.purpose ||
      !invitationUsable(invitation)
    ) {
      throw new AppError("Invitación inválida o vencida.");
    }
    let accountId: string;
    if (input.purpose === "activation") {
      const [member] = await tx
        .select()
        .from(members)
        .where(eq(members.id, invitation.memberId!));
      if (!member?.active) throw new AppError("Invitación inválida o vencida.");
      const [created] = await tx
        .insert(accounts)
        .values({
          memberId: member.id,
          username: username!,
          passwordHash,
          role: "member",
        })
        .onConflictDoNothing()
        .returning({ id: accounts.id });
      if (!created)
        throw new AppError(
          "El usuario no está disponible o la cuenta ya está activada.",
          409,
        );
      accountId = created.id;
    } else if (input.purpose === "admin") {
      const [created] = await tx
        .insert(accounts)
        .values({
          username: username!,
          name: invitation.invitedName,
          passwordHash,
          role: "admin",
        })
        .onConflictDoNothing()
        .returning({ id: accounts.id });
      if (!created) throw new AppError("El usuario no está disponible.", 409);
      accountId = created.id;
    } else {
      const [account] = await tx
        .select({ account: accounts, member: members })
        .from(accounts)
        .leftJoin(members, eq(accounts.memberId, members.id))
        .where(eq(accounts.id, invitation.accountId!));
      if (
        !account?.account.enabled ||
        (account.account.role === "member" && !account.member?.active)
      ) {
        throw new AppError("Invitación inválida o vencida.");
      }
      accountId = account.account.id;
      await tx
        .update(accounts)
        .set({
          passwordHash,
          credentialVersion: sql`${accounts.credentialVersion} + 1`,
        })
        .where(eq(accounts.id, accountId));
    }
    await tx
      .update(invitations)
      .set({ consumedAt: new Date() })
      .where(eq(invitations.id, invitation.id));
    await recordAudit(
      tx,
      accountId,
      `invitation.${input.purpose}.redeemed`,
      invitation.id,
    );
  });
}

export async function bootstrapAdmin(
  usernameInput: string,
  password: string,
  recover = false,
  name: string | null = null,
) {
  const username = normalizeUsername(usernameInput);
  validatePassword(password, "admin");
  const passwordHash = await hashPassword(password);
  await identityTransaction(async (tx) => {
    const existing = await tx
      .select()
      .from(accounts)
      .where(eq(accounts.role, "admin"));
    if (recover) {
      const account = existing.find((row) => row.username === username);
      if (!account) throw new AppError("No existe ese administrador.");
      await tx
        .update(accounts)
        .set({
          passwordHash,
          enabled: true,
          credentialVersion: sql`${accounts.credentialVersion} + 1`,
        })
        .where(eq(accounts.id, account.id));
      await recordAudit(tx, account.id, "admin.operator_recovery", account.id, {
        method: "operator_terminal",
      });
    } else {
      if (existing.length)
        throw new AppError(
          "Ya existe un administrador. Usa --recover para recuperación operativa.",
        );
      const [account] = await tx
        .insert(accounts)
        .values({ username, name, passwordHash, role: "admin" })
        .returning();
      await recordAudit(tx, account.id, "admin.bootstrapped", account.id);
    }
  });
}
