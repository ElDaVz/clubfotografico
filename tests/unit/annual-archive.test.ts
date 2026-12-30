import { statSync } from "node:fs";
import { expect, it } from "vitest";
import { annualGallery } from "../../src/shared/annual-gallery";

it("exposes only the curated 2018–2026 annual archive", () => {
  const archive = annualGallery();
  expect(archive.color).toHaveLength(9);
  expect(archive["blanco-y-negro"]).toHaveLength(9);
  expect(archive["master-shot"]).toHaveLength(1);
  for (const category of [archive.color, archive["blanco-y-negro"]]) {
    expect(category.map((photo) => photo.seasonYear)).toEqual([
      2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026,
    ]);
    expect(category.every((photo) => photo.src.endsWith(".webp"))).toBe(true);
  }
  expect(archive["master-shot"][0]).toMatchObject({
    seasonYear: 2026,
    category: "bw",
    award: { label: "Master Shot", seasonYear: 2026 },
  });
});

it("ships a light copy and a blurred hint for every annual photograph", () => {
  for (const photo of Object.values(annualGallery()).flat()) {
    expect(photo.blur, photo.src).toMatch(/^data:image\/webp;base64,/);
    expect(statSync(`public${photo.light}`).size).toBeLessThan(
      statSync(`public${photo.src}`).size,
    );
  }
});
