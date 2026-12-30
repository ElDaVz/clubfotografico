import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, afterAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { publishedPhotoResponse } from "../../src/modules/publishing/photo-response";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { publicationActors, publicationEvent } from "../publication-fixture";
import { database, closeDatabase } from "../../src/shared/db";
import {
  accounts,
  members,
  judgingEvents,
  monthlyAwards,
  publications,
  audit,
} from "../../src/shared/db/schema";
import {
  eventPublicationStatus,
  reviewPublication,
  publishResults,
  currentPublication,
  publicPhotoFile,
} from "../../src/modules/publishing/service";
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
it("requires current admin credentials and finalized league results", async () => {
  const { event } = await publicationEvent(admin);
  await expect(reviewPublication(member, event.id)).rejects.toMatchObject({
    status: 403,
  });
  await expect(
    publishResults(member, event.id, "forged"),
  ).rejects.toMatchObject({ status: 403 });
  await database()
    .update(judgingEvents)
    .set({ state: "active" })
    .where(eq(judgingEvents.eventId, event.id));
  await expect(reviewPublication(admin, event.id)).rejects.toMatchObject({
    status: 409,
  });
  await database()
    .update(accounts)
    .set({ enabled: false })
    .where(eq(accounts.id, admin.id));
  await expect(reviewPublication(admin, event.id)).rejects.toMatchObject({
    status: 403,
  });
  expect(await currentPublication()).toBeNull();
});
it("publishes an immutable safe collection with resolved places and is idempotent", async () => {
  const { event, photos } = await publicationEvent(admin);
  const review = await reviewPublication(admin, event.id);
  await Promise.all([
    publishResults(admin, event.id, review.token),
    publishResults(admin, event.id, review.token),
  ]);
  expect(await database().select().from(publications)).toHaveLength(1);
  expect(
    await database()
      .select()
      .from(audit)
      .where(eq(audit.action, "results.published")),
  ).toHaveLength(1);
  const published = (await currentPublication())!;
  expect(published.photos).toHaveLength(7);
  expect(published.photos.filter((p) => p.place === 5)).toHaveLength(1);
  expect(new Set(published.coverIds).size).toBe(7);
  for (const photo of published.photos) {
    expect(photo).not.toHaveProperty("mediaId");
    expect(photo).not.toHaveProperty("memberId");
    expect(photo).not.toHaveProperty("code");
  }
  await database()
    .update(members)
    .set({ name: "Nombre cambiado" })
    .where(eq(members.id, photos[0].memberId));
  expect((await currentPublication())!.photos[0].author).toBe("Autor 1-0");
  const file = await publicPhotoFile(published.id, photos[0].id);
  expect(file).toBe(photos[0].mediaId);
  // Older photographs have no light copy and still show their preview.
  const url = `http://localhost${published.photos[0].light}`;
  const whole = await publishedPhotoResponse(new Request(url), file);
  expect(whole.headers.get("cache-control")).toBe("private, no-cache");
  expect((await whole.arrayBuffer()).byteLength).toBeGreaterThan(0);
  const repeated = await publishedPhotoResponse(
    new Request(url, {
      headers: { "if-none-match": whole.headers.get("etag")! },
    }),
    file,
  );
  expect(repeated.status).toBe(304);
});
it("rejects stale reviews and storage failures while preserving the previous publication", async () => {
  const first = await publicationEvent(admin);
  await publishResults(
    admin,
    first.event.id,
    (await reviewPublication(admin, first.event.id)).token,
  );
  const initial = (await currentPublication())!;
  const next = await publicationEvent(admin, 2, false);
  const review = await reviewPublication(admin, next.event.id);
  await database()
    .update(members)
    .set({ name: "Crédito corregido" })
    .where(eq(members.id, next.photos[0].memberId));
  await expect(
    publishResults(admin, next.event.id, review.token),
  ).rejects.toMatchObject({ status: 409 });
  await expect(
    publishResults(
      admin,
      next.event.id,
      (await reviewPublication(admin, next.event.id)).token,
    ),
  ).rejects.toMatchObject({ status: 404 });
  expect((await currentPublication())!.id).toBe(initial.id);
});
it("atomically replaces the collection and denies old and private image identifiers", async () => {
  const first = await publicationEvent(admin);
  await publishResults(
    admin,
    first.event.id,
    (await reviewPublication(admin, first.event.id)).token,
  );
  const initial = (await currentPublication())!;
  const next = await publicationEvent(admin, 2);
  await publishResults(
    admin,
    next.event.id,
    (await reviewPublication(admin, next.event.id)).token,
  );
  const current = (await currentPublication())!;
  expect(current.title).toBe("Salón 2");
  await expect(
    publicPhotoFile(initial.id, first.photos[0].id),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    publicPhotoFile(current.id, first.photos[0].id),
  ).rejects.toMatchObject({ status: 404 });
  await expect(
    publicPhotoFile(current.id, next.photos[0].mediaId!),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    (await database().select().from(publications)).filter((p) => p.active),
  ).toHaveLength(1);
});
it("allows finalized legacy history without inventing a monthly winner", async () => {
  const { event } = await publicationEvent(admin);
  await database()
    .delete(monthlyAwards)
    .where(eq(monthlyAwards.eventId, event.id));
  const review = await reviewPublication(admin, event.id);
  expect(review.snapshot.winnerId).toBeNull();
  await publishResults(admin, event.id, review.token);
  expect((await currentPublication())!.winnerId).toBeNull();
});

it("keeps publication history separate from the active home collection and protects the admin read", async () => {
  const { event } = await publicationEvent(admin, 1, false);
  await expect(eventPublicationStatus(member, event.id)).rejects.toMatchObject({
    status: 403,
  });
  expect(await eventPublicationStatus(admin, event.id)).toEqual({
    published: false,
    current: false,
  });
  const review = await reviewPublication(admin, event.id);
  await database().insert(publications).values({
    id: randomUUID(),
    eventId: event.id,
    snapshot: review.snapshot,
    publishedBy: admin.id,
  });
  expect(await eventPublicationStatus(admin, event.id)).toEqual({
    published: true,
    current: true,
  });
  await database()
    .update(publications)
    .set({ active: false })
    .where(eq(publications.eventId, event.id));
  expect(await eventPublicationStatus(admin, event.id)).toEqual({
    published: true,
    current: false,
  });
  await database()
    .update(accounts)
    .set({ enabled: false })
    .where(eq(accounts.id, admin.id));
  await expect(eventPublicationStatus(admin, event.id)).rejects.toMatchObject({
    status: 403,
  });
});
