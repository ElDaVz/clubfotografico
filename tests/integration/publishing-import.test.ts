import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Claims } from "../../src/modules/authentication/service";
import { headFile, storageClient } from "../../src/modules/media/storage";
import {
  checkMonthPhotos,
  publishMonth,
} from "../../src/modules/publishing/import";
import { publicationMonth } from "../../src/modules/publishing/presentation";
import { parseMonthList } from "../../src/modules/publishing/import-list";
import {
  currentPublication,
  publicPhotoFile,
  publishResults,
  reviewPublication,
} from "../../src/modules/publishing/service";
import { postFinishedEvent } from "../../src/modules/standings/posting";
import { readTable } from "../../src/modules/standings/service";
import {
  closeDatabase,
  database,
  identityTransaction,
} from "../../src/shared/db";
import {
  audit,
  events,
  judgingEvents,
  mediaFiles,
  members,
  pointMovements,
  publications,
} from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import {
  checkedMonth,
  monthCsv,
  monthJson,
  monthPhoto,
  monthRows,
} from "../import-fixture";
import { publicationActors, publicationEvent } from "../publication-fixture";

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
const publish = async (rows = monthRows, claims = admin) => {
  const { month, photos } = await checkedMonth(rows);
  return publishMonth(claims, month, photos);
};

it("publishes a month with its credits and never creates events, members or points", async () => {
  const before = await database().select().from(members);
  await expect(publish(monthRows, member)).rejects.toMatchObject({
    status: 403,
  });
  expect(await database().select().from(mediaFiles)).toEqual([]);

  expect(await publish()).toEqual({ changed: true, added: 3, removed: 0 });
  const published = (await currentPublication())!;
  expect(published).toMatchObject({ seasonYear: 2026, jornada: 10 });
  expect(published.photos).toMatchObject([
    { title: "Amanecer", author: "Ana Prueba", place: 1, theme: "Luz" },
    {
      title: "Lluvia",
      alt: "Lluvia",
      author: "Autor por identificar",
      place: 1,
      category: "bw",
      width: 400,
      height: 600,
    },
    { title: "Sombra", author: "Beto Prueba", place: null },
  ]);
  expect(published.winnerId).toBe(published.photos[0].id);
  expect(published.coverIds).toHaveLength(3);
  const file = await publicPhotoFile(published.id, published.photos[1].id);
  expect(await headFile(file, true)).toBeGreaterThan(0);
  expect(await headFile(file, "light")).toBeGreaterThan(0);
  expect(published.photos[1].blur).toMatch(/^data:image\/webp;base64,/);
  // The club keeps the originals; only the public size is stored.
  await expect(headFile(published.photos[0].id, false)).rejects.toThrow();

  expect(await database().select().from(events)).toEqual([]);
  expect(await database().select().from(judgingEvents)).toEqual([]);
  expect(await database().select().from(pointMovements)).toEqual([]);
  expect(await database().select().from(members)).toEqual(before);
});

it("corrects the list by keeping unchanged photographs and retiring removed ones", async () => {
  await publish();
  const first = (await currentPublication())!;
  expect(await publish()).toEqual({ changed: false, added: 0, removed: 0 });

  expect(
    await publish([monthRows[0], "2.jpg,Lluvia,,Caro Prueba,A,1,"]),
  ).toEqual({ changed: true, added: 0, removed: 1 });
  const second = (await currentPublication())!;
  expect(second.id).not.toBe(first.id);
  expect(second.photos.map(({ id, author }) => [id, author])).toEqual([
    [first.photos[0].id, "Ana Prueba"],
    [first.photos[1].id, "Caro Prueba"],
  ]);
  const files = await database().select().from(mediaFiles);
  expect(files).toHaveLength(3);
  expect(files.find(({ id }) => id === first.photos[2].id)?.state).toBe(
    "deleting",
  );
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "results.imported")),
  ).toHaveLength(2);
});

async function storedFiles() {
  const { Contents = [] } = await storageClient().send(
    new ListObjectsV2Command({ Bucket: process.env.S3_BUCKET }),
  );
  return Contents.map(({ Key }) => Key).sort();
}

it("keeps the previous month and leaves no files when an upload fails", async () => {
  await publish();
  const before = await currentPublication();
  const files = await storedFiles();
  const { month, photos } = await checkedMonth([
    monthRows[0],
    "4.jpg,Nueva,,,A,,",
    "5.jpg,Otra,,,A,,",
  ]);
  // The first new photograph is stored before the second one fails.
  const upload = vi
    .spyOn(storageClient(), "send")
    .mockImplementationOnce(storageClient().send.bind(storageClient()))
    .mockRejectedValueOnce(new Error("Storage unavailable"));
  try {
    await expect(publishMonth(admin, month, photos)).rejects.toThrow(
      "Storage unavailable",
    );
  } finally {
    upload.mockRestore();
  }
  expect(await currentPublication()).toEqual(before);
  expect(await database().select().from(mediaFiles)).toHaveLength(3);
  expect(await storedFiles()).toEqual(files);
});

it("rejects repeated and invalid photographs by name", async () => {
  const month = parseMonthList(monthCsv(monthRows), monthJson);
  await expect(
    checkMonthPhotos(month, () => monthPhoto("1.jpg")),
  ).rejects.toThrow("2.jpg y 1.jpg son la misma fotografía.");
  await expect(
    checkMonthPhotos(month, async () => Buffer.from("not a photograph")),
  ).rejects.toThrow(/^1\.jpg: JPEG inválido/);
});

it("starts the league and its points with jornada 1 of 2027, replacing the imported month", async () => {
  await publish();
  const { event } = await publicationEvent(admin, 1);
  await database()
    .update(events)
    .set({ year: 2027, startsAt: new Date("2027-01-27T01:00:00Z") })
    .where(eq(events.id, event.id));
  await identityTransaction((tx) => postFinishedEvent(tx, event.id, admin.id));
  const review = await reviewPublication(admin, event.id);
  await publishResults(admin, event.id, review.token);

  const published = (await currentPublication())!;
  expect(published).toMatchObject({ seasonYear: 2027, jornada: 1 });
  expect(publicationMonth(published)).toBe("enero de 2027");
  const total = async (year: number) =>
    (await readTable(admin, { seasonYear: year })).rankings.reduce(
      (sum, row) => sum + row.total,
      0,
    );
  // Seven participations, five places and Foto del mes; nothing from October.
  expect(await total(2027)).toBe(7 + 20 + 15 + 10 + 5 + 3 + 5);
  expect(await total(2026)).toBe(0);

  await expect(publish()).rejects.toMatchObject({ status: 409 });
  expect(await currentPublication()).toEqual(published);
  expect(
    (await database().select().from(publications)).filter((row) => row.active),
  ).toHaveLength(1);
});

it("only publishes from the command when asked and with approved titles", async () => {
  const folder = await mkdtemp(join(tmpdir(), "club-import-"));
  const run = (...options: string[]) =>
    new Promise<{ code: number; output: string }>((resolve) => {
      execFile(
        process.execPath,
        ["--import", "tsx", "scripts/import-month.ts", folder, ...options],
        { env: process.env },
        (error, stdout, stderr) =>
          resolve({ code: error ? 1 : 0, output: stdout + stderr }),
      );
    });
  try {
    await mkdir(join(folder, "fotos"));
    await writeFile(join(folder, "mes.json"), monthJson);
    await writeFile(
      join(folder, "lista.csv"),
      monthCsv([monthRows[0], "2.jpg,Lluvia,sí,,A,1,"]),
    );
    await writeFile(join(folder, "fotos", "1.jpg"), await monthPhoto("1.jpg"));
    expect(await run()).toMatchObject({
      code: 1,
      output: expect.stringContaining("No se encontró fotos/2.jpg."),
    });
    await writeFile(join(folder, "fotos", "2.jpg"), await monthPhoto("2.jpg"));
    const review = await run();
    expect(review.code).toBe(0);
    expect(review.output).toContain("Títulos provisionales: 1");
    expect(review.output).toContain("Autores por identificar: 1");
    expect(review.output).toContain("No se publicó nada");
    expect(await run("--publish", "--admin", "publicador")).toMatchObject({
      code: 1,
      output: expect.stringContaining("--approved-titles"),
    });
    expect(await currentPublication()).toBeNull();
    expect(
      await run("--publish", "--admin", "publicador", "--approved-titles"),
    ).toMatchObject({
      code: 0,
      output: expect.stringContaining("Fotografías nuevas: 2"),
    });
    expect((await currentPublication())?.photos).toHaveLength(2);
  } finally {
    await rm(folder, { recursive: true });
  }
}, 120_000);
