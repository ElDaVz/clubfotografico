import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { closeDatabase, database } from "../../src/shared/db";
import {
  accounts,
  audit,
  entries,
  events,
  members,
} from "../../src/shared/db/schema";
import {
  resolveActor,
  type Claims,
} from "../../src/modules/authentication/service";
import {
  changeMemberDivision,
  updateMember,
} from "../../src/modules/membership/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";
let admin: Claims, member: Claims, ownerId: string;
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  const [owner] = await database()
    .insert(members)
    .values({ name: "Cambio manual", nameKey: "cambio manual" })
    .returning();
  ownerId = owner.id;
  const actors = await database()
    .insert(accounts)
    .values([
      {
        username: "division.admin",
        role: "admin",
        passwordHash: "unused-test-hash",
      },
      {
        username: "division.member",
        role: "member",
        memberId: ownerId,
        passwordHash: "unused-test-hash",
      },
    ])
    .returning();
  admin = { id: actors[0].id, version: 1, issuedAt: Date.now() };
  member = { id: actors[1].id, version: 1, issuedAt: Date.now() };
});
afterAll(closeDatabase);
function change(
  division = "A",
  previousDivision = "C",
  claims = admin,
  id = ownerId,
  reason = "Corrección del padrón",
) {
  return changeMemberDivision(claims, {
    id,
    division,
    previousDivision,
    reason,
  });
}
it("MEM-08 updates current access and audits the change without rewriting event snapshots", async () => {
  const [event] = await database()
    .insert(events)
    .values({
      year: 2091,
      month: 1,
      startsAt: new Date("2091-01-30T18:00:00Z"),
      createdBy: admin.id,
    })
    .returning();
  await database()
    .insert(entries)
    .values({ eventId: event.id, memberId: ownerId, division: "C", slot: 1 });
  expect(await change()).toEqual({ division: "A" });
  expect(await resolveActor(member)).toMatchObject({ division: "A" });
  const [snapshot] = await database().select().from(entries);
  expect(snapshot.division).toBe("C");
  const [record] = await database()
    .select()
    .from(audit)
    .where(eq(audit.action, "member.division_changed"));
  expect(record).toMatchObject({
    actorId: admin.id,
    targetId: ownerId,
    metadata: {
      previousDivision: "C",
      division: "A",
      reason: "Corrección del padrón",
    },
  });
  expect(record.createdAt).toBeInstanceOf(Date);
});
it("MEM-08 rejects unauthorized, stale, invalid and unreasoned changes without modifying records", async () => {
  await expect(change("A", "C", member)).rejects.toMatchObject({ status: 403 });
  await expect(
    change("A", "C", { ...admin, version: 0 }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(change("A", "B")).rejects.toMatchObject({ status: 409 });
  await expect(change("Z")).rejects.toMatchObject({ status: 400 });
  await expect(change("C")).rejects.toMatchObject({ status: 400 });
  await expect(change("A", "C", admin, ownerId, "  ")).rejects.toMatchObject({
    status: 400,
  });
  await expect(
    change("A", "C", admin, ownerId, "x".repeat(501)),
  ).rejects.toMatchObject({ status: 400 });
  expect(await database().select().from(audit)).toHaveLength(0);
  expect(await resolveActor(member)).toMatchObject({ division: "C" });
});
it("MEM-08 rejects a stale competing change rather than overwriting the first assignment", async () => {
  const results = await Promise.allSettled([change("A"), change("B")]);
  expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1);
  expect(
    (results.find((row) => row.status === "rejected") as PromiseRejectedResult)
      .reason,
  ).toMatchObject({ status: 409 });
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "member.division_changed")),
  ).toHaveLength(1);
});
it.each([
  { division: "Master", capacity: 3 },
  { division: "A", capacity: 8 },
  { division: "B", capacity: 10 },
] as const)(
  "MEM-08 serializes concurrent moves into the final $division slot",
  async ({ division, capacity }) => {
    await database()
      .insert(members)
      .values(
        Array.from({ length: capacity - 1 }, (_, index) => ({
          name: `Existente ${index}`,
          nameKey: `existente ${index}`,
          division,
        })),
      );
    const [other] = await database()
      .insert(members)
      .values({ name: "Otra candidata", nameKey: "otra candidata" })
      .returning();
    const result = await Promise.allSettled([
      change(division),
      change(division, "C", admin, other.id),
    ]);
    expect(result.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    expect(
      (await database().select().from(members)).filter(
        (row) => row.active && row.division === division,
      ),
    ).toHaveLength(capacity);
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "member.division_changed")),
    ).toHaveLength(1);
  },
);
it("MEM-08 permits inactive assignments but preserves capacity checks on reactivation", async () => {
  await database()
    .update(members)
    .set({ active: false })
    .where(eq(members.id, ownerId));
  await database()
    .insert(members)
    .values(
      Array.from({ length: 3 }, (_, i) => ({
        name: `Master ${i}`,
        nameKey: `master ${i}`,
        division: "Master" as const,
      })),
    );
  await change("Master");
  await expect(
    updateMember(admin, { id: ownerId, name: "Cambio manual", active: true }),
  ).rejects.toThrow("3 socios activos");
  const [owner] = await database()
    .select()
    .from(members)
    .where(eq(members.id, ownerId));
  expect(owner).toMatchObject({ active: false, division: "Master" });
});
