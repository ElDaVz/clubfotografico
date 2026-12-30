import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  cancelAdministratorInvitation,
  inviteAdministrator,
  issueAdministratorRecovery,
  listAdministrators,
  renewAdministratorInvitation,
  setAdministratorEnabled,
  updateAdministrator,
} from "../../src/modules/authentication/administrators";
import {
  authenticate,
  bootstrapAdmin,
  issueInvitation,
  redeemInvitation,
  resolveActor,
  type Claims,
} from "../../src/modules/authentication/service";
import { createMember } from "../../src/modules/membership/service";
import { closeDatabase, database } from "../../src/shared/db";
import { accounts, audit, invitations } from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase de prueba suficientemente larga #7";
const token = (invitation: { link: string }) =>
  new URL(invitation.link).hash.slice(1);
const signIn = async (username: string, secret = password) =>
  (await authenticate(username, secret, "integration"))!;
const accept = (invitation: { link: string }, username: string) =>
  redeemInvitation(
    { token: token(invitation), purpose: "admin", username, password },
    "integration",
  );
let first: Claims;

async function secondAdministrator() {
  await accept(await inviteAdministrator(first, "Ana Prueba"), "ana.admin");
  return signIn("ana.admin");
}

beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.uno", password, false, "Primera Persona");
  first = await signIn("admin.uno");
});
afterAll(closeDatabase);

it("invites a named administrator with a one-time link and full administration", async () => {
  const invitation = await inviteAdministrator(first, "  Ana   Prueba ");
  expect(new URL(invitation.link).pathname).toBe("/activar/administrador");
  expect((await listAdministrators(first)).pending).toMatchObject([
    { name: "Ana Prueba", expired: false },
  ]);
  await accept(invitation, "Ana.Admin");
  const actor = await signIn("ana.admin");
  expect(actor).toMatchObject({
    role: "admin",
    name: "Ana Prueba",
    memberId: null,
  });
  await expect(accept(invitation, "otra.persona")).rejects.toThrow(
    /Invitación inválida/,
  );
  const listing = await listAdministrators(actor);
  expect(listing.pending).toEqual([]);
  expect(listing.administrators.map((row) => row.name)).toEqual([
    "Ana Prueba",
    "Primera Persona",
  ]);
  expect(JSON.stringify(await database().select().from(audit))).not.toContain(
    token(invitation),
  );
});

it("never turns another kind of invitation into an administrator", async () => {
  const member = await createMember(first, "Persona Socia");
  const activation = await issueInvitation(first, member.id, "activation");
  await expect(accept(activation, "persona.socia")).rejects.toThrow(
    /Invitación inválida/,
  );
  const invitation = await inviteAdministrator(first, "Ana Prueba");
  for (const purpose of ["activation", "recovery"] as const)
    await expect(
      redeemInvitation(
        { token: token(invitation), purpose, username: "ana.admin", password },
        "integration",
      ),
    ).rejects.toThrow(/Invitación inválida/);
  await redeemInvitation(
    {
      token: token(activation),
      purpose: "activation",
      username: "persona.socia",
      password,
    },
    "integration",
  );
  const memberActor = await signIn("persona.socia");
  expect(memberActor.role).toBe("member");
  const [target] = (await listAdministrators(first)).administrators;
  for (const attempt of [
    () => listAdministrators(memberActor),
    () => inviteAdministrator(memberActor, "Intrusa"),
    () => renewAdministratorInvitation(memberActor, target.id),
    () => cancelAdministratorInvitation(memberActor, target.id),
    () =>
      setAdministratorEnabled(memberActor, { id: target.id, enabled: false }),
    () =>
      issueAdministratorRecovery(memberActor, {
        id: target.id,
        verification: "whatsapp",
      }),
    () => updateAdministrator(memberActor, { ...target, name: "Intrusa" }),
  ])
    await expect(attempt()).rejects.toMatchObject({ status: 403 });
  // Member accounts are outside this screen's reach.
  await expect(
    setAdministratorEnabled(first, { id: memberActor.id, enabled: false }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    updateAdministrator(first, {
      id: memberActor.id,
      name: "Otra Persona",
      username: "otra.persona",
    }),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    issueAdministratorRecovery(first, {
      id: memberActor.id,
      verification: "whatsapp",
    }),
  ).rejects.toMatchObject({ status: 404 });
});

it("keeps an invitation usable after a username collision", async () => {
  const invitation = await inviteAdministrator(first, "Ana Prueba");
  await expect(accept(invitation, "ADMIN.UNO")).rejects.toMatchObject({
    status: 409,
  });
  await accept(invitation, "ana.admin");
  expect((await signIn("ana.admin")).role).toBe("admin");
});

it("renews expired invitations, invalidates old links and cancels", async () => {
  const old = await inviteAdministrator(first, "Ana Prueba");
  await database()
    .update(invitations)
    .set({ expiresAt: new Date(0) });
  await expect(accept(old, "ana.admin")).rejects.toThrow(/vencida/);
  const [row] = (await listAdministrators(first)).pending;
  expect(row.expired).toBe(true);
  const renewed = await renewAdministratorInvitation(first, row.id);
  await expect(accept(old, "ana.admin")).rejects.toThrow(/vencida/);
  await cancelAdministratorInvitation(first, row.id);
  await expect(accept(renewed, "ana.admin")).rejects.toThrow(/vencida/);
  await expect(
    renewAdministratorInvitation(first, row.id),
  ).rejects.toMatchObject({ status: 409 });
  expect((await listAdministrators(first)).pending).toEqual([]);
});

it("disables access immediately along with links the account created", async () => {
  const second = await secondAdministrator();
  const theirs = await inviteAdministrator(second, "Invitada Ajena");
  const recovery = await issueAdministratorRecovery(first, {
    id: second.id,
    verification: "whatsapp",
  });
  await setAdministratorEnabled(first, { id: second.id, enabled: false });
  expect(await resolveActor(second)).toBeNull();
  expect(await authenticate("ana.admin", password, "integration")).toBeNull();
  await expect(accept(theirs, "invitada.ajena")).rejects.toThrow(/vencida/);
  await expect(
    issueAdministratorRecovery(first, {
      id: second.id,
      verification: "whatsapp",
    }),
  ).rejects.toThrow(/Reactiva/);
  await setAdministratorEnabled(first, { id: second.id, enabled: true });
  // Reactivation restores the password, never old sessions or links.
  expect(await resolveActor(second)).toBeNull();
  await expect(
    redeemInvitation(
      { token: token(recovery), purpose: "recovery", password },
      "integration",
    ),
  ).rejects.toThrow(/vencida/);
  expect((await signIn("ana.admin")).role).toBe("admin");
});

it("always keeps one enabled administrator, even with simultaneous requests", async () => {
  await expect(
    setAdministratorEnabled(first, { id: first.id, enabled: false }),
  ).rejects.toThrow(/tu propio acceso/);
  const second = await secondAdministrator();
  const results = await Promise.allSettled([
    setAdministratorEnabled(first, { id: second.id, enabled: false }),
    setAdministratorEnabled(second, { id: first.id, enabled: false }),
  ]);
  expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  expect(
    await database().select().from(accounts).where(eq(accounts.enabled, true)),
  ).toHaveLength(1);
});

it("recovers another administrator only after confirming identity", async () => {
  const second = await secondAdministrator();
  await expect(
    issueAdministratorRecovery(first, { id: second.id, verification: "" }),
  ).rejects.toThrow(/Confirma la identidad/);
  const recovery = await issueAdministratorRecovery(first, {
    id: second.id,
    verification: "in_person",
  });
  const replacement = "otra frase larga para la recuperación";
  // A recovery link follows the account's role, not the shorter member rule.
  await expect(
    redeemInvitation(
      { token: token(recovery), purpose: "recovery", password: "Xela#2027" },
      "integration",
    ),
  ).rejects.toThrow("al menos 15 caracteres");
  await redeemInvitation(
    { token: token(recovery), purpose: "recovery", password: replacement },
    "integration",
  );
  expect(await resolveActor(second)).toBeNull();
  expect((await signIn("ana.admin", replacement)).name).toBe("Ana Prueba");
});

it("corrects names and usernames without changing access", async () => {
  const second = await secondAdministrator();
  await updateAdministrator(second, {
    id: first.id,
    name: "  Primera   Corregida ",
    username: "Directiva.2027",
  });
  await updateAdministrator(second, {
    id: second.id,
    name: "Ana Corregida",
    username: "ana.admin",
  });
  expect((await listAdministrators(first)).administrators).toMatchObject([
    { name: "Ana Corregida", username: "ana.admin" },
    { name: "Primera Corregida", username: "directiva.2027" },
  ]);
  // The open session and the password keep working; only the username changed.
  expect(await resolveActor(first)).toMatchObject({ role: "admin" });
  expect(await signIn("directiva.2027")).toMatchObject({ id: first.id });
  expect(await authenticate("admin.uno", password, "integration")).toBeNull();
  const changes = await database()
    .select()
    .from(audit)
    .where(eq(audit.action, "admin.updated"));
  expect(changes).toHaveLength(2);
  expect(changes.map((row) => row.metadata)).toContainEqual({
    previousName: "Primera Persona",
    name: "Primera Corregida",
    previousUsername: "admin.uno",
    username: "directiva.2027",
  });
});

it("rejects a username that another account uses", async () => {
  const second = await secondAdministrator();
  await expect(
    updateAdministrator(first, {
      id: second.id,
      name: "Ana Prueba",
      username: "Admin.Uno",
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(await signIn("ana.admin")).toMatchObject({ id: second.id });
});
