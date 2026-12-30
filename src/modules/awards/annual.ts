import { and, asc, eq, inArray } from "drizzle-orm";
import type { Connection } from "../../shared/db";
import { events, eventDivisions } from "../competitions/schema";
import { entries } from "../competitions/entries-schema";
import { members } from "../membership/schema";
import { judgingEvents } from "../judging/schema";
import { monthlyAwards } from "./schema";

export const annualCompetitionKeys = [
  "master_shot",
  "annual_color",
  "annual_bw",
] as const;
export type AnnualCompetitionKey = (typeof annualCompetitionKeys)[number];

export const annualCompetitionLabels: Record<AnnualCompetitionKey, string> = {
  master_shot: "Master Shot",
  annual_color: "Foto del año · Color",
  annual_bw: "Foto del año · Blanco y negro",
};

export function isAnnualCompetition(
  value: string | null | undefined,
): value is AnnualCompetitionKey {
  return (
    value === "master_shot" || value === "annual_color" || value === "annual_bw"
  );
}

export function competitionLabel(value: string): string {
  return isAnnualCompetition(value)
    ? annualCompetitionLabels[value]
    : `División ${value}`;
}

export type AnnualCandidate = {
  entryId: string;
  eventId: string;
  jornada: number;
  memberId: string;
  memberName: string;
  mediaId: string;
  title: string;
  division: string;
  category: "bw" | "color";
  place: number;
  competition: AnnualCompetitionKey;
  monthlyWinner: boolean;
};

export type AnnualReadiness = {
  seasonYear: number;
  ready: boolean;
  completedCount: number;
  totalRequired: 11;
  missingJornadas: number[];
  incompleteJornadas: number[];
  masterShot: AnnualCandidate[];
  annualColor: AnnualCandidate[];
  annualBw: AnnualCandidate[];
};

/** Winners the annual jornada judges again, so their originals must remain. */
export function isAnnualFinalist(
  photo: { id: string; place: number | null },
  monthlyWinnerId: string | null,
) {
  return (
    photo.id === monthlyWinnerId ||
    (photo.place !== null && photo.place >= 1 && photo.place <= 3)
  );
}

export function annualMissingMessage(readiness: AnnualReadiness): string {
  const parts: string[] = [];
  if (readiness.missingJornadas.length)
    parts.push(`faltan jornadas ${readiness.missingJornadas.join(", ")}`);
  if (readiness.incompleteJornadas.length)
    parts.push(
      `siguen sin finalizar jornadas ${readiness.incompleteJornadas.join(", ")}`,
    );
  return `La jornada anual de ${readiness.seasonYear} requiere las 11 jornadas de liga finalizadas (${parts.join("; ")}).`;
}

export async function annualReadiness(
  connection: Connection,
  seasonYear: number,
): Promise<AnnualReadiness> {
  const leagueEvents = await connection
    .select({
      id: events.id,
      month: events.month,
      judgingState: judgingEvents.state,
      placements: judgingEvents.placements,
      monthlyWinnerId: monthlyAwards.winnerId,
    })
    .from(events)
    .leftJoin(judgingEvents, eq(events.id, judgingEvents.eventId))
    .leftJoin(monthlyAwards, eq(events.id, monthlyAwards.eventId))
    .where(and(eq(events.year, seasonYear), eq(events.official, true)))
    .orderBy(asc(events.month));

  const byJornada = new Map(leagueEvents.map((row) => [row.month, row]));
  const missingJornadas: number[] = [];
  const incompleteJornadas: number[] = [];
  const finishedIds: string[] = [];
  const monthlyWinnerIds = new Set<string>();
  const eventById = new Map<string, (typeof leagueEvents)[number]>();

  for (let jornada = 1; jornada <= 11; jornada++) {
    const row = byJornada.get(jornada);
    if (!row) {
      missingJornadas.push(jornada);
      continue;
    }
    if (row.judgingState !== "finished") {
      incompleteJornadas.push(jornada);
      continue;
    }
    finishedIds.push(row.id);
    eventById.set(row.id, row);
    if (row.monthlyWinnerId) monthlyWinnerIds.add(row.monthlyWinnerId);
  }

  const masterShot: AnnualCandidate[] = [];
  const annualColor: AnnualCandidate[] = [];
  const annualBw: AnnualCandidate[] = [];

  if (finishedIds.length) {
    const qualifiedEntryIds = new Set<string>();
    const placementByEntryId = new Map<
      string,
      { place: number; division: string }
    >();
    for (const row of finishedIds.map((id) => eventById.get(id)!)) {
      if (row.monthlyWinnerId) qualifiedEntryIds.add(row.monthlyWinnerId);
      for (const placement of row.placements ?? []) {
        if (isAnnualFinalist(placement, null)) {
          qualifiedEntryIds.add(placement.id);
          placementByEntryId.set(placement.id, {
            place: placement.place,
            division: placement.division,
          });
        }
      }
    }

    if (qualifiedEntryIds.size) {
      const rows = await connection
        .select({
          entryId: entries.id,
          eventId: entries.eventId,
          memberId: entries.memberId,
          memberName: members.name,
          mediaId: entries.mediaId,
          title: entries.title,
          division: entries.division,
          category: eventDivisions.category,
        })
        .from(entries)
        .innerJoin(members, eq(entries.memberId, members.id))
        .innerJoin(
          eventDivisions,
          and(
            eq(eventDivisions.eventId, entries.eventId),
            eq(eventDivisions.division, entries.division),
          ),
        )
        .where(inArray(entries.id, [...qualifiedEntryIds]));

      for (const row of rows) {
        if (!row.mediaId || !row.category) continue;
        const sourceEvent = eventById.get(row.eventId);
        if (!sourceEvent) continue;
        const isMonthlyWinner = monthlyWinnerIds.has(row.entryId);
        const placement = placementByEntryId.get(row.entryId);
        const place = placement?.place ?? (isMonthlyWinner ? 1 : 0);
        if (!place) continue;
        const competition: AnnualCompetitionKey = isMonthlyWinner
          ? "master_shot"
          : row.category === "color"
            ? "annual_color"
            : "annual_bw";
        const candidate: AnnualCandidate = {
          entryId: row.entryId,
          eventId: row.eventId,
          jornada: sourceEvent.month,
          memberId: row.memberId,
          memberName: row.memberName,
          mediaId: row.mediaId,
          title: row.title,
          division: placement?.division ?? row.division,
          category: row.category,
          place,
          competition,
          monthlyWinner: isMonthlyWinner,
        };
        if (competition === "master_shot") masterShot.push(candidate);
        else if (competition === "annual_color") annualColor.push(candidate);
        else annualBw.push(candidate);
      }

      const sortCandidates = (a: AnnualCandidate, b: AnnualCandidate) =>
        a.jornada - b.jornada ||
        a.division.localeCompare(b.division) ||
        a.place - b.place ||
        a.entryId.localeCompare(b.entryId);
      masterShot.sort(sortCandidates);
      annualColor.sort(sortCandidates);
      annualBw.sort(sortCandidates);
    }
  }

  return {
    seasonYear,
    ready: missingJornadas.length === 0 && incompleteJornadas.length === 0,
    completedCount: finishedIds.length,
    totalRequired: 11,
    missingJornadas,
    incompleteJornadas,
    masterShot,
    annualColor,
    annualBw,
  };
}

export async function listMemberAnnualEntries(
  connection: Connection,
  seasonYear: number,
  memberId: string,
): Promise<AnnualCandidate[]> {
  const readiness = await annualReadiness(connection, seasonYear);
  return [
    ...readiness.masterShot,
    ...readiness.annualColor,
    ...readiness.annualBw,
  ].filter((item) => item.memberId === memberId);
}

export function annualSnapshotEntries(readiness: AnnualReadiness) {
  return [
    ...readiness.masterShot,
    ...readiness.annualColor,
    ...readiness.annualBw,
  ].map((candidate) => ({
    id: candidate.entryId,
    mediaId: candidate.mediaId,
    division: candidate.competition,
    title: candidate.title,
  }));
}
