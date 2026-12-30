import { randomUUID, createHash } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { and, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { database, type Transaction } from "../../shared/db";
import { AppError } from "../../shared/errors";
import { mediaFiles } from "./schema";
import {
  MAX_BYTES,
  ORIGINAL_RETENTION_DAYS,
  photoDetails,
  uploadSize,
} from "./rules";
import { putFile, storageConfigured } from "./storage";

export async function allocateFile(
  tx: Transaction,
  input: Parameters<typeof photoDetails>[0],
  judged = true,
) {
  if (!storageConfigured())
    throw new AppError(
      "El almacenamiento de fotografías todavía no está configurado.",
      503,
    );
  const details = photoDetails(input);
  const [file] = await tx
    .insert(mediaFiles)
    .values({
      id: randomUUID(),
      state: "reserved",
      judgingExpiresAt: judged ? null : new Date(),
      ...details,
    })
    .returning();
  return file;
}
export async function retireFiles(tx: Transaction, ids: (string | null)[]) {
  const values = ids.filter((id): id is string => Boolean(id));
  if (values.length)
    await tx
      .update(mediaFiles)
      .set({ state: "deleting", availableAt: new Date(Date.now() + 180_000) })
      .where(inArray(mediaFiles.id, values));
}
/** Schedules full-resolution judging copies for removal; originals remain. */
export async function releaseJudgingCopies(tx: Transaction, ids: string[]) {
  if (ids.length)
    await tx
      .update(mediaFiles)
      .set({
        judgingExpiresAt: sql`clock_timestamp() + interval '1 day'`,
      })
      .where(inArray(mediaFiles.id, ids));
}
/** Keeps judging copies, and lets the worker recreate any already removed. */
export async function keepJudgingCopies(tx: Transaction, ids: string[]) {
  if (ids.length)
    await tx
      .update(mediaFiles)
      .set({ judgingExpiresAt: null })
      .where(
        and(
          inArray(mediaFiles.id, ids),
          isNotNull(mediaFiles.judgingExpiresAt),
        ),
      );
}
/** Starts the retention period once; publishing again never extends it. */
export async function releaseOriginals(tx: Transaction, ids: string[]) {
  if (ids.length)
    await tx
      .update(mediaFiles)
      .set({
        originalExpiresAt: sql`clock_timestamp() + make_interval(days => ${ORIGINAL_RETENTION_DAYS})`,
      })
      .where(
        and(inArray(mediaFiles.id, ids), isNull(mediaFiles.originalExpiresAt)),
      );
}
export async function originalRetention(
  connection: Pick<Transaction, "select">,
  ids: string[],
) {
  if (!ids.length)
    return new Map<string, { removed: boolean; expiresAt: Date | null }>();
  const files = await connection
    .select({
      id: mediaFiles.id,
      removed: mediaFiles.originalRemoved,
      expiresAt: mediaFiles.originalExpiresAt,
    })
    .from(mediaFiles)
    .where(inArray(mediaFiles.id, ids));
  return new Map(
    files.map(({ id, removed, expiresAt }) => [id, { removed, expiresAt }]),
  );
}
export async function availableJudgingCopies(
  connection: Pick<Transaction, "select">,
  ids: string[],
) {
  if (!ids.length) return new Set<string>();
  const files = await connection
    .select({ id: mediaFiles.id })
    .from(mediaFiles)
    .where(and(inArray(mediaFiles.id, ids), eq(mediaFiles.judgingReady, true)));
  return new Set(files.map((file) => file.id));
}
export async function transferFile(
  id: string,
  body: ReadableStream<Uint8Array>,
  declaredSize: unknown,
) {
  const size = uploadSize(declaredSize);
  let received = 0;
  const hash = createHash("sha256");
  const limiter = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      received += chunk.length;
      if (received > size || received > MAX_BYTES)
        return callback(
          new AppError("El archivo excede el tamaño declarado.", 413),
        );
      hash.update(chunk);
      callback(null, chunk);
    },
    flush(callback) {
      callback(
        received === size
          ? undefined
          : new AppError("La transferencia está incompleta."),
      );
    },
  });
  const source = Readable.fromWeb(
    body as import("node:stream/web").ReadableStream<Uint8Array>,
  );
  const abort = new AbortController();
  let streamError: Error | undefined;
  limiter.on("error", (error: Error) => {
    streamError = error;
    abort.abort(error);
  });
  source.on("error", (error) => limiter.destroy(error));
  source.pipe(limiter);
  try {
    await putFile(id, limiter, size, false, abort.signal);
    return { bytes: received, hash: hash.digest("hex") };
  } catch (error) {
    throw streamError ?? error;
  } finally {
    source.destroy();
    limiter.destroy();
  }
}
export async function claimTransfer(tx: Transaction, id: string) {
  const [file] = await tx
    .update(mediaFiles)
    .set({
      state: "uploading",
      availableAt: sql`clock_timestamp() + interval '5 minutes'`,
    })
    .where(and(eq(mediaFiles.id, id), eq(mediaFiles.state, "reserved")))
    .returning();
  if (!file) throw new AppError("Esta transferencia ya comenzó o expiró.", 409);
}
export async function acknowledgeFile(
  tx: Transaction,
  id: string,
  receivedAt: Date,
  info: { bytes: number; hash: string },
) {
  const [file] = await tx
    .update(mediaFiles)
    .set({ state: "queued", receivedAt, ...info, availableAt: new Date() })
    .where(and(eq(mediaFiles.id, id), eq(mediaFiles.state, "uploading")))
    .returning();
  if (!file) throw new AppError("La transferencia ya no está vigente.", 409);
}
export async function fileRecord(tx: Transaction, id: string) {
  const [file] = await tx
    .select()
    .from(mediaFiles)
    .where(eq(mediaFiles.id, id));
  if (!file) throw new AppError("Fotografía no encontrada.", 404);
  return file;
}
export async function expireTransfers() {
  // Entries are detached by the competition orchestrator before cleanup.
  return database()
    .select({ id: mediaFiles.id })
    .from(mediaFiles)
    .where(
      and(
        inArray(mediaFiles.state, ["reserved", "uploading"]),
        lt(
          mediaFiles.availableAt,
          sql`clock_timestamp() - interval '30 minutes'`,
        ),
      ),
    );
}

export async function markAccepted(
  tx: Transaction,
  id: string,
  dimensions: { width: number; height: number },
) {
  await tx
    .update(mediaFiles)
    .set({ state: "accepted", ...dimensions })
    .where(and(eq(mediaFiles.id, id), eq(mediaFiles.state, "processing")));
}

export async function pendingTitles(tx: Transaction, ids: string[]) {
  if (!ids.length) return new Map<string, string>();
  const files = await tx
    .select({ id: mediaFiles.id, title: mediaFiles.title })
    .from(mediaFiles)
    .where(inArray(mediaFiles.id, ids));
  return new Map(files.map((file) => [file.id, file.title]));
}
