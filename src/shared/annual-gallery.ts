import type { GalleryPhotoData } from "../components/gallery-photo";
import hints from "./annual-hints.json";

export const annualCategories = [
  "color",
  "blanco-y-negro",
  "master-shot",
] as const;
export type AnnualCategory = (typeof annualCategories)[number];
export const annualLabels: Record<AnnualCategory, string> = {
  color: "Color",
  "blanco-y-negro": "Blanco y negro",
  "master-shot": "Master Shot",
};
export type AnnualPhotograph = GalleryPhotoData & {
  seasonYear: number;
  award: { label: string; seasonYear: number };
};

function photograph(
  seasonYear: number,
  category: "color" | "bw",
  slug: string,
  title: string,
  author: string,
  alt: string,
  width: number,
  height: number,
): AnnualPhotograph {
  const label =
    category === "color"
      ? "Foto del año · Color"
      : "Foto del año · Blanco y negro";
  return {
    id: `${seasonYear}-${slug}`,
    src: `/photographs/annual/${slug}.webp`,
    light: `/photographs/annual/light/${slug}.webp`,
    blur: hints[slug as keyof typeof hints],
    title,
    alt,
    width,
    height,
    division: "Archivo anual",
    author,
    category,
    place: 1,
    settings: { aperture: "", shutter: "", iso: 0 },
    seasonYear,
    award: { label, seasonYear },
  };
}

const color: AnnualPhotograph[] = [
  photograph(
    2018,
    "color",
    "2018-herencias-y-vocacion-color",
    "Herencias y vocación",
    "Claudia de León",
    "Manos amasando pan sobre una bandeja",
    2400,
    1599,
  ),
  photograph(
    2019,
    "color",
    "2019-frente-a-frente-color",
    "Frente a frente",
    "Guido de León",
    "Celebración tradicional con máscaras coloridas",
    2400,
    1602,
  ),
  photograph(
    2020,
    "color",
    "2020-color",
    "Atardecer",
    "Carlos Gramajo",
    "Dos personas caminan por la playa frente al atardecer",
    2400,
    1599,
  ),
  photograph(
    2021,
    "color",
    "2021-miradas-animales-color",
    "Miradas animales",
    "Bryant Cotí",
    "Iguana verde entre hojas",
    1920,
    2400,
  ),
  photograph(
    2022,
    "color",
    "2022-el-sueno-de-isabella-color",
    "El sueño de Isabella",
    "Claudia de León",
    "Pies de una niña con una zapatilla de ballet y un tenis rosado",
    2400,
    1600,
  ),
  photograph(
    2023,
    "color",
    "2023-el-oro-en-la-cosecha-color",
    "El oro en la cosecha",
    "Luis Hernández",
    "Mazorca de maíz amarillo en una cosecha",
    2400,
    2400,
  ),
  photograph(
    2024,
    "color",
    "2024-pastoreo-en-la-nieve-color",
    "Pastoreo en la nieve",
    "Oscar Escobar",
    "Caballo en un paisaje nevado",
    2400,
    1800,
  ),
  photograph(
    2025,
    "color",
    "2025-foto-del-ano-color",
    "Refugio de medianoche",
    "Luis Vásquez",
    "Persona sentada dentro de un refrigerador abierto",
    1596,
    2400,
  ),
  photograph(
    2026,
    "color",
    "2026-los-momentos-contigo-color",
    "Los momentos contigo",
    "Miguel Vásquez",
    "Dos rostros difuminados detrás de un vidrio acanalado",
    2400,
    1440,
  ),
];
const blackAndWhite: AnnualPhotograph[] = [
  photograph(
    2018,
    "bw",
    "2018-ritmo-natural-bn",
    "Ritmo natural",
    "Claudia de León",
    "Piñas de pino en blanco y negro",
    2400,
    1600,
  ),
  photograph(
    2019,
    "bw",
    "2019-la-luz-del-camino-bn",
    "La luz del camino",
    "Luis Vásquez",
    "Mujer con un farol encendido junto a una bicicleta",
    2400,
    1596,
  ),
  photograph(
    2020,
    "bw",
    "2020-blanco-y-negro",
    "Mirada sincera",
    "Carlos Gramajo",
    "Retrato de una niña en blanco y negro",
    2400,
    1601,
  ),
  photograph(
    2021,
    "bw",
    "2021-la-manana-en-su-mirada-bn",
    "La mañana en su mirada",
    "Miguel Vásquez",
    "Gato de pelo largo mirando hacia un lado",
    2400,
    1600,
  ),
  photograph(
    2022,
    "bw",
    "2022-dos-mundos-bn",
    "Dos mundos",
    "Guido de León",
    "Vista urbana en blanco y negro",
    2400,
    1597,
  ),
  photograph(
    2023,
    "bw",
    "2023-columpio-en-chicabal-bn",
    "Columpio en Chicabal",
    "Miguel Vásquez",
    "Niña en un columpio vista en blanco y negro",
    1921,
    2400,
  ),
  photograph(
    2024,
    "bw",
    "2024-madre-y-trabajo-bn",
    "Madre y trabajo",
    "José Xon",
    "Madre cargando a un niño mientras trabaja",
    2400,
    2157,
  ),
  photograph(
    2025,
    "bw",
    "2025-foto-del-ano-bn",
    "Mirando el horizonte",
    "Juan Gómez",
    "Siluetas de una persona adulta y una niña",
    1699,
    2400,
  ),
  photograph(
    2026,
    "bw",
    "2026-foto-del-ano-bn",
    "El peso del día",
    "Juan Pablo Díaz",
    "Persona cargando un costal sobre la espalda",
    2160,
    1440,
  ),
];
const masterShot: AnnualPhotograph = {
  ...photograph(
    2026,
    "bw",
    "2026-el-despertar-de-la-niebla-master-shot",
    "El despertar de la niebla",
    "Sebastián Tecún",
    "Bosque y colinas cubiertos de niebla",
    2400,
    1349,
  ),
  id: "2026-el-despertar-de-la-niebla-master-shot",
  award: { label: "Master Shot", seasonYear: 2026 },
};

export function annualGallery(): Record<AnnualCategory, AnnualPhotograph[]> {
  return {
    color,
    "blanco-y-negro": blackAndWhite,
    "master-shot": [masterShot],
  };
}
