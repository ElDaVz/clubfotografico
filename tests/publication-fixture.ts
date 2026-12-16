import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { database } from "../src/shared/db";
import {
  accounts,
  members,
  events,
  eventDivisions,
  entries,
  mediaFiles,
  judgingEvents,
  monthlyAwards,
} from "../src/shared/db/schema";
import { hashPassword } from "../src/modules/authentication/password";
import { putFile } from "../src/modules/media/storage";
import type { Claims } from "../src/modules/authentication/service";
export const publicationPassword = "contraseña sintética de publicación 2026";
export async function publicationActors() {
  const [person] = await database()
    .insert(members)
    .values({ name: "Socio privado", nameKey: "socio privado" })
    .returning();
  const rows = await database()
    .insert(accounts)
    .values([
      {
        username: "publicador",
        passwordHash: await hashPassword(publicationPassword),
        role: "admin" as const,
      },
      {
        username: "miembro",
        passwordHash: "unused",
        role: "member" as const,
        memberId: person.id,
      },
    ])
    .returning();
  return rows.map(
    (row) =>
      ({ id: row.id, version: 1, issuedAt: Date.now() }) satisfies Claims,
  );
}
export async function publicationEvent(
  admin: Claims,
  jornada = 1,
  store = true,
) {
  if (!process.env.S3_BUCKET?.endsWith("-test"))
    throw new Error("Isolated test bucket required");
  const [event] = await database()
    .insert(events)
    .values({
      year: 2026,
      month: jornada,
      title: `Salón ${jornada}`,
      startsAt: new Date("2026-02-15T18:00:00Z"),
      announcedAt: new Date("2026-01-01"),
      createdBy: admin.id,
    })
    .returning();
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId: event.id,
        division,
        theme: "Luz",
        category: "color" as const,
      })),
    );
  const preview = await sharp({
    create: { width: 120, height: 80, channels: 3, background: "#7a5240" },
  })
    .jpeg()
    .toBuffer();
  const judging = await sharp({
    create: { width: 160, height: 100, channels: 3, background: "#2f6b4f" },
  })
    .jpeg()
    .toBuffer();
  const photos = [];
  for (let index = 0; index < 7; index++) {
    const [person] = await database()
      .insert(members)
      .values({
        name: `Autor ${jornada}-${index}`,
        nameKey: `autor ${jornada}-${index}`,
      })
      .returning();
    const mediaId = randomUUID();
    await database()
      .insert(mediaFiles)
      .values({
        id: mediaId,
        state: "accepted",
        judgingReady: true,
        title: `Obra ${jornada}-${index}`,
        technical: {},
        width: 120,
        height: 80,
        receivedAt: new Date(2026, 0, 1, 0, index),
      });
    const [photo] = await database()
      .insert(entries)
      .values({
        eventId: event.id,
        memberId: person.id,
        division: "Master",
        slot: 1,
        mediaId,
        title: `Obra ${jornada}-${index}`,
      })
      .returning();
    if (store) {
      await putFile(mediaId, preview, preview.length, true);
      await putFile(mediaId, judging, judging.length, "judging");
    }
    photos.push(photo);
  }
  await database()
    .insert(judgingEvents)
    .values({
      eventId: event.id,
      state: "finished",
      completed: ["Master", "A", "B", "C"],
      snapshot: photos.map((p) => ({
        id: p.id,
        mediaId: p.mediaId!,
        division: p.division,
        label: "Private",
        code: "PRIVATE",
        title: p.title,
      })),
      placements: photos.slice(0, 5).map((p, i) => ({
        id: p.id,
        division: p.division,
        place: i + 1,
      })),
    });
  await database()
    .insert(monthlyAwards)
    .values({
      eventId: event.id,
      candidates: [photos[0].id],
      focusedId: photos[0].id,
      winnerId: photos[0].id,
      selectedBy: admin.id,
      selectedAt: new Date(),
    });
  return { event, photos };
}
