import { and, eq, sql } from "drizzle-orm";
import {
  database,
  identityTransaction,
  type Transaction,
} from "../../shared/db";
import { AppError, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { resolveActor, type Claims } from "../authentication/service";
import { members } from "../membership/schema";
import {
  allocateFile,
  pendingTitles,
  markAccepted,
  acknowledgeFile,
  claimTransfer,
  fileRecord,
  originalRetention,
  retireFiles,
  transferFile,
} from "../media/service";
import { photoDetails } from "../media/rules";
import { entries } from "./entries-schema";
import { mediaFiles } from "../media/schema";
import { events } from "./schema";

async function actorFor(tx: Transaction, claims: Claims, ownerId: string) {
  const actor = await resolveActor(claims, tx);
  if (!actor || (actor.role !== "admin" && actor.memberId !== ownerId))
    throw new AppError("No tienes acceso a estas fotografías.", 403);
  return actor;
}
async function openOwner(
  tx: Transaction,
  claims: Claims,
  eventId: string,
  ownerId: string,
  completedAt?: Date,
) {
  const actor = await actorFor(tx, claims, ownerId);
  const [owner] = await tx
    .select()
    .from(members)
    .where(eq(members.id, ownerId));
  if (!owner?.active) throw new AppError("El socio debe estar activo.", 403);
  const [event] = await tx
    .select()
    .from(events)
    .where(eq(events.id, eventId))
    .for("update");
  if (!event?.announcedAt)
    throw new AppError("Convocatoria no encontrada.", 404);
  if (event.kind === "annual")
    throw new AppError(
      "En la jornada anual no se pueden subir ni modificar fotografías; participan automáticamente las ganadoras de la temporada.",
      409,
    );
  const clock = await tx.execute<{ now: Date }>(
    sql`SELECT clock_timestamp() AS now`,
  );
  if (event.startsAt <= (completedAt ?? new Date(clock.rows[0].now)))
    throw new AppError(
      "La convocatoria cerró. No puedes modificar fotografías.",
      409,
    );
  return { actor, owner, event };
}
async function reviewed(
  tx: Transaction,
  input: { id: unknown; revision: unknown },
) {
  const [entry] = await tx
    .select()
    .from(entries)
    .where(eq(entries.id, uuid(input.id)))
    .for("update");
  if (!entry) throw new AppError("Participación no encontrada.", 404);
  if (entry.revision !== input.revision)
    throw new AppError(
      "La fotografía cambió. Recarga antes de continuar.",
      409,
    );
  return entry;
}
export async function reserveSubmission(
  claims: Claims,
  input: {
    eventId: unknown;
    memberId: unknown;
    slot: unknown;
    revision: unknown;
    title: unknown;
    technical?: unknown;
  },
) {
  const eventId = uuid(input.eventId),
    memberId = uuid(input.memberId);
  const slot = Number(input.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > 4)
    throw new AppError("Selecciona uno de los cuatro espacios.");
  photoDetails(input);
  return identityTransaction(async (tx) => {
    const { actor, owner } = await openOwner(tx, claims, eventId, memberId);
    const previous = await tx
      .select()
      .from(entries)
      .where(and(eq(entries.eventId, eventId), eq(entries.memberId, memberId)))
      .orderBy(entries.slot);
    let entry = previous.find((row) => row.slot === slot);
    if ((entry?.revision ?? 0) !== input.revision)
      throw new AppError("El espacio cambió. Recarga antes de continuar.", 409);
    if (entry?.pendingId)
      throw new AppError(
        "Espera a que termine la transferencia anterior o retira la fotografía.",
        409,
      );
    const file = await allocateFile(tx, input);
    if (entry) {
      [entry] = await tx
        .update(entries)
        .set({ pendingId: file.id, revision: entry.revision + 1, error: "" })
        .where(eq(entries.id, entry.id))
        .returning();
    } else {
      [entry] = await tx
        .insert(entries)
        .values({
          eventId,
          memberId,
          slot,
          division: previous[0]?.division ?? owner.division,
          pendingId: file.id,
        })
        .returning();
    }
    await recordAudit(tx, actor.id, "submission.reserved", entry.id, {
      ownerId: memberId,
      eventId,
      fileId: file.id,
      slot,
      revision: entry.revision,
    });
    return { id: entry.id, fileId: file.id, revision: entry.revision };
  });
}
export async function uploadSubmission(
  claims: Claims,
  fileInput: unknown,
  body: ReadableStream<Uint8Array>,
  size: unknown,
) {
  const id = uuid(fileInput);
  await identityTransaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(entries)
      .where(eq(entries.pendingId, id));
    if (!entry) throw new AppError("Transferencia no encontrada.", 404);
    await openOwner(tx, claims, entry.eventId, entry.memberId);
    await claimTransfer(tx, id);
  });
  try {
    const info = await transferFile(id, body, size);
    // Capture trusted completion immediately after the storage acknowledgement,
    // before waiting for roster/event locks. Never accept a client timestamp.
    const clock = await database().execute<{ now: Date }>(
      sql`SELECT clock_timestamp() AS now`,
    );
    const receivedAt = new Date(clock.rows[0].now);
    await identityTransaction(async (tx) => {
      const [entry] = await tx
        .select()
        .from(entries)
        .where(eq(entries.pendingId, id));
      if (!entry)
        throw new AppError("La transferencia ya no está vigente.", 409);
      await openOwner(tx, claims, entry.eventId, entry.memberId, receivedAt);
      await acknowledgeFile(tx, id, receivedAt, info);
    });
  } catch (error) {
    await rejectSubmission(
      id,
      error instanceof AppError
        ? error.message
        : "No fue posible completar la transferencia. Intenta otra vez.",
    );
    throw error;
  }
}
export async function editSubmission(
  claims: Claims,
  input: {
    id: unknown;
    revision: unknown;
    title: unknown;
    technical?: unknown;
  },
) {
  const details = photoDetails(input);
  return identityTransaction(async (tx) => {
    const entry = await reviewed(tx, input);
    const { actor } = await openOwner(
      tx,
      claims,
      entry.eventId,
      entry.memberId,
    );
    if (!entry.mediaId || entry.pendingId)
      throw new AppError("Espera a que la fotografía esté lista.", 409);
    await tx
      .update(entries)
      .set({ ...details, revision: entry.revision + 1 })
      .where(eq(entries.id, entry.id));
    await recordAudit(tx, actor.id, "submission.edited", entry.id, {
      ownerId: entry.memberId,
      revision: entry.revision + 1,
    });
  });
}
export async function withdrawSubmission(
  claims: Claims,
  input: { id: unknown; revision: unknown },
) {
  return identityTransaction(async (tx) => {
    const entry = await reviewed(tx, input);
    const { actor } = await openOwner(
      tx,
      claims,
      entry.eventId,
      entry.memberId,
    );
    if (!entry.mediaId && !entry.pendingId)
      throw new AppError("Este espacio ya está vacío.", 409);
    await retireFiles(tx, [entry.mediaId, entry.pendingId]);
    await tx
      .update(entries)
      .set({
        mediaId: null,
        pendingId: null,
        title: "",
        technical: {},
        error: "",
        revision: entry.revision + 1,
      })
      .where(eq(entries.id, entry.id));
    await recordAudit(tx, actor.id, "submission.withdrawn", entry.id, {
      ownerId: entry.memberId,
      revision: entry.revision + 1,
    });
  });
}
export async function rejectSubmission(id: string, message: string) {
  await identityTransaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(entries)
      .where(eq(entries.pendingId, id));
    if (entry) {
      await tx
        .update(entries)
        .set({ pendingId: null, error: message, revision: entry.revision + 1 })
        .where(eq(entries.id, entry.id));
      await recordAudit(tx, null, "submission.rejected", entry.id, {
        ownerId: entry.memberId,
        fileId: id,
      });
    }
    await retireFiles(tx, [id]);
  });
}
export async function acceptSubmission(
  id: string,
  dimensions: { width: number; height: number },
) {
  return identityTransaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(entries)
      .where(eq(entries.pendingId, id));
    const file = await fileRecord(tx, id);
    if (!entry || file.state !== "processing") {
      await retireFiles(tx, [id]);
      return;
    }
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, entry.eventId))
      .for("update");
    if (!file.receivedAt || file.receivedAt >= event.startsAt)
      throw new AppError("La fotografía llegó después del cierre.", 409);
    const peers = await tx
      .select()
      .from(entries)
      .where(
        and(
          eq(entries.eventId, entry.eventId),
          eq(entries.memberId, entry.memberId),
        ),
      );
    for (const peer of peers)
      if (peer.mediaId && peer.id !== entry.id) {
        const other = await fileRecord(tx, peer.mediaId);
        if (other.hash === file.hash)
          throw new AppError(
            "Esta fotografía ya está inscrita en otro espacio.",
            409,
          );
      }
    await retireFiles(tx, [entry.mediaId]);
    // Media owns its lifecycle update through its service.
    await markAccepted(tx, id, dimensions);
    await tx
      .update(entries)
      .set({
        mediaId: id,
        pendingId: null,
        title: file.title,
        technical: file.technical,
        error: "",
        revision: entry.revision + 1,
      })
      .where(eq(entries.id, entry.id));
    await recordAudit(tx, null, "submission.accepted", entry.id, {
      ownerId: entry.memberId,
      fileId: id,
      revision: entry.revision + 1,
    });
  });
}
export async function listSubmissions(
  claims: Claims,
  eventInput: unknown,
  memberInput?: unknown,
) {
  const eventId = uuid(eventInput);
  return identityTransaction(async (tx) => {
    const actor = await resolveActor(claims, tx);
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    const owner = memberInput ? uuid(memberInput) : actor.memberId;
    if (actor.role !== "admin" && owner !== actor.memberId)
      throw new AppError("Acceso denegado.", 403);
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId));
    if (!event || !event.announcedAt)
      throw new AppError("Convocatoria no encontrada.", 404);
    const rows = await tx
      .select({ entry: entries, name: members.name })
      .from(entries)
      .innerJoin(members, eq(members.id, entries.memberId))
      .where(
        and(
          eq(entries.eventId, eventId),
          owner ? eq(entries.memberId, owner) : undefined,
        ),
      )
      .orderBy(members.name, entries.slot);
    const titles = await pendingTitles(
      tx,
      rows.flatMap(({ entry }) => (entry.pendingId ? [entry.pendingId] : [])),
    );
    const originals = await originalRetention(
      tx,
      rows.flatMap(({ entry }) => (entry.mediaId ? [entry.mediaId] : [])),
    );
    const result = [];
    for (const { entry, name } of rows) {
      const pending = Boolean(entry.pendingId);
      result.push({
        ...entry,
        name,
        status: pending
          ? "processing"
          : entry.mediaId
            ? "ready"
            : entry.error
              ? "error"
              : "empty",
        original: entry.mediaId ? (originals.get(entry.mediaId) ?? null) : null,
        pendingTitle: entry.pendingId
          ? (titles.get(entry.pendingId) ?? null)
          : null,
      });
    }
    return result;
  });
}
export type OwnEntry = {
  eventId: string;
  slot: number;
  mediaId: string | null;
  pendingId: string | null;
  status: "processing" | "ready" | "error" | "empty";
};
// Owner-scoped projection for member pages: never exposes another member's
// slots or judging data.
export async function listOwnEntries(claims: Claims) {
  return identityTransaction(async (tx) => {
    const actor = await resolveActor(claims, tx);
    if (!actor) throw new AppError("Ingresa con una cuenta activa.", 403);
    if (!actor.memberId) return [];
    const rows = await tx
      .select()
      .from(entries)
      .where(eq(entries.memberId, actor.memberId))
      .orderBy(entries.eventId, entries.slot);
    return rows.map(
      (entry): OwnEntry => ({
        eventId: entry.eventId,
        slot: entry.slot,
        mediaId: entry.mediaId,
        pendingId: entry.pendingId,
        status: entry.pendingId
          ? "processing"
          : entry.mediaId
            ? "ready"
            : entry.error
              ? "error"
              : "empty",
      }),
    );
  });
}
export async function authorizePhoto(claims: Claims, idInput: unknown) {
  const id = uuid(idInput);
  return identityTransaction(async (tx) => {
    const [entry] = await tx
      .select()
      .from(entries)
      .where(eq(entries.mediaId, id));
    if (!entry) throw new AppError("Fotografía no encontrada.", 404);
    await actorFor(tx, claims, entry.memberId);
    return entry;
  });
}

// Judging consumes only this accepted-entry projection; it does not own entry tables.
async function judgingEntryRows(tx: Transaction, eventId: string) {
  return tx
    .select({
      id: entries.id,
      mediaId: entries.mediaId,
      pendingId: entries.pendingId,
      division: entries.division,
      title: entries.title,
      state: mediaFiles.state,
      judgingReady: mediaFiles.judgingReady,
    })
    .from(entries)
    .leftJoin(mediaFiles, eq(mediaFiles.id, entries.mediaId))
    .where(eq(entries.eventId, eventId));
}
export async function judgingPreparation(tx: Transaction, eventId: string) {
  const rows = await judgingEntryRows(tx, eventId);
  const [source] = await tx
    .select({
      announcedAt: events.announcedAt,
      closed: sql<boolean>`${events.startsAt} <= clock_timestamp()`,
    })
    .from(events)
    .where(eq(events.id, eventId));
  return {
    submissionClosed: Boolean(source?.announcedAt && source.closed),
    photoCount: rows.filter((entry) => entry.mediaId || entry.pendingId).length,
    readyCount: rows.filter(
      (entry) =>
        entry.mediaId &&
        !entry.pendingId &&
        entry.state === "accepted" &&
        entry.judgingReady,
    ).length,
    pendingCount: rows.filter((entry) => entry.pendingId).length,
  };
}
export async function judgingEntries(tx: Transaction, eventId: string) {
  const rows = await judgingEntryRows(tx, eventId);
  if (rows.some((entry) => entry.pendingId))
    throw new AppError("Espera a que terminen las cargas pendientes.", 409);
  for (const entry of rows) {
    if (!entry.mediaId) continue;
    if (entry.state !== "accepted" || !entry.judgingReady)
      throw new AppError(
        "Las fotografías de juzgamiento todavía se están preparando. Ejecuta el procesador de imágenes.",
        409,
      );
  }
  return rows
    .filter((entry) => entry.mediaId)
    .map((entry) => ({
      id: entry.id,
      mediaId: entry.mediaId!,
      division: entry.division,
      title: entry.title,
    }));
}
