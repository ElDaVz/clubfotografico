import { createHash, randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Connection,
} from "../../shared/db";
import { assertAdmin, type Claims } from "../authentication/service";
import { AppError, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { events, eventDivisions } from "../competitions/schema";
import { entries } from "../competitions/entries-schema";
import { members } from "../membership/schema";
import { mediaFiles } from "../media/schema";
import { judgingResult } from "../judging/results";
import { monthlyAwards } from "../awards/schema";
import { originalRetention, releaseOriginals } from "../media/service";
import { blurredHint } from "../media/processing";
import { getFile, headFile } from "../media/storage";
import { isAnnualFinalist } from "../awards/annual";
import { annualPublications, publications } from "./schema";
import type { PublicationSnapshot, PublishedPhoto } from "./types";

type CoverCandidate = Pick<PublishedPhoto, "id" | "division" | "memberId">;
/** Varies authors, then divisions; unknown authors never count as repeated. */
export function selectCover(photos: CoverCandidate[]) {
  const remaining = [...photos];
  const selected: CoverCandidate[] = [];
  while (remaining.length && selected.length < 7) {
    const score = (p: CoverCandidate) =>
      Number(
        p.memberId === null || !selected.some((x) => x.memberId === p.memberId),
      ) *
        2 +
      Number(!selected.some((x) => x.division === p.division));
    let best = 0;
    for (let i = 1; i < remaining.length; i++)
      if (score(remaining[i]) > score(remaining[best])) best = i;
    selected.push(remaining.splice(best, 1)[0]);
  }
  return selected.map((p) => p.id);
}
export async function activePublication(connection: Connection) {
  const [row] = await connection
    .select()
    .from(publications)
    .where(eq(publications.active, true));
  return row ?? null;
}
async function source(
  connection: Connection,
  eventId: string,
): Promise<PublicationSnapshot> {
  const [event] = await connection
    .select()
    .from(events)
    .where(eq(events.id, eventId));
  const result = await judgingResult(connection, eventId);
  if (!event || !event.official || result?.state !== "finished")
    throw new AppError(
      "Finaliza una jornada de liga antes de publicar sus resultados.",
      409,
    );
  const rows = await connection
    .select({
      entry: entries,
      media: mediaFiles,
      author: members.name,
      theme: eventDivisions.theme,
      category: eventDivisions.category,
    })
    .from(entries)
    .innerJoin(mediaFiles, eq(entries.mediaId, mediaFiles.id))
    .innerJoin(members, eq(entries.memberId, members.id))
    .innerJoin(
      eventDivisions,
      and(
        eq(eventDivisions.eventId, entries.eventId),
        eq(eventDivisions.division, entries.division),
      ),
    )
    .where(eq(entries.eventId, eventId))
    .orderBy(asc(mediaFiles.receivedAt), asc(entries.id));
  const photos: PublishedPhoto[] = rows.map(
    ({ entry, media, author, theme, category }) => {
      if (
        media.state !== "accepted" ||
        !media.width ||
        !media.height ||
        !category
      )
        throw new AppError(
          "Hay fotografías que todavía no están listas para publicar.",
          409,
        );
      return {
        id: entry.id,
        mediaId: media.id,
        memberId: entry.memberId,
        title: entry.title,
        alt: `${entry.title} — ${author}`,
        width: media.width,
        height: media.height,
        author,
        division: entry.division,
        category,
        theme,
        place: result.placements.find((p) => p.id === entry.id)?.place ?? null,
        settings: {
          aperture: entry.technical.aperture ?? "",
          shutter: entry.technical.shutter ?? "",
          iso: Number(entry.technical.iso) || 0,
        },
      };
    },
  );
  if (
    !photos.length ||
    result.snapshot.length !== photos.length ||
    result.snapshot.some(
      (p) => !photos.some((x) => x.id === p.id && x.mediaId === p.mediaId),
    )
  )
    throw new AppError(
      "Las fotografías no coinciden con el evento finalizado.",
      409,
    );
  const [award] = await connection
    .select()
    .from(monthlyAwards)
    .where(eq(monthlyAwards.eventId, eventId));
  if (
    award &&
    (!award.winnerId || !photos.some((p) => p.id === award.winnerId))
  )
    throw new AppError("La Foto del mes no está resuelta.", 409);
  return {
    title: event.title ?? "Concurso del club",
    seasonYear: event.year,
    jornada: event.month,
    date: event.startsAt.toISOString(),
    winnerId: award?.winnerId ?? null,
    photos,
    coverIds: selectCover(photos),
  };
}
function token(snapshot: PublicationSnapshot, currentId: string | null) {
  return createHash("sha256")
    .update(JSON.stringify({ snapshot, currentId }))
    .digest("hex");
}
export async function reviewPublication(claims: Claims, rawId: string) {
  const eventId = uuid(rawId);
  return identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    const current = await activePublication(tx);
    const snapshot =
      current?.eventId === eventId
        ? current.snapshot
        : await source(tx, eventId);
    return {
      snapshot,
      token: token(snapshot, current?.id ?? null),
      published: current?.eventId === eventId,
      currentTitle: current?.snapshot.title ?? null,
    };
  });
}
export async function publishResults(
  claims: Claims,
  rawId: string,
  reviewed: unknown,
) {
  const eventId = uuid(rawId);
  const review = await reviewPublication(claims, eventId);
  if (review.published) return;
  if (reviewed !== review.token)
    throw new AppError(
      "La revisión cambió. Vuelve a revisar los resultados.",
      409,
    );
  // Check actual preview availability before the transaction; never hold the identity lock during storage IO.
  const blurs = new Map<string, string>();
  for (const photo of review.snapshot.photos) {
    await headFile(photo.mediaId, true);
    // The blurred hint is decorative: its absence never blocks the results.
    await getFile(photo.mediaId, "light")
      .then(blurredHint)
      .then((blur) => blurs.set(photo.id, blur))
      .catch(() => undefined);
  }
  await identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const current = await activePublication(tx);
    if (current?.eventId === eventId) return;
    const snapshot = await source(tx, eventId);
    if (reviewed !== token(snapshot, current?.id ?? null))
      throw new AppError(
        "La revisión cambió. Vuelve a revisar los resultados.",
        409,
      );
    await tx
      .update(publications)
      .set({ active: false })
      .where(eq(publications.active, true));
    const id = randomUUID();
    await tx.insert(publications).values({
      id,
      eventId,
      snapshot: {
        ...snapshot,
        photos: snapshot.photos.map((photo) => ({
          ...photo,
          blur: blurs.get(photo.id),
        })),
      },
      publishedBy: actor.id,
    });
    const [annual] = await tx
      .select({ id: annualPublications.id })
      .from(annualPublications)
      .where(eq(annualPublications.seasonYear, snapshot.seasonYear));
    await releaseOriginals(
      tx,
      snapshot.photos
        .filter(
          (photo) => annual || !isAnnualFinalist(photo, snapshot.winnerId),
        )
        .map((photo) => photo.mediaId),
    );
    await recordAudit(tx, actor.id, "results.published", eventId, {
      publicationId: id,
      photographs: snapshot.photos.length,
    });
  });
}
export async function currentPublication() {
  const row = await activePublication(database());
  if (!row) return null;
  const s = row.snapshot;
  return {
    id: row.id,
    title: s.title,
    seasonYear: s.seasonYear,
    jornada: s.jornada,
    date: s.date,
    winnerId: s.winnerId,
    coverIds: s.coverIds,
    photos: s.photos.map((p) => ({
      id: p.id,
      src: `/api/publicaciones/${row.id}/fotos/${p.id}`,
      light: `/api/publicaciones/${row.id}/fotos/${p.id}?vista=ligera`,
      blur: p.blur,
      title: p.title,
      alt: p.alt,
      width: p.width,
      height: p.height,
      division: p.division,
      author: p.author,
      category: p.category,
      theme: p.theme,
      place: p.place,
      settings: p.settings,
    })),
  };
}
export async function publicPhotoFile(publicationId: string, entryId: string) {
  uuid(publicationId);
  uuid(entryId);
  const row = await activePublication(database());
  const photo =
    row?.id === publicationId
      ? row.snapshot.photos.find((p) => p.id === entryId)
      : null;
  if (!photo) throw new AppError("Fotografía no disponible.", 404);
  return photo.mediaId;
}

/** Tells administrators how long the ZIP can still include podium originals. */
export async function podiumOriginals(
  claims: Claims,
  photos: Pick<PublishedPhoto, "mediaId" | "place">[],
) {
  await assertAdmin(claims);
  const files = await originalRetention(
    database(),
    photos.filter((photo) => photo.place !== null).map((p) => p.mediaId),
  );
  const pending = [...files.values()].filter((file) => !file.removed);
  const dates = pending.flatMap((file) =>
    file.expiresAt ? [file.expiresAt.getTime()] : [],
  );
  return {
    removed: pending.length < files.size,
    until: dates.length ? new Date(Math.min(...dates)) : null,
  };
}

/** A replaced snapshot remains a publication history entry, not the current home collection. */
export async function eventPublicationStatus(claims: Claims, eventId: string) {
  await assertAdmin(claims);
  const rows = await database()
    .select({ active: publications.active })
    .from(publications)
    .where(eq(publications.eventId, eventId));
  if (!rows.length) {
    const [annual] = await database()
      .select({ id: annualPublications.id })
      .from(annualPublications)
      .where(eq(annualPublications.eventId, eventId));
    // Annual publications accumulate, so a published season stays current.
    if (annual) return { published: true, current: true };
  }
  return {
    published: rows.length > 0,
    current: rows.some((row) => row.active),
  };
}
