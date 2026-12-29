import { createHash } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { identityTransaction, type Transaction } from "../../shared/db";
import { AppError, text } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { assertAdmin, type Claims } from "../authentication/service";
import { annualMissingMessage, annualReadiness } from "../awards/annual";
import { events } from "../competitions/schema";
import { judgingEvents } from "../judging/schema";
import { applySeasonDivisions } from "../membership/service";
import { members } from "../membership/schema";
import { seasonStandings } from "../standings/service";
import {
  parseAssignments,
  proposeSeason,
  reviewAssignments,
  seasonDivisions,
  type SeasonMember,
  type SeasonProposal,
} from "./rules";
import { seasonClosures } from "./schema";

export function seasonYear(value: unknown) {
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 9999)
    throw new AppError("Temporada inválida.");
  return year;
}

async function blockers(tx: Transaction, year: number) {
  const messages: string[] = [];
  const readiness = await annualReadiness(tx, year);
  if (!readiness.ready) messages.push(annualMissingMessage(readiness));
  const [annual] = await tx
    .select({ id: events.id, state: judgingEvents.state })
    .from(events)
    .innerJoin(judgingEvents, eq(judgingEvents.eventId, events.id))
    .where(and(eq(events.year, year), eq(events.kind, "annual")));
  if (annual?.state !== "finished")
    messages.push(`Finaliza la jornada anual de ${year}.`);
  const [later] = await tx
    .select({ year: seasonClosures.seasonYear })
    .from(seasonClosures)
    .where(gt(seasonClosures.seasonYear, year));
  if (later)
    messages.push(
      "Ya se cerró una temporada posterior; no se puede cerrar esta.",
    );
  return { messages, annualId: annual?.id };
}

async function propose(tx: Transaction, year: number) {
  const active = await tx
    .select({
      memberId: members.id,
      name: members.name,
      division: members.division,
    })
    .from(members)
    .where(eq(members.active, true));
  const pool: SeasonMember[] = [];
  let unposted = 0;
  for (const division of seasonDivisions) {
    const standings = await seasonStandings(tx, year, division);
    unposted = standings.unposted;
    for (const member of active.filter((row) => row.division === division)) {
      const result = standings.rankings.find(
        (row) => row.memberId === member.memberId,
      );
      pool.push({
        participation: 0,
        placement: 0,
        monthlyBonus: 0,
        monthlyWins: 0,
        adjustments: 0,
        total: 0,
        places: [0, 0, 0, 0, 0],
        ...result,
        ...member,
      });
    }
  }
  return { proposal: proposeSeason(pool), unposted };
}

function digest(year: number, proposal: SeasonProposal) {
  return createHash("sha256")
    .update(JSON.stringify({ year, proposal }))
    .digest("hex");
}

async function closure(tx: Transaction, year: number) {
  const [row] = await tx
    .select()
    .from(seasonClosures)
    .where(eq(seasonClosures.seasonYear, year));
  return row ?? null;
}

async function open(tx: Transaction, year: number) {
  const { messages: reasons, annualId } = await blockers(tx, year);
  const { proposal, unposted } = await propose(tx, year);
  if (unposted)
    reasons.push(
      `Incorpora a la liga ${unposted} jornada(s) finalizada(s) desde Tabla de liga.`,
    );
  return { proposal, reasons, annualId };
}

export async function reviewSeason(claims: Claims, input: unknown) {
  const year = seasonYear(input);
  return identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    const closed = await closure(tx, year);
    if (closed)
      return {
        state: "closed" as const,
        year,
        rows: closed.snapshot,
        reason: closed.reason,
        closedAt: closed.closedAt.toISOString(),
      };
    const { proposal, reasons } = await open(tx, year);
    if (reasons.length) return { state: "blocked" as const, year, reasons };
    return {
      state: "ready" as const,
      year,
      proposal,
      token: digest(year, proposal),
    };
  });
}
export type SeasonReview = Awaited<ReturnType<typeof reviewSeason>>;

export async function closeSeason(
  claims: Claims,
  input: {
    year: unknown;
    token: unknown;
    assignments: unknown;
    reason: unknown;
  },
) {
  const year = seasonYear(input.year);
  return identityTransaction(async (tx) => {
    const admin = await assertAdmin(claims, tx);
    if (await closure(tx, year))
      throw new AppError(`La temporada ${year} ya está cerrada.`, 409);
    const { proposal, reasons, annualId } = await open(tx, year);
    if (reasons.length) throw new AppError(reasons.join(" "), 409);
    if (digest(year, proposal) !== input.token)
      throw new AppError(
        "La clasificación o el padrón cambiaron. Vuelve a revisar el cierre.",
        409,
      );
    const assignments = parseAssignments(proposal, input.assignments);
    const { adjusted } = reviewAssignments(proposal, assignments);
    const reason = adjusted
      ? text(input.reason, "Motivo de los ajustes", 500)
      : "";
    const snapshot = proposal.rows.map((row) => ({
      ...row,
      to: assignments[row.memberId],
    }));
    const moves = snapshot.filter((row) => row.from !== row.to);
    await tx
      .insert(seasonClosures)
      .values({ seasonYear: year, snapshot, reason, closedBy: admin.id });
    await applySeasonDivisions(
      tx,
      admin.id,
      moves.map((row) => ({
        id: row.memberId,
        previousDivision: row.from,
        division: row.to,
      })),
      reason || `Cierre de temporada ${year}`,
    );
    await recordAudit(tx, admin.id, "season.closed", annualId!, {
      seasonYear: year,
      moves: moves.length,
      adjusted,
    });
    return { year, moves: moves.length };
  });
}
