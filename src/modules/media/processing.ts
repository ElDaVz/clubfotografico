import sharp from "sharp";
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { database } from "../../shared/db";
import { AppError } from "../../shared/errors";
import { mediaFiles } from "./schema";
import { MAX_PIXELS } from "./rules";
import { deleteFiles, getFile, headFile, putFile } from "./storage";

sharp.concurrency(1);
sharp.cache(false);
type Decoded<Judging> = {
  width: number;
  height: number;
  preview: Buffer;
  light: Buffer;
  judging: Judging;
};
/** Small copy for pages; the preview opens when a photograph is enlarged. */
export function lightCopy(preview: Buffer) {
  return sharp(preview)
    .resize({
      width: 1200,
      height: 1200,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 76, progressive: true })
    .timeout({ seconds: 60 })
    .toBuffer();
}
/** A few pixels, embedded in the page, shown blurred while the copy arrives. */
export async function blurredHint(image: Buffer) {
  const hint = await sharp(image)
    .resize({ width: 16, height: 16, fit: "inside" })
    .webp({ quality: 40 })
    .timeout({ seconds: 60 })
    .toBuffer();
  return `data:image/webp;base64,${hint.toString("base64")}`;
}
export async function decodePhoto(bytes: Buffer): Promise<Decoded<Buffer>>;
export async function decodePhoto(
  bytes: Buffer,
  judged: boolean,
): Promise<Decoded<Buffer | null>>;
export async function decodePhoto(
  bytes: Buffer,
  judged = true,
): Promise<Decoded<Buffer | null>> {
  try {
    const options = {
      limitInputPixels: MAX_PIXELS,
      failOn: "warning" as const,
    };
    const metadata = await sharp(bytes, options).metadata();
    if (
      metadata.format !== "jpeg" ||
      !metadata.width ||
      !metadata.height ||
      metadata.width * metadata.height > MAX_PIXELS
    )
      throw new Error("Not an allowed JPEG");
    // metadata() reads headers only; stats() forces full-resolution decoding.
    await sharp(bytes, options).timeout({ seconds: 60 }).stats();
    const preview = await sharp(bytes, options)
      .autoOrient()
      .resize({
        width: 2048,
        height: 2048,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColourspace("srgb")
      .jpeg({ quality: 88 })
      .timeout({ seconds: 60 })
      .toBuffer();
    const light = await lightCopy(preview);
    const judging = judged
      ? await sharp(bytes, options)
          .autoOrient()
          .withIccProfile("srgb")
          .jpeg({ quality: 95 })
          .timeout({ seconds: 60 })
          .toBuffer()
      : null;
    if (judging && judging.length > 100_000_000)
      throw new Error("Judging derivative too large");
    // Cameras may store a vertical photograph sideways; keep its real shape.
    const { width, height } = metadata.autoOrient;
    return { width, height, preview, light, judging };
  } catch {
    throw new AppError(
      "JPEG inválido, incompleto o mayor de 100 megapíxeles. Selecciona otro archivo.",
    );
  }
}
/** Removes only the versions past their date; the preview always remains. */
async function removeExpired(id: string) {
  await database().transaction(async (tx) => {
    // The row stays locked so an annual jornada cannot reclaim a judging copy
    // while it is being removed.
    const [file] = await tx
      .select({
        judging: sql<boolean>`${mediaFiles.judgingReady} AND coalesce(${mediaFiles.judgingExpiresAt} <= clock_timestamp(), false)`,
        original: sql<boolean>`NOT ${mediaFiles.originalRemoved} AND coalesce(${mediaFiles.originalExpiresAt} <= clock_timestamp(), false)`,
      })
      .from(mediaFiles)
      .where(and(eq(mediaFiles.id, id), eq(mediaFiles.state, "accepted")))
      .for("update");
    if (file?.judging) {
      await deleteFiles(id, ["judging"]);
      await tx
        .update(mediaFiles)
        .set({ judgingReady: false })
        .where(eq(mediaFiles.id, id));
    }
    if (file?.original) {
      // Never remove the last usable version of a photograph.
      await headFile(id, true);
      await deleteFiles(id, [false]);
      await tx
        .update(mediaFiles)
        .set({ originalRemoved: true })
        .where(eq(mediaFiles.id, id));
    }
  });
}
type Callbacks = {
  accept: (
    id: string,
    dimensions: { width: number; height: number },
  ) => Promise<unknown>;
  reject: (id: string, message: string) => Promise<unknown>;
};
export async function processMediaJob(callbacks: Callbacks) {
  // One database lock across worker processes; crash releases it automatically.
  return database().transaction(async (lock) => {
    const result = await lock.execute<{ locked: boolean }>(
      sql`SELECT pg_try_advisory_xact_lock(1946,2) AS locked`,
    );
    if (!result.rows[0].locked) return false;
    const [file] = await database()
      .select()
      .from(mediaFiles)
      .where(
        and(
          or(
            inArray(mediaFiles.state, ["queued", "processing", "deleting"]),
            and(
              eq(mediaFiles.state, "accepted"),
              eq(mediaFiles.judgingReady, false),
              isNull(mediaFiles.judgingExpiresAt),
              eq(mediaFiles.originalRemoved, false),
            ),
            and(
              eq(mediaFiles.state, "accepted"),
              eq(mediaFiles.judgingReady, true),
              lte(mediaFiles.judgingExpiresAt, sql`clock_timestamp()`),
            ),
            and(
              eq(mediaFiles.state, "accepted"),
              eq(mediaFiles.originalRemoved, false),
              lte(mediaFiles.originalExpiresAt, sql`clock_timestamp()`),
            ),
          ),
          lte(mediaFiles.availableAt, sql`clock_timestamp()`),
        ),
      )
      .orderBy(mediaFiles.availableAt)
      .limit(1);
    if (!file) return false;
    try {
      if (file.state === "deleting") {
        await deleteFiles(file.id);
        await database()
          .update(mediaFiles)
          .set({ state: "deleted" })
          .where(
            and(eq(mediaFiles.id, file.id), eq(mediaFiles.state, "deleting")),
          );
      } else if (
        file.state === "accepted" &&
        (file.judgingReady || file.judgingExpiresAt)
      ) {
        await removeExpired(file.id);
      } else {
        const [claimed] =
          file.state === "accepted"
            ? [file]
            : await database()
                .update(mediaFiles)
                .set({ state: "processing" })
                .where(
                  and(
                    eq(mediaFiles.id, file.id),
                    inArray(mediaFiles.state, ["queued", "processing"]),
                  ),
                )
                .returning();
        if (!claimed) return true;
        const bytes = await getFile(file.id);
        const decoded = await decodePhoto(bytes, !file.judgingExpiresAt);
        await putFile(file.id, decoded.preview, decoded.preview.length, true);
        await putFile(file.id, decoded.light, decoded.light.length, "light");
        if (decoded.judging) {
          await putFile(
            file.id,
            decoded.judging,
            decoded.judging.length,
            "judging",
          );
          await database()
            .update(mediaFiles)
            .set({ judgingReady: true })
            .where(eq(mediaFiles.id, file.id));
        }
        if (file.state !== "accepted")
          await callbacks.accept(file.id, {
            width: decoded.width,
            height: decoded.height,
          });
      }
    } catch (error) {
      if (
        file.state !== "accepted" &&
        error instanceof AppError &&
        error.status < 500
      )
        await callbacks.reject(file.id, error.message);
      else {
        await database()
          .update(mediaFiles)
          .set({
            attempts: file.attempts + 1,
            availableAt: new Date(
              Date.now() +
                Math.min(300_000, 1000 * 2 ** Math.min(file.attempts, 8)),
            ),
          })
          .where(eq(mediaFiles.id, file.id));
        // Do not log image data, object keys, credentials or SDK request details.
        console.error("Media operation failed; retry scheduled.");
      }
    }
    return true;
  });
}
