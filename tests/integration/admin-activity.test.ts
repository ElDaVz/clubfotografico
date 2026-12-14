import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { recentActivity } from "../../src/shared/audit-read";
import { closeDatabase, database } from "../../src/shared/db";
import { accounts, audit, members } from "../../src/shared/db/schema";
import type { Claims } from "../../src/modules/authentication/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";

let admin: Claims;
let member: Claims;
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  const [roster] = await database()
    .insert(members)
    .values({ name: "Persona sintética", nameKey: "persona sintetica" })
    .returning();
  const rows = await database()
    .insert(accounts)
    .values([
      {
        username: "admin.activity",
        passwordHash: "unused-read-only-test-hash",
        role: "admin" as const,
      },
      {
        username: "member.activity",
        passwordHash: "unused-read-only-test-hash",
        role: "member" as const,
        memberId: roster.id,
      },
    ])
    .returning();
  admin = { id: rows[0].id, version: 1, issuedAt: Date.now() };
  member = { id: rows[1].id, version: 1, issuedAt: Date.now() };
});
afterAll(closeDatabase);
it("PUB-28 returns the latest five allowlisted labels and dates without sensitive audit fields", async () => {
  const date = Date.parse("2026-01-01T00:00:00Z");
  await database()
    .insert(audit)
    .values(
      Array.from({ length: 7 }, (_, index) => ({
        actorId: admin.id,
        action: "member.created",
        targetId: randomUUID(),
        metadata: {
          token: "private-fixture-token",
          reason: "private-fixture-reason",
        },
        createdAt: new Date(date + index * 1000),
      })),
    );
  await database()
    .insert(audit)
    .values({
      actorId: admin.id,
      action: "unreviewed.action",
      targetId: randomUUID(),
      metadata: { token: "another-private-token" },
    });
  const result = await recentActivity(admin);
  expect(
    result.map(({ label, createdAt, category }) => ({
      label,
      createdAt,
      category,
    })),
  ).toEqual(
    Array.from({ length: 5 }, (_, index) => ({
      label: "Socio registrado",
      category: "cuentas",
      createdAt: new Date(date + (6 - index) * 1000).toISOString(),
    })),
  );
  expect(JSON.stringify(result)).not.toMatch(
    /private|token|reason|actorId|targetId|metadata|unreviewed/,
  );
});
it("PUB-28 rejects members, disabled administrators and stale credential versions", async () => {
  expect(await recentActivity(admin)).toEqual([]);
  await expect(recentActivity(member)).rejects.toMatchObject({ status: 403 });
  await expect(recentActivity({ ...admin, version: 0 })).rejects.toMatchObject({
    status: 403,
  });
  await database()
    .update(accounts)
    .set({ enabled: false })
    .where(eq(accounts.id, admin.id));
  await expect(recentActivity(admin)).rejects.toMatchObject({ status: 403 });
});

it("filters before limiting and never lets newer unrelated events hide publications", async () => {
  const date = Date.parse("2026-01-01T00:00:00Z");
  const publicationIds = Array.from(
    { length: 7 },
    (_, index) =>
      `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  );
  await database()
    .insert(audit)
    .values([
      ...publicationIds.map((id) => ({
        id,
        actorId: admin.id,
        action: "results.published",
        targetId: randomUUID(),
        metadata: { token: "private-publication-token" },
        createdAt: new Date(date),
      })),
      ...Array.from({ length: 8 }, (_, index) => ({
        actorId: admin.id,
        action: "event.created",
        targetId: randomUUID(),
        metadata: {},
        createdAt: new Date(date + (index + 1) * 1000),
      })),
    ]);
  expect(
    (await recentActivity(admin)).every((item) => item.category === "eventos"),
  ).toBe(true);
  const result = await recentActivity(admin, "publicaciones");
  expect(result.map((item) => item.id)).toEqual(
    [...publicationIds].reverse().slice(0, 5),
  );
  expect(
    result.every(
      (item) =>
        item.label === "Resultados publicados" &&
        item.category === "publicaciones",
    ),
  ).toBe(true);
  expect(JSON.stringify(result)).not.toContain("private-publication-token");
  expect(await recentActivity(admin, "cuentas")).toEqual([]);
  await expect(recentActivity(member, "publicaciones")).rejects.toMatchObject({
    status: 403,
  });
});
it("includes account activation/recovery and keeps round activity in its own category", async () => {
  await database()
    .insert(audit)
    .values(
      [
        "invitation.activation.redeemed",
        "invitation.recovery.redeemed",
        "judging.round_decided",
        "judging.finished",
        "judging.vote_confirmed",
      ].map((action) => ({
        actorId: admin.id,
        action,
        targetId: randomUUID(),
        metadata: { reason: "private" },
      })),
    );
  expect(
    (await recentActivity(admin, "cuentas")).map((item) => item.label).sort(),
  ).toEqual(["Contraseña de cuenta restablecida", "Cuenta activada"]);
  expect(
    (await recentActivity(admin, "rondas")).map((item) => item.label),
  ).toEqual(["Resultado de ronda confirmado"]);
  expect(
    (await recentActivity(admin, "eventos")).map((item) => item.label),
  ).toEqual(["Juzgamiento finalizado"]);
});
