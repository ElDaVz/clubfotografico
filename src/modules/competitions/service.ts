import { randomUUID } from "node:crypto";
import { and, desc, eq, isNotNull, ne, sql, type SQL } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Transaction,
} from "../../shared/db";
import { judgingHasStarted } from "../judging/eligibility";
import { retireFiles } from "../media/service";
import { recordAudit } from "../../shared/audit";
import { AppError, text, uuid } from "../../shared/errors";
import {
  assertAdmin,
  resolveActor,
  type Claims,
} from "../authentication/service";
import { events, eventDivisions } from "./schema";
import {
  eventStatus,
  nominalPeriod,
  parseDivisions,
  parseStart,
  reason,
  revision,
  type DivisionConfig,
  type EventStatus,
} from "./rules";

export type EventView = {
  id: string;
  year: number;
  month: number;
  title: string | null;
  official: boolean;
  description: string;
  location: string;
  bannerId: string | null;
  pendingBannerId: string | null;
  bannerError: string;
  startsAt: string;
  announcedAt: string | null;
  revision: number;
  scheduleChanged: boolean;
  status: EventStatus;
  divisions: DivisionConfig[];
};

async function readEvents(where?: SQL): Promise<EventView[]> {
  const rows = await database()
    .select({
      id: events.id,
      year: events.year,
      month: events.month,
      title: events.title,
      official: events.official,
      description: events.description,
      location: events.location,
      bannerId: events.bannerId,
      pendingBannerId: events.pendingBannerId,
      bannerError: events.bannerError,
      startsAt: events.startsAt,
      announcedAt: events.announcedAt,
      revision: events.revision,
      scheduleChanged: events.scheduleChanged,
      division: eventDivisions.division,
      theme: eventDivisions.theme,
      category: eventDivisions.category,
      now: sql<Date>`clock_timestamp()`,
    })
    .from(events)
    .innerJoin(eventDivisions, eq(events.id, eventDivisions.eventId))
    .where(where)
    .orderBy(
      desc(events.year),
      desc(events.month),
      desc(events.startsAt),
      events.id,
      eventDivisions.division,
    );
  const grouped = new Map<string, EventView>();
  for (const row of rows) {
    let event = grouped.get(row.id);
    if (!event) {
      event = {
        id: row.id,
        year: row.year,
        month: row.month,
        title: row.title,
        official: row.official,
        description: row.description,
        location: row.location,
        bannerId: row.bannerId,
        pendingBannerId: row.pendingBannerId,
        bannerError: row.bannerError,
        startsAt: row.startsAt.toISOString(),
        announcedAt: row.announcedAt?.toISOString() ?? null,
        revision: row.revision,
        scheduleChanged: row.scheduleChanged,
        status: eventStatus(
          row.announcedAt,
          row.startsAt,
          new Date(row.now).getTime(),
        ),
        divisions: [],
      };
      grouped.set(row.id, event);
    }
    event.divisions.push({
      division: row.division,
      theme: row.theme,
      category: row.category,
    });
  }
  return [...grouped.values()];
}
async function authorizeRead(claims: Claims, administration: boolean) {
  if (administration) return assertAdmin(claims);
  const actor = await resolveActor(claims);
  if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
  return actor;
}
export async function listEvents(claims: Claims, administration = false) {
  await authorizeRead(claims, administration);
  return readEvents(administration ? undefined : isNotNull(events.announcedAt));
}
export async function eventDetails(
  claims: Claims,
  input: unknown,
  administration = false,
) {
  const id = uuid(input);
  await authorizeRead(claims, administration);
  const [event] = await readEvents(
    and(
      eq(events.id, id),
      administration ? undefined : isNotNull(events.announcedAt),
    ),
  );
  if (!event) throw new AppError("Evento no encontrado.", 404);
  return event;
}
async function clock(tx: Transaction) {
  const result = await tx.execute<{ now: Date }>(
    sql`SELECT clock_timestamp() AS now`,
  );
  return new Date(result.rows[0].now);
}
export async function lockedEvent(
  tx: Transaction,
  input: unknown,
  expected: unknown,
) {
  const id = uuid(input);
  const version = revision(expected);
  const [event] = await tx
    .select()
    .from(events)
    .where(eq(events.id, id))
    .for("update");
  if (!event) throw new AppError("Evento no encontrado.", 404);
  if (event.revision !== version)
    throw new AppError(
      "El evento cambió. Recarga la página antes de continuar.",
      409,
    );
  return event;
}
type DraftInput = {
  title: unknown;
  year: unknown;
  month: unknown;
  startsAt: unknown;
  divisions: unknown;
  reason?: unknown;
  description?: unknown;
  location?: unknown;
  periodChoice?: unknown;
  reviewedOfficialId?: unknown;
  reviewedOfficialRevision?: unknown;
};
function parseDraft(input: DraftInput) {
  return {
    ...nominalPeriod(input.year, input.month),
    description: optionalText(input.description, 2000),
    location: optionalText(input.location, 300),
    title: text(
      typeof input.title === "string" ? input.title.trim() : input.title,
      "Título del evento",
      120,
    ),
    startsAt: parseStart(input.startsAt),
    divisions: parseDivisions(input.divisions),
  };
}
export async function createEvent(claims: Claims, input: DraftInput) {
  const draft = parseDraft(input);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const id = randomUUID();
    const official = await choosePeriod(tx, actor.id, draft, input, id);
    const [created] = await tx
      .insert(events)
      .values({
        id,
        year: draft.year,
        month: draft.month,
        title: draft.title,
        description: draft.description,
        location: draft.location,
        official,
        startsAt: draft.startsAt,
        createdBy: actor.id,
        scheduleChanged: false,
      })
      .returning();
    await tx
      .insert(eventDivisions)
      .values(
        draft.divisions.map((config) => ({ ...config, eventId: created.id })),
      );
    await recordAudit(tx, actor.id, "event.created", created.id, {
      year: draft.year,
      month: draft.month,
      title: draft.title,
      official: created.official,
      reviewedOfficialId:
        typeof input.reviewedOfficialId === "string"
          ? input.reviewedOfficialId
          : "",
      startsAt: draft.startsAt.toISOString(),
      revision: 1,
    });
    return { id: created.id };
  });
}
export async function updateDraft(
  claims: Claims,
  input: DraftInput & { id: unknown; revision: unknown },
) {
  const draft = parseDraft(input);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const existing = await lockedEvent(tx, input.id, input.revision);
    if (existing.announcedAt)
      throw new AppError(
        "Las temáticas, categorías y el mes quedan bloqueados al anunciar.",
        409,
      );
    const scheduleChanged =
      existing.startsAt.getTime() !== draft.startsAt.getTime();
    const changeReason = scheduleChanged ? reason(input.reason) : "";
    const official =
      existing.year === draft.year && existing.month === draft.month
        ? existing.official
        : await choosePeriod(tx, actor.id, draft, input, existing.id);
    const nextRevision = existing.revision + 1;
    await tx
      .update(events)
      .set({
        year: draft.year,
        month: draft.month,
        title: draft.title,
        description: draft.description,
        location: draft.location,
        official,
        startsAt: draft.startsAt,
        revision: nextRevision,
        scheduleChanged: existing.scheduleChanged || scheduleChanged,
      })
      .where(eq(events.id, existing.id));
    const previous = await tx
      .select()
      .from(eventDivisions)
      .where(eq(eventDivisions.eventId, existing.id));
    for (const config of draft.divisions) {
      const old = previous.find((item) => item.division === config.division)!;
      await tx
        .update(eventDivisions)
        .set({ theme: config.theme, category: config.category })
        .where(
          and(
            eq(eventDivisions.eventId, existing.id),
            eq(eventDivisions.division, config.division),
          ),
        );
      if (old.theme !== config.theme || old.category !== config.category)
        await recordAudit(tx, actor.id, "event.division_updated", existing.id, {
          division: config.division,
          previousTheme: old.theme,
          theme: config.theme,
          previousCategory: old.category ?? "",
          category: config.category ?? "",
          revision: nextRevision,
        });
    }
    await recordAudit(tx, actor.id, "event.draft_updated", existing.id, {
      previousTitle: existing.title ?? "",
      title: draft.title,
      previousOfficial: existing.official,
      official,
      reviewedOfficialId:
        typeof input.reviewedOfficialId === "string"
          ? input.reviewedOfficialId
          : "",
      previousYear: existing.year,
      previousMonth: existing.month,
      year: draft.year,
      month: draft.month,
      previousStartsAt: existing.startsAt.toISOString(),
      startsAt: draft.startsAt.toISOString(),
      reason: changeReason,
      revision: nextRevision,
    });
  });
}
export async function announceEvent(
  claims: Claims,
  input: { id: unknown; revision: unknown },
) {
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (event.announcedAt)
      throw new AppError("El evento ya fue anunciado.", 409);
    if (event.pendingBannerId)
      throw new AppError("Espera a que termine de prepararse el banner.", 409);
    const configs = await tx
      .select()
      .from(eventDivisions)
      .where(eq(eventDivisions.eventId, event.id));
    if (
      !event.title?.trim() ||
      configs.length !== 4 ||
      configs.some((config) => !config.theme.trim() || !config.category)
    )
      throw new AppError(
        "Completa el título y las cuatro temáticas y categorías antes de anunciar.",
      );
    const now = await clock(tx);
    if (event.startsAt <= now)
      throw new AppError("El inicio debe estar en el futuro para anunciar.");
    await tx
      .update(events)
      .set({ announcedAt: now, revision: event.revision + 1 })
      .where(eq(events.id, event.id));
    await recordAudit(tx, actor.id, "event.announced", event.id, {
      announcedAt: now.toISOString(),
      revision: event.revision + 1,
    });
  });
}
export async function rescheduleEvent(
  claims: Claims,
  input: { id: unknown; revision: unknown; startsAt: unknown; reason: unknown },
) {
  const startsAt = parseStart(input.startsAt);
  const changeReason = reason(input.reason);
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (!event.announcedAt)
      throw new AppError("Edita el borrador para cambiar su horario.", 409);
    const now = await clock(tx);
    if (event.startsAt <= now)
      throw new AppError("La convocatoria ya cerró; no puede reabrirse.", 409);
    if (startsAt <= now)
      throw new AppError("El nuevo horario debe estar en el futuro.");
    if (startsAt.getTime() === event.startsAt.getTime())
      throw new AppError("Selecciona un horario diferente.");
    await tx
      .update(events)
      .set({ startsAt, revision: event.revision + 1, scheduleChanged: true })
      .where(eq(events.id, event.id));
    await recordAudit(tx, actor.id, "event.rescheduled", event.id, {
      previousStartsAt: event.startsAt.toISOString(),
      startsAt: startsAt.toISOString(),
      reason: changeReason,
      revision: event.revision + 1,
    });
  });
}

export async function deleteDraft(
  claims: Claims,
  input: { id: unknown; revision: unknown },
) {
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (event.announcedAt)
      throw new AppError(
        "Solo puedes eliminar competencias que todavía son borradores.",
        409,
      );
    await recordAudit(tx, actor.id, "event.deleted", event.id, {
      year: event.year,
      month: event.month,
      startsAt: event.startsAt.toISOString(),
      revision: event.revision,
    });
    await retireFiles(tx, [event.bannerId, event.pendingBannerId]);
    await tx.delete(eventDivisions).where(eq(eventDivisions.eventId, event.id));
    await tx.delete(events).where(eq(events.id, event.id));
  });
}

export async function renameEvent(
  claims: Claims,
  input: { id: unknown; revision: unknown; title: unknown },
) {
  const title = text(
    typeof input.title === "string" ? input.title.trim() : input.title,
    "Título del evento",
    120,
  );
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (event.title === title)
      throw new AppError("Ingresa un título diferente.");
    await tx
      .update(events)
      .set({ title, revision: event.revision + 1 })
      .where(eq(events.id, event.id));
    await recordAudit(tx, actor.id, "event.renamed", event.id, {
      previousTitle: event.title ?? "",
      title,
      revision: event.revision + 1,
    });
  });
}

export async function judgingDivisionInfo(tx: Transaction, eventId: string) {
  return tx
    .select({
      division: eventDivisions.division,
      theme: eventDivisions.theme,
      category: eventDivisions.category,
    })
    .from(eventDivisions)
    .where(eq(eventDivisions.eventId, eventId));
}

function optionalText(value: unknown, max: number) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string" || value.trim().length > max)
    throw new AppError("Información del evento inválida.");
  return value.trim();
}
async function choosePeriod(
  tx: Transaction,
  actorId: string,
  period: { year: number; month: number },
  input: Pick<
    DraftInput,
    "periodChoice" | "reviewedOfficialId" | "reviewedOfficialRevision"
  >,
  targetId?: string,
) {
  const [current] = await tx
    .select()
    .from(events)
    .where(
      and(
        eq(events.year, period.year),
        eq(events.month, period.month),
        eq(events.official, true),
        targetId ? ne(events.id, targetId) : undefined,
      ),
    )
    .for("update");
  if (!current) {
    if (input.reviewedOfficialId)
      throw new AppError(
        "La competencia oficial cambió. Recarga para revisar la selección.",
        409,
      );
    return true;
  }
  if (
    !["keep", "replace"].includes(String(input.periodChoice)) ||
    input.reviewedOfficialId !== current.id ||
    input.reviewedOfficialRevision !== current.revision
  )
    throw new AppError(
      "Ya existe una competencia oficial para ese mes. Recarga y confirma cuál contará para la liga.",
      409,
    );
  if (input.periodChoice === "keep") return false;
  if (
    await judgingHasStarted(tx, [current.id, ...(targetId ? [targetId] : [])])
  )
    throw new AppError(
      "No se puede sustituir la competencia oficial después de iniciar el juzgamiento.",
      409,
    );
  await tx
    .update(events)
    .set({ official: false, revision: current.revision + 1 })
    .where(eq(events.id, current.id));
  await recordAudit(tx, actorId, "event.official_replaced", current.id, {
    year: period.year,
    month: period.month,
    revision: current.revision + 1,
    replacementId: targetId!,
  });
  return true;
}
export async function selectOfficialEvent(
  claims: Claims,
  input: {
    id: unknown;
    revision: unknown;
    reviewedOfficialId?: unknown;
    reviewedOfficialRevision?: unknown;
  },
) {
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (event.official)
      throw new AppError("Esta competencia ya es oficial.", 409);
    if (await judgingHasStarted(tx, [event.id]))
      throw new AppError("El juzgamiento ya comenzó.", 409);
    await choosePeriod(
      tx,
      actor.id,
      event,
      { ...input, periodChoice: "replace" },
      event.id,
    );
    await tx
      .update(events)
      .set({ official: true, revision: event.revision + 1 })
      .where(eq(events.id, event.id));
    await recordAudit(tx, actor.id, "event.official_selected", event.id, {
      year: event.year,
      month: event.month,
      revision: event.revision + 1,
      previousId:
        typeof input.reviewedOfficialId === "string"
          ? input.reviewedOfficialId
          : "",
    });
  });
}

// Public information deliberately excludes pending media, revisions and private data.
export async function publicEvents(id?: string) {
  const rows = await readEvents(
    and(
      isNotNull(events.announcedAt),
      id ? eq(events.id, uuid(id)) : undefined,
    ),
  );
  return rows.map(
    ({
      id,
      title,
      startsAt,
      year,
      month,
      description,
      location,
      bannerId,
      official,
    }) => ({
      id,
      title,
      startsAt,
      year,
      month,
      description,
      location,
      bannerId,
      official,
    }),
  );
}
