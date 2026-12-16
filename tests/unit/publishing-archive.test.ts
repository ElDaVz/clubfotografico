import { expect, it } from "vitest";
import {
  archivePhotos,
  galleryManifest,
} from "../../src/modules/publishing/archive";
import type {
  PublicationSnapshot,
  PublishedPhoto,
} from "../../src/modules/publishing/types";

let sequence = 0;
function photo(overrides: Partial<PublishedPhoto> = {}): PublishedPhoto {
  sequence += 1;
  return {
    id: `entry-${sequence}`,
    title: `Obra ${sequence}`,
    alt: `Obra ${sequence}`,
    width: 120,
    height: 80,
    division: "Master",
    settings: { aperture: "f/2.8", shutter: "1/125", iso: 100 },
    mediaId: `media-${sequence}`,
    author: `Autor ${sequence}`,
    memberId: `member-${sequence}`,
    category: "color",
    theme: "Luz",
    place: null,
    ...overrides,
  };
}
function snapshot(photos: PublishedPhoto[]): PublicationSnapshot {
  return {
    title: "Salón de prueba",
    seasonYear: 2026,
    jornada: 3,
    date: "2026-03-15T18:00:00Z",
    winnerId: null,
    photos,
    coverIds: [],
  };
}

it("names podium photos by place and remaining photos by title and author", () => {
  const photos = [
    photo({ title: "Primera", author: "Ana", place: 1 }),
    photo({ title: "Segunda", author: "Beto", place: 2 }),
    photo({ title: "Niño, cometa", author: "José" }),
    photo({ title: "Noche", author: "Mía", division: "A", place: 5 }),
    photo({ title: "Niño cometa", author: "Jose" }),
  ];
  const entries = archivePhotos(snapshot(photos));
  expect(
    entries.map(({ path, quality, place }) => ({ path, quality, place })),
  ).toEqual([
    {
      path: "Master/1-primer-lugar.jpg",
      quality: "judging",
      place: 1,
    },
    {
      path: "Master/2-segundo-lugar.jpg",
      quality: "judging",
      place: 2,
    },
    { path: "Master/nino-cometa-jose.jpg", quality: "preview", place: null },
    { path: "Master/nino-cometa-jose-2.jpg", quality: "preview", place: null },
    { path: "A/5-quinto-lugar.jpg", quality: "judging", place: 5 },
  ]);
  expect(entries.map((entry) => entry.photo.id)).toEqual([
    photos[0].id,
    photos[1].id,
    photos[2].id,
    photos[4].id,
    photos[3].id,
  ]);
  expect(new Set(entries.map((entry) => entry.path)).size).toBe(entries.length);
});

it("rejects invalid divisions, places and duplicate podium positions", () => {
  expect(() =>
    archivePhotos(
      snapshot([photo({ division: "D" as PublishedPhoto["division"] })]),
    ),
  ).toThrow("división inválida");
  for (const place of [0, 6, 1.5]) {
    expect(() => archivePhotos(snapshot([photo({ place })]))).toThrow(
      "puesto inválido",
    );
  }
  expect(() =>
    archivePhotos(
      snapshot([photo({ place: 1 }), photo({ place: 1, division: "A" })]),
    ),
  ).not.toThrow();
  expect(() =>
    archivePhotos(snapshot([photo({ place: 1 }), photo({ place: 1 })])),
  ).toThrow("puestos duplicados");
});

it("writes a manifest with file, division, place, credits, category and quality", () => {
  const photos = [
    photo({
      title: "Primera «luz»",
      author: "Ana",
      place: 1,
      category: "bw",
      theme: "Luz natural",
    }),
    photo({
      title: "Niño, cometa",
      author: "José",
      division: "B",
      theme: "Luz",
    }),
  ];
  const entries = archivePhotos(snapshot(photos));
  const manifest = galleryManifest(snapshot(photos), entries);
  expect(manifest).toContain("Salón de prueba · Liga 2026 · Jornada 3");
  expect(manifest).toContain("Fotografías: 2 · Podio: 1 · Galería: 1");
  expect(manifest).toContain("PODIO (alta resolución)");
  expect(manifest).toContain("GALERÍA (2048 px)");
  expect(manifest).toContain(
    "1.º Master/1-primer-lugar.jpg — «Primera «luz»» — Ana · Blanco y negro · Tema: Luz natural",
  );
  expect(manifest).toContain(
    "B/nino-cometa-jose.jpg — «Niño, cometa» — José · Color · Tema: Luz",
  );
  expect(manifest).toContain("No se incluyen archivos originales.");
  expect(manifest).not.toContain("undefined");
});
