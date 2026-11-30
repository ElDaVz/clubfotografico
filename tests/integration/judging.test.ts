import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { decode } from "next-auth/jwt";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { database, closeDatabase } from "../../src/shared/db";
import {
  accounts,
  events,
  members,
  entries,
  mediaFiles,
  judgeAssignments,
  judgingEvents,
  judgeVotes,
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
async function photo(slot: number, division: "C" | "A" = "C", ready = true) {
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
  await expect(
    judgeLogin(
      { firstName: "Otro", lastName: "Ingresar", code: c.code },
      "bad-name",
    ),
  ).rejects.toMatchObject({ status: 401 });
  await expect(act("start")).rejects.toThrow(/tres/);
  await expect(act("assign", { judgeId: j!.id })).rejects.toThrow(/otro/);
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
  await act("finish");
  view = await readJudging(eventId, { kind: "admin", claims: admin });
  expect(view.state).toBe("finished");
  expect(view.admin!.placements).toHaveLength(3);
  await expect(
    readJudging(eventId, { kind: "judge", claims: panel[0].claims }),
  ).rejects.toMatchObject({ status: 401 });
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
  await expect(
    act("remove", { assignmentId: panel[0].claims.id }),
  ).rejects.toThrow(/fijado/);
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
