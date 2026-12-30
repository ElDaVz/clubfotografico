import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { publicationActors, publicationEvent } from "../publication-fixture";
import { closeDatabase, database } from "../../src/shared/db";
import { entries, judgingEvents, members } from "../../src/shared/db/schema";
import type { Claims } from "../../src/modules/authentication/service";
import { galleryArchive } from "../../src/modules/publishing/archive";
import {
  publishResults,
  reviewPublication,
} from "../../src/modules/publishing/service";
import { deleteFiles } from "../../src/modules/media/storage";
import { zipStream } from "../../src/shared/zip";
import { collect, readZip } from "../zip";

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

it("requires an active administrator and finalized league results", async () => {
  const { event } = await publicationEvent(admin);
  await expect(galleryArchive(member, event.id)).rejects.toMatchObject({
    status: 403,
  });
  await database()
    .update(judgingEvents)
    .set({ state: "active" })
    .where(eq(judgingEvents.eventId, event.id));
  await expect(galleryArchive(admin, event.id)).rejects.toMatchObject({
    status: 409,
  });
});

it("streams every accepted photo once with podium originals and gallery previews", async () => {
  const { event, photos } = await publicationEvent(admin);
  // Expired judging copies must not affect the download.
  for (const photo of photos) await deleteFiles(photo.mediaId!, ["judging"]);
  const archive = await galleryArchive(admin, event.id);
  expect(archive).toMatchObject({
    filename: "galeria-2026-jornada-1.zip",
    photographs: 7,
    podium: 5,
  });
  const entries = readZip(await collect(zipStream(archive.plan)));
  expect([...entries.keys()]).toEqual([
    "LEEME.txt",
    "A/1-primer-lugar.jpg",
    "A/2-segundo-lugar.jpg",
    "A/3-tercer-lugar.jpg",
    "A/4-cuarto-lugar.jpg",
    "A/5-quinto-lugar.jpg",
    "A/obra-1-5-autor-1-5.jpg",
    "A/obra-1-6-autor-1-6.jpg",
  ]);
  const manifest = entries.get("LEEME.txt")!.bytes.toString("utf8");
  expect(manifest).toContain("Salón 1 · Liga 2026 · Jornada 1");
  expect(manifest).toContain("Fotografías: 7 · Podio: 5 · Galería: 2");
  expect(manifest).toContain("1.º A/1-primer-lugar.jpg");
  expect(manifest).toContain("A/obra-1-5-autor-1-5.jpg");
  expect(
    await sharp(entries.get("A/1-primer-lugar.jpg")!.bytes).metadata(),
  ).toMatchObject({ width: 160, height: 100 });
  expect(
    await sharp(entries.get("A/obra-1-5-autor-1-5.jpg")!.bytes).metadata(),
  ).toMatchObject({ width: 120, height: 80 });
});

it("prefers the immutable publication snapshot for any finished jornada", async () => {
  const first = await publicationEvent(admin);
  await publishResults(
    admin,
    first.event.id,
    (await reviewPublication(admin, first.event.id)).token,
  );
  await database()
    .update(entries)
    .set({ title: "Título corregido" })
    .where(eq(entries.id, first.photos[5].id));
  await database()
    .update(members)
    .set({ name: "Autor corregido" })
    .where(eq(members.id, first.photos[5].memberId));
  const published = await galleryArchive(admin, first.event.id);
  const publishedNames = published.plan.entries.map((entry) =>
    entry.name.toString(),
  );
  expect(publishedNames).toContain("A/obra-1-5-autor-1-5.jpg");
  expect(publishedNames).not.toContain(
    "A/titulo-corregido-autor-corregido.jpg",
  );

  const second = await publicationEvent(admin, 2);
  await publishResults(
    admin,
    second.event.id,
    (await reviewPublication(admin, second.event.id)).token,
  );
  const previous = await galleryArchive(admin, first.event.id);
  expect(previous.filename).toBe("galeria-2026-jornada-1.zip");
  expect(previous.plan.entries.map((entry) => entry.name.toString())).toContain(
    "A/obra-1-5-autor-1-5.jpg",
  );
});

it("uses current review data before a jornada has been published", async () => {
  const { event, photos } = await publicationEvent(admin);
  await database()
    .update(entries)
    .set({ title: "Título revisado" })
    .where(eq(entries.id, photos[5].id));
  const archive = await galleryArchive(admin, event.id);
  expect(archive.plan.entries.map((entry) => entry.name.toString())).toContain(
    "A/titulo-revisado-autor-1-5.jpg",
  );
});

it("fails before sending the archive when a derivative is missing", async () => {
  const { event } = await publicationEvent(admin, 2, false);
  await expect(galleryArchive(admin, event.id)).rejects.toMatchObject({
    status: 404,
  });
});
