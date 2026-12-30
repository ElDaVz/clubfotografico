import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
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
  leaguePhotos,
  leaguePostings,
  pointMovements,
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
        division: "A", // Awards five places; Master awards three.
        slot: 1,
        mediaId,
        title: `Obra ${jornada}-${index}`,
      })
      .returning();
    if (store) {
      await putFile(mediaId, preview, preview.length, true);
      await putFile(mediaId, judging, judging.length);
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

/** Eleven finalized jornadas; jornada 2 is the only black-and-white one. */
export async function annualSeason(admin: Claims) {
  const jornadas = [];
  for (let jornada = 1; jornada <= 11; jornada++)
    jornadas.push(await publicationEvent(admin, jornada));
  await database()
    .update(eventDivisions)
    .set({ category: "bw" })
    .where(eq(eventDivisions.eventId, jornadas[1].event.id));
  return jornadas;
}

/** A judged annual jornada whose winners come from jornadas 1 to 3. */
export async function finishedAnnualEvent(admin: Claims) {
  const jornadas = await annualSeason(admin);
  const [event] = await database()
    .insert(events)
    .values({
      year: 2026,
      month: 12,
      kind: "annual",
      official: false,
      title: "Gala anual 2026",
      startsAt: new Date("2026-12-15T18:00:00Z"),
      announcedAt: new Date("2026-12-01"),
      createdBy: admin.id,
    })
    .returning();
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId: event.id,
        division,
        theme: "",
      })),
    );
  const winners = [
    { id: jornadas[0].photos[0].id, division: "master_shot", place: 1 },
    { id: jornadas[2].photos[1].id, division: "annual_color", place: 1 },
    { id: jornadas[1].photos[1].id, division: "annual_bw", place: 1 },
  ];
  await database()
    .insert(judgingEvents)
    .values({
      eventId: event.id,
      state: "finished",
      completed: ["master_shot", "annual_color", "annual_bw"],
      placements: winners,
    });
  return { event, winners };
}

/** A finalized season with posted points: A1 leads A, A2 trails, A3 is inactive. */
export async function closableSeason(admin: Claims) {
  const { event } = await finishedAnnualEvent(admin);
  const [leader, trailer, inactive, newcomer] = await database()
    .insert(members)
    .values(
      (
        [
          ["Ana Primera", "A", true],
          ["Beto Segundo", "A", true],
          ["Caro Inactiva", "A", false],
          ["Dani Nuevo", "C", true],
        ] as const
      ).map(([name, division, active]) => ({
        name,
        nameKey: name.toLowerCase(),
        division,
        active,
      })),
    )
    .returning();
  const official = await database()
    .select({ id: events.id, month: events.month })
    .from(events)
    .where(eq(events.official, true));
  await database()
    .insert(leaguePostings)
    .values(
      official.map(({ id }) => ({
        eventId: id,
        sourceRevision: 1,
        ruleVersion: "league-1",
        actorId: admin.id,
      })),
    );
  const source = official.find((row) => row.month === 1)!;
  for (const [slot, person, points] of [
    [2, inactive, 50],
    [3, leader, 20],
    [4, trailer, 1],
  ] as const) {
    const [entry] = await database()
      .insert(entries)
      .values({
        eventId: source.id,
        memberId: person.id,
        division: "A",
        slot,
        title: `Puntos de ${person.name}`,
      })
      .returning();
    await database().insert(leaguePhotos).values({
      id: entry.id,
      eventId: source.id,
      memberId: person.id,
      division: "A",
      year: 2026,
      month: 1,
      category: "color",
      title: entry.title,
    });
    await database()
      .insert(pointMovements)
      .values([
        {
          photoId: entry.id,
          operationId: randomUUID(),
          kind: "participation",
          delta: 1,
          actorId: admin.id,
        },
        {
          photoId: entry.id,
          operationId: randomUUID(),
          kind: "adjustment",
          delta: points,
          reason: "Puntos de prueba",
          reviewedRevision: 1,
          actorId: admin.id,
        },
      ]);
  }
  return { event, leader, trailer, inactive, newcomer };
}
