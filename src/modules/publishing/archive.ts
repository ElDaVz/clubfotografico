import { desc, eq } from "drizzle-orm";
import { database } from "../../shared/db";
import { AppError, uuid } from "../../shared/errors";
import { assertAdmin, type Claims } from "../authentication/service";
import { formatStart } from "../competitions/rules";
import { originalRetention } from "../media/service";
import { headFile, openFile } from "../media/storage";
import { publications } from "./schema";
import { reviewPublication } from "./service";
import type { PublicationSnapshot, PublishedPhoto } from "./types";
import {
  planZip,
  ZipLimitError,
  type ZipPlan,
  type ZipSource,
} from "../../shared/zip";

const divisions = ["Master", "A", "B", "C"] as const;
const placeNames = [
  "primer-lugar",
  "segundo-lugar",
  "tercer-lugar",
  "cuarto-lugar",
  "quinto-lugar",
] as const;
const manifestName = "LEEME.txt";

export type ArchivePhoto = {
  photo: PublishedPhoto;
  path: string;
  quality: "original" | "preview";
  place: number | null;
};

export type GalleryArchive = {
  plan: ZipPlan;
  filename: string;
  photographs: number;
  podium: number;
};

function slug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
}

function uniquePath(division: string, base: string, used: Set<string>) {
  const trimmed = base.slice(0, 120).replace(/-+$/g, "") || "fotografia";
  let path = `${division}/${trimmed}.jpg`;
  let suffix = 2;
  while (used.has(path)) {
    path = `${division}/${trimmed}-${suffix}.jpg`;
    suffix += 1;
  }
  used.add(path);
  return path;
}

export function archivePhotos(snapshot: PublicationSnapshot) {
  const known = new Set<string>(divisions);
  if (snapshot.photos.some((photo) => !known.has(photo.division)))
    throw new AppError("La publicación contiene una división inválida.", 409);

  const used = new Set<string>();
  const entries: ArchivePhoto[] = [];
  for (const division of divisions) {
    const photos = snapshot.photos.filter(
      (photo) => photo.division === division,
    );
    const podium = new Map<number, PublishedPhoto>();
    for (const photo of photos) {
      if (photo.place === null) continue;
      if (
        !Number.isInteger(photo.place) ||
        photo.place < 1 ||
        photo.place > placeNames.length
      )
        throw new AppError("La publicación contiene un puesto inválido.", 409);
      if (podium.has(photo.place))
        throw new AppError("La publicación contiene puestos duplicados.", 409);
      podium.set(photo.place, photo);
    }
    for (let place = 1; place <= placeNames.length; place++) {
      const photo = podium.get(place);
      if (!photo) continue;
      const path = `${division}/${place}-${placeNames[place - 1]}.jpg`;
      used.add(path);
      entries.push({ photo, path, quality: "original", place });
    }
    for (const photo of photos) {
      if (photo.place !== null) continue;
      const path = uniquePath(
        division,
        `${slug(photo.title) || "fotografia"}-${slug(photo.author) || "autor"}`,
        used,
      );
      entries.push({ photo, path, quality: "preview", place: null });
    }
  }
  return entries;
}

function oneLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function categoryLabel(category: string) {
  return category === "bw"
    ? "Blanco y negro"
    : category === "color"
      ? "Color"
      : category;
}

export function galleryManifest(
  snapshot: PublicationSnapshot,
  entries: ArchivePhoto[],
) {
  const lines = [
    "\uFEFFCLUB FOTOGRÁFICO QUETZALTENANGO",
    `${snapshot.title} · Liga ${snapshot.seasonYear} · Jornada ${snapshot.jornada}`,
    `Fecha: ${formatStart(snapshot.date)}`,
    `Fotografías: ${entries.length} · Podio: ${entries.filter((entry) => entry.place !== null).length} · Galería: ${entries.filter((entry) => entry.place === null).length}`,
    "",
  ];
  const section = (title: string, selected: ArchivePhoto[]) => {
    lines.push(title);
    for (const division of divisions) {
      const group = selected.filter(
        (entry) => entry.photo.division === division,
      );
      if (!group.length) continue;
      lines.push(`  ${division}`);
      for (const entry of group) {
        const place = entry.place === null ? "" : `${entry.place}.º `;
        const theme = entry.photo.theme
          ? ` · Tema: ${oneLine(entry.photo.theme)}`
          : "";
        lines.push(
          `    ${place}${entry.path} — «${oneLine(entry.photo.title)}» — ${oneLine(entry.photo.author)} · ${categoryLabel(entry.photo.category)}${theme}`,
        );
      }
    }
    lines.push("");
  };
  section(
    entries.some((entry) => entry.place !== null && entry.quality === "preview")
      ? "PODIO (originales disponibles; el resto en 2048 px)"
      : "PODIO (archivos originales)",
    entries.filter((entry) => entry.place !== null),
  );
  section(
    "GALERÍA (2048 px)",
    entries.filter((entry) => entry.place === null),
  );
  return lines.join("\r\n");
}

async function* singleChunk(buffer: Buffer) {
  yield buffer;
}

async function* fileChunks(mediaId: string, preview: boolean) {
  const { body, bytes } = await openFile(mediaId, preview);
  let read = 0;
  try {
    for await (const chunk of body) {
      read += chunk.length;
      if (read > bytes)
        throw new Error("El archivo de la fotografía cambió de tamaño.");
      yield chunk;
    }
    if (read !== bytes)
      throw new Error("El archivo de la fotografía cambió de tamaño.");
  } finally {
    body.destroy();
  }
}

export async function galleryArchive(
  claims: Claims,
  rawId: string,
): Promise<GalleryArchive> {
  const eventId = uuid(rawId);
  const actor = await assertAdmin(claims);
  const [published] = await database()
    .select({
      snapshot: publications.snapshot,
      publishedAt: publications.publishedAt,
    })
    .from(publications)
    .where(eq(publications.eventId, eventId))
    .orderBy(desc(publications.publishedAt))
    .limit(1);
  const snapshot =
    published?.snapshot ?? (await reviewPublication(actor, eventId)).snapshot;
  const planned = archivePhotos(snapshot);
  const originals = await originalRetention(
    database(),
    planned.map((entry) => entry.photo.mediaId),
  );
  const entries = planned.map((entry) =>
    originals.get(entry.photo.mediaId)?.removed
      ? { ...entry, quality: "preview" as const }
      : entry,
  );
  if (!entries.length)
    throw new AppError("La jornada no tiene fotografías para descargar.", 409);

  const manifest = galleryManifest(snapshot, entries);
  const sizes = new Map<number, number>();
  for (let index = 0; index < entries.length; index += 8) {
    await Promise.all(
      entries.slice(index, index + 8).map(async (entry, offset) => {
        sizes.set(
          index + offset,
          await headFile(entry.photo.mediaId, entry.quality === "preview"),
        );
      }),
    );
  }

  const sources: ZipSource[] = [
    {
      name: manifestName,
      bytes: Buffer.byteLength(manifest),
      open: () => singleChunk(Buffer.from(manifest, "utf8")),
    },
    ...entries.map((entry, index) => ({
      name: entry.path,
      bytes: sizes.get(index)!,
      open: () => fileChunks(entry.photo.mediaId, entry.quality === "preview"),
    })),
  ];

  let plan: ZipPlan;
  try {
    plan = planZip(sources, published?.publishedAt ?? new Date());
  } catch (error) {
    if (error instanceof ZipLimitError)
      throw new AppError(
        "El paquete de fotografías supera el límite de 4 GB.",
        413,
      );
    throw error;
  }
  return {
    plan,
    filename: `galeria-${snapshot.seasonYear}-jornada-${snapshot.jornada}.zip`,
    photographs: entries.length,
    podium: entries.filter((entry) => entry.place !== null).length,
  };
}
