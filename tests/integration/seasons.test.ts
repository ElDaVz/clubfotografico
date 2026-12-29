import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closableSeason, publicationActors } from "../publication-fixture";
import { database, closeDatabase } from "../../src/shared/db";
import {
  audit,
  judgingEvents,
  leaguePhotos,
  leaguePostings,
  members,
  seasonClosures,
} from "../../src/shared/db/schema";
import { closeSeason, reviewSeason } from "../../src/modules/seasons/service";
import { readTable } from "../../src/modules/standings/service";
import type { Division } from "../../src/modules/membership/capacity";
import type { Claims } from "../../src/modules/authentication/service";

let admin: Claims, member: Claims;
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  [admin, member] = await publicationActors();
});
afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});

async function ready() {
  const review = await reviewSeason(admin, 2026);
  if (review.state !== "ready") throw new Error(JSON.stringify(review));
  const assignments = Object.fromEntries(
    review.proposal.rows.map((row) => [row.memberId, row.proposed!]),
  ) as Record<string, Division>;
  return { ...review, assignments };
}
const divisionOf = async (id: string) =>
  (await database().select().from(members).where(eq(members.id, id)))[0]
    .division;

it("MEM-03 stays blocked until the league and annual jornada are complete", async () => {
  const { event } = await closableSeason(admin);
  await expect(reviewSeason(member, 2026)).rejects.toMatchObject({
    status: 403,
  });
  await database()
    .update(judgingEvents)
    .set({ state: "active" })
    .where(eq(judgingEvents.eventId, event.id));
  expect(await reviewSeason(admin, 2026)).toMatchObject({
    state: "blocked",
    reasons: ["Finaliza la jornada anual de 2026."],
  });
  await expect(
    closeSeason(admin, { year: 2026, token: "", assignments: {}, reason: "" }),
  ).rejects.toMatchObject({ status: 409 });
  expect(await reviewSeason(admin, 2025)).toMatchObject({ state: "blocked" });
  expect(await database().select().from(seasonClosures)).toHaveLength(0);
});

it("applies the reviewed movement once and keeps history, inactive members and standings", async () => {
  const { leader, trailer, inactive, newcomer } = await closableSeason(admin);
  const { token, assignments, proposal } = await ready();
  // The inactive member has more points, but the next active one moves.
  expect(proposal.rows.map((row) => row.memberId)).not.toContain(inactive.id);
  expect(assignments).toMatchObject({
    [leader.id]: "Master",
    [trailer.id]: "B",
    [newcomer.id]: "C",
  });
  const before = (await readTable(admin, { seasonYear: 2026, division: "A" }))
    .rankings;
  const input = { year: 2026, token, assignments, reason: "" };
  await expect(closeSeason(member, input)).rejects.toMatchObject({
    status: 403,
  });
  const attempts = await Promise.allSettled([
    closeSeason(admin, input),
    closeSeason(admin, input),
  ]);
  expect(attempts.map((attempt) => attempt.status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  expect(await divisionOf(leader.id)).toBe("Master");
  expect(await divisionOf(trailer.id)).toBe("B");
  expect(await divisionOf(inactive.id)).toBe("A");
  expect(
    (await readTable(admin, { seasonYear: 2026, division: "A" })).rankings,
  ).toEqual(before);
  for (const [action, count] of [
    ["season.closed", 1],
    ["member.division_changed", 2],
  ] as const)
    expect(
      await database().select().from(audit).where(eq(audit.action, action)),
    ).toHaveLength(count);
  const closed = await reviewSeason(admin, 2026);
  expect(closed).toMatchObject({ state: "closed", reason: "" });
  expect(await reviewSeason(admin, 2025)).toMatchObject({
    state: "blocked",
    reasons: expect.arrayContaining([
      expect.stringContaining("temporada posterior"),
    ]),
  });
});

it("rejects stale reviews, and unexplained adjustments", async () => {
  const { trailer, newcomer } = await closableSeason(admin);
  const { token, assignments } = await ready();
  const adjusted = { ...assignments, [newcomer.id]: "B" as const };
  await expect(
    closeSeason(admin, {
      year: 2026,
      token,
      assignments: adjusted,
      reason: " ",
    }),
  ).rejects.toThrow(/Motivo de los ajustes/);
  await database()
    .update(members)
    .set({ active: false })
    .where(eq(members.id, trailer.id));
  await expect(
    closeSeason(admin, { year: 2026, token, assignments, reason: "" }),
  ).rejects.toThrow(/cambiaron/);
  const fresh = await ready();
  await closeSeason(admin, {
    year: 2026,
    token: fresh.token,
    assignments: { ...fresh.assignments, [newcomer.id]: "B" },
    reason: "Vacante en B",
  });
  expect(await divisionOf(newcomer.id)).toBe("B");
  expect(await reviewSeason(admin, 2026)).toMatchObject({
    state: "closed",
    reason: "Vacante en B",
  });
});

it("requires every finished jornada to be incorporated into the league", async () => {
  await closableSeason(admin);
  const postings = await database().select().from(leaguePostings);
  const used = new Set(
    (await database().select().from(leaguePhotos)).map((row) => row.eventId),
  );
  await database()
    .delete(leaguePostings)
    .where(
      eq(
        leaguePostings.eventId,
        postings.find((row) => !used.has(row.eventId))!.eventId,
      ),
    );
  expect(await reviewSeason(admin, 2026)).toMatchObject({
    state: "blocked",
    reasons: [expect.stringContaining("Tabla de liga")],
  });
});
