import { eq, sql } from "drizzle-orm";
import { identityTransaction } from "../../shared/db";
import { AppError, uuid } from "../../shared/errors";
import { recordAudit } from "../../shared/audit";
import { assertAdmin, type Claims } from "../authentication/service";
import {
  allocateFile,
  claimTransfer,
  transferFile,
  acknowledgeFile,
  fileRecord,
  markAccepted,
  retireFiles,
} from "../media/service";
import { events } from "./schema";
import { lockedEvent } from "./service";

export async function reserveBanner(
  claims: Claims,
  input: { id: unknown; revision: unknown },
) {
  return identityTransaction(async (tx) => {
    const actor = await assertAdmin(claims, tx);
    const event = await lockedEvent(tx, input.id, input.revision);
    if (event.announcedAt)
      throw new AppError("El banner queda bloqueado al anunciar.", 409);
    const file = await allocateFile(tx, { title: "Banner del evento" }, false);
    await retireFiles(tx, [event.pendingBannerId]);
    await tx
      .update(events)
      .set({
        pendingBannerId: file.id,
        bannerError: "",
        revision: event.revision + 1,
      })
      .where(eq(events.id, event.id));
    await recordAudit(tx, actor.id, "event.banner_reserved", event.id, {
      fileId: file.id,
    });
    return { fileId: file.id };
  });
}
export async function uploadBanner(
  claims: Claims,
  eventInput: unknown,
  fileInput: unknown,
  body: ReadableStream<Uint8Array>,
  size: unknown,
) {
  const eventId = uuid(eventInput),
    id = uuid(fileInput);
  await identityTransaction(async (tx) => {
    await assertAdmin(claims, tx);
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.id, eventId))
      .for("update");
    if (!event || event.announcedAt || event.pendingBannerId !== id)
      throw new AppError("Esta carga de banner ya no está vigente.", 409);
    await claimTransfer(tx, id);
  });
  try {
    const info = await transferFile(id, body, size);
    await identityTransaction(async (tx) => {
      await assertAdmin(claims, tx);
      const [event] = await tx
        .select()
        .from(events)
        .where(eq(events.id, eventId))
        .for("update");
      if (!event || event.announcedAt || event.pendingBannerId !== id)
        throw new AppError("Esta carga de banner ya no está vigente.", 409);
      const clock = await tx.execute<{ now: Date }>(
        sql`SELECT clock_timestamp() AS now`,
      );
      await acknowledgeFile(tx, id, new Date(clock.rows[0].now), info);
    });
  } catch (error) {
    await rejectBanner(
      id,
      "No se pudo cargar el banner. Selecciona el archivo otra vez.",
    );
    throw error;
  }
}
export async function acceptBanner(
  id: string,
  dimensions: { width: number; height: number },
) {
  return identityTransaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.pendingBannerId, id))
      .for("update");
    if (!event) return false;
    const file = await fileRecord(tx, id);
    if (file.state !== "processing" || event.announcedAt) return false;
    await markAccepted(tx, id, dimensions);
    await retireFiles(tx, [event.bannerId]);
    await tx
      .update(events)
      .set({
        bannerId: id,
        pendingBannerId: null,
        bannerError: "",
        revision: event.revision + 1,
      })
      .where(eq(events.id, event.id));
    await recordAudit(tx, null, "event.banner_accepted", event.id, {
      fileId: id,
    });
    return true;
  });
}
export async function rejectBanner(id: string, message: string) {
  return identityTransaction(async (tx) => {
    const [event] = await tx
      .select()
      .from(events)
      .where(eq(events.pendingBannerId, id))
      .for("update");
    if (!event) return false;
    await tx
      .update(events)
      .set({
        pendingBannerId: null,
        bannerError: message,
        revision: event.revision + 1,
      })
      .where(eq(events.id, event.id));
    await retireFiles(tx, [id]);
    await recordAudit(tx, null, "event.banner_rejected", event.id, {
      fileId: id,
    });
    return true;
  });
}
