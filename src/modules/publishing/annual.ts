import { createHash } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Connection,
} from "../../shared/db";
import { AppError, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { assertAdmin, type Claims } from "../authentication/service";
import { events, eventDivisions } from "../competitions/schema";
import { entries } from "../competitions/entries-schema";
import { members } from "../membership/schema";
import { mediaFiles } from "../media/schema";
import { judgingResult } from "../judging/results";
import { releaseOriginals } from "../media/service";
import { openFile } from "../media/storage";
import {
  annualCompetitionKeys,
  annualCompetitionLabels,
  annualReadiness,
  annualSnapshotEntries,
  type AnnualCompetitionKey,
} from "../awards/annual";
import {
  annualGallery,
  type AnnualCategory,
  type AnnualPhotograph,
} from "../../shared/annual-gallery";
import { annualPublications } from "./schema";

export type AnnualPublishedWinner = {
  competition: AnnualCompetitionKey;
  awardLabel: string;
  entryId: string;
  mediaId: string;
  title: string;
  author: string;
  alt: string;
  width: number;
  height: number;
  category: "bw" | "color";
  division: string;
  settings: { aperture: string; shutter: string; iso: number };
};

export type AnnualPublicationSnapshot = {
  eventId: string;
  seasonYear: number;
  title: string;
  winners: AnnualPublishedWinner[];
};

function competitionToArchiveCategory(
  competition: AnnualCompetitionKey,
): AnnualCategory {
  if (competition === "master_shot") return "master-shot";
  if (competition === "annual_bw") return "blanco-y-negro";
  return "color";
}

function digest(
  snapshot: AnnualPublicationSnapshot,
  existingId: string | null,
) {
  return createHash("sha256")
    .update(JSON.stringify({ snapshot, existingId }))
    .digest("hex");
}

async function buildSnapshot(
  connection: Connection,
  eventId: string,
): Promise<AnnualPublicationSnapshot> {
  const [event] = await connection
    .select()
    .from(events)
    .where(eq(events.id, eventId));
  const result = await judgingResult(connection, eventId);
  if (!event || event.kind !== "annual" || result?.state !== "finished")
    throw new AppError(
      "Finaliza la jornada anual antes de publicar sus resultados.",
      409,
    );

  const firstPlaces = result.placements.filter(
    (placement) =>
      placement.place === 1 &&
      annualCompetitionKeys.includes(
        placement.division as AnnualCompetitionKey,
      ),
  );
  const entryIds = firstPlaces.map((placement) => placement.id);
  const rows = entryIds.length
    ? await connection
        .select({
          entry: entries,
          media: mediaFiles,
          author: members.name,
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
        .where(inArray(entries.id, entryIds))
    : [];

  const winners: AnnualPublishedWinner[] = [];
  for (const competition of annualCompetitionKeys) {
    const placement = firstPlaces.find((item) => item.division === competition);
    if (!placement) continue;
    const row = rows.find((item) => item.entry.id === placement.id);
    if (
      !row ||
      row.media.state !== "accepted" ||
      !row.media.width ||
      !row.media.height ||
      !row.category
    )
      throw new AppError(
        "Faltan metadatos o archivos de una fotografía ganadora.",
        409,
      );
    winners.push({
      competition,
      awardLabel: annualCompetitionLabels[competition],
      entryId: row.entry.id,
      mediaId: row.media.id,
      title: row.entry.title || "Sin título",
      author: row.author,
      alt: `${row.entry.title || "Fotografía ganadora"} — ${row.author}`,
      width: row.media.width,
      height: row.media.height,
      category: row.category,
      division: row.entry.division,
      settings: {
        aperture: row.entry.technical.aperture ?? "",
        shutter: row.entry.technical.shutter ?? "",
        iso: Number(row.entry.technical.iso) || 0,
      },
    });
  }

  if (!winners.length)
    throw new AppError(
      "No hay ganadoras confirmadas para publicar en esta jornada anual.",
      409,
    );

  return {
    eventId: event.id,
    seasonYear: event.year,
    title: event.title ?? `Gala Anual ${event.year}`,
    winners,
  };
}

export async function reviewAnnualPublication(claims: Claims, eventId: string) {
  const id = uuid(eventId);
  return identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    const snapshot = await buildSnapshot(tx, id);
    const [existing] = await tx
      .select()
      .from(annualPublications)
      .where(eq(annualPublications.eventId, id));
    return {
      snapshot,
      published: Boolean(existing),
      publicationId: existing?.id ?? null,
      token: digest(snapshot, existing?.id ?? null),
    };
  });
}

export async function publishAnnualResults(
  claims: Claims,
  eventId: string,
  token: unknown,
) {
  const id = uuid(eventId);
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token))
    throw new AppError("Revisión de publicación inválida.");

  const reviewed = await identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    const snapshot = await buildSnapshot(tx, id);
    const [existing] = await tx
      .select()
      .from(annualPublications)
      .where(eq(annualPublications.eventId, id));
    if (digest(snapshot, existing?.id ?? null) !== token)
      throw new AppError(
        "Los resultados cambiaron. Vuelve a revisar antes de publicar.",
        409,
      );
    return { snapshot, existingId: existing?.id ?? null };
  });

  // Verify every winner derivative exists in storage before publishing.
  for (const winner of reviewed.snapshot.winners) {
    const file = await openFile(winner.mediaId, true);
    file.body.destroy();
  }

  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const snapshot = await buildSnapshot(tx, id);
    const [existing] = await tx
      .select()
      .from(annualPublications)
      .where(eq(annualPublications.eventId, id));
    if (digest(snapshot, existing?.id ?? null) !== token)
      throw new AppError(
        "Los resultados cambiaron. Vuelve a revisar antes de publicar.",
        409,
      );
    if (existing) {
      return { id: existing.id, alreadyPublished: true };
    }
    const [created] = await tx
      .insert(annualPublications)
      .values({
        eventId: id,
        seasonYear: snapshot.seasonYear,
        snapshot,
        publishedBy: actor.id,
      })
      .returning({ id: annualPublications.id });
    await releaseOriginals(
      tx,
      annualSnapshotEntries(await annualReadiness(tx, snapshot.seasonYear)).map(
        (photo) => photo.mediaId,
      ),
    );
    await recordAudit(tx, actor.id, "annual.published", id, {
      seasonYear: snapshot.seasonYear,
      publicationId: created.id,
      winners: snapshot.winners.length,
    });
    return { id: created.id, alreadyPublished: false };
  });
}

export async function annualPhotoFile(
  publicationId: string,
  entryId: string,
): Promise<string> {
  const pubId = uuid(publicationId);
  const targetEntryId = uuid(entryId);
  const [publication] = await database()
    .select({ snapshot: annualPublications.snapshot })
    .from(annualPublications)
    .where(eq(annualPublications.id, pubId));
  const winner = publication?.snapshot.winners.find(
    (item) => item.entryId === targetEntryId,
  );
  if (!winner) throw new AppError("Fotografía no disponible.", 404);
  return winner.mediaId;
}

export async function publishedAnnualGallery(): Promise<
  Record<AnnualCategory, AnnualPhotograph[]>
> {
  const base = annualGallery();
  const rows = await database()
    .select({
      id: annualPublications.id,
      snapshot: annualPublications.snapshot,
    })
    .from(annualPublications)
    .orderBy(asc(annualPublications.seasonYear));

  if (!rows.length) return base;

  const byCategory: Record<AnnualCategory, Map<number, AnnualPhotograph>> = {
    color: new Map(base.color.map((photo) => [photo.seasonYear, photo])),
    "blanco-y-negro": new Map(
      base["blanco-y-negro"].map((photo) => [photo.seasonYear, photo]),
    ),
    "master-shot": new Map(
      base["master-shot"].map((photo) => [photo.seasonYear, photo]),
    ),
  };

  for (const row of rows) {
    for (const winner of row.snapshot.winners) {
      const category = competitionToArchiveCategory(winner.competition);
      byCategory[category].set(row.snapshot.seasonYear, {
        id: `${row.snapshot.seasonYear}-${winner.competition}-${winner.entryId}`,
        src: `/api/publicaciones/anual/${row.id}/fotos/${winner.entryId}`,
        light: `/api/publicaciones/anual/${row.id}/fotos/${winner.entryId}?vista=ligera`,
        title: winner.title,
        alt: winner.alt,
        width: winner.width,
        height: winner.height,
        division: winner.division,
        author: winner.author,
        category: winner.category,
        place: 1,
        settings: winner.settings,
        seasonYear: row.snapshot.seasonYear,
        award: {
          label: winner.awardLabel,
          seasonYear: row.snapshot.seasonYear,
        },
      });
    }
  }

  const sortByYear = (map: Map<number, AnnualPhotograph>) =>
    [...map.values()].sort((a, b) => a.seasonYear - b.seasonYear);

  return {
    color: sortByYear(byCategory.color),
    "blanco-y-negro": sortByYear(byCategory["blanco-y-negro"]),
    "master-shot": sortByYear(byCategory["master-shot"]),
  };
}
