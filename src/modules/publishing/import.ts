import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { eq, inArray } from "drizzle-orm";
import { recordAudit } from "../../shared/audit";
import { database, identityTransaction } from "../../shared/db";
import { AppError } from "../../shared/errors";
import { UNIDENTIFIED_AUTHOR } from "../../shared/photo-credit";
import { assertAdmin, type Claims } from "../authentication/service";
import { blurredHint, decodePhoto } from "../media/processing";
import { MAX_BYTES } from "../media/rules";
import { mediaFiles } from "../media/schema";
import { retireFiles } from "../media/service";
import { deleteFiles, putFile } from "../media/storage";
import type { ListedPhoto, MonthList } from "./import-list";
import { publications } from "./schema";
import { activePublication, selectCover } from "./service";
import type { PublicationSnapshot, PublishedPhoto } from "./types";

type CheckedPhoto = {
  listed: ListedPhoto;
  hash: string;
  width: number;
  height: number;
  preview: Buffer;
  light: Buffer;
  blur: string;
  bytes: number;
};

/** Reads and fully decodes every photograph without storing anything. */
export async function checkMonthPhotos(
  month: MonthList,
  read: (file: string) => Promise<Buffer>,
) {
  const checked: CheckedPhoto[] = [];
  const hashes = new Map<string, string>();
  for (const listed of month.photos) {
    const original = await read(listed.file);
    if (original.length > MAX_BYTES)
      throw new AppError(`${listed.file}: pesa más de 35 MB.`);
    const hash = createHash("sha256").update(original).digest("hex");
    const twin = hashes.get(hash);
    if (twin)
      throw new AppError(`${listed.file} y ${twin} son la misma fotografía.`);
    hashes.set(hash, listed.file);
    const { width, height, preview, light } = await decodePhoto(
      original,
      false,
    ).catch((error) => {
      throw error instanceof AppError
        ? new AppError(`${listed.file}: ${error.message}`)
        : error;
    });
    checked.push({
      listed,
      hash,
      width,
      height,
      preview,
      light,
      blur: await blurredHint(light),
      bytes: original.length,
    });
  }
  return checked;
}

async function replaceable(
  connection: Parameters<typeof activePublication>[0],
) {
  const current = await activePublication(connection);
  if (current?.eventId)
    throw new AppError(
      "Ya hay resultados juzgados en el sistema; no se reemplazan con una lista.",
      409,
    );
  return current;
}

/**
 * Publishes a month judged outside the system. It never creates events, votes
 * or points. Running it again replaces the previous list, so credits can be
 * corrected; unchanged photographs keep their identity and stored file.
 */
export async function publishMonth(
  claims: Claims,
  month: MonthList,
  photos: CheckedPhoto[],
) {
  await assertAdmin(claims);
  const current = await replaceable(database());
  const previousIds = current?.snapshot.photos.map((p) => p.mediaId) ?? [];
  const previous = previousIds.length
    ? await database()
        .select({ id: mediaFiles.id, hash: mediaFiles.hash })
        .from(mediaFiles)
        .where(inArray(mediaFiles.id, previousIds))
    : [];
  const stored = new Map(previous.map(({ hash, id }) => [hash, id]));
  const files = photos.map((photo) => {
    const existing = stored.get(photo.hash);
    return { ...photo, id: existing ?? randomUUID(), added: !existing };
  });
  const published = files.map(
    ({ id, listed, width, height, blur }): PublishedPhoto => {
      const author = listed.author ?? UNIDENTIFIED_AUTHOR;
      const { theme, category } = month.divisions[listed.division]!;
      return {
        id,
        mediaId: id,
        memberId: null,
        title: listed.title,
        alt: listed.author ? `${listed.title} — ${author}` : listed.title,
        width,
        height,
        blur,
        author,
        division: listed.division,
        category,
        theme,
        place: listed.place,
        settings: { aperture: "", shutter: "", iso: 0 },
      };
    },
  );
  const snapshot: PublicationSnapshot = {
    title: month.title,
    seasonYear: month.year,
    jornada: month.month,
    // The list only states the month; its first day at noon in Guatemala.
    date: new Date(Date.UTC(month.year, month.month - 1, 1, 18)).toISOString(),
    winnerId: files.find(({ listed }) => listed.monthly)!.id,
    photos: published,
    coverIds: selectCover(
      files.map(({ id, listed }) => ({
        id,
        division: listed.division,
        memberId: listed.author,
      })),
    ),
  };
  if (current && isDeepStrictEqual(current.snapshot, snapshot))
    return { changed: false, added: 0, removed: 0 };

  const added = files.filter((file) => file.added);
  const uploaded: string[] = [];
  try {
    for (const file of added) {
      uploaded.push(file.id);
      await putFile(file.id, file.preview, file.preview.length, true);
      await putFile(file.id, file.light, file.light.length, "light");
    }
    const kept = new Set(files.map((file) => file.id));
    const removed = previousIds.filter((id) => !kept.has(id));
    await identityTransaction(async (tx) => {
      const actor = await assertAdmin(claims, tx);
      if ((await replaceable(tx))?.id !== current?.id)
        throw new AppError(
          "La publicación cambió durante la carga. Vuelve a intentarlo.",
          409,
        );
      if (added.length)
        await tx.insert(mediaFiles).values(
          added.map((file) => ({
            id: file.id,
            state: "accepted",
            title: file.listed.title,
            technical: {},
            hash: file.hash,
            bytes: file.bytes,
            width: file.width,
            height: file.height,
            receivedAt: new Date(),
            // Only the preview is stored: the club keeps the originals.
            judgingExpiresAt: new Date(),
            originalRemoved: true,
          })),
        );
      if (current)
        await tx
          .update(publications)
          .set({ active: false })
          .where(eq(publications.id, current.id));
      const id = randomUUID();
      await tx
        .insert(publications)
        .values({ id, eventId: null, snapshot, publishedBy: actor.id });
      await retireFiles(tx, removed);
      await recordAudit(tx, actor.id, "results.imported", id, {
        season: month.year,
        jornada: month.month,
        photographs: files.length,
      });
    });
    return { changed: true, added: added.length, removed: removed.length };
  } catch (error) {
    for (const id of uploaded)
      await deleteFiles(id, [true, "light"]).catch(() => undefined);
    throw error;
  }
}
