import { and, eq } from "drizzle-orm";
import { identityTransaction, type Connection } from "../../shared/db";
import {
  assertAdmin,
  resolveActor,
  type Claims,
} from "../authentication/service";
import { AppError, text, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { members } from "../membership/schema";
import { events } from "../competitions/schema";
import { divisions, type Division } from "../competitions/rules";
import { finishedJudging, authorComments } from "../judging/results";
import { entryPreviewFiles } from "../competitions/results";
import { leaguePhotos, leaguePostings, pointMovements } from "./schema";
import {
  integerDelta,
  parseFilters,
  rankMembers,
  reviewedRevision,
  type Filters,
  type RankingInput,
} from "./rules";
import { postFinishedEvent, previewPosting } from "./posting";

export async function readTable(
  claims: Claims,
  input: Record<string, unknown>,
) {
  return identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    return tableData(tx, parseFilters(input));
  });
}

async function activeMember(claims: Claims, connection: Connection) {
  const actor = await resolveActor(claims, connection);
  if (actor?.role !== "member" || !actor.memberId)
    throw new AppError("Ingresa con una membresía activa.", 403);
  return { ...actor, memberId: actor.memberId };
}

export async function readMemberTable(
  claims: Claims,
  input: Record<string, unknown>,
) {
  return identityTransaction(async (tx) => {
    const actor = await activeMember(claims, tx);
    const filters = parseFilters({
      ...input,
      division: input.division ?? actor.division,
    });
    const data = await tableData(tx, filters);
    // Whitelist before serialization: administrative movements must never reach a member client.
    const rankings = data.rankings.map((row) => ({
      name: row.name,
      rank: row.rank,
      divisions: row.divisions,
      isMe: row.memberId === actor.memberId,
      participation: row.participation,
      placement: row.placement,
      monthlyBonus: row.monthlyBonus,
      adjustments: row.adjustments,
      total: row.total,
      monthlyWins: row.monthlyWins,
      places: row.places,
    }));
    const personal = rankings.find((row) => row.isMe) ?? null;
    const own = data.photos.filter(
      (photo) => photo.memberId === actor.memberId,
    );
    const previews = await entryPreviewFiles(
      tx,
      own.map((photo) => photo.id),
    );
    return {
      filters,
      member: { name: actor.name, division: actor.division },
      rankings,
      personal,
      distanceToFirst: personal
        ? (rankings[0]?.total ?? personal.total) - personal.total
        : null,
      photos: own.map((photo) => ({
        id: photo.id,
        title: photo.title,
        eventTitle: photo.eventTitle,
        year: photo.year,
        month: photo.month,
        division: photo.division,
        category: photo.category,
        place: photo.place,
        participation: photo.participation,
        placement: photo.placement,
        monthlyBonus: photo.monthlyBonus,
        adjustments: photo.adjustments,
        total: photo.total,
        previewUrl: previews.get(photo.id)
          ? `/api/submissions/${previews.get(photo.id)}/file`
          : null,
      })),
    };
  });
}
export type MemberTableView = Awaited<ReturnType<typeof readMemberTable>>;

// Same calculation as the member's default league view, reduced to the one
// number the account summary may show.
export async function readMemberPoints(claims: Claims) {
  return identityTransaction(async (tx) => {
    const actor = await activeMember(claims, tx);
    const data = await tableData(
      tx,
      parseFilters({ division: actor.division ?? undefined }),
    );
    const personal = data.rankings.find(
      (row) => row.memberId === actor.memberId,
    );
    return { total: personal?.total ?? 0 };
  });
}

export async function readMemberComments(claims: Claims, input: unknown) {
  return identityTransaction(async (tx) => {
    const actor = await activeMember(claims, tx);
    const id = uuid(input);
    const [photo] = await tx
      .select({ eventId: leaguePhotos.eventId })
      .from(leaguePhotos)
      .innerJoin(
        leaguePostings,
        eq(leaguePostings.eventId, leaguePhotos.eventId),
      )
      .where(
        and(eq(leaguePhotos.id, id), eq(leaguePhotos.memberId, actor.memberId)),
      );
    if (!photo) throw new AppError("Comentarios no disponibles.", 404);
    const comments = await authorComments(tx, photo.eventId, id);
    if (!comments) throw new AppError("Comentarios no disponibles.", 404);
    return { rounds: comments };
  });
}
export type MemberCommentsView = Awaited<ReturnType<typeof readMemberComments>>;
async function tableData(connection: Connection, filters: Filters) {
  const rows = await connection
    .select({
      photo: leaguePhotos,
      movement: pointMovements,
      name: members.name,
      eventTitle: events.title,
      ruleVersion: leaguePostings.ruleVersion,
      sourceRevision: leaguePostings.sourceRevision,
    })
    .from(leaguePhotos)
    .innerJoin(pointMovements, eq(pointMovements.photoId, leaguePhotos.id))
    .innerJoin(members, eq(members.id, leaguePhotos.memberId))
    .innerJoin(events, eq(events.id, leaguePhotos.eventId))
    .innerJoin(leaguePostings, eq(leaguePostings.eventId, leaguePhotos.eventId))
    .where(
      and(
        eq(leaguePhotos.year, filters.year),
        filters.month ? eq(leaguePhotos.month, filters.month) : undefined,
        filters.division
          ? eq(leaguePhotos.division, filters.division)
          : undefined,
        filters.category
          ? eq(leaguePhotos.category, filters.category)
          : undefined,
      ),
    )
    .orderBy(
      leaguePhotos.month,
      leaguePhotos.id,
      pointMovements.createdAt,
      pointMovements.id,
    );
  type Photo = typeof leaguePhotos.$inferSelect & {
    name: string;
    eventTitle: string | null;
    ruleVersion: string;
    sourceRevision: number;
    participation: number;
    placement: number;
    monthlyBonus: number;
    adjustments: number;
    total: number;
    movements: (typeof pointMovements.$inferSelect)[];
  };
  const photos = new Map<string, Photo>();
  for (const {
    photo,
    movement,
    name,
    eventTitle,
    ruleVersion,
    sourceRevision,
  } of rows) {
    let item = photos.get(photo.id);
    if (!item) {
      item = {
        ...photo,
        name,
        eventTitle,
        ruleVersion,
        sourceRevision,
        participation: 0,
        placement: 0,
        monthlyBonus: 0,
        adjustments: 0,
        total: 0,
        movements: [],
      };
      photos.set(photo.id, item);
    }
    item.movements.push(movement);
    item.total += movement.delta;
    if (movement.kind === "participation") item.participation += movement.delta;
    else if (movement.kind === "placement") item.placement += movement.delta;
    else if (movement.kind === "monthly") item.monthlyBonus += movement.delta;
    else item.adjustments += movement.delta;
  }
  const people = new Map<string, RankingInput>();
  const memberDivisions = new Map<string, Set<Division>>();
  for (const photo of photos.values()) {
    let person = people.get(photo.memberId);
    if (!person) {
      person = {
        memberId: photo.memberId,
        name: photo.name,
        participation: 0,
        placement: 0,
        monthlyBonus: 0,
        monthlyWins: 0,
        adjustments: 0,
        total: 0,
        places: [0, 0, 0, 0, 0],
      };
      people.set(photo.memberId, person);
    }
    const historicalDivisions =
      memberDivisions.get(photo.memberId) ?? new Set<Division>();
    historicalDivisions.add(photo.division);
    memberDivisions.set(photo.memberId, historicalDivisions);
    person.participation += photo.participation;
    person.placement += photo.placement;
    person.monthlyBonus += photo.monthlyBonus;
    if (photo.movements.some((m) => m.kind === "monthly")) person.monthlyWins++;
    person.adjustments += photo.adjustments;
    person.total += photo.total;
    if (photo.place) person.places[photo.place - 1]++;
    if (!Number.isSafeInteger(person.total))
      throw new AppError(
        "El acumulado excede el límite de cálculo seguro.",
        409,
      );
  }
  const sourceEvents = await connection
    .select({ id: events.id, title: events.title, month: events.month })
    .from(events)
    .where(
      and(
        eq(events.official, true),
        eq(events.year, filters.year),
        filters.month ? eq(events.month, filters.month) : undefined,
      ),
    );
  const finished = new Map(
    (await finishedJudging(connection)).map((event) => [
      event.eventId,
      event.revision,
    ]),
  );
  const postings = new Set(
    (
      await connection
        .select({ id: leaguePostings.eventId })
        .from(leaguePostings)
    ).map((p) => p.id),
  );
  const history = sourceEvents
    .filter((event) => finished.has(event.id) && !postings.has(event.id))
    .map((event) => ({ ...event, revision: finished.get(event.id)! }));
  // A winner can be outside the current division/category filter.
  const resolvedMonthlyEvents = new Set(
    (
      await connection
        .select({ eventId: leaguePhotos.eventId })
        .from(leaguePhotos)
        .innerJoin(pointMovements, eq(pointMovements.photoId, leaguePhotos.id))
        .where(eq(pointMovements.kind, "monthly"))
    ).map((p) => p.eventId),
  );
  const pendingMonthlyEvents = new Set(
    [...photos.values()]
      .filter((p) => p.place === 1 && !resolvedMonthlyEvents.has(p.eventId))
      .map((p) => p.eventId),
  ).size;
  return {
    filters,
    rankings: rankMembers([...people.values()]).map((row) => ({
      ...row,
      divisions: divisions.filter((division) =>
        memberDivisions.get(row.memberId)?.has(division),
      ),
    })),
    photos: [...photos.values()],
    history,
    pendingMonthlyEvents,
  };
}
/** Final standings of one division, plus finished jornadas missing their points. */
export async function seasonStandings(
  connection: Connection,
  year: number,
  division: Division,
) {
  const { rankings, history } = await tableData(connection, { year, division });
  return { rankings, unposted: history.length };
}
export type TableView = Awaited<ReturnType<typeof readTable>>;

export async function reviewHistory(claims: Claims, id: unknown) {
  const eventId = uuid(id);
  return identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    return previewPosting(tx, eventId);
  });
}
export async function incorporateHistory(
  claims: Claims,
  input: { eventId: unknown; revision: unknown },
) {
  const id = uuid(input.eventId),
    version = reviewedRevision(input.revision);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    return postFinishedEvent(tx, id, actor.id, version);
  });
}
export type AdjustmentInput = {
  photoId: unknown;
  operationId: unknown;
  revision: unknown;
  delta?: unknown;
  reason: unknown;
  reversesId?: unknown;
};
export async function adjustPoints(claims: Claims, input: AdjustmentInput) {
  const photoId = uuid(input.photoId),
    operationId = uuid(input.operationId),
    version = reviewedRevision(input.revision);
  const reason = text(input.reason, "Motivo", 500);
  const reversesId =
    input.reversesId === undefined ? null : uuid(input.reversesId);
  const requestedDelta = reversesId ? undefined : integerDelta(input.delta);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const [prior] = await tx
      .select()
      .from(pointMovements)
      .where(eq(pointMovements.operationId, operationId));
    if (prior) {
      if (
        prior.actorId !== actor.id ||
        prior.photoId !== photoId ||
        prior.reason !== reason ||
        prior.reviewedRevision !== version ||
        prior.reversesId !== reversesId ||
        (!reversesId && prior.delta !== requestedDelta)
      )
        throw new AppError(
          "El identificador de operación ya se utilizó para otro ajuste.",
          409,
        );
      return { id: prior.id, alreadyApplied: true };
    }
    const [photo] = await tx
      .select()
      .from(leaguePhotos)
      .where(eq(leaguePhotos.id, photoId))
      .for("update");
    if (!photo) throw new AppError("Fotografía sin puntos registrados.", 404);
    if (photo.revision !== version)
      throw new AppError(
        "Los puntos cambiaron. Recarga el desglose antes de ajustar.",
        409,
      );
    const movements = await tx
      .select()
      .from(pointMovements)
      .where(eq(pointMovements.photoId, photoId));
    let delta = requestedDelta!;
    if (reversesId) {
      const target = movements.find((movement) => movement.id === reversesId);
      if (
        !target ||
        target.kind !== "adjustment" ||
        movements.some((m) => m.reversesId === reversesId)
      )
        throw new AppError(
          "Solo se puede compensar una vez un ajuste manual original.",
          409,
        );
      delta = -target.delta;
    }
    const total =
      movements.reduce((sum, movement) => sum + movement.delta, 0) + delta;
    if (total < 0 || !Number.isSafeInteger(total))
      throw new AppError(
        "El ajuste no puede dejar negativos los puntos de la fotografía.",
        409,
      );
    const [created] = await tx
      .insert(pointMovements)
      .values({
        photoId,
        operationId,
        kind: reversesId ? "reversal" : "adjustment",
        delta,
        reason,
        actorId: actor.id,
        reviewedRevision: version,
        reversesId,
      })
      .returning();
    await tx
      .update(leaguePhotos)
      .set({ revision: photo.revision + 1 })
      .where(eq(leaguePhotos.id, photoId));
    await recordAudit(tx, actor.id, "standings.adjusted", photoId, {
      movementId: created.id,
      delta,
      reason,
      revision: photo.revision + 1,
      reversesId: reversesId ?? "",
    });
    return { id: created.id, alreadyApplied: false };
  });
}
