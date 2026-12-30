import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { and, eq, sql } from "drizzle-orm";
import { decode } from "next-auth/jwt";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { database, closeDatabase } from "../../src/shared/db";
import {
  accounts,
  events,
  eventDivisions,
  members,
  entries,
  mediaFiles,
  judgeAssignments,
  judgingEvents,
  judgeVotes,
  judgingRounds,
  monthlyAwards,
  pointMovements,
  leaguePostings,
  audit,
} from "../../src/shared/db/schema";
import {
  adminAction,
  prepareJudging,
  manageJudge,
  readJudging,
  confirmVote,
  judgingMedia,
  listJudges,
} from "../../src/modules/judging/service";
import { judgeLogin, type JudgeClaims } from "../../src/modules/judging/access";
import type { Claims } from "../../src/modules/authentication/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import {
  readTable,
  incorporateHistory,
} from "../../src/modules/standings/service";
let admin: Claims,
  eventId: string,
  ownerId: string,
  member: Claims,
  panel: { claims: JudgeClaims; code: string; firstName: string }[];
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  panel = [];
  const [owner] = await database()
    .insert(members)
    .values({ name: "Autor secreto", nameKey: "autor secreto" })
    .returning();
  ownerId = owner.id;
  const [a, m] = await database()
    .insert(accounts)
    .values([
      { username: "judging.admin", passwordHash: "unused", role: "admin" },
      {
        username: "judging.member",
        passwordHash: "unused",
        role: "member",
        memberId: ownerId,
      },
    ])
    .returning();
  admin = { id: a.id, version: 1, issuedAt: Date.now() };
  member = { id: m.id, version: 1, issuedAt: Date.now() };
  const [e] = await database()
    .insert(events)
    .values({
      year: 2025,
      month: 1,
      title: "Evento de juzgamiento",
      startsAt: new Date("2025-01-28T18:00Z"),
      announcedAt: new Date("2025-01-01"),
      createdBy: a.id,
    })
    .returning();
  eventId = e.id;
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId,
        division,
        theme: "Tema de prueba",
        category: "bw" as const,
      })),
    );
  await prepareJudging(admin, eventId);
});
afterAll(closeDatabase);
async function act(action: string, extra: Record<string, unknown> = {}) {
  const v = await readJudging(eventId, { kind: "admin", claims: admin });
  return adminAction(admin, eventId, {
    action,
    revision: v.revision,
    ...extra,
  });
}
async function setupPanel() {
  for (let i = 0; i < 3; i++) {
    const j = await manageJudge(admin, {
      action: "save",
      firstName: `Juez${i}`,
      lastName: "Invitado",
    });
    const { code } = await act("assign", { judgeId: j!.id });
    const { token } = await judgeLogin(
      { firstName: `Juez${i}`, lastName: "Invitado", code },
      `judge-test-${i}`,
    );
    const decoded = await decode({
      secret: process.env.NEXTAUTH_SECRET!,
      token,
    });
    panel.push({
      claims: { id: decoded!.sub!, version: decoded!.version as number },
      code: code!,
      firstName: `Juez${i}`,
    });
  }
}
async function photo(
  slot: number,
  division: "Master" | "A" | "B" | "C" = "C",
  ready = true,
) {
  const id = randomUUID();
  await database()
    .insert(mediaFiles)
    .values({
      id,
      state: "accepted",
      title: "Título secreto",
      technical: { camera: "Cámara secreta" },
      judgingReady: ready,
      receivedAt: new Date("2025-01-01"),
    });
  const [e] = await database()
    .insert(entries)
    .values({
      eventId,
      memberId: ownerId,
      division,
      slot,
      mediaId: id,
      title: "Título secreto",
    })
    .returning();
  return e;
}
async function voteAll(values = [5, 4, 3]) {
  const v = await readJudging(eventId, { kind: "admin", claims: admin });
  await Promise.all(
    panel.map((p, i) =>
      confirmVote(p.claims, eventId, {
        roundId: v.round!.id,
        entryId: v.photo!.id,
        score: values[i],
        comment: i === 0 ? "Comentario privado" : "",
      }),
    ),
  );
  return v;
}
it("JDG-16 requires exactly three joined judges and rejects invalid credentials and member administration", async () => {
  await expect(
    adminAction(member, eventId, { action: "start", revision: 1 }),
  ).rejects.toMatchObject({ status: 403 });
  await expect(act("start")).rejects.toThrow(/tres/);
  const j = await manageJudge(admin, {
    action: "save",
    firstName: "Sin",
    lastName: "Ingresar",
  });
  const c = await act("assign", { judgeId: j!.id });
  expect(
    (await readJudging(eventId, { kind: "admin", claims: admin })).admin!
      .panel[0].id,
  ).toBe(c.assignmentId);
  await expect(
    judgeLogin(
      { firstName: "Otro", lastName: "Ingresar", code: c.code },
      "bad-name",
    ),
  ).rejects.toMatchObject({ status: 401 });
  await expect(act("start")).rejects.toThrow(/tres/);
  await expect(act("assign", { judgeId: j!.id })).rejects.toThrow(/otro/);
});
it("JDG-29 authorizes only the current and the following photograph for early download", async () => {
  await setupPanel();
  for (const slot of [1, 2, 3]) await photo(slot);
  await act("start");
  const { projectionCode } = await act("projection");
  await act("division", { division: "C" });
  const viewers = [
    { kind: "judge" as const, claims: panel[0].claims },
    { kind: "projection" as const, code: projectionCode! },
  ];
  const seen: string[] = [];
  for (let index = 0; index < 3; index++) {
    const { admin: details } = await readJudging(eventId, {
      kind: "admin",
      claims: admin,
    });
    const order = details!.history[0].entries;
    for (const viewer of viewers) {
      const view = await readJudging(eventId, viewer);
      expect(view.photo!.id).toBe(order[index]);
      expect(view.nextPhotoId).toBe(order[index + 1] ?? null);
      for (const id of order) {
        const request = judgingMedia(eventId, id, viewer);
        if (id === view.photo!.id || id === view.nextPhotoId)
          expect(await request).toBeTruthy();
        else await expect(request).rejects.toMatchObject({ status: 403 });
      }
    }
    seen.push(order[index]);
    await voteAll();
    await act("advance");
    await act("advance");
  }
  expect(new Set(seen).size).toBe(3);
  for (const viewer of viewers)
    expect((await readJudging(eventId, viewer)).nextPhotoId).toBeNull();
});
it("JDG-17/19 keeps confirmed votes immutable, blocks early advance, reveals together and serializes duplicate advancement", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await act("start");
  await act("division", { division: "C" });
  const v = await readJudging(eventId, {
    kind: "judge",
    claims: panel[0].claims,
  });
  const payload = {
    roundId: v.round!.id,
    entryId: v.photo!.id,
    score: 5,
    comment: "Comentario privado",
  };
  const duplicates = await Promise.all([
    confirmVote(panel[0].claims, eventId, payload),
    confirmVote(panel[0].claims, eventId, payload),
  ]);
  expect(duplicates[0]).toEqual(duplicates[1]);
  await expect(
    confirmVote(panel[0].claims, eventId, { ...payload, score: 4 }),
  ).rejects.toThrow(/definitivo/);
  await expect(
    confirmVote(panel[0].claims, eventId, { ...payload, comment: "Cambiado" }),
  ).rejects.toThrow(/definitivo/);
  await expect(act("advance")).rejects.toThrow(/Faltan/);
  expect(
    (await readJudging(eventId, { kind: "judge", claims: panel[1].claims }))
      .bubbles,
  ).toEqual([]);
  await voteAll();
  const before = await readJudging(eventId, { kind: "admin", claims: admin });
  const results = await Promise.allSettled([
    adminAction(admin, eventId, {
      action: "advance",
      revision: before.revision,
    }),
    adminAction(admin, eventId, {
      action: "advance",
      revision: before.revision,
    }),
  ]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const revealed = await readJudging(eventId, {
    kind: "judge",
    claims: panel[1].claims,
  });
  expect(revealed.bubbles).toEqual([3, 4, 5]);
  expect(revealed.photo?.id).toBe(v.photo!.id);
  expect(JSON.stringify(revealed)).not.toMatch(
    /Autor secreto|Título secreto|Cámara secreta|Comentario privado|Juez0|Juez2/,
  );
  await act("advance");
  const next = await readJudging(eventId, {
    kind: "judge",
    claims: panel[0].claims,
  });
  expect(next.photo?.id).not.toBe(v.photo!.id);
  expect(next.myVote).toBeNull();
  await expect(
    confirmVote(panel[2].claims, eventId, payload),
  ).rejects.toMatchObject({ status: 409 });
  expect(await database().select().from(judgeVotes)).toHaveLength(3);
});
it("projection receives only revealed totals and resets them between photos and rounds", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await act("start");
  await act("division", { division: "C" });
  const { projectionCode } = await act("projection");
  const viewer = { kind: "projection" as const, code: projectionCode! };
  const initial = await readJudging(eventId, viewer);
  for (let index = 0; index < 2; index++) {
    expect(await readJudging(eventId, viewer)).toMatchObject({
      bubbles: [],
      revealedTotal: null,
      admin: null,
      myVote: null,
    });
    await voteAll([5, 4, 3]);
    expect(await readJudging(eventId, viewer)).toMatchObject({
      bubbles: [],
      revealedTotal: null,
      confirmed: 3,
    });
    const administrator = await readJudging(eventId, {
      kind: "admin",
      claims: admin,
    });
    expect(administrator.admin!.currentTotal).toBe(12);
    expect(
      panel.map(
        (p) =>
          administrator.admin!.panel.find((j) => j.id === p.claims.id)!.score,
      ),
    ).toEqual([5, 4, 3]);
    await act("advance");
    const revealed = await readJudging(eventId, viewer);
    expect(revealed).toMatchObject({
      bubbles: [],
      revealedTotal: 12,
      admin: null,
      myVote: null,
    });
    expect(JSON.stringify(revealed)).not.toMatch(
      /"score"|Comentario privado|Título secreto|Autor secreto|Juez0/,
    );
    expect(
      (await readJudging(eventId, { kind: "judge", claims: panel[0].claims }))
        .bubbles,
    ).toEqual([3, 4, 5]);
    await act("advance");
  }
  const closed = await readJudging(eventId, viewer);
  expect(closed.revealedTotal).toBeNull();
  expect(closed.bubbles).toEqual([]);
  expect(closed.results!.photos.map((p) => p.total)).toEqual([12, 12]);
  await act("next-round", { mode: "median" });
  const next = await readJudging(eventId, viewer);
  expect(next.round!.id).not.toBe(initial.round!.id);
  expect(next).toMatchObject({
    revealedTotal: null,
    bubbles: [],
    confirmed: 0,
  });
});
it("JDG-18 scopes projection, media and code regeneration, preserving used judge history", async () => {
  await setupPanel();
  const p = await photo(1);
  await photo(2);
  await act("start");
  await act("division", { division: "C" });
  const { projectionCode } = await act("projection");
  const view = await readJudging(eventId, {
    kind: "projection",
    code: projectionCode!,
  });
  expect(view.admin).toBeNull();
  expect(view.myVote).toBeNull();
  const current = await judgingMedia(eventId, view.photo!.id, {
    kind: "projection",
    code: projectionCode!,
  });
  expect(typeof current).toBe("string");
  await expect(
    judgingMedia(eventId, randomUUID(), {
      kind: "projection",
      code: projectionCode!,
    }),
  ).rejects.toMatchObject({ status: 403 });
  await act("projection");
  await expect(
    readJudging(eventId, { kind: "projection", code: projectionCode! }),
  ).rejects.toMatchObject({ status: 403 });
  await voteAll();
  const assignment = panel[0].claims.id;
  const replacement = await act("regenerate", { assignmentId: assignment });
  await expect(
    readJudging(eventId, { kind: "judge", claims: panel[0].claims }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    judgeLogin(
      {
        firstName: panel[0].firstName,
        lastName: "Invitado",
        code: panel[0].code,
      },
      "old-code",
    ),
  ).rejects.toMatchObject({ status: 401 });
  expect(replacement.code).toBeTruthy();
  expect(
    (await readJudging(eventId, { kind: "judge", claims: panel[1].claims }))
      .myVote,
  ).toMatchObject({ score: 4 });
  expect(
    (await readJudging(eventId, { kind: "judge", claims: panel[2].claims }))
      .myVote,
  ).toMatchObject({ score: 3 });
  const [a] = await database()
    .select()
    .from(judgeAssignments)
    .where(eq(judgeAssignments.id, assignment));
  await manageJudge(admin, { action: "delete", id: a.judgeId });
  expect(await listJudges(admin)).toHaveLength(2);
  expect(await database().select().from(judgeVotes)).toHaveLength(3);
  expect(p.title).toBe("Título secreto");
});
it("JDG-20 finalizes a two-photo final, single-photo first and empty divisions without phantom places", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await photo(3, "A");
  await act("start");
  await act("division", { division: "C" });
  await voteAll([5, 5, 5]);
  await act("advance");
  await act("advance");
  await voteAll([1, 1, 1]);
  await act("advance");
  await act("advance");
  await act("next-round", { mode: "median" });
  let view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.admin!.placements.map((p) => p.place).sort()).toEqual([1, 2]);
  expect(view.admin!.comments).toHaveLength(2);
  await expect(act("division", { division: "A" })).rejects.toThrow(/Confirma/);
  await act("division", { division: "A", confirmSingle: true });
  await act("division", { division: "Master" });
  await act("division", { division: "B" });
  await act("monthly-start");
  await act("monthly-select", {
    entryId: view.admin!.placements.find((p) => p.place === 1)!.id,
    confirm: true,
  });
  await act("finish");
  view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.state).toBe("finished");
  expect(view.admin!.placements).toHaveLength(3);
  await expect(
    readJudging(eventId, { kind: "judge", claims: panel[0].claims }),
  ).rejects.toMatchObject({ status: 401 });
});
it("preparation reports actual readiness without requiring projection or exposing administrator data", async () => {
  const read = () => readJudging(eventId, { kind: "admin", claims: admin });
  expect((await read()).admin!.preparation).toEqual({
    submissionClosed: true,
    photoCount: 0,
    readyCount: 0,
    pendingCount: 0,
    canStart: false,
  });
  await setupPanel();
  expect((await read()).admin!.preparation!.canStart).toBe(true);
  await database()
    .update(events)
    .set({ startsAt: new Date(Date.now() + 60_000) })
    .where(eq(events.id, eventId));
  expect((await read()).admin!.preparation).toMatchObject({
    submissionClosed: false,
    canStart: false,
  });
  await expect(act("start")).rejects.toThrow(/cierre/);
  await database()
    .update(events)
    .set({ startsAt: new Date("2025-01-28T18:00Z") })
    .where(eq(events.id, eventId));
  const p = await photo(1, "C", false);
  expect((await read()).admin!.preparation).toMatchObject({
    photoCount: 1,
    readyCount: 0,
    pendingCount: 0,
    canStart: false,
  });
  await database()
    .update(mediaFiles)
    .set({ judgingReady: true })
    .where(eq(mediaFiles.id, p.mediaId!));
  await database()
    .update(entries)
    .set({ pendingId: p.mediaId })
    .where(eq(entries.id, p.id));
  const [pending] = await database()
    .insert(entries)
    .values({
      eventId,
      memberId: ownerId,
      division: "C",
      slot: 2,
      title: "Cargando",
      pendingId: p.mediaId,
    })
    .returning();
  expect((await read()).admin!.preparation).toMatchObject({
    photoCount: 2,
    readyCount: 0,
    pendingCount: 2,
    canStart: false,
  });
  await database().delete(entries).where(eq(entries.id, pending.id));
  await database()
    .update(entries)
    .set({ pendingId: null })
    .where(eq(entries.id, p.id));
  const ready = await read();
  expect(ready.admin!.preparation).toMatchObject({
    photoCount: 1,
    readyCount: 1,
    pendingCount: 0,
    canStart: true,
  });
  expect(ready.admin!.snapshot).toHaveLength(0);
  expect(
    (await readJudging(eventId, { kind: "judge", claims: panel[0].claims }))
      .admin,
  ).toBeNull();
  const { projectionCode } = await act("projection");
  expect(
    (await readJudging(eventId, { kind: "projection", code: projectionCode! }))
      .admin,
  ).toBeNull();
  await act("start");
  expect((await read()).admin!.preparation).toBeNull();
});

it("JDG-21 blocks unready media, pending uploads and stale admin controls", async () => {
  await setupPanel();
  const p = await photo(1, "C", false);
  await expect(act("start")).rejects.toThrow(/preparando/);
  await database()
    .update(mediaFiles)
    .set({ judgingReady: true })
    .where(eq(mediaFiles.id, p.mediaId!));
  await database()
    .update(entries)
    .set({ pendingId: p.mediaId })
    .where(eq(entries.id, p.id));
  await expect(act("start")).rejects.toThrow(/pendientes/);
  await database()
    .update(entries)
    .set({ pendingId: null })
    .where(eq(entries.id, p.id));
  await act("start");
  await expect(
    adminAction(admin, eventId, {
      action: "division",
      division: "C",
      revision: 1,
    }),
  ).rejects.toMatchObject({ status: 409 });
  const [row] = await database()
    .select()
    .from(judgingEvents)
    .where(
      and(
        eq(judgingEvents.eventId, eventId),
        eq(judgingEvents.state, "active"),
      ),
    );
  expect(row.snapshot).toHaveLength(1);
});
it("JDG-16 keeps the judge panel editable until the first division and fixes it afterwards", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await act("start");
  let view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.admin!.canEditPanel).toBe(true);
  const removed = view.admin!.panel[0];
  await act("remove", { assignmentId: removed.id });
  const replacement = await manageJudge(admin, {
    action: "save",
    firstName: "Reemplazo",
    lastName: "Invitado",
  });
  const assigned = await act("assign", { judgeId: replacement!.id });
  await judgeLogin(
    {
      firstName: replacement!.firstName,
      lastName: replacement!.lastName,
      code: assigned.code!,
    },
    "judge-replacement",
  );
  view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.admin!.canEditPanel).toBe(true);
  expect(view.admin!.panel).toHaveLength(3);
  await act("division", { division: "C" });
  view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.admin!.canEditPanel).toBe(false);
  await expect(
    act("remove", { assignmentId: view.admin!.panel[0].id }),
  ).rejects.toThrow(/fijado/);
});
it("JDG-02/07 keeps fresh tie rounds separate and resumes the original placement context", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await photo(3);
  await act("start");
  await act("division", { division: "C" });
  async function complete(values: number[][]) {
    for (const points of values) {
      await voteAll(points);
      await act("advance");
      await act("advance");
    }
  }
  await complete([
    [5, 3, 2],
    [5, 3, 2],
    [5, 3, 2],
  ]);
  await act("next-round", { mode: "median" });
  let v = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(v.round).toMatchObject({ number: 2, kind: "tie", count: 3 });
  expect(v.confirmed).toBe(0);
  expect(v.admin!.placements).toHaveLength(0);
  const tieId = v.round!.id;
  await complete([
    [1, 1, 1],
    [2, 2, 2],
    [3, 3, 3],
  ]);
  await act("next-round", { mode: "median" });
  v = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(v.admin!.placements).toHaveLength(1);
  expect(v.admin!.placements[0].place).toBe(3);
  expect(v.round).toMatchObject({ number: 3, kind: "placement", count: 2 });
  expect(v.confirmed).toBe(0);
  expect(v.round!.id).not.toBe(tieId);
  expect(v.admin!.history).toHaveLength(3);
  await complete([
    [5, 5, 5],
    [1, 1, 1],
  ]);
  await act("next-round", { mode: "median" });
  v = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(v.admin!.placements.map((p) => p.place).sort()).toEqual([1, 2, 3]);
  expect(await database().select().from(judgeVotes)).toHaveLength(24);
});

it("JDG-25/26 separates administrative identity, projects closed-round results and resets media scope", async () => {
  await setupPanel();
  await photo(1);
  await photo(2);
  await photo(3);
  await act("start");
  const initial = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(
    initial.admin!.snapshot.every(
      (p) => p.title === "Título secreto" && p.code.startsWith("C-"),
    ),
  ).toBe(true);
  const codes = initial.admin!.snapshot.map((p) => p.code);
  expect(new Set(codes).size).toBe(3);
  const { projectionCode } = await act("projection");
  const projector = { kind: "projection" as const, code: projectionCode! };
  await act("division", { division: "C" });
  let projected = await readJudging(eventId, projector);
  expect(projected.progress).toBe(0);
  expect(projected.photo).not.toHaveProperty("title");
  expect(projected.photo).not.toHaveProperty("code");
  expect(projected.photo).not.toHaveProperty("label");
  expect(projected.results).toBeNull();
  await expect(
    act("projection-page", { roundId: projected.round!.id, page: 0 }),
  ).rejects.toThrow(/ronda/);
  for (let i = 0; i < 3; i++) {
    await voteAll([3, 3, 3]);
    await act("advance");
    projected = await readJudging(eventId, projector);
    expect(projected.progress).toBe(
      i === 2 ? 99 : Math.floor(((i + 1) / 3) * 100),
    );
    await act("advance");
  }
  projected = await readJudging(eventId, projector);
  expect(projected.progress).toBe(100);
  expect(projected.results!.photos).toHaveLength(3);
  expect(
    projected.results!.photos.every(
      (p) => p.tied && p.total === 9 && p.place === null,
    ),
  ).toBe(true);
  expect(JSON.stringify(projected)).not.toMatch(
    /Título secreto|Cámara secreta|Comentario privado|C-[0-9A-F]{8}|Invitado/,
  );
  const judge = { kind: "judge" as const, claims: panel[0].claims };
  expect((await readJudging(eventId, judge)).results).toBeNull();
  for (const p of projected.results!.photos) {
    expect(await judgingMedia(eventId, p.id, projector)).toBeTruthy();
    await expect(judgingMedia(eventId, p.id, judge)).rejects.toMatchObject({
      status: 403,
    });
  }
  const roundId = projected.round!.id;
  await expect(act("projection-page", { roundId, page: -1 })).rejects.toThrow(
    /Página/,
  );
  await expect(act("projection-page", { roundId, page: 1 })).rejects.toThrow(
    /Página/,
  );
  await act("projection-page", { roundId, page: 0 });
  const adminView = await readJudging(eventId, {
    kind: "admin",
    claims: admin,
  });
  expect(adminView.admin!.history[0].votes).toHaveLength(9);
  await act("next-round", { mode: "median" });
  projected = await readJudging(eventId, projector);
  expect(projected.progress).toBe(0);
  expect(projected.results).toBeNull();
  const other = initial.admin!.snapshot.find(
    (p) => p.id !== projected.photo!.id && p.id !== projected.nextPhotoId,
  )!;
  await expect(
    judgingMedia(eventId, other.id, projector),
  ).rejects.toMatchObject({ status: 403 });
  await expect(act("projection-page", { roundId, page: 0 })).rejects.toThrow(
    /ronda/,
  );
  expect(
    (
      await readJudging(eventId, { kind: "admin", claims: admin })
    ).admin!.snapshot.map((p) => p.code),
  ).toEqual(codes);
});

it("JDG-26 synchronizes forty photos in six-photo pages with global tied positions and rejects unauthorized page access", async () => {
  await setupPanel();
  for (let i = 0; i < 40; i++) {
    if (i % 4 === 0) {
      const [m] = await database()
        .insert(members)
        .values({ name: `Autor ${i}`, nameKey: `autor ${i}` })
        .returning();
      ownerId = m.id;
    }
    await photo((i % 4) + 1);
  }
  await act("start");
  await act("division", { division: "C" });
  const { projectionCode } = await act("projection");
  const viewer = { kind: "projection" as const, code: projectionCode! };
  for (let i = 0; i < 40; i++) {
    const score = i === 0 ? 5 : i <= 12 ? 4 : i <= 24 ? 3 : 2;
    await voteAll([score, score, score]);
    await act("advance");
    await act("advance");
  }
  const first = await readJudging(eventId, viewer);
  expect(first.results).toMatchObject({ page: 0, pages: 7, count: 40 });
  expect(first.results!.photos).toHaveLength(6);
  expect(first.results!.photos[0]).toMatchObject({
    total: 15,
    roundPosition: 1,
    tied: false,
    place: null,
  });
  expect(
    first
      .results!.photos.slice(1)
      .every((photo) => photo.roundPosition === 2 && photo.tied),
  ).toBe(true);
  const roundId = first.round!.id;
  const before = await readJudging(eventId, { kind: "admin", claims: admin });
  const pages = await Promise.allSettled(
    [0, 1].map((page) =>
      adminAction(admin, eventId, {
        action: "projection-page",
        roundId,
        page,
        revision: before.revision,
      }),
    ),
  );
  expect(pages.filter((p) => p.status === "fulfilled")).toHaveLength(1);
  await act("projection-page", { roundId, page: 1 });
  const second = await readJudging(eventId, viewer);
  expect(second.results!.photos).toHaveLength(6);
  expect(second.results!.photos[0]).toMatchObject({
    total: 12,
    roundPosition: 2,
    tied: true,
  });
  expect(
    second.results!.photos.slice(1).every((photo) => photo.roundPosition === 2),
  ).toBe(true);
  expect(
    first.results!.photos.some((p) => p.id === second.results!.photos[0].id),
  ).toBe(false);
  await expect(
    judgingMedia(eventId, first.results!.photos[0].id, viewer),
  ).rejects.toMatchObject({ status: 403 });
  expect(
    await judgingMedia(eventId, second.results!.photos[0].id, viewer),
  ).toBeTruthy();
  await act("projection-page", { roundId, page: 2 });
  const third = await readJudging(eventId, viewer);
  expect(third.results!.photos).toHaveLength(6);
  expect(third.results!.photos[0]).toMatchObject({
    total: 12,
    roundPosition: 2,
  });
  expect(
    third.results!.photos.slice(1).every((photo) => photo.roundPosition === 14),
  ).toBe(true);
  await act("projection-page", { roundId, page: 3 });
  const fourth = await readJudging(eventId, viewer);
  expect(fourth.results!.photos).toHaveLength(6);
  expect(
    fourth.results!.photos.every((photo) => photo.roundPosition === 14),
  ).toBe(true);
  await act("projection-page", { roundId, page: 4 });
  const fifth = await readJudging(eventId, viewer);
  expect(fifth.results!.photos).toHaveLength(6);
  expect(fifth.results!.photos[0]).toMatchObject({
    total: 9,
    roundPosition: 14,
  });
  expect(
    fifth.results!.photos.slice(1).every((photo) => photo.roundPosition === 26),
  ).toBe(true);
  await act("projection-page", { roundId, page: 5 });
  const sixth = await readJudging(eventId, viewer);
  expect(sixth.results!.photos).toHaveLength(6);
  expect(
    sixth.results!.photos.every((photo) => photo.roundPosition === 26),
  ).toBe(true);
  await act("projection-page", { roundId, page: 6 });
  const seventh = await readJudging(eventId, viewer);
  expect(seventh.results!.photos).toHaveLength(4);
  expect(
    seventh.results!.photos.every(
      (photo) => photo.roundPosition === 26 && photo.tied,
    ),
  ).toBe(true);
  expect(
    new Set(
      [first, second, third, fourth, fifth, sixth, seventh].flatMap((view) =>
        view.results!.photos.map((photo) => photo.id),
      ),
    ).size,
  ).toBe(40);
  await expect(act("projection-page", { roundId, page: 7 })).rejects.toThrow(
    /Página/,
  );
  await expect(
    act("projection-page", { roundId: randomUUID(), page: 0 }),
  ).rejects.toMatchObject({ status: 409 });
  await act("next-round", { mode: "median" });
  expect(
    (
      await database()
        .select()
        .from(judgingEvents)
        .where(eq(judgingEvents.eventId, eventId))
    )[0].projectionPage,
  ).toBe(0);
  const next = await readJudging(eventId, viewer);
  await expect(
    judgingMedia(
      eventId,
      first.results!.photos.find((p) => p.id !== next.photo!.id)!.id,
      viewer,
    ),
  ).rejects.toMatchObject({ status: 403 });
});

it("JDG-25 migration backfills legacy snapshots without rewriting their order or sporting results", async () => {
  const { readFile } = await import("node:fs/promises");
  const { sql } = await import("drizzle-orm");
  await setupPanel();
  await photo(1);
  await photo(2);
  await act("start");
  await act("division", { division: "C" });
  await voteAll();
  const [before] = await database()
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  const legacy = before.snapshot.map((p) => ({
    id: p.id,
    mediaId: p.mediaId,
    division: p.division,
    label: p.label,
  }));
  await database().execute(
    sql`UPDATE judging_events SET snapshot=${JSON.stringify(legacy)}::jsonb WHERE event_id=${eventId}`,
  );
  const migration = await readFile(
    "drizzle/0006_judging_workspace.sql",
    "utf8",
  );
  await database().execute(
    sql.raw(migration.split("--> statement-breakpoint")[1]),
  );
  const [after] = await database()
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  expect(after.snapshot.map((p) => p.id)).toEqual(
    before.snapshot.map((p) => p.id),
  );
  expect(after.snapshot.map((p) => p.title)).toEqual([
    "Título secreto",
    "Título secreto",
  ]);
  expect(after.snapshot.map((p) => p.code)).toEqual(
    before.snapshot.map((p) => p.code),
  );
  expect(after.revision).toBe(before.revision);
  expect(after.placements).toEqual(before.placements);
  expect(await database().select().from(judgeVotes)).toHaveLength(3);
});

async function divisionWinners(official = true, count = 4) {
  await setupPanel();
  await database()
    .update(events)
    .set({ official, kind: official ? "league" : "independent" })
    .where(eq(events.id, eventId));
  const photos = [];
  for (const division of (["Master", "A", "B", "C"] as const).slice(0, count)) {
    const [owner] = await database()
      .insert(members)
      .values({
        name: `Autor secreto ${division}`,
        nameKey: `autor secreto ${division}`,
        division,
      })
      .returning();
    ownerId = owner.id;
    photos.push(await photo(1, division));
  }
  await act("start");
  for (const division of ["Master", "A", "B", "C"])
    await act("division", { division, confirmSingle: true });
  return photos;
}

it("Foto del mes requires an official active event without reopening history", async () => {
  await expect(act("monthly-start")).rejects.toMatchObject({ status: 409 });
  await divisionWinners(false);
  expect(
    (await readJudging(eventId, { kind: "admin", claims: admin })).admin!
      .monthlyEligible,
  ).toBe(false);
  await expect(act("monthly-start")).rejects.toThrow(/jornada de liga/);
  await act("finish");
  await expect(act("monthly-start")).rejects.toThrow(/terminó/);
  expect(await database().select().from(monthlyAwards)).toHaveLength(0);
});

it("Foto del mes presents only eligible anonymous candidates, synchronizes inspection and records one deliberated winner without votes", async () => {
  const photos = await divisionWinners();
  const before = await readJudging(eventId, { kind: "admin", claims: admin });
  await expect(act("finish")).rejects.toThrow(/Foto del mes/);
  await expect(
    adminAction(member, eventId, {
      action: "monthly-start",
      revision: before.revision,
    }),
  ).rejects.toMatchObject({ status: 403 });
  const { projectionCode } = await act("projection");
  const projection = { kind: "projection" as const, code: projectionCode! };
  const judge = { kind: "judge" as const, claims: panel[0].claims };
  await act("monthly-start");
  await expect(act("monthly-start")).rejects.toThrow(/ya comenzó/);
  let v = await readJudging(eventId, projection);
  expect(v.round).toBeNull();
  expect(v.results).toBeNull();
  expect(v.monthly!.candidates.map((p) => p.id)).toEqual(
    photos.map((p) => p.id),
  );
  expect(JSON.stringify(v)).not.toMatch(
    /Autor secreto|Título secreto|Cámara secreta|code|selectedBy/,
  );
  expect((await readJudging(eventId, judge)).monthly).toEqual(v.monthly);
  for (const p of photos) {
    expect(await judgingMedia(eventId, p.id, projection)).toBe(p.mediaId);
    expect(await judgingMedia(eventId, p.id, judge)).toBe(p.mediaId);
  }
  await expect(
    judgingMedia(eventId, randomUUID(), judge),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    act("monthly-present", { entryId: randomUUID(), inspecting: true }),
  ).rejects.toThrow(/Candidata/);
  await act("monthly-present", { entryId: photos[2].id, inspecting: true });
  v = await readJudging(eventId, projection);
  expect(v.monthly).toMatchObject({
    focusedId: photos[2].id,
    inspecting: true,
    winnerId: null,
  });
  await expect(
    confirmVote(panel[0].claims, eventId, {
      roundId: randomUUID(),
      entryId: photos[2].id,
      score: 5,
      comment: "",
    }),
  ).rejects.toMatchObject({ status: 409 });
  await expect(act("advance")).rejects.toThrow(/división/);
  await expect(
    act("monthly-select", { entryId: photos[2].id }),
  ).rejects.toThrow(/Confirma/);
  await expect(
    act("monthly-select", { entryId: randomUUID(), confirm: true }),
  ).rejects.toThrow(/candidata/);
  const reviewed = await readJudging(eventId, { kind: "admin", claims: admin });
  const results = await Promise.allSettled(
    [photos[2], photos[1]].map((p) =>
      adminAction(admin, eventId, {
        action: "monthly-select",
        entryId: p.id,
        confirm: true,
        revision: reviewed.revision,
      }),
    ),
  );
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  const selected = (await readJudging(eventId, judge)).monthly!.winnerId!;
  await expect(
    act("monthly-select", { entryId: selected, confirm: true }),
  ).rejects.toThrow(/confirmada/);
  await expect(
    act("monthly-present", { entryId: selected, inspecting: false }),
  ).rejects.toThrow(/Candidata/);
  const other = photos.find((p) => p.id !== selected)!;
  await expect(
    judgingMedia(eventId, other.id, projection),
  ).rejects.toMatchObject({ status: 403 });
  expect(await judgingMedia(eventId, selected, judge)).toBeTruthy();
  expect(await database().select().from(judgeVotes)).toHaveLength(0);
  expect(await database().select().from(judgingRounds)).toHaveLength(0);
  const after = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(after.admin!.placements).toEqual(before.admin!.placements);
  expect(after.admin!.snapshot).toEqual(before.admin!.snapshot);
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "awards.monthly_selected")),
  ).toHaveLength(1);
});

it("Foto del mes posts its five-point bonus once, atomically with event finalization, preserving filtered rankings and revoking access only at the end", async () => {
  const photos = await divisionWinners();
  const { projectionCode } = await act("projection");
  await act("monthly-start");
  await act("monthly-select", { entryId: photos[0].id, confirm: true });
  expect(await database().select().from(pointMovements)).toHaveLength(0);
  await database().execute(
    sql`ALTER TABLE point_movements ADD CONSTRAINT test_monthly_failure CHECK(kind <> 'monthly')`,
  );
  try {
    await expect(act("finish")).rejects.toThrow();
  } finally {
    await database().execute(
      sql`ALTER TABLE point_movements DROP CONSTRAINT test_monthly_failure`,
    );
  }
  expect(await database().select().from(leaguePostings)).toHaveLength(0);
  expect(
    (await readJudging(eventId, { kind: "judge", claims: panel[0].claims }))
      .monthly!.winnerId,
  ).toBe(photos[0].id);
  const reviewed = await readJudging(eventId, { kind: "admin", claims: admin });
  const attempts = await Promise.allSettled(
    [1, 2].map(() =>
      adminAction(admin, eventId, {
        action: "finish",
        revision: reviewed.revision,
      }),
    ),
  );
  expect(attempts.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  await incorporateHistory(admin, { eventId, revision: reviewed.revision + 1 });
  const table = await readTable(admin, { year: 2025 });
  expect(table.rankings[0]).toMatchObject({
    total: 26,
    monthlyBonus: 5,
    monthlyWins: 1,
  });
  expect(table.photos.find((p) => p.id === photos[0].id)).toMatchObject({
    total: 26,
    monthlyBonus: 5,
    adjustments: 0,
  });
  expect(table.pendingMonthlyEvents).toBe(0);
  const filtered = await readTable(admin, {
    year: 2025,
    division: "A",
    category: "bw",
  });
  expect(filtered.pendingMonthlyEvents).toBe(0);
  expect(filtered.rankings[0]).toMatchObject({
    total: 21,
    monthlyBonus: 0,
    monthlyWins: 0,
  });
  expect(
    await database()
      .select()
      .from(pointMovements)
      .where(eq(pointMovements.kind, "monthly")),
  ).toHaveLength(1);
  await expect(
    readJudging(eventId, { kind: "judge", claims: panel[0].claims }),
  ).rejects.toMatchObject({ status: 401 });
  await expect(
    readJudging(eventId, { kind: "projection", code: projectionCode! }),
  ).rejects.toMatchObject({ status: 401 });
});

it.each([1, 2, 3])(
  "Foto del mes confirms one of %i real candidates and posts the bonus once despite empty divisions",
  async (count) => {
    const photos = await divisionWinners(true, count);
    const viewer = { kind: "admin" as const, claims: admin };
    expect((await readJudging(eventId, viewer)).admin!.monthlyEligible).toBe(
      true,
    );
    await expect(act("finish")).rejects.toThrow(/Foto del mes/);
    await act("monthly-start");
    const started = await readJudging(eventId, viewer);
    expect(started.monthly!.candidates.map((p) => p.id)).toEqual(
      photos.map((p) => p.id),
    );
    expect(started.monthly!.winnerId).toBeNull();
    const [stored] = await database().select().from(monthlyAwards);
    expect(stored.ruleVersion).toBe("deliberation-v2");
    await expect(act("finish")).rejects.toThrow(/Foto del mes/);
    await expect(
      act("monthly-select", { entryId: photos[0].id }),
    ).rejects.toThrow(/Confirma/);
    const confirmed = await Promise.allSettled(
      [1, 2].map(() =>
        adminAction(admin, eventId, {
          action: "monthly-select",
          revision: started.revision,
          entryId: photos[0].id,
          confirm: true,
        }),
      ),
    );
    expect(confirmed.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await act("finish");
    await expect(act("finish")).rejects.toThrow(/terminó/);
    const bonuses = await database()
      .select()
      .from(pointMovements)
      .where(eq(pointMovements.kind, "monthly"));
    expect(bonuses).toHaveLength(1);
    expect(bonuses[0].delta).toBe(5);
    expect((await readJudging(eventId, viewer)).state).toBe("finished");
  },
);

it("finishes an entirely empty event without monthly award or points", async () => {
  await divisionWinners(true, 0);
  await expect(act("monthly-start")).rejects.toThrow(/al menos una candidata/);
  await act("finish");
  expect(await database().select().from(monthlyAwards)).toHaveLength(0);
  expect(await database().select().from(pointMovements)).toHaveLength(0);
});

it("blocks monthly selection and finalization when a participating division lacks a valid winner", async () => {
  await divisionWinners(true, 2);
  const reviewed = await readJudging(eventId, { kind: "admin", claims: admin });
  await database()
    .update(judgingEvents)
    .set({ placements: reviewed.admin!.placements.slice(1) })
    .where(eq(judgingEvents.eventId, eventId));
  expect(
    (await readJudging(eventId, { kind: "admin", claims: admin })).admin!
      .monthlyEligible,
  ).toBe(false);
  await expect(act("monthly-start")).rejects.toThrow(/primeros puestos/);
  await expect(act("finish")).rejects.toThrow(/primeros puestos/);
  expect(await database().select().from(leaguePostings)).toHaveLength(0);
});

it("Foto del mes waits for all divisions even when the empty ones remain", async () => {
  await setupPanel();
  await photo(1);
  await act("start");
  await act("division", { division: "C", confirmSingle: true });
  await expect(act("monthly-start")).rejects.toThrow(/Finaliza todas/);
  await expect(act("finish")).rejects.toThrow(/Termina todas/);
});

it("monthly migration preserves a v1 award and enables partial v2 awards", async () => {
  const photos = await divisionWinners();
  await act("monthly-start");
  await act("monthly-select", { entryId: photos[0].id, confirm: true });
  await database()
    .update(monthlyAwards)
    .set({ ruleVersion: "deliberation-v1" });
  const legacy = (
    await readFile("drizzle/0009_monthly_awards.sql", "utf8")
  ).split("--> statement-breakpoint")[0];
  const migration = await readFile(
    "drizzle/0011_monthly_partial_fields.sql",
    "utf8",
  );
  // Apply the actual old/new DDL in an isolated schema, retaining real foreign keys.
  await database().transaction(async (tx) => {
    await tx.execute(sql`CREATE SCHEMA monthly_upgrade`);
    await tx.execute(sql`SET LOCAL search_path TO monthly_upgrade, public`);
    await tx.execute(sql.raw(legacy));
    await tx.execute(
      sql`INSERT INTO monthly_awards SELECT * FROM public.monthly_awards`,
    );
    const before = await tx.execute(sql`SELECT * FROM monthly_awards`);
    await tx.execute(sql.raw(migration));
    const after = await tx.execute(sql`SELECT * FROM monthly_awards`);
    expect(after.rows).toEqual(before.rows);
    await tx.execute(sql`DELETE FROM monthly_awards`);
    await tx.execute(
      sql`INSERT INTO monthly_awards (event_id, candidates, focused_id) VALUES (${eventId}, ${JSON.stringify([photos[0].id])}::jsonb, ${photos[0].id})`,
    );
    const added = await tx.execute<{ rule_version: string }>(
      sql`SELECT rule_version FROM monthly_awards WHERE winner_id IS NULL`,
    );
    expect(added.rows).toEqual([{ rule_version: "deliberation-v2" }]);
    await tx.execute(sql`DROP SCHEMA monthly_upgrade CASCADE`);
  });
});
it("JDG-15 warns when a median round would retain every photo", async () => {
  await setupPanel();
  const [second] = await database()
    .insert(members)
    .values({ name: "Otra autora", nameKey: "otra autora" })
    .returning();
  const firstOwner = ownerId;
  for (let index = 0; index < 6; index++) {
    ownerId = index < 4 ? firstOwner : second.id;
    await photo((index % 4) + 1);
  }
  await act("start");
  await act("division", { division: "C" });
  async function round(scores: number[]) {
    for (const score of scores) {
      await voteAll([score, score, score]);
      await act("advance");
      await act("advance");
    }
    const view = await readJudging(eventId, { kind: "admin", claims: admin });
    return view.admin!.summary!;
  }
  // One clear favourite and five photos sharing the lowest total.
  const tied = await round([5, 3, 3, 3, 3, 3]);
  expect(tied.medianDecision!.next!.entries).toHaveLength(6);
  expect(tied.medianKeepsAll).toBe(true);
  await act("next-round", { mode: "median" });
  const narrowed = await round([1, 3, 3, 3, 3, 3]);
  expect(narrowed.medianDecision!.next!.entries).toHaveLength(5);
  expect(narrowed.medianKeepsAll).toBe(false);
});
