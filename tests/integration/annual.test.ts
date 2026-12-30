import { decode } from "next-auth/jwt";
import sharp from "sharp";
import { eq, isNotNull } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import {
  annualSeason,
  finishedAnnualEvent,
  publicationActors,
  publicationEvent,
} from "../publication-fixture";
import { database, closeDatabase } from "../../src/shared/db";
import {
  audit,
  leaguePostings,
  mediaFiles,
  members,
  pointMovements,
} from "../../src/shared/db/schema";
import {
  announceEvent,
  createEvent,
} from "../../src/modules/competitions/service";
import {
  adminAction,
  confirmVote,
  manageJudge,
  prepareJudging,
  readJudging,
} from "../../src/modules/judging/service";
import { judgeLogin, type JudgeClaims } from "../../src/modules/judging/access";
import { processMediaJob } from "../../src/modules/media/processing";
import { deleteFiles, getFile, putFile } from "../../src/modules/media/storage";
import {
  annualPhotoFile,
  publishAnnualResults,
  publishedAnnualGallery,
  reviewAnnualPublication,
} from "../../src/modules/publishing/annual";
import { eventPublicationStatus } from "../../src/modules/publishing/service";
import type { Claims } from "../../src/modules/authentication/service";

let admin: Claims, member: Claims;
const draft = {
  kind: "annual",
  seasonYear: 2026,
  title: "Gala anual 2026",
  description: "",
  location: "",
  startsAt: "2090-12-15T19:00",
  divisions: ["Master", "A", "B", "C"].map((division) => ({
    division,
    theme: "",
    category: null,
  })),
};
beforeAll(prepareTestDatabase);
beforeEach(async () => {
  await resetTestDatabase();
  [admin, member] = await publicationActors();
});
afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});

it("requires eleven finalized jornadas and one annual jornada per season", async () => {
  await publicationEvent(admin, 1, false);
  await expect(createEvent(admin, draft)).rejects.toMatchObject({
    status: 409,
  });
  for (let jornada = 2; jornada <= 11; jornada++)
    await publicationEvent(admin, jornada, false);
  await createEvent(admin, draft);
  await expect(createEvent(admin, draft)).rejects.toThrow(/Ya existe/);
});

it("judges the three annual competitions and publishes their winners", async () => {
  const jornadas = await annualSeason(admin);
  // A monthly winner whose judging copy was already removed.
  const removed = jornadas[4].photos[0].mediaId!;
  const original = await sharp({
    create: { width: 160, height: 100, channels: 3, background: "#345" },
  })
    .jpeg()
    .toBuffer();
  await putFile(removed, original, original.length);
  await deleteFiles(removed, ["judging"]);
  await database()
    .update(mediaFiles)
    .set({ judgingReady: false, judgingExpiresAt: new Date(0) })
    .where(eq(mediaFiles.id, removed));
  const { id } = await createEvent(admin, draft);
  await announceEvent(admin, { id, revision: 1 });
  await prepareJudging(admin, id);
  const read = () => readJudging(id, { kind: "admin", claims: admin });
  const act = async (action: string, extra: Record<string, unknown> = {}) =>
    adminAction(admin, id, {
      action,
      revision: (await read()).revision,
      ...extra,
    });
  const panel: JudgeClaims[] = [];
  for (const firstName of ["Ana", "Beto", "Caro"]) {
    const judge = await manageJudge(admin, {
      action: "save",
      firstName,
      lastName: "Jurado",
    });
    const { code } = await act("assign", { judgeId: judge!.id });
    const { token } = await judgeLogin(
      { firstName, lastName: "Jurado", code },
      `annual-${firstName}`,
    );
    const decoded = await decode({
      secret: process.env.NEXTAUTH_SECRET!,
      token,
    });
    panel.push({ id: decoded!.sub!, version: decoded!.version as number });
  }
  expect((await read()).admin!.preparation).toMatchObject({
    photoCount: 33,
    readyCount: 32,
    canStart: false,
  });
  await expect(act("start")).rejects.toMatchObject({ status: 409 });
  expect(
    await processMediaJob({ accept: async () => {}, reject: async () => {} }),
  ).toBe(true);
  expect(await getFile(removed, "judging")).not.toHaveLength(0);
  expect((await read()).admin!.preparation!.canStart).toBe(true);
  await act("start");
  const started = await read();
  const count = (division: string) =>
    started.admin!.snapshot.filter((photo) => photo.division === division)
      .length;
  expect([
    count("master_shot"),
    count("annual_color"),
    count("annual_bw"),
  ]).toEqual([11, 20, 2]);

  const expected = {
    master_shot: jornadas[4].photos[0].id,
    annual_color: jornadas[6].photos[2].id,
    annual_bw: jornadas[1].photos[1].id,
  };
  for (const [division, winner] of Object.entries(expected)) {
    await act("division", { division });
    for (let step = 0; ; step++) {
      expect(step).toBeLessThan(100);
      const view = await read();
      if (view.admin!.completed.includes(division)) break;
      if (view.round!.state === "closed") {
        await act("next-round", { mode: "top-one" });
        continue;
      }
      const score = view.photo!.id === winner ? 5 : 2;
      await Promise.all(
        panel.map((claims) =>
          confirmVote(claims, id, {
            roundId: view.round!.id,
            entryId: view.photo!.id,
            score,
            comment: "",
          }),
        ),
      );
      await act("advance");
      await act("advance");
    }
  }
  await expect(reviewAnnualPublication(admin, id)).rejects.toMatchObject({
    status: 409,
  });
  await act("finish");
  const released = await database()
    .select({ id: mediaFiles.id })
    .from(mediaFiles)
    .where(isNotNull(mediaFiles.judgingExpiresAt));
  expect(released).toHaveLength(33);
  expect(await database().select().from(leaguePostings)).toHaveLength(0);
  expect(await database().select().from(pointMovements)).toHaveLength(0);
  const { snapshot } = await reviewAnnualPublication(admin, id);
  expect(
    Object.fromEntries(
      snapshot.winners.map((item) => [item.competition, item.entryId]),
    ),
  ).toEqual(expected);
}, 90_000);

it("publishes annual winners once, protects the action and updates the public archive", async () => {
  const { event, winners } = await finishedAnnualEvent(admin);
  const before = await publishedAnnualGallery();
  await expect(reviewAnnualPublication(member, event.id)).rejects.toMatchObject(
    { status: 403 },
  );
  const stale = await reviewAnnualPublication(admin, event.id);
  await expect(
    publishAnnualResults(member, event.id, stale.token),
  ).rejects.toMatchObject({ status: 403 });
  await database()
    .update(members)
    .set({ name: "Crédito corregido" })
    .where(eq(members.name, "Autor 1-0"));
  await expect(
    publishAnnualResults(admin, event.id, stale.token),
  ).rejects.toMatchObject({ status: 409 });
  expect(await eventPublicationStatus(admin, event.id)).toEqual({
    published: false,
    current: false,
  });

  const { token } = await reviewAnnualPublication(admin, event.id);
  const { id } = await publishAnnualResults(admin, event.id, token);
  const published = await reviewAnnualPublication(admin, event.id);
  expect(
    await publishAnnualResults(admin, event.id, published.token),
  ).toMatchObject({ id, alreadyPublished: true });
  expect(await eventPublicationStatus(admin, event.id)).toEqual({
    published: true,
    current: true,
  });
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "annual.published")),
  ).toHaveLength(1);

  const gallery = await publishedAnnualGallery();
  for (const [index, category] of (
    ["master-shot", "color", "blanco-y-negro"] as const
  ).entries()) {
    expect(gallery[category]).toHaveLength(before[category].length);
    expect(gallery[category].filter((p) => p.seasonYear !== 2026)).toEqual(
      before[category].filter((p) => p.seasonYear !== 2026),
    );
    const photo = gallery[category].find((p) => p.seasonYear === 2026)!;
    expect(photo.src).toBe(
      `/api/publicaciones/anual/${id}/fotos/${winners[index].id}`,
    );
    expect(photo).not.toHaveProperty("mediaId");
  }
  expect(gallery["master-shot"][0].author).toBe("Crédito corregido");
  await expect(annualPhotoFile(id, event.id)).rejects.toMatchObject({
    status: 404,
  });
}, 60_000);
