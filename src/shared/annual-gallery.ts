import type { GalleryPhotoData } from "../components/gallery-photo";
import { demoGallery, demoGalleryEnabled } from "./demo-gallery";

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

// Presentation fixtures only. Annual sporting results/publication do not exist yet.
export function annualGallery(
  populateMasterShot: boolean,
): Record<AnnualCategory, AnnualPhotograph[]> {
  const empty = { color: [], "blanco-y-negro": [], "master-shot": [] };
  if (!demoGalleryEnabled()) return empty;
  const photos = demoGallery();
  const group = (
    category: AnnualCategory,
    start: number,
    count: number,
  ): AnnualPhotograph[] =>
    photos.slice(start, start + count).map((photo, index) => {
      const seasonYear = 2021 + index;
      return {
        ...photo,
        id: `${category}-${photo.id}`,
        author: "Crédito de demostración",
        demonstration: true,
        category:
          category === "color" || (category === "master-shot" && index === 1)
            ? "color"
            : "bw",
        settings: { aperture: "", shutter: "", iso: 0 },
        seasonYear,
        award: {
          label:
            category === "master-shot"
              ? "Master Shot"
              : `Foto del año · ${annualLabels[category]}`,
          seasonYear,
        },
      };
    });
  return {
    color: group("color", 0, 5),
    "blanco-y-negro": group("blanco-y-negro", 5, 5),
    "master-shot": populateMasterShot ? group("master-shot", 10, 3) : [],
  };
}
