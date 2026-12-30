import {
  reserveBanner,
  uploadBanner,
  acceptBanner,
  rejectBanner,
} from "../../src/modules/competitions/banners";
import {
  announceEvent,
  eventDetails,
} from "../../src/modules/competitions/service";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import sharp from "sharp";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { closeDatabase, database } from "../../src/shared/db";
import {
  accounts,
  audit,
  entries,
  events,
  eventDivisions,
  mediaFiles,
  members,
} from "../../src/shared/db/schema";
import type { Claims } from "../../src/modules/authentication/service";
import {
  acceptSubmission,
  authorizePhoto,
  editSubmission,
  listSubmissions,
  rejectSubmission,
  reserveSubmission,
  uploadSubmission,
  withdrawSubmission,
} from "../../src/modules/competitions/submissions";
import {
  expireTransfers,
  keepJudgingCopies,
  releaseJudgingCopies,
  releaseOriginals,
} from "../../src/modules/media/service";
import { processMediaJob } from "../../src/modules/media/processing";
import {
  deleteFiles,
  getFile,
  objectKey,
  putFile,
  storageConfigured,
  storageClient,
} from "../../src/modules/media/storage";
import { prepareTestDatabase, resetTestDatabase } from "../database";

let admin: Claims, member: Claims, ownerId: string, eventId: string;
const fileIds = new Set<string>();
const callbacks = { accept: acceptSubmission, reject: rejectSubmission };
async function jpeg(color = "red") {
  return sharp({
    create: { width: 80, height: 50, channels: 3, background: color },
  })
    .jpeg()
    .toBuffer();
}
async function reserve(slot = 1, revision = 0, claims = member) {
  const result = await reserveSubmission(claims, {
    eventId,
    memberId: ownerId,
    slot,
    revision,
    title: `Foto ${slot}`,
    technical: { iso: "100" },
  });
  fileIds.add(result.fileId);
  return result;
}
async function send(fileId: string, bytes: Buffer) {
  await uploadSubmission(
    member,
    fileId,
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(bytes));
        controller.close();
      },
    }),
    bytes.length,
  );
}
async function work() {
  expect(await processMediaJob(callbacks)).toBe(true);
}
async function ready(slot = 1, color = "red") {
  const result = await reserve(slot);
  const bytes = await jpeg(color);
  await send(result.fileId, bytes);
  await work();
  return { ...result, bytes };
}
beforeAll(async () => {
  await prepareTestDatabase();
  if (!storageConfigured() || !process.env.S3_BUCKET?.endsWith("-test"))
    throw new Error(
      "Submission tests require isolated S3_BUCKET ending in -test",
    );
});
beforeEach(async () => {
  for (const id of fileIds) await deleteFiles(id);
  fileIds.clear();
  await resetTestDatabase();
  const [owner] = await database()
    .insert(members)
    .values({ name: "Fotógrafa de prueba", nameKey: "fotografa de prueba" })
    .returning();
  ownerId = owner.id;
  const rows = await database()
    .insert(accounts)
    .values([
      {
        username: "media.admin",
        passwordHash: "unused-test-hash",
        role: "admin",
      },
      {
        username: "media.member",
        passwordHash: "unused-test-hash",
        role: "member",
        memberId: ownerId,
      },
    ])
    .returning();
  admin = { id: rows[0].id, version: 1, issuedAt: Date.now() };
  member = { id: rows[1].id, version: 1, issuedAt: Date.now() };
  const [event] = await database()
    .insert(events)
    .values({
      year: 2090,
      month: 1,
      createdBy: admin.id,
      startsAt: new Date(Date.now() + 86_400_000),
      announcedAt: new Date(Date.now() - 60_000),
    })
    .returning();
  eventId = event.id;
});
afterAll(async () => {
  for (const id of fileIds) await deleteFiles(id);
  await closeDatabase();
});

describe("EVT-19–22 private submissions against PostgreSQL and S3", () => {
  it("reserves only four slots under concurrency and rejects forged owners/slots", async () => {
    const results = await Promise.allSettled([
      reserve(1),
      reserve(1),
      reserve(2),
      reserve(3),
      reserve(4),
      reserve(5),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(4);
    expect(await listSubmissions(member, eventId)).toHaveLength(4);
    const [outsider] = await database()
      .insert(members)
      .values({ name: "Otra persona", nameKey: "otra persona" })
      .returning();
    await expect(
      reserveSubmission(member, {
        eventId,
        memberId: outsider.id,
        slot: 1,
        revision: 0,
        title: "Ajena",
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      listSubmissions(member, eventId, outsider.id),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("keeps original bytes private, generates a full preview and rejects duplicate active photos", async () => {
    const first = await ready();
    expect(await getFile(first.fileId)).toEqual(first.bytes);
    const anonymous = await fetch(
      `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET}/${objectKey(first.fileId)}`,
    );
    expect([401, 403, 404]).toContain(anonymous.status);
    expect(await authorizePhoto(member, first.fileId)).toMatchObject({
      memberId: ownerId,
      division: "C",
    });
    expect(
      await sharp(await getFile(first.fileId, true)).metadata(),
    ).toMatchObject({ width: 80, height: 50 });
    const duplicate = await reserve(2);
    await send(duplicate.fileId, first.bytes);
    await work();
    expect(
      (await listSubmissions(member, eventId)).find((row) => row.slot === 2),
    ).toMatchObject({
      mediaId: null,
      pendingId: null,
      error: expect.stringContaining("ya está inscrita"),
    });
    const fake = { ...member, id: randomUUID() };
    await expect(authorizePhoto(fake, first.fileId)).rejects.toMatchObject({
      status: 403,
    });
  });
  it("failed replacements retain accepted photos, successful replacements retire old files, and stale edits fail", async () => {
    const first = await ready();
    let [entry] = await listSubmissions(member, eventId);
    const bad = await reserve(1, entry.revision);
    await send(bad.fileId, Buffer.from("renamed png, not jpeg"));
    await work();
    [entry] = await listSubmissions(member, eventId);
    expect(entry.mediaId).toBe(first.fileId);
    expect(entry.error).toContain("JPEG inválido");
    const replacement = await reserve(1, entry.revision);
    await send(replacement.fileId, await jpeg("blue"));
    await work();
    [entry] = await listSubmissions(member, eventId);
    expect(entry.mediaId).toBe(replacement.fileId);
    await expect(authorizePhoto(member, first.fileId)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      editSubmission(member, {
        id: entry.id,
        revision: entry.revision - 1,
        title: "stale",
      }),
    ).rejects.toMatchObject({ status: 409 });
    await editSubmission(member, {
      id: entry.id,
      revision: entry.revision,
      title: "Nuevo título",
      technical: { camera: "Cámara manual" },
    });
    expect((await listSubmissions(member, eventId))[0]).toMatchObject({
      title: "Nuevo título",
      technical: { camera: "Cámara manual" },
    });
  });
  it("enforces closure yet processes timely files after cutoff and audits administrator attribution", async () => {
    const pending = await reserve(1, 0, admin);
    await send(pending.fileId, await jpeg());
    await database()
      .update(events)
      .set({ startsAt: new Date(Date.now() - 1) })
      .where(eq(events.id, eventId));
    await work();
    let [entry] = await listSubmissions(member, eventId);
    expect(entry.mediaId).toBe(pending.fileId);
    await expect(reserve(2)).rejects.toMatchObject({ status: 409 });
    await expect(
      withdrawSubmission(admin, { id: entry.id, revision: entry.revision }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      editSubmission(member, {
        id: entry.id,
        revision: entry.revision,
        title: "Late",
      }),
    ).rejects.toMatchObject({ status: 409 });
    const [record] = await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "submission.reserved"));
    expect(record).toMatchObject({ actorId: admin.id, metadata: { ownerId } });
    [entry] = await listSubmissions(admin, eventId);
    expect(entry.mediaId).toBe(pending.fileId);
  });
  it("rejects a transfer that finishes after cutoff even when authorization predates it", async () => {
    const pending = await reserve();
    const bytes = await jpeg();
    // No prefetch: storage starts pulling only after the server claims the transfer.
    const body = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          await database()
            .update(events)
            .set({ startsAt: new Date(Date.now() - 1) })
            .where(eq(events.id, eventId));
          controller.enqueue(new Uint8Array(bytes));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    await expect(
      uploadSubmission(member, pending.fileId, body, bytes.length),
    ).rejects.toMatchObject({ status: 409 });
    expect((await listSubmissions(member, eventId))[0].mediaId).toBeNull();
  });
  it("excludes completion exactly at the cutoff and releases abandoned reservations", async () => {
    const pending = await reserve();
    await send(pending.fileId, await jpeg());
    const [file] = await database()
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.id, pending.fileId));
    await database()
      .update(events)
      .set({ startsAt: file.receivedAt! })
      .where(eq(events.id, eventId));
    await work();
    const [entry] = await listSubmissions(member, eventId);
    expect(entry).toMatchObject({
      mediaId: null,
      pendingId: null,
      error: expect.stringContaining("después del cierre"),
    });
    await database()
      .update(events)
      .set({ startsAt: new Date(Date.now() + 86_400_000) })
      .where(eq(events.id, eventId));
    const abandoned = await reserve(2);
    await database()
      .update(mediaFiles)
      .set({ availableAt: new Date(Date.now() - 36 * 60_000) })
      .where(eq(mediaFiles.id, abandoned.fileId));
    const expired = await expireTransfers();
    expect(expired.map((row) => row.id)).toEqual([abandoned.fileId]);
    for (const expiredFile of expired)
      await rejectSubmission(expiredFile.id, "La transferencia expiró.");
    expect(
      (await listSubmissions(member, eventId)).find((row) => row.slot === 2),
    ).toMatchObject({
      pendingId: null,
      mediaId: null,
      error: "La transferencia expiró.",
    });
  });
  it("withdrawal revokes access and cleanup retries after a storage failure", async () => {
    const first = await ready();
    const [entry] = await listSubmissions(member, eventId);
    await withdrawSubmission(member, {
      id: entry.id,
      revision: entry.revision,
    });
    await expect(authorizePhoto(member, first.fileId)).rejects.toMatchObject({
      status: 404,
    });
    await database()
      .update(mediaFiles)
      .set({ availableAt: new Date(0) })
      .where(eq(mediaFiles.id, first.fileId));
    const endpoint = process.env.S3_ENDPOINT;
    process.env.S3_ENDPOINT = "http://127.0.0.1:1";
    try {
      await work();
    } finally {
      process.env.S3_ENDPOINT = endpoint;
    }
    const [failed] = await database()
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.id, first.fileId));
    expect(failed).toMatchObject({ state: "deleting", attempts: 1 });
    // A temporary configuration outage is retryable as well, never a validation failure.
    await database()
      .update(mediaFiles)
      .set({ availableAt: new Date(0) })
      .where(eq(mediaFiles.id, first.fileId));
    delete process.env.S3_ENDPOINT;
    try {
      await work();
    } finally {
      process.env.S3_ENDPOINT = endpoint;
    }
    const [unconfigured] = await database()
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.id, first.fileId));
    expect(unconfigured).toMatchObject({ state: "deleting", attempts: 2 });
    await database()
      .update(mediaFiles)
      .set({ availableAt: new Date(0) })
      .where(eq(mediaFiles.id, first.fileId));
    await work();
    await expect(getFile(first.fileId)).rejects.toBeTruthy();
    await expect(getFile(first.fileId, true)).rejects.toBeTruthy();
    await expect(getFile(first.fileId, "judging")).rejects.toBeTruthy();
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "submission.withdrawn")),
    ).toHaveLength(1);
  });
  it("rejects dishonest transfer lengths and never resurrects a withdrawn pending image", async () => {
    const pending = await reserve();
    const bytes = await jpeg();
    await expect(
      uploadSubmission(
        member,
        pending.fileId,
        new ReadableStream({
          start(c) {
            c.enqueue(bytes);
            c.close();
          },
        }),
        bytes.length + 10,
      ),
    ).rejects.toThrow();
    let [entry] = await listSubmissions(member, eventId);
    expect(entry.pendingId).toBeNull();
    const next = await reserve(1, entry.revision);
    await send(next.fileId, bytes);
    [entry] = await listSubmissions(member, eventId);
    await withdrawSubmission(member, {
      id: entry.id,
      revision: entry.revision,
    });
    await acceptSubmission(next.fileId, { width: 80, height: 50 });
    expect((await listSubmissions(member, eventId))[0].mediaId).toBeNull();
  });
  it("retains event division snapshot and blocks drafts and inactive members", async () => {
    await reserve();
    await database()
      .update(members)
      .set({ division: "B" })
      .where(eq(members.id, ownerId));
    await reserve(2);
    expect(
      (await listSubmissions(member, eventId)).every(
        (row) => row.division === "C",
      ),
    ).toBe(true);
    await database()
      .update(members)
      .set({ active: false })
      .where(eq(members.id, ownerId));
    await expect(reserve(3, 0, admin)).rejects.toMatchObject({ status: 403 });
    await database()
      .update(members)
      .set({ active: true })
      .where(eq(members.id, ownerId));
    await database()
      .update(events)
      .set({ announcedAt: null })
      .where(eq(events.id, eventId));
    await expect(reserve(3)).rejects.toMatchObject({ status: 404 });
  });
  it("recovers an interrupted processing job without duplicate acceptance", async () => {
    const pending = await reserve();
    await send(pending.fileId, await jpeg());
    await database()
      .update(mediaFiles)
      .set({ state: "processing" })
      .where(eq(mediaFiles.id, pending.fileId));
    const workers = await Promise.all([
      processMediaJob(callbacks),
      processMediaJob(callbacks),
    ]);
    expect(workers.sort()).toEqual([false, true]);
    expect(await processMediaJob(callbacks)).toBe(false);
    expect(
      await database()
        .select()
        .from(audit)
        .where(eq(audit.action, "submission.accepted")),
    ).toHaveLength(1);
    expect(await database().select().from(entries)).toHaveLength(1);
  });
});

it("MED-12 backfills judging derivatives for existing accepted photos without changing their original or entry", async () => {
  const first = await ready();
  await storageClient().send(
    new DeleteObjectCommand({
      Bucket: process.env.S3_BUCKET,
      Key: objectKey(first.fileId, "judging"),
    }),
  );
  await database()
    .update(mediaFiles)
    .set({ judgingReady: false })
    .where(eq(mediaFiles.id, first.fileId));
  await expect(getFile(first.fileId, "judging")).rejects.toBeTruthy();
  await work();
  expect(await getFile(first.fileId)).toEqual(first.bytes);
  expect(
    await sharp(await getFile(first.fileId, "judging")).metadata(),
  ).toMatchObject({ width: 80, height: 50, space: "srgb" });
  const [file] = await database()
    .select()
    .from(mediaFiles)
    .where(eq(mediaFiles.id, first.fileId));
  expect(file).toMatchObject({ state: "accepted", judgingReady: true });
  expect((await listSubmissions(member, eventId))[0]).toMatchObject({
    status: "ready",
  });
});

it("MED-15 removes only the expired judging copy and recreates it when needed again", async () => {
  const photo = await ready();
  const record = async () =>
    (
      await database()
        .select()
        .from(mediaFiles)
        .where(eq(mediaFiles.id, photo.fileId))
    )[0];
  const expire = () =>
    database()
      .update(mediaFiles)
      .set({ judgingExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(mediaFiles.id, photo.fileId));
  await database().transaction((tx) =>
    releaseJudgingCopies(tx, [photo.fileId]),
  );
  const remaining =
    (await record()).judgingExpiresAt!.getTime() - Date.now() - 86_400_000;
  expect(Math.abs(remaining)).toBeLessThan(60_000);
  expect(await processMediaJob(callbacks)).toBe(false);
  expect(await getFile(photo.fileId, "judging")).not.toHaveLength(0);

  await expire();
  const send = vi
    .spyOn(storageClient(), "send")
    .mockRejectedValueOnce(new Error("storage unavailable") as never);
  await work();
  send.mockRestore();
  expect(await record()).toMatchObject({ judgingReady: true, attempts: 1 });
  await database()
    .update(mediaFiles)
    .set({ availableAt: new Date(0) })
    .where(eq(mediaFiles.id, photo.fileId));

  await work();
  expect(await record()).toMatchObject({
    state: "accepted",
    judgingReady: false,
  });
  await expect(getFile(photo.fileId, "judging")).rejects.toMatchObject({
    status: 404,
  });
  expect(await getFile(photo.fileId)).toEqual(photo.bytes);
  expect(await getFile(photo.fileId, true)).not.toHaveLength(0);
  expect(await processMediaJob(callbacks)).toBe(false);

  await database().transaction((tx) => keepJudgingCopies(tx, [photo.fileId]));
  await work();
  expect(await record()).toMatchObject({
    judgingReady: true,
    judgingExpiresAt: null,
  });
  expect(await getFile(photo.fileId, "judging")).not.toHaveLength(0);
});

it("MED-16 removes an original only after its date and never without a preview", async () => {
  const photo = await ready();
  const update = (values: Partial<typeof mediaFiles.$inferInsert>) =>
    database()
      .update(mediaFiles)
      .set(values)
      .where(eq(mediaFiles.id, photo.fileId));
  const entry = async () => (await listSubmissions(member, eventId))[0];
  await database().transaction((tx) => releaseOriginals(tx, [photo.fileId]));
  const { expiresAt } = (await entry()).original!;
  expect(
    Math.abs(expiresAt!.getTime() - Date.now() - 90 * 86_400_000),
  ).toBeLessThan(60_000);
  expect(await processMediaJob(callbacks)).toBe(false);
  await database().transaction((tx) => releaseOriginals(tx, [photo.fileId]));
  expect((await entry()).original!.expiresAt).toEqual(expiresAt);

  await update({ originalExpiresAt: new Date(Date.now() - 1000) });
  const preview = await getFile(photo.fileId, true);
  await deleteFiles(photo.fileId, [true]);
  await work();
  expect((await entry()).original!.removed).toBe(false);
  expect(await getFile(photo.fileId)).toEqual(photo.bytes);

  await putFile(photo.fileId, preview, preview.length, true);
  await update({ availableAt: new Date(0) });
  await work();
  expect(await entry()).toMatchObject({
    status: "ready",
    original: { removed: true },
  });
  await expect(getFile(photo.fileId)).rejects.toMatchObject({ status: 404 });
  expect(await getFile(photo.fileId, true)).toEqual(preview);
  expect(await processMediaJob(callbacks)).toBe(false);
});

it("MED-14 keeps banners separate, preserves the accepted banner during failed replacement and blocks early announcement", async () => {
  await database()
    .update(events)
    .set({ announcedAt: null, startsAt: new Date(Date.now() + 86_400_000) })
    .where(eq(events.id, eventId));
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId,
        division,
        theme: "Tema del banner",
        category: "color" as const,
      })),
    );
  let event = await eventDetails(admin, eventId, true);
  await expect(
    reserveBanner(member, { id: eventId, revision: event.revision }),
  ).rejects.toMatchObject({ status: 403 });
  const reserved = await reserveBanner(admin, {
    id: eventId,
    revision: event.revision,
  });
  fileIds.add(reserved.fileId);
  event = await eventDetails(admin, eventId, true);
  await expect(
    announceEvent(admin, { id: eventId, revision: event.revision }),
  ).rejects.toMatchObject({ status: 409 });
  const bytes = await jpeg();
  const stream = (bytes: Buffer) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(bytes));
        controller.close();
      },
    });
  await uploadBanner(
    admin,
    eventId,
    reserved.fileId,
    stream(bytes),
    bytes.length,
  );
  await processMediaJob({ accept: acceptBanner, reject: rejectBanner });
  event = await eventDetails(admin, eventId, true);
  expect(event.bannerId).toBe(reserved.fileId);
  expect(event.pendingBannerId).toBeNull();
  expect(await database().select().from(entries)).toHaveLength(0);
  await expect(getFile(reserved.fileId, "judging")).rejects.toMatchObject({
    status: 404,
  });
  expect(
    await processMediaJob({ accept: acceptBanner, reject: rejectBanner }),
  ).toBe(false);
  const replacement = await reserveBanner(admin, {
    id: eventId,
    revision: event.revision,
  });
  fileIds.add(replacement.fileId);
  await uploadBanner(
    admin,
    eventId,
    replacement.fileId,
    stream(Buffer.from("invalid jpeg")),
    12,
  );
  await processMediaJob({ accept: acceptBanner, reject: rejectBanner });
  event = await eventDetails(admin, eventId, true);
  expect(event.bannerId).toBe(reserved.fileId);
  expect(event.pendingBannerId).toBeNull();
  expect(event.bannerError).toMatch(/JPEG/);
  expect(await getFile(reserved.fileId, true)).not.toHaveLength(0);
});
