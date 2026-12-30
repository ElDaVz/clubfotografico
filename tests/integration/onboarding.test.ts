import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, database } from "../../src/shared/db";
import {
  accounts,
  audit,
  invitations,
  members,
} from "../../src/shared/db/schema";
import {
  authenticate,
  bootstrapAdmin,
  issueInvitation,
  redeemInvitation,
  resolveActor,
  type Claims,
} from "../../src/modules/authentication/service";
import { hashPassword } from "../../src/modules/authentication/password";
import { tokenHash } from "../../src/modules/authentication/credentials";
import { throttle } from "../../src/modules/authentication/throttle";
import {
  createMember,
  importMembers,
  listMembers,
  previewImport,
  updateMember,
} from "../../src/modules/membership/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase de prueba suficientemente larga #7";
let admin: Claims;
let passwordHash: string;
function token(invitation: { link: string }) {
  return new URL(invitation.link).hash.slice(1);
}
async function activate(name: string, username: string) {
  const member = await createMember(admin, name);
  const invitation = await issueInvitation(admin, member.id, "activation");
  await redeemInvitation(
    { token: token(invitation), purpose: "activation", username, password },
    "integration",
  );
  return member;
}

beforeAll(async () => {
  await prepareTestDatabase();
  passwordHash = await hashPassword(password);
});
beforeEach(async () => {
  await resetTestDatabase();
  const [account] = await database()
    .insert(accounts)
    .values({ username: "admin.test", passwordHash, role: "admin" })
    .returning();
  admin = { id: account.id, version: 1, issuedAt: Date.now() };
});
afterAll(closeDatabase);

describe("ONB identity and membership transactions", () => {
  it("permits only a one-time first administrator bootstrap and explicit operator recovery", async () => {
    await resetTestDatabase();
    await bootstrapAdmin("admin.test", password);
    await expect(bootstrapAdmin("another.admin", password)).rejects.toThrow(
      /Ya existe/,
    );
    const before = await authenticate("admin.test", password, "integration");
    expect(before?.role).toBe("admin");
    await bootstrapAdmin(
      "admin.test",
      "otra frase larga de recuperación",
      true,
    );
    expect(await resolveActor(before!)).toBeNull();
    expect(
      await authenticate(
        "admin.test",
        "otra frase larga de recuperación",
        "integration",
      ),
    ).not.toBeNull();
  });

  it("creates C members and rejects direct non-admin requests", async () => {
    const member = await activate("Persona Uno", "persona.uno");
    expect(member.division).toBe("C");
    const actor = await authenticate("PERSONA.UNO", password, "integration");
    await expect(createMember(actor!, "Persona Dos")).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      listMembers({ id: randomUUID(), version: 1, issuedAt: Date.now() }),
    ).rejects.toMatchObject({ status: 403 });
    expect(
      await authenticate(
        "persona.uno",
        "contraseña incorrecta suficientemente larga",
        "integration",
      ),
    ).toBeNull();
    expect(
      await resolveActor({ ...actor!, issuedAt: Date.now() - 86_400_000 }),
    ).toBeNull();
  });

  it("revokes reissued invitations and permits only one concurrent redemption", async () => {
    const member = await createMember(admin, "Persona Uno");
    const old = await issueInvitation(admin, member.id, "activation");
    const current = await issueInvitation(admin, member.id, "activation");
    await expect(
      redeemInvitation(
        {
          token: token(old),
          purpose: "activation",
          username: "persona.uno",
          password,
        },
        "integration",
      ),
    ).rejects.toThrow(/Invitación/);
    const results = await Promise.allSettled(
      [1, 2].map(() =>
        redeemInvitation(
          {
            token: token(current),
            purpose: "activation",
            username: "persona.uno",
            password,
          },
          "integration",
        ),
      ),
    );
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      await database()
        .select()
        .from(accounts)
        .where(eq(accounts.memberId, member.id)),
    ).toHaveLength(1);
    await expect(
      redeemInvitation(
        {
          token: token(current),
          purpose: "activation",
          username: "persona.uno",
          password,
        },
        "integration",
      ),
    ).rejects.toThrow(/Invitación/);
  });

  it("rejects expired invitations and username collisions without consuming a usable invitation", async () => {
    await activate("Persona Uno", "persona.uno");
    const member = await createMember(admin, "Persona Dos");
    const invitation = await issueInvitation(admin, member.id, "activation");
    await expect(
      redeemInvitation(
        {
          token: token(invitation),
          purpose: "activation",
          username: "PERSONA.UNO",
          password,
        },
        "integration",
      ),
    ).rejects.toMatchObject({ status: 409 });
    const [stored] = await database()
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, tokenHash(token(invitation))));
    expect(stored.consumedAt).toBeNull();
    await database()
      .update(invitations)
      .set({ expiresAt: new Date(0) })
      .where(eq(invitations.id, stored.id));
    await expect(
      redeemInvitation(
        {
          token: token(invitation),
          purpose: "activation",
          username: "persona.dos",
          password,
        },
        "integration",
      ),
    ).rejects.toThrow(/Invitación/);
  });

  it("recovers without changing membership and rejects old sessions after recovery or deactivation", async () => {
    const member = await activate("Persona Uno", "persona.uno");
    const actor = await authenticate("persona.uno", password, "integration");
    await expect(issueInvitation(admin, member.id, "recovery")).rejects.toThrow(
      /Confirma/,
    );
    const invitation = await issueInvitation(
      admin,
      member.id,
      "recovery",
      "whatsapp",
    );
    const replacement = "Xela#2027";
    await expect(
      redeemInvitation(
        {
          token: token(invitation),
          purpose: "recovery",
          password: "soloLetras",
        },
        "integration",
      ),
    ).rejects.toThrow("Usa al menos 8 caracteres");
    await redeemInvitation(
      { token: token(invitation), purpose: "recovery", password: replacement },
      "integration",
    );
    expect(await resolveActor(actor!)).toBeNull();
    const recovered = await authenticate(
      "persona.uno",
      replacement,
      "integration",
    );
    expect(recovered?.memberId).toBe(member.id);
    await updateMember(admin, {
      id: member.id,
      name: member.name,
      active: false,
    });
    expect(await resolveActor(recovered!)).toBeNull();
    await updateMember(admin, {
      id: member.id,
      name: member.name,
      active: true,
    });
    expect(await resolveActor(recovered!)).toBeNull();
    expect((await listMembers(admin))[0].id).toBe(member.id);
    const records = await database().select().from(audit);
    expect(
      records.some(
        (row) =>
          row.metadata.verification === "whatsapp" && row.actorId === admin.id,
      ),
    ).toBe(true);
    expect(JSON.stringify(records)).not.toContain(token(invitation));
    expect(JSON.stringify(records)).not.toContain(replacement);
    await expect(database().execute(sql`DELETE FROM audit`)).rejects.toThrow();
  });

  it("previews without mutation and imports atomically with capacity and duplicate checks", async () => {
    const csv = "nombre,division\nPersona Uno,A\nPersona Dos,B";
    expect(await previewImport(admin, csv)).toHaveLength(2);
    expect(await listMembers(admin)).toHaveLength(0);
    expect(await importMembers(admin, csv)).toEqual({ count: 2 });
    await expect(
      importMembers(admin, "nombre,division\nPersona Nueva,C\nPERSONA UNO,C"),
    ).rejects.toThrow(/duplicados/);
    expect(await listMembers(admin)).toHaveLength(2);
    await expect(
      importMembers(
        admin,
        "nombre,division\nM Uno,Master\nM Dos,Master\nM Tres,Master\nM Cuatro,Master",
      ),
    ).rejects.toThrow(/3 socios/);
    expect(
      await database()
        .select()
        .from(members)
        .where(and(eq(members.division, "Master"), eq(members.active, true))),
    ).toHaveLength(0);
  });

  it("serializes concurrent capacity checks and supports disabling then filling a slot", async () => {
    const initial = "nombre,division\nM Uno,Master\nM Dos,Master";
    await importMembers(admin, initial);
    const results = await Promise.allSettled([
      importMembers(admin, "nombre,division\nM Tres,Master"),
      importMembers(admin, "nombre,division\nM Cuatro,Master"),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const roster = await listMembers(admin);
    const member = roster[0];
    await updateMember(admin, {
      id: member.id,
      name: member.name,
      active: false,
    });
    await importMembers(admin, "nombre,division\nM Reemplazo,Master");
    await expect(
      updateMember(admin, { id: member.id, name: member.name, active: true }),
    ).rejects.toThrow(/3 socios/);
  });

  it("shares throttling atomically across simultaneous attempts", async () => {
    const attempts = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        throttle("test", "not-stored-plainly", 3),
      ),
    );
    expect(
      attempts.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(3);
    const rows = await database().execute<{ key: string }>(
      sql`SELECT key FROM rate_limits`,
    );
    expect(rows.rows[0].key).not.toContain("not-stored-plainly");
  });
});
