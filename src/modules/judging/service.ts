import { canEditJudgePanel } from "./panel-policy";
import { postFinishedEvent } from "../standings/posting";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { photoCode, roundProgress, RESULTS_PAGE_SIZE } from "./presentation";
import {
  database,
  identityTransaction,
  type Transaction,
} from "../../shared/db";
import { recordAudit } from "../../shared/audit";
import { AppError, text, uuid } from "../../shared/errors";
import { assertAdmin, type Claims } from "../authentication/service";
import { makeToken, tokenHash } from "../authentication/credentials";
import { events } from "../competitions/schema";
import { judgingDivisionInfo } from "../competitions/service";
import {
  judgingEntries,
  judgingPreparation,
} from "../competitions/submissions";
import {
  availableJudgingCopies,
  keepJudgingCopies,
  releaseJudgingCopies,
} from "../media/service";
import {
  judges,
  judgeAssignments,
  judgingEvents,
  judgingRounds,
  judgeVotes,
} from "./schema";
import {
  decide,
  median,
  podiumLimit,
  score,
  RULE_VERSION,
  type Plan,
} from "./rules";
import type { JudgeClaims } from "./access";
import {
  readMonthlyAward,
  startMonthlyAward,
  presentMonthlyCandidate,
  selectMonthlyWinner,
} from "../awards/monthly";
import { monthlyCandidates } from "../awards/rules";
import {
  annualCompetitionKeys,
  annualMissingMessage,
  annualReadiness,
  annualSnapshotEntries,
} from "../awards/annual";

type Event = typeof judgingEvents.$inferSelect;
type Round = typeof judgingRounds.$inferSelect;
export const DIVISIONS = ["Master", "A", "B", "C"] as const;
function competitionsFor(kind: string): readonly string[] {
  return kind === "annual" ? annualCompetitionKeys : DIVISIONS;
}
async function lockEvent(tx: Transaction, id: string) {
  const [event] = await tx
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, id))
    .for("update");
  if (!event) throw new AppError("Prepara primero el panel de jueces.", 404);
  return event;
}
/** Annual finalists were already judged, so their copies may have been removed. */
async function keepAnnualCopies(tx: Transaction, year: number) {
  await keepJudgingCopies(
    tx,
    annualSnapshotEntries(await annualReadiness(tx, year)).map(
      (photo) => photo.mediaId,
    ),
  );
}
async function assignments(tx: Transaction, id: string) {
  return tx
    .select()
    .from(judgeAssignments)
    .where(eq(judgeAssignments.eventId, id))
    .orderBy(asc(judgeAssignments.id));
}
async function latest(tx: Transaction, event: Event) {
  if (!event.activeDivision) return null;
  const [round] = await tx
    .select()
    .from(judgingRounds)
    .where(
      and(
        eq(judgingRounds.eventId, event.eventId),
        eq(judgingRounds.division, event.activeDivision),
      ),
    )
    .orderBy(desc(judgingRounds.number))
    .limit(1);
  return round ?? null;
}
async function saveEvent(
  tx: Transaction,
  event: Event,
  patch: Partial<Event> = {},
) {
  await tx
    .update(judgingEvents)
    .set({ ...patch, revision: event.revision + 1 })
    .where(eq(judgingEvents.eventId, event.eventId));
}
async function newRound(
  tx: Transaction,
  event: Event,
  plan: Plan,
  number: number,
) {
  await tx
    .update(judgingEvents)
    .set({ projectionPage: 0 })
    .where(eq(judgingEvents.eventId, event.eventId));
  await tx.insert(judgingRounds).values({
    eventId: event.eventId,
    division: event.activeDivision!,
    number,
    plan,
    ruleVersion: RULE_VERSION,
  });
}
async function advance(tx: Transaction, event: Event, round: Round) {
  if (!["open", "revealed"].includes(round.state))
    throw new AppError("La ronda ya terminó.", 409);
  const photo = round.plan.entries[round.cursor];
  const votes = await tx
    .select()
    .from(judgeVotes)
    .where(
      and(eq(judgeVotes.roundId, round.id), eq(judgeVotes.entryId, photo)),
    );
  if (votes.length !== 3)
    throw new AppError("Faltan votos por confirmar.", 409);
  if (round.state === "open")
    await tx
      .update(judgingRounds)
      .set({ state: "revealed" })
      .where(eq(judgingRounds.id, round.id));
  else if (round.cursor < round.plan.entries.length - 1)
    await tx
      .update(judgingRounds)
      .set({ cursor: round.cursor + 1, state: "open" })
      .where(eq(judgingRounds.id, round.id));
  else {
    const all = await tx
      .select()
      .from(judgeVotes)
      .where(eq(judgeVotes.roundId, round.id));
    if (all.length !== round.plan.entries.length * 3)
      throw new AppError("La ronda tiene votos pendientes.", 409);
    const totals = round.plan.entries.map((id) => ({
      id,
      total: all
        .filter((v) => v.entryId === id)
        .reduce((s, v) => s + v.score, 0),
    }));
    await tx
      .update(judgingRounds)
      .set({ state: "closed", totals })
      .where(eq(judgingRounds.id, round.id));
  }
  await saveEvent(tx, event);
}
export async function listJudges(claims: Claims) {
  await assertAdmin(claims);
  return database()
    .select()
    .from(judges)
    .where(eq(judges.archived, false))
    .orderBy(judges.lastName, judges.firstName);
}
export async function manageJudge(
  claims: Claims,
  body: Record<string, unknown>,
) {
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const id = body.id ? uuid(body.id) : undefined;
    if (body.action === "delete") {
      if (!id) throw new AppError("Falta juez.");
      const [used] = await tx
        .select({ id: judgeAssignments.id })
        .from(judgeAssignments)
        .where(eq(judgeAssignments.judgeId, id))
        .limit(1);
      if (used)
        await tx
          .update(judges)
          .set({ archived: true })
          .where(eq(judges.id, id));
      else await tx.delete(judges).where(eq(judges.id, id));
      await recordAudit(tx, actor.id, "judge.archived", id);
      return;
    }
    if (body.action !== "save") throw new AppError("Acción inválida.");
    const values = {
      firstName: text(body.firstName, "Nombre", 100),
      lastName: text(body.lastName, "Apellido", 100),
    };
    const [row] = id
      ? await tx
          .update(judges)
          .set(values)
          .where(and(eq(judges.id, id), eq(judges.archived, false)))
          .returning()
      : await tx.insert(judges).values(values).returning();
    if (!row) throw new AppError("Juez no disponible.", 404);
    // Assignment names are event snapshots; editing the catalog never rewrites history.
    await recordAudit(
      tx,
      actor.id,
      id ? "judge.updated" : "judge.created",
      row.id,
    );
    return row;
  });
}
export async function prepareJudging(claims: Claims, id: string) {
  id = uuid(id);
  await identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const [event] = await tx.select().from(events).where(eq(events.id, id));
    if (!event?.announcedAt)
      throw new AppError("El evento debe estar anunciado.", 409);
    const created = await tx
      .insert(judgingEvents)
      .values({ eventId: id })
      .onConflictDoNothing()
      .returning();
    if (created.length) {
      await recordAudit(tx, actor.id, "judging.prepared", id);
      if (event.kind === "annual") await keepAnnualCopies(tx, event.year);
    }
  });
}
export async function adminAction(
  claims: Claims,
  id: string,
  body: Record<string, unknown>,
) {
  id = uuid(id);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockEvent(tx, id);
    if (body.revision !== event.revision)
      throw new AppError(
        "La vista cambió. Revisa los datos actualizados.",
        409,
      );
    if (event.state === "finished")
      throw new AppError("El juzgamiento terminó.", 409);
    const panel = await assignments(tx, id);
    let result: {
      code?: string;
      projectionCode?: string;
      assignmentId?: string;
    } = {};
    if (body.action === "assign") {
      if (!canEditJudgePanel(event) || panel.length >= 3)
        throw new AppError(
          "El panel está completo o ya comenzó la primera categoría.",
          409,
        );
      const [judge] = await tx
        .select()
        .from(judges)
        .where(
          and(eq(judges.id, uuid(body.judgeId)), eq(judges.archived, false)),
        );
      if (!judge || panel.some((p) => p.judgeId === judge.id))
        throw new AppError("Selecciona otro juez.", 409);
      const code = makeToken();
      const [assigned] = await tx
        .insert(judgeAssignments)
        .values({
          eventId: id,
          judgeId: judge.id,
          firstName: judge.firstName,
          lastName: judge.lastName,
          codeHash: tokenHash(code),
        })
        .returning({ id: judgeAssignments.id });
      result = { code, assignmentId: assigned.id };
    } else if (body.action === "remove" || body.action === "regenerate") {
      const assignment = panel.find((p) => p.id === body.assignmentId);
      if (!assignment) throw new AppError("Juez no asignado.", 404);
      if (body.action === "remove") {
        if (!canEditJudgePanel(event))
          throw new AppError(
            "El panel está fijado desde la primera división.",
            409,
          );
        await tx
          .delete(judgeAssignments)
          .where(eq(judgeAssignments.id, assignment.id));
      } else {
        const code = makeToken();
        await tx
          .update(judgeAssignments)
          .set({
            codeHash: tokenHash(code),
            version: assignment.version + 1,
            joinedAt: null,
          })
          .where(eq(judgeAssignments.id, assignment.id));
        result = { code, assignmentId: assignment.id };
      }
    } else if (body.action === "projection") {
      const projectionCode = makeToken();
      await saveEvent(tx, event, { projectionHash: tokenHash(projectionCode) });
      await recordAudit(tx, actor.id, "judging.projection_rotated", id);
      return { projectionCode };
    } else if (body.action === "projection-page") {
      const round = await latest(tx, event);
      if (
        !round ||
        !["closed", "decided"].includes(round.state) ||
        body.roundId !== round.id
      )
        throw new AppError(
          "Los resultados de esta ronda ya no están proyectados.",
          409,
        );
      const page = body.page;
      if (
        typeof page !== "number" ||
        !Number.isInteger(page) ||
        page < 0 ||
        page >= Math.ceil(round.totals.length / RESULTS_PAGE_SIZE)
      )
        throw new AppError("Página de resultados inválida.");
      await saveEvent(tx, event, { projectionPage: page });
      await recordAudit(tx, actor.id, "judging.projection_page", round.id, {
        page,
      });
      return result;
    } else if (body.action === "start") {
      if (
        event.state !== "preparing" ||
        panel.length !== 3 ||
        panel.some((p) => !p.joinedAt)
      )
        throw new AppError(
          "Deben ingresar los tres jueces antes de iniciar.",
          409,
        );
      const [source] = await tx
        .select()
        .from(events)
        .where(eq(events.id, id))
        .for("update");
      const clock = await tx.execute<{ now: Date }>(
        sql`select clock_timestamp() as now`,
      );
      if (!source.announcedAt)
        throw new AppError("El evento debe estar anunciado.", 409);
      let photos: {
        id: string;
        mediaId: string;
        division: string;
        title: string;
      }[];
      if (source.kind === "annual") {
        const readiness = await annualReadiness(tx, source.year);
        if (!readiness.ready)
          throw new AppError(annualMissingMessage(readiness), 409);
        photos = annualSnapshotEntries(readiness);
        const mediaIds = photos.map((photo) => photo.mediaId);
        const available = await availableJudgingCopies(tx, mediaIds);
        if (mediaIds.some((mediaId) => !available.has(mediaId)))
          throw new AppError(
            "Las fotografías de juzgamiento todavía se están preparando.",
            409,
          );
        await keepJudgingCopies(tx, mediaIds);
      } else {
        if (source.startsAt > new Date(clock.rows[0].now))
          throw new AppError("Espera al cierre de inscripciones.", 409);
        photos = await judgingEntries(tx, id);
      }
      for (let i = photos.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [photos[i], photos[j]] = [photos[j], photos[i]];
      }
      await saveEvent(tx, event, {
        state: "active",
        snapshot: photos.map((p, i) => ({
          ...p,
          label: `Foto ${String(i + 1).padStart(3, "0")}`,
          code: photoCode(p, photos),
        })),
      });
      await recordAudit(tx, actor.id, "judging.started", id, {
        ruleVersion: RULE_VERSION,
      });
      return result;
    } else if (body.action === "monthly-start") {
      const [source] = await tx
        .select({ official: events.official })
        .from(events)
        .where(eq(events.id, id));
      if (
        event.state !== "active" ||
        !source.official ||
        panel.length !== 3 ||
        panel.some((p) => !p.joinedAt)
      )
        throw new AppError(
          "Foto del mes requiere una jornada de liga activa y sus tres jueces.",
          409,
        );
      await startMonthlyAward(tx, id, event, actor.id);
      // No new round: keep the same panel and projection, hide the last division's scores.
      await saveEvent(tx, event, { activeDivision: null, projectionPage: 0 });
      return result;
    } else if (
      body.action === "monthly-present" ||
      body.action === "monthly-select"
    ) {
      if (event.state !== "active")
        throw new AppError("Foto del mes no está disponible.", 409);
      if (body.action === "monthly-present")
        await presentMonthlyCandidate(tx, id, body);
      else await selectMonthlyWinner(tx, id, body, actor.id);
      await saveEvent(tx, event);
      return result;
    } else if (body.action === "division") {
      if (panel.length !== 3 || panel.some((judge) => !judge.joinedAt))
        throw new AppError(
          "Deben ingresar los tres jueces antes de iniciar una categoría.",
          409,
        );
      const [sourceEvent] = await tx
        .select({ kind: events.kind })
        .from(events)
        .where(eq(events.id, id));
      const allowedCompetitions = competitionsFor(sourceEvent.kind);
      const division = allowedCompetitions.find((d) => d === body.division);
      if (
        event.state !== "active" ||
        !division ||
        event.completed.includes(division) ||
        (event.activeDivision &&
          !event.completed.includes(event.activeDivision))
      )
        throw new AppError(
          "Termina la división actual antes de iniciar otra.",
          409,
        );
      const photos = event.snapshot
        .filter((p) => p.division === division)
        .map((p) => p.id);
      if (photos.length === 1 && body.confirmSingle !== true)
        throw new AppError("Confirma el primer puesto automático.", 409);
      if (photos.length <= 1)
        await saveEvent(tx, event, {
          activeDivision: division,
          projectionPage: 0,
          completed: [...event.completed, division],
          placements: photos.length
            ? [...event.placements, { id: photos[0], division, place: 1 }]
            : event.placements,
        });
      else {
        const limit = podiumLimit(division);
        await newRound(
          tx,
          { ...event, activeDivision: division },
          {
            kind:
              limit > 1 && photos.length <= limit ? "placement" : "elimination",
            entries: photos,
          },
          1,
        );
        await saveEvent(tx, event, { activeDivision: division });
      }
    } else if (body.action === "advance") {
      const round = await latest(tx, event);
      if (!round) throw new AppError("Inicia una división.", 409);
      await advance(tx, event, round);
      await recordAudit(tx, actor.id, "judging.advanced", round.id, {
        cursor: round.cursor,
        state: round.state,
      });
      return result;
    } else if (body.action === "next-round") {
      const round = await latest(tx, event);
      if (!round || round.state !== "closed")
        throw new AppError("Primero termina la ronda actual.", 409);
      const limit = podiumLimit(round.division);
      const finalistMode =
        limit === 1 ? "top-one" : limit === 3 ? "top-three" : "top-five";
      const mode =
        body.mode === "median"
          ? "median"
          : body.mode === finalistMode
            ? finalistMode
            : null;
      if (!mode) throw new AppError("Selecciona la siguiente etapa.");
      const decision = decide(round.plan, round.totals, mode, limit);
      await tx
        .update(judgingRounds)
        .set({ state: "decided", decision })
        .where(eq(judgingRounds.id, round.id));
      const patch: Partial<Event> = {
        placements: [
          ...event.placements,
          ...decision.placed.map((p) => ({ ...p, division: round.division })),
        ],
      };
      if (decision.next)
        await newRound(tx, event, decision.next, round.number + 1);
      else patch.completed = [...event.completed, round.division];
      await saveEvent(tx, event, patch);
      await recordAudit(tx, actor.id, "judging.round_decided", round.id, {
        mode,
        ruleVersion: RULE_VERSION,
      });
      return result;
    } else if (body.action === "finish") {
      const [sourceEvent] = await tx
        .select({ official: events.official, kind: events.kind })
        .from(events)
        .where(eq(events.id, id));
      if (
        event.state !== "active" ||
        !competitionsFor(sourceEvent.kind).every((d) =>
          event.completed.includes(d),
        )
      )
        throw new AppError(
          sourceEvent.kind === "annual"
            ? "Termina las tres competencias anuales."
            : "Termina todas las divisiones.",
          409,
        );
      const monthly = await readMonthlyAward(tx, id);
      if (
        sourceEvent.official &&
        event.snapshot.length &&
        !monthlyCandidates(event).length
      )
        throw new AppError(
          "Revisa los primeros puestos de las divisiones antes de finalizar.",
          409,
        );
      if (
        sourceEvent.official &&
        event.snapshot.length > 0 &&
        !monthly?.winnerId
      )
        throw new AppError(
          "Confirma la elección de Foto del mes antes de finalizar.",
          409,
        );
      await saveEvent(tx, event, { state: "finished", projectionHash: null });
      await releaseJudgingCopies(
        tx,
        event.snapshot.map((photo) => photo.mediaId),
      );
      if (sourceEvent.official) await postFinishedEvent(tx, id, actor.id);
      await recordAudit(tx, actor.id, "judging.finished", id);
      return result;
    } else throw new AppError("Acción inválida.");
    await saveEvent(tx, event);
    await recordAudit(tx, actor.id, `judging.${String(body.action)}`, id);
    return result;
  });
}
export type Viewer =
  | { kind: "admin"; claims: Claims }
  | { kind: "judge"; claims: JudgeClaims }
  | { kind: "projection"; code: string };
async function authorize(tx: Transaction, event: Event, viewer: Viewer) {
  if (viewer.kind === "admin") {
    await assertAdmin(viewer.claims, tx);
    return null;
  }
  if (event.state === "finished")
    throw new AppError("El juzgamiento terminó.", 401);
  if (viewer.kind === "projection") {
    if (
      !event.projectionHash ||
      tokenHash(viewer.code) !== event.projectionHash
    )
      throw new AppError("Proyección no autorizada.", 403);
    return null;
  }
  const [assignment] = await tx
    .select()
    .from(judgeAssignments)
    .where(
      and(
        eq(judgeAssignments.eventId, event.eventId),
        eq(judgeAssignments.id, viewer.claims.id),
        eq(judgeAssignments.version, viewer.claims.version),
      ),
    );
  if (!assignment) throw new AppError("El acceso de juez venció.", 401);
  return assignment;
}
export async function confirmVote(
  claims: JudgeClaims,
  id: string,
  body: Record<string, unknown>,
) {
  const value = score(body.score);
  if (typeof body.comment !== "string" || body.comment.length > 2000)
    throw new AppError("El comentario admite hasta 2000 caracteres.");
  const comment = body.comment.trim();
  return identityTransaction(async (tx) => {
    const event = await lockEvent(tx, uuid(id));
    const assignment = await authorize(tx, event, { kind: "judge", claims });
    if (!assignment) throw new AppError("Acceso inválido.", 403);
    const roundId = uuid(body.roundId),
      entryId = uuid(body.entryId);
    const [previous] = await tx
      .select()
      .from(judgeVotes)
      .where(
        and(
          eq(judgeVotes.roundId, roundId),
          eq(judgeVotes.assignmentId, assignment.id),
          eq(judgeVotes.entryId, entryId),
        ),
      );
    if (previous) {
      if (previous.score !== value || previous.comment !== comment)
        throw new AppError("El voto confirmado es definitivo.", 409);
      return { score: previous.score, comment: previous.comment };
    }
    const round = await latest(tx, event);
    if (
      event.state !== "active" ||
      !round ||
      round.id !== roundId ||
      round.state !== "open" ||
      round.plan.entries[round.cursor] !== entryId
    )
      throw new AppError("Esta fotografía ya no admite votos.", 409);
    await tx.insert(judgeVotes).values({
      roundId,
      entryId,
      assignmentId: assignment.id,
      score: value,
      comment,
    });
    await recordAudit(tx, null, "judging.vote_confirmed", roundId, {
      assignmentId: assignment.id,
      entryId,
      score: value,
    });
    return { score: value, comment };
  });
}

function summarize(round: Round) {
  const limit = podiumLimit(round.division);
  const finalistMode =
    limit === 1 ? "top-one" : limit === 3 ? "top-three" : "top-five";
  let medianDecision: ReturnType<typeof decide> | null = null;
  let medianError = "";
  if (round.plan.kind === "elimination") {
    try {
      medianDecision = decide(round.plan, round.totals, "median", limit);
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      medianError = error.message;
    }
  }
  return {
    cutoff:
      round.plan.kind === "elimination"
        ? median(round.totals.map((p) => p.total))
        : null,
    medianDecision,
    medianError,
    medianKeepsAll:
      medianDecision?.next?.entries.length === round.plan.entries.length,
    decision: decide(
      round.plan,
      round.totals,
      round.plan.kind === "elimination" ? finalistMode : "median",
      limit,
    ),
  };
}
function upcomingEntry(round: Round | null | undefined) {
  return round && ["open", "revealed"].includes(round.state)
    ? (round.plan.entries[round.cursor + 1] ?? null)
    : null;
}
export async function readJudging(id: string, viewer: Viewer) {
  return database().transaction(async (tx) => {
    const event = await lockEvent(tx, uuid(id));
    const assignment = await authorize(tx, event, viewer);
    const monthly = await readMonthlyAward(tx, id);
    const round = await latest(tx, event);
    const photo =
      round && ["open", "revealed"].includes(round.state)
        ? event.snapshot.find((p) => p.id === round.plan.entries[round.cursor])
        : null;
    const votes = round
      ? await tx
          .select()
          .from(judgeVotes)
          .where(eq(judgeVotes.roundId, round.id))
      : [];
    const current = votes.filter((v) => v.entryId === photo?.id);
    const divisionInfo = (await judgingDivisionInfo(tx, id)).find(
      (d) => d.division === event.activeDivision,
    );
    const panel = viewer.kind === "admin" ? await assignments(tx, id) : [];
    const [sourceEvent] = await tx
      .select({
        kind: events.kind,
        year: events.year,
        official: events.official,
      })
      .from(events)
      .where(eq(events.id, id));
    const isAnnual = sourceEvent?.kind === "annual";
    const annualInfo =
      viewer.kind === "admin" && isAnnual && event.state === "preparing"
        ? await annualReadiness(tx, sourceEvent.year)
        : null;
    const annualMedia = annualInfo
      ? annualSnapshotEntries(annualInfo).map((photo) => photo.mediaId)
      : [];
    const annualReady = await availableJudgingCopies(tx, annualMedia);
    const preparation =
      viewer.kind === "admin" && event.state === "preparing"
        ? annualInfo
          ? {
              submissionClosed: annualInfo.ready,
              photoCount: annualMedia.length,
              readyCount: annualMedia.filter((mediaId) =>
                annualReady.has(mediaId),
              ).length,
              pendingCount: 0,
              canStart: annualInfo.ready,
            }
          : await judgingPreparation(tx, id)
        : null;
    const historyVotes =
      viewer.kind === "admin"
        ? await tx
            .select({
              entryId: judgeVotes.entryId,
              assignmentId: judgeVotes.assignmentId,
              roundId: judgeVotes.roundId,
              score: judgeVotes.score,
              comment: judgeVotes.comment,
            })
            .from(judgeVotes)
            .innerJoin(judgingRounds, eq(judgeVotes.roundId, judgingRounds.id))
            .where(eq(judgingRounds.eventId, id))
        : [];
    const closed = round && ["closed", "decided"].includes(round.state);
    const sorted = closed
      ? [...round.totals].sort(
          (a, b) => b.total - a.total || a.id.localeCompare(b.id),
        )
      : [];
    const results =
      viewer.kind !== "judge" && closed
        ? {
            page: event.projectionPage,
            pages: Math.ceil(sorted.length / RESULTS_PAGE_SIZE),
            count: sorted.length,
            decided: round.state === "decided",
            photos: sorted
              .slice(
                event.projectionPage * RESULTS_PAGE_SIZE,
                (event.projectionPage + 1) * RESULTS_PAGE_SIZE,
              )
              .map((p) => ({
                id: p.id,
                total: p.total,
                roundPosition:
                  sorted.findIndex((other) => other.total === p.total) + 1,
                tied:
                  sorted.filter((other) => other.total === p.total).length > 1,
                place:
                  round.decision?.placed.find((placed) => placed.id === p.id)
                    ?.place ?? null,
                advances: round.decision?.next
                  ? round.decision.next.entries.includes(p.id)
                  : null,
              })),
          }
        : null;
    return {
      eventId: id,
      state: event.state,
      revision: event.revision,
      isAnnual,
      competitions: [...competitionsFor(sourceEvent?.kind ?? "league")],
      division: event.activeDivision,
      theme: divisionInfo?.theme ?? "",
      category: divisionInfo?.category ?? null,
      photo: photo
        ? {
            id: photo.id,
            ...(viewer.kind === "admin"
              ? {
                  title: photo.title,
                  code: photo.code,
                  label: `${photo.title} · ${photo.code}`,
                }
              : {}),
          }
        : null,
      // Lets each screen download the following photograph before it is shown.
      nextPhotoId: upcomingEntry(round),
      progress: roundProgress(round),
      results,
      monthly: monthly
        ? {
            candidates: monthly.candidates.map((entryId, index) => {
              const p = event.snapshot.find((p) => p.id === entryId)!;
              return {
                id: entryId,
                label: `Candidata ${index + 1}`,
                ...(viewer.kind === "admin"
                  ? { title: p.title, code: p.code }
                  : {}),
              };
            }),
            focusedId: monthly.focusedId,
            inspecting: monthly.inspecting,
            winnerId: monthly.winnerId,
          }
        : null,
      round: round
        ? {
            id: round.id,
            number: round.number,
            kind: round.plan.kind,
            state: round.state,
            index: round.cursor + 1,
            count: round.plan.entries.length,
          }
        : null,
      confirmed: current.length,
      revealedTotal:
        round?.state === "revealed"
          ? current.reduce((sum, v) => sum + v.score, 0)
          : null,
      bubbles:
        viewer.kind !== "projection" && round?.state === "revealed"
          ? current.map((v) => v.score).sort((a, b) => a - b)
          : [],
      judge: assignment
        ? {
            id: assignment.id,
            name: `${assignment.firstName} ${assignment.lastName}`,
          }
        : null,
      myVote: assignment
        ? (current
            .filter((v) => v.assignmentId === assignment.id)
            .map((v) => ({ score: v.score, comment: v.comment }))[0] ?? null)
        : null,
      admin:
        viewer.kind === "admin"
          ? {
              preparation: preparation
                ? {
                    ...preparation,
                    canStart:
                      preparation.submissionClosed &&
                      preparation.pendingCount === 0 &&
                      preparation.photoCount === preparation.readyCount &&
                      panel.length === 3 &&
                      panel.every((judge) => judge.joinedAt !== null),
                  }
                : null,
              panel: panel.map((p) => ({
                id: p.id,
                judgeId: p.judgeId,
                name: `${p.firstName} ${p.lastName}`,
                joined: Boolean(p.joinedAt),
                voted: current.some((v) => v.assignmentId === p.id),
                score:
                  current.find((v) => v.assignmentId === p.id)?.score ?? null,
              })),
              currentTotal: current.reduce((sum, v) => sum + v.score, 0),
              summary: round?.state === "closed" ? summarize(round) : null,
              completed: event.completed,
              canEditPanel: canEditJudgePanel(event),
              monthlyEligible:
                event.state === "active" &&
                monthlyCandidates(event).length > 0 &&
                Boolean(sourceEvent?.official),
              placements: event.placements,
              snapshot: event.snapshot.map((p) => ({
                id: p.id,
                label: p.label,
                division: p.division,
                title: p.title,
                code: p.code,
              })),
              history: (
                await tx
                  .select()
                  .from(judgingRounds)
                  .where(eq(judgingRounds.eventId, id))
                  .orderBy(judgingRounds.division, judgingRounds.number)
              ).map((r) => ({
                id: r.id,
                division: r.division,
                number: r.number,
                kind: r.plan.kind,
                state: r.state,
                totals: r.totals,
                entries: r.plan.entries,
                decision: r.decision,
                votes: historyVotes
                  .filter((v) => v.roundId === r.id)
                  .map((v) => ({
                    entryId: v.entryId,
                    assignmentId: v.assignmentId,
                    score: v.score,
                  })),
              })),
              comments: historyVotes.filter((v) => v.comment),
            }
          : null,
    };
  });
}
export type JudgingView = Awaited<ReturnType<typeof readJudging>>;
export async function judgingMedia(
  id: string,
  entryId: string,
  viewer: Viewer,
) {
  return database().transaction(async (tx) => {
    const event = await lockEvent(tx, uuid(id));
    await authorize(tx, event, viewer);
    const monthly = await readMonthlyAward(tx, id);
    if (monthly && viewer.kind !== "admin") {
      const allowed = monthly.winnerId
        ? [monthly.winnerId]
        : monthly.candidates;
      if (!allowed.includes(entryId))
        throw new AppError("Fotografía no disponible.", 403);
      const photo = event.snapshot.find((p) => p.id === uuid(entryId));
      if (!photo) throw new AppError("Fotografía no disponible.", 404);
      return photo.mediaId;
    }
    const round = await latest(tx, event);
    const active =
      round &&
      ["open", "revealed"].includes(round.state) &&
      (round.plan.entries[round.cursor] === entryId ||
        upcomingEntry(round) === entryId);
    const resultIds =
      round && ["closed", "decided"].includes(round.state)
        ? [...round.totals]
            .sort((a, b) => b.total - a.total || a.id.localeCompare(b.id))
            .slice(
              event.projectionPage * RESULTS_PAGE_SIZE,
              (event.projectionPage + 1) * RESULTS_PAGE_SIZE,
            )
            .map((p) => p.id)
        : [];
    if (
      viewer.kind !== "admin" &&
      !active &&
      !(viewer.kind === "projection" && resultIds.includes(entryId))
    )
      throw new AppError("Fotografía no disponible.", 403);
    const photo = event.snapshot.find((p) => p.id === uuid(entryId));
    if (!photo) throw new AppError("Fotografía no disponible.", 404);
    return photo.mediaId;
  });
}
