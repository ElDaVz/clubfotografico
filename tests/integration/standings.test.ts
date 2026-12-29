import { readFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, afterAll, expect, it } from "vitest";
import { database, closeDatabase } from "../../src/shared/db";
import {
  accounts,
  members,
  events,
  eventDivisions,
  entries,
  mediaFiles,
  judgingEvents,
  monthlyAwards,
  leaguePostings,
  pointMovements,
  judges,
  judgeAssignments,
  judgingRounds,
  judgeVotes,
  audit,
} from "../../src/shared/db/schema";
import type { Claims } from "../../src/modules/authentication/service";
import { adminAction } from "../../src/modules/judging/service";
import {
  readTable,
  reviewHistory,
  incorporateHistory,
  adjustPoints,
  readMemberTable,
  readMemberComments,
} from "../../src/modules/standings/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { standingsCsv } from "../../src/modules/standings/csv";
let admin: Claims,
  member: Claims,
  owner: string,
  secondOwner: string,
  thirdOwner: string;
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  const people = await database()
    .insert(members)
    .values(
      ["Ana", "Beatriz", "Carlos"].map((name) => ({
        name,
        nameKey: name.toLowerCase(),
      })),
    )
    .returning();
  [owner, secondOwner, thirdOwner] = people.map((person) => person.id);
  const rows = await database()
    .insert(accounts)
    .values([
      { username: "points.admin", role: "admin", passwordHash: "unused" },
      {
        username: "points.member",
        role: "member",
        memberId: owner,
        passwordHash: "unused",
      },
    ])
    .returning();
  admin = { id: rows[0].id, version: 1, issuedAt: Date.now() };
  member = { id: rows[1].id, version: 1, issuedAt: Date.now() };
});
afterAll(closeDatabase);
type PhotoInput = {
  memberId: string;
  slot: number;
  division?: "C" | "B";
  place?: number;
};
async function source(input: {
  photos: PhotoInput[];
  month?: number;
  official?: boolean;
  active?: boolean;
}) {
  const [event] = await database()
    .insert(events)
    .values({
      year: 2026,
      month: input.month ?? 1,
      title: "Evento de puntos",
      startsAt: new Date("2026-01-27"),
      announcedAt: new Date("2026-01-01"),
      createdBy: admin.id,
      official: input.official ?? true,
      kind: (input.official ?? true) ? "league" : "independent",
    })
    .returning();
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId: event.id,
        division,
        theme: "Tema",
        category: division === "B" ? ("color" as const) : ("bw" as const),
      })),
    );
  const snapshot = [];
  const placements = [];
  for (const photo of input.photos) {
    const mediaId = randomUUID();
    await database()
      .insert(mediaFiles)
      .values({
        id: mediaId,
        state: "accepted",
        judgingReady: true,
        title: `Foto ${photo.slot}`,
        technical: {},
      });
    const [entry] = await database()
      .insert(entries)
      .values({
        eventId: event.id,
        memberId: photo.memberId,
        slot: photo.slot,
        division: photo.division ?? "C",
        mediaId,
        title: `Foto ${photo.slot}`,
      })
      .returning();
    snapshot.push({
      id: entry.id,
      mediaId,
      division: entry.division,
      title: entry.title,
      label: "Anónima",
      code: entry.id,
    });
    if (photo.place)
      placements.push({
        id: entry.id,
        division: entry.division,
        place: photo.place,
      });
  }
  await database()
    .insert(judgingEvents)
    .values({
      eventId: event.id,
      state: input.active ? "active" : "finished",
      revision: 1,
      completed: ["Master", "A", "B", "C"],
      snapshot,
      placements,
    });
  return { eventId: event.id, ids: snapshot.map((photo) => photo.id) };
}
it("PTS-08/12 previews without mutation, then incorporates four awarded photos as 54 points exactly once", async () => {
  const { eventId } = await source({
    photos: [1, 2, 3, 4].map((place) => ({
      memberId: owner,
      slot: place,
      place,
    })),
  });
  const preview = await reviewHistory(admin, eventId);
  expect(preview.participation).toBe(4);
  expect(preview.placement).toBe(50);
  expect((await readTable(admin, { year: 2026 })).rankings).toEqual([]);
  await expect(
    incorporateHistory(admin, { eventId, revision: 2 }),
  ).rejects.toMatchObject({ status: 409 });
  await Promise.all([
    incorporateHistory(admin, { eventId, revision: 1 }),
    incorporateHistory(admin, { eventId, revision: 1 }),
  ]);
  const view = await readTable(admin, { year: 2026 });
  expect(view.rankings).toHaveLength(1);
  expect(view.rankings[0]).toMatchObject({
    participation: 4,
    placement: 50,
    total: 54,
    places: [1, 1, 1, 1, 0],
  });
  expect(view.pendingMonthlyEvents).toBe(1);
  expect(view.history).toEqual([]);
  expect(await database().select().from(pointMovements)).toHaveLength(8);
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "standings.posted")),
  ).toHaveLength(1);
});
it("reconciles monthly points, signed corrections, photo totals and both CSVs under the same filters", async () => {
  const event = await source({
    photos: [1, 2, 3, 4].map((place) => ({
      memberId: owner,
      slot: place,
      place,
    })),
  });
  await database()
    .insert(monthlyAwards)
    .values({
      eventId: event.eventId,
      candidates: [event.ids[0]],
      focusedId: event.ids[0],
      winnerId: event.ids[0],
      selectedBy: admin.id,
      selectedAt: new Date(),
    });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  let view = await readTable(admin, {
    year: 2026,
    division: "C",
    category: "bw",
    jornada: 1,
  });
  expect(view.rankings[0].total).toBe(59);
  expect(view.photos.find((p) => p.id === event.ids[0])!.total).toBe(26);
  await adjustPoints(admin, {
    photoId: event.ids[0],
    revision: 1,
    operationId: randomUUID(),
    delta: -26,
    reason: "Revisión de conciliación",
  });
  view = await readTable(admin, {
    year: 2026,
    division: "C",
    category: "bw",
    jornada: 1,
  });
  const row = view.rankings[0];
  expect(row).toMatchObject({
    total: 33,
    participation: 4,
    placement: 50,
    monthlyBonus: 5,
    adjustments: -26,
    monthlyWins: 1,
  });
  expect(row.total).toBe(
    row.participation + row.placement + row.monthlyBonus + row.adjustments,
  );
  expect(view.photos.reduce((sum, p) => sum + p.total, 0)).toBe(row.total);
  for (const photo of view.photos) {
    expect(photo.movements.reduce((sum, m) => sum + m.delta, 0)).toBe(
      photo.total,
    );
    expect(photo.total).toBe(
      photo.participation +
        photo.placement +
        photo.monthlyBonus +
        photo.adjustments,
    );
  }
  const ranking = parse(standingsCsv(view, false), {
    bom: true,
    columns: true,
  }) as Record<string, string>[];
  const ledger = parse(standingsCsv(view, true), {
    bom: true,
    columns: true,
  }) as Record<string, string>[];
  expect(Number(ranking[0].total)).toBe(
    ledger.reduce((sum, m) => sum + Number(m.puntos), 0),
  );
  expect(
    (await readTable(admin, { year: 2026, category: "color" })).photos,
  ).toEqual([]);
});
it("PTS-01 credits four nonplacing photos and omits withdrawn/failed slots not in the judging snapshot", async () => {
  const event = await source({
    photos: [
      ...[1, 2, 3, 4].map((slot) => ({ memberId: owner, slot })),
      ...[1, 2, 3, 4].map((slot) => ({
        memberId: secondOwner,
        slot,
        place: slot,
      })),
      { memberId: thirdOwner, slot: 1, place: 5 },
    ],
  });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  const view = await readTable(admin, { year: 2026 });
  expect(view.rankings.find((row) => row.memberId === owner)).toMatchObject({
    participation: 4,
    placement: 0,
    total: 4,
  });
  expect(view.photos).toHaveLength(9);
});
it("PTS-08 makes automatic finalization atomic, retryable and concurrency-safe, including a single-photo winner", async () => {
  const event = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
    active: true,
  });
  // This persistence test begins after explicit monthly confirmation.
  await database().insert(monthlyAwards).values({
    eventId: event.eventId,
    candidates: event.ids,
    focusedId: event.ids[0],
    winnerId: event.ids[0],
    selectedBy: admin.id,
    selectedAt: new Date(),
  });
  await database().execute(
    sql`ALTER TABLE point_movements ADD CONSTRAINT test_points_failure CHECK(false)`,
  );
  try {
    await expect(
      adminAction(admin, event.eventId, { action: "finish", revision: 1 }),
    ).rejects.toThrow();
  } finally {
    await database().execute(
      sql`ALTER TABLE point_movements DROP CONSTRAINT test_points_failure`,
    );
  }
  expect((await database().select().from(judgingEvents))[0]).toMatchObject({
    state: "active",
    revision: 1,
  });
  expect(await database().select().from(leaguePostings)).toHaveLength(0);
  const attempts = await Promise.allSettled([
    adminAction(admin, event.eventId, { action: "finish", revision: 1 }),
    adminAction(admin, event.eventId, { action: "finish", revision: 1 }),
  ]);
  expect(
    attempts.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect((await readTable(admin, { year: 2026 })).rankings[0].total).toBe(26);
});
it("PTS-07 permits unofficial and empty events to finish without phantom participants or league awards", async () => {
  const unofficial = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
    official: false,
    active: true,
  });
  await adminAction(admin, unofficial.eventId, {
    action: "finish",
    revision: 1,
  });
  await expect(reviewHistory(admin, unofficial.eventId)).rejects.toMatchObject({
    status: 409,
  });
  const empty = await source({ photos: [], month: 2, active: true });
  await adminAction(admin, empty.eventId, { action: "finish", revision: 1 });
  expect((await readTable(admin, { year: 2026 })).rankings).toEqual([]);
  expect(await database().select().from(leaguePostings)).toHaveLength(1);
});
it("PTS-09 keeps historical divisions/categories and inactive participants across nominal-period filters", async () => {
  const first = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
  });
  const second = await source({
    photos: [{ memberId: owner, slot: 1, division: "B", place: 1 }],
    month: 2,
  });
  for (const event of [first, second])
    await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  await database()
    .update(members)
    .set({ active: false, division: "A" })
    .where(eq(members.id, owner));
  expect((await readTable(admin, { year: 2026 })).rankings[0]).toMatchObject({
    total: 42,
    divisions: ["B", "C"],
    places: [2, 0, 0, 0, 0],
  });
  for (const [filters, divisions] of [
    [{ division: "C" }, ["C"]],
    [{ category: "color" }, ["B"]],
    [{ month: 2 }, ["B"]],
  ] as const)
    expect(
      (await readTable(admin, { year: 2026, ...filters })).rankings[0],
    ).toMatchObject({ total: 21, divisions });
  expect((await readTable(admin, { year: 2025 })).rankings).toEqual([]);
});
it("PTS-11 serializes discounts, enforces the photo floor, and makes retries and compensations idempotent", async () => {
  const event = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
  });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  const input = {
    photoId: event.ids[0],
    operationId: randomUUID(),
    revision: 1,
    delta: -5,
    reason: "Corrección documentada",
  };
  const first = await adjustPoints(admin, input);
  expect((await adjustPoints(admin, input)).alreadyApplied).toBe(true);
  await expect(
    adjustPoints(admin, { ...input, reason: "Otro motivo" }),
  ).rejects.toMatchObject({ status: 409 });
  const attempts = await Promise.allSettled([
    adjustPoints(admin, {
      ...input,
      operationId: randomUUID(),
      revision: 2,
      delta: -16,
    }),
    adjustPoints(admin, {
      ...input,
      operationId: randomUUID(),
      revision: 2,
      delta: -16,
    }),
  ]);
  expect(
    attempts.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect((await readTable(admin, { year: 2026 })).rankings[0]).toMatchObject({
    total: 0,
    participation: 1,
    places: [1, 0, 0, 0, 0],
  });
  await expect(
    adjustPoints(admin, {
      ...input,
      operationId: randomUUID(),
      revision: 3,
      delta: -1,
    }),
  ).rejects.toMatchObject({ status: 409 });
  const undo = {
    photoId: event.ids[0],
    operationId: randomUUID(),
    revision: 3,
    reason: "Compensar corrección",
    reversesId: first.id,
  };
  await adjustPoints(admin, undo);
  await adjustPoints(admin, undo);
  await expect(
    adjustPoints(admin, { ...undo, operationId: randomUUID(), revision: 4 }),
  ).rejects.toMatchObject({ status: 409 });
  expect((await readTable(admin, { year: 2026 })).rankings[0].total).toBe(5);
  await expect(
    database()
      .update(pointMovements)
      .set({ delta: 99 })
      .where(eq(pointMovements.id, first.id)),
  ).rejects.toThrow();
});
it("PTS-11 never spends another photo's points and rejects automatic-movement compensation", async () => {
  const event = await source({
    photos: [
      { memberId: owner, slot: 1, place: 1 },
      { memberId: owner, slot: 2, place: 2 },
    ],
  });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  await expect(
    adjustPoints(admin, {
      photoId: event.ids[1],
      operationId: randomUUID(),
      revision: 1,
      delta: -17,
      reason: "No transferir puntos",
    }),
  ).rejects.toMatchObject({ status: 409 });
  const [automatic] = await database()
    .select()
    .from(pointMovements)
    .where(eq(pointMovements.photoId, event.ids[0]));
  await expect(
    adjustPoints(admin, {
      photoId: event.ids[0],
      operationId: randomUUID(),
      revision: 1,
      reversesId: automatic.id,
      reason: "No cambiar resultados",
    }),
  ).rejects.toMatchObject({ status: 409 });
});
it("PTS-09/12 rejects member/revoked access and malformed historical sources without partial posting", async () => {
  const event = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
  });
  for (const claims of [member, { ...admin, version: 0 }]) {
    await expect(readTable(claims, { year: 2026 })).rejects.toMatchObject({
      status: 403,
    });
    await expect(reviewHistory(claims, event.eventId)).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      incorporateHistory(claims, { eventId: event.eventId, revision: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      adjustPoints(claims, {
        photoId: event.ids[0],
        operationId: randomUUID(),
        revision: 1,
        delta: 1,
        reason: "No autorizado",
      }),
    ).rejects.toMatchObject({ status: 403 });
  }
  await database()
    .delete(eventDivisions)
    .where(eq(eventDivisions.eventId, event.eventId));
  await expect(
    incorporateHistory(admin, { eventId: event.eventId, revision: 1 }),
  ).rejects.toMatchObject({ status: 409 });
  expect(await database().select().from(leaguePostings)).toHaveLength(0);
});

it("migrates the league calendar without rewriting historical events, judging or point ledgers", async () => {
  const league = await source({
    photos: [{ memberId: owner, slot: 1, place: 1 }],
  });
  await source({ photos: [], official: false });
  const preview = await reviewHistory(admin, league.eventId);
  await incorporateHistory(admin, {
    eventId: league.eventId,
    revision: preview.revision,
  });
  const migration = await readFile("drizzle/0010_league_jornadas.sql", "utf8");
  await database().transaction(async (tx) => {
    const snapshot = async () => {
      const output = [];
      for (const table of [
        "events",
        "event_divisions",
        "entries",
        "media_files",
        "judging_events",
        "judging_rounds",
        "judge_votes",
        "league_postings",
        "league_photos",
        "point_movements",
        "audit",
      ])
        output.push(
          (
            await tx.execute(
              sql.raw(
                `SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb) AS rows FROM ${table} t`,
              ),
            )
          ).rows,
        );
      return output;
    };
    await tx.execute(
      sql`ALTER TABLE events DROP CONSTRAINT events_month_check`,
    );
    await tx.execute(
      sql`ALTER TABLE events ADD CONSTRAINT events_month_check CHECK (month BETWEEN 1 AND 11)`,
    );
    const before = await snapshot();
    for (const statement of migration.split("--> statement-breakpoint"))
      await tx.execute(sql.raw(statement));
    expect(await snapshot()).toEqual(before);
  });
  expect(
    (await readTable(admin, { seasonYear: 2026, jornada: 1 })).rankings[0]
      .total,
  ).toBe(21);
});

it("member standings whitelist own posted photos and match administrator totals without exposing the ledger", async () => {
  const event = await source({
    photos: [
      { memberId: owner, slot: 1, place: 1 },
      { memberId: secondOwner, slot: 2, place: 2 },
    ],
  });
  await database()
    .insert(monthlyAwards)
    .values({
      eventId: event.eventId,
      candidates: [event.ids[0]],
      focusedId: event.ids[0],
      winnerId: event.ids[0],
      selectedBy: admin.id,
      selectedAt: new Date(),
    });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  const operationId = randomUUID();
  await adjustPoints(admin, {
    photoId: event.ids[0],
    revision: 1,
    operationId,
    delta: -5,
    reason: "Motivo reservado al administrador",
  });
  const view = await readMemberTable(member, {
    year: 2026,
    memberId: secondOwner,
  });
  expect(view.filters.division).toBe("C");
  expect(view.personal).toMatchObject({
    total: 21,
    participation: 1,
    placement: 20,
    monthlyBonus: 5,
    adjustments: -5,
    monthlyWins: 1,
    rank: 1,
  });
  expect(view.rankings).toHaveLength(2);
  expect(view.rankings.find((row) => !row.isMe)?.name).toBe("Beatriz");
  expect(view.photos.map((p) => p.id)).toEqual([event.ids[0]]);
  expect(view.photos[0].previewUrl).toMatch(/^\/api\/submissions\/.+\/file$/);
  const administrative = await readTable(admin, { year: 2026, division: "C" });
  expect(view.personal!.total).toBe(
    administrative.rankings.find((r) => r.memberId === owner)!.total,
  );
  const serialized = JSON.stringify(view);
  for (const secret of [
    "movements",
    "reason",
    "actorId",
    "operationId",
    "sourceRevision",
    "history",
    operationId,
    admin.id,
    event.ids[1],
    "Foto 2",
    "Motivo reservado al administrador",
  ])
    expect(serialized).not.toContain(secret);
  const [account] = await database()
    .insert(accounts)
    .values({
      username: "points.second",
      role: "member",
      memberId: secondOwner,
      passwordHash: "unused",
    })
    .returning();
  const other = await readMemberTable(
    { id: account.id, version: 1, issuedAt: Date.now() },
    { year: 2026 },
  );
  expect(other.photos.map((p) => p.id)).toEqual([event.ids[1]]);
  expect(other.personal!.total).toBe(16);
  expect(other.distanceToFirst).toBe(5);
  await database()
    .update(members)
    .set({ division: "B" })
    .where(eq(members.id, owner));
  expect((await readMemberTable(member, { year: 2026 })).personal).toBeNull();
  expect(
    (await readMemberTable(member, { year: 2026, division: "C" })).personal!
      .total,
  ).toBe(21);
  expect(
    (await readMemberTable(member, { year: 2026, division: "all", jornada: 2 }))
      .photos,
  ).toEqual([]);
  expect(
    (
      await readMemberTable(member, {
        year: 2026,
        division: "all",
        category: "color",
      })
    ).personal,
  ).toBeNull();
});

it("member summaries distinguish equal points, sporting rank, zero balances and no participation", async () => {
  const event = await source({
    photos: [
      { memberId: owner, slot: 1, place: 2 },
      { memberId: secondOwner, slot: 2, place: 1 },
    ],
  });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  await adjustPoints(admin, {
    photoId: event.ids[0],
    revision: 1,
    operationId: randomUUID(),
    delta: 5,
    reason: "Corrección positiva",
  });
  let view = await readMemberTable(member, { year: 2026 });
  expect(view.personal).toMatchObject({ rank: 2, total: 21, adjustments: 5 });
  expect(view.distanceToFirst).toBe(0);
  await adjustPoints(admin, {
    photoId: event.ids[0],
    revision: 2,
    operationId: randomUUID(),
    delta: -21,
    reason: "Saldo cero",
  });
  view = await readMemberTable(member, { year: 2026 });
  expect(view.personal).toMatchObject({ rank: 2, total: 0 });
  expect(view.distanceToFirst).toBe(21);
  expect(view.photos).toHaveLength(1);
  const empty = await readMemberTable(member, { year: 2025 });
  expect(empty.personal).toBeNull();
  expect(empty.distanceToFirst).toBeNull();
});

it("author comments require active ownership, posting and finalization and omit every judge identity and score", async () => {
  const event = await source({
    photos: [
      { memberId: owner, slot: 1, place: 1 },
      { memberId: secondOwner, slot: 2, place: 2 },
    ],
  });
  const [judge] = await database()
    .insert(judges)
    .values({ firstName: "Identidad privada", lastName: "Juez reservado" })
    .returning();
  const assignments = [];
  for (let i = 0; i < 3; i++) {
    const [invited] = await database()
      .insert(judges)
      .values({ firstName: `Privado ${i}`, lastName: "Reservado" })
      .returning();
    const [assignment] = await database()
      .insert(judgeAssignments)
      .values({
        eventId: event.eventId,
        judgeId: i ? invited.id : judge.id,
        firstName: "Identidad privada",
        lastName: String(i),
        codeHash: randomUUID(),
      })
      .returning();
    assignments.push(assignment);
  }
  for (const [index, kind] of (["elimination", "tie"] as const).entries()) {
    const [round] = await database()
      .insert(judgingRounds)
      .values({
        eventId: event.eventId,
        division: "C",
        number: index + 1,
        ruleVersion: "median-placements-immutable-v1",
        state: "closed",
        plan: { kind, entries: event.ids },
      })
      .returning();
    await database()
      .insert(judgeVotes)
      .values(
        assignments.map((assignment, i) => ({
          roundId: round.id,
          entryId: event.ids[0],
          assignmentId: assignment.id,
          score: i + 1,
          comment: i === 2 ? "   " : `Buen contraste, ronda ${index + 1}`,
        })),
      );
    await database().insert(judgeVotes).values({
      roundId: round.id,
      entryId: event.ids[1],
      assignmentId: assignments[0].id,
      score: 5,
      comment: "Comentario privado ajeno",
    });
  }
  await expect(readMemberComments(member, event.ids[0])).rejects.toMatchObject({
    status: 404,
  });
  await incorporateHistory(admin, { eventId: event.eventId, revision: 1 });
  const comments = await readMemberComments(member, event.ids[0]);
  expect(comments.rounds).toEqual([
    {
      round: 1,
      kind: "elimination",
      comments: ["Buen contraste, ronda 1", "Buen contraste, ronda 1"],
    },
    {
      round: 2,
      kind: "tie",
      comments: ["Buen contraste, ronda 2", "Buen contraste, ronda 2"],
    },
  ]);
  const serialized = JSON.stringify(comments);
  for (const secret of [
    "score",
    "assignmentId",
    "createdAt",
    "Identidad privada",
    "Comentario privado ajeno",
    ...assignments.map((a) => a.id),
  ])
    expect(serialized).not.toContain(secret);
  await expect(readMemberComments(member, event.ids[1])).rejects.toMatchObject({
    status: 404,
  });
  await expect(readMemberTable(admin, { year: 2026 })).rejects.toMatchObject({
    status: 403,
  });
  await expect(readMemberComments(admin, event.ids[0])).rejects.toMatchObject({
    status: 403,
  });
  await database()
    .update(judgingEvents)
    .set({ state: "active" })
    .where(eq(judgingEvents.eventId, event.eventId));
  await expect(readMemberComments(member, event.ids[0])).rejects.toMatchObject({
    status: 404,
  });
  await database()
    .update(members)
    .set({ active: false })
    .where(eq(members.id, owner));
  await expect(readMemberTable(member, { year: 2026 })).rejects.toMatchObject({
    status: 403,
  });
  await expect(readMemberComments(member, event.ids[0])).rejects.toMatchObject({
    status: 403,
  });
});
