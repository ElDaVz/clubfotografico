import { eq, sql } from "drizzle-orm";
import type { Connection, Transaction } from "../../shared/db";
import { AppError, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { monthlyAwards } from "./schema";
import {
  MONTHLY_RULE_VERSION,
  monthlyCandidates,
  type MonthlySource,
} from "./rules";

export async function readMonthlyAward(
  connection: Connection,
  eventId: string,
) {
  const [award] = await connection
    .select()
    .from(monthlyAwards)
    .where(eq(monthlyAwards.eventId, eventId));
  return award ?? null;
}

// Caller holds the judging-event lock and authorizes the administrator.
export async function startMonthlyAward(
  tx: Transaction,
  eventId: string,
  source: MonthlySource,
  actorId: string,
) {
  const candidates = monthlyCandidates(source);
  if (!candidates.length)
    throw new AppError(
      "Finaliza todas las divisiones y revisa sus primeros puestos. Se necesita al menos una candidata válida.",
      409,
    );
  if (await readMonthlyAward(tx, eventId))
    throw new AppError("Foto del mes ya comenzó.", 409);
  await tx.insert(monthlyAwards).values({
    eventId,
    candidates,
    focusedId: candidates[0],
    ruleVersion: MONTHLY_RULE_VERSION,
  });
  await recordAudit(tx, actorId, "awards.monthly_started", eventId, {
    ruleVersion: MONTHLY_RULE_VERSION,
  });
}

export async function presentMonthlyCandidate(
  tx: Transaction,
  eventId: string,
  input: Record<string, unknown>,
) {
  const award = await readMonthlyAward(tx, eventId);
  const entryId = uuid(input.entryId);
  if (!award || award.winnerId || !award.candidates.includes(entryId))
    throw new AppError("Candidata no disponible.", 409);
  if (typeof input.inspecting !== "boolean")
    throw new AppError("Selecciona el modo de presentación.");
  await tx
    .update(monthlyAwards)
    .set({ focusedId: entryId, inspecting: input.inspecting })
    .where(eq(monthlyAwards.eventId, eventId));
}

export async function selectMonthlyWinner(
  tx: Transaction,
  eventId: string,
  input: Record<string, unknown>,
  actorId: string,
) {
  const award = await readMonthlyAward(tx, eventId);
  const entryId = uuid(input.entryId);
  if (!award || award.winnerId || !award.candidates.includes(entryId))
    throw new AppError(
      "La ganadora ya está confirmada o la fotografía no es candidata.",
      409,
    );
  if (input.confirm !== true)
    throw new AppError("Confirma la elección acordada por los jueces.", 409);
  await tx
    .update(monthlyAwards)
    .set({
      winnerId: entryId,
      focusedId: entryId,
      inspecting: true,
      selectedBy: actorId,
      selectedAt: sql`clock_timestamp()`,
    })
    .where(eq(monthlyAwards.eventId, eventId));
  await recordAudit(tx, actorId, "awards.monthly_selected", eventId, {
    entryId,
  });
}
