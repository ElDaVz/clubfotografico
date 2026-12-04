import { expect, test } from "@playwright/test";
import photos from "../../fixtures/gallery/photos.json" with { type: "json" };

for (const width of [375, 834, 1280]) {
  test(`gallery filters, rows and viewer share a stable ordered selection at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/galeria");
    const gallery = page.getByRole("region", { name: "Fotografías del mes" });
    const filters = gallery.getByRole("group", {
      name: "Filtrar por división",
    });
    await expect(filters.getByRole("button")).toHaveCount(5);
    for (const division of ["Todas", "Master", "A", "B", "C"]) {
      await filters
        .getByRole("button", { name: division, exact: true })
        .click();
      await expect(
        filters.getByRole("button", { name: division, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
      const expected =
        division === "Todas"
          ? photos
          : photos.filter((photo) => photo.division === division);
      await expect(gallery.getByRole("status")).toHaveText(
        `${expected.length} fotografías`,
      );
      await expect(gallery.locator("figure")).toHaveCount(expected.length);
      expect(
        await gallery
          .locator("figure")
          .evaluateAll((items) =>
            items.map((item) => item.getAttribute("data-photo-id")),
          ),
      ).toEqual(expected.map((photo) => photo.id));
      const trigger = gallery.getByRole("button", {
        name: `Abrir ${expected[0].title}`,
        exact: true,
      });
      await trigger.scrollIntoViewIfNeeded();
      const scrollBefore = await page.evaluate(() => scrollY);
      await trigger.click();
      const viewer = page.getByRole("dialog");
      const strip = viewer.getByRole("group", {
        name: "Miniaturas de la selección",
      });
      await expect(strip.getByRole("button")).toHaveCount(expected.length);
      await expect(viewer).toContainText(`1 / ${expected.length}`);
      await page.keyboard.press("ArrowLeft");
      await expect(viewer.getByRole("heading")).toHaveText(
        expected.at(-1)!.title,
      );
      await expect(strip.getByRole("button").last()).toHaveAttribute(
        "aria-current",
        "true",
      );
      await strip.getByRole("button").nth(1).click();
      await expect(viewer.getByRole("heading")).toHaveText(expected[1].title);
      await expect(strip.getByRole("button").nth(1)).toHaveAttribute(
        "aria-current",
        "true",
      );
      await page.keyboard.press("ArrowRight");
      await expect(viewer.getByRole("heading")).toHaveText(expected[2].title);
      const enlarged = viewer.getByRole("group", {
        name: "Fotografía ampliada",
      });
      await expect(enlarged.getByRole("img")).toHaveCSS(
        "object-fit",
        "contain",
      );
      const imageBox = (await enlarged.boundingBox())!;
      const infoBox = (await viewer
        .getByRole("group", { name: "Información de la fotografía" })
        .boundingBox())!;
      if (width > 860)
        expect(infoBox.x).toBeGreaterThanOrEqual(imageBox.x + imageBox.width);
      else
        expect(infoBox.y).toBeGreaterThanOrEqual(imageBox.y + imageBox.height);
      await page.keyboard.press("Escape");
      await expect(viewer).toBeHidden();
      await expect(trigger).toBeFocused();
      expect(await page.evaluate(() => scrollY)).toBeCloseTo(scrollBefore, 0);
      await expect(
        filters.getByRole("button", { name: division, exact: true }),
      ).toHaveAttribute("aria-pressed", "true");
    }
    await filters.getByRole("button", { name: "Todas", exact: true }).click();
    const pictures = gallery.locator("figure");
    const positions: { top: number; bottom: number; height: number }[] = [];
    for (const figure of await pictures.all()) {
      const image = figure.getByRole("img");
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBeGreaterThan(0);
      await expect(image).toHaveCSS("object-fit", "contain");
      const geometry = await image.evaluate((element: HTMLImageElement) => {
        const box = element.getBoundingClientRect();
        return {
          actualRatio: box.width / box.height,
          originalRatio: element.naturalWidth / element.naturalHeight,
          top: box.top + scrollY,
          bottom: box.bottom + scrollY,
          height: box.height,
        };
      });
      expect(geometry.actualRatio).toBeCloseTo(geometry.originalRatio, 2);
      positions.push(geometry);
    }
    if (width <= 640) {
      // A collection should remain a mosaic on phones, rather than a full-width feed.
      expect(
        positions.some(
          (position, index) =>
            index > 0 && Math.abs(position.top - positions[index - 1].top) < 1,
        ),
      ).toBe(true);
      expect(positions[0].height).toBeLessThan(190);
    }
    for (let index = 1; index < positions.length; index++) {
      const before = positions[index - 1];
      const current = positions[index];
      expect(current.top + 1).toBeGreaterThanOrEqual(before.top);
      if (Math.abs(current.top - before.top) < 1)
        expect(Math.abs(current.height - before.height)).toBeLessThan(1);
      else expect(current.top + 1).toBeGreaterThanOrEqual(before.bottom);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("gallery filters are keyboard operable and a failed photo retains its ordered place", async ({
  page,
}) => {
  await page.route("**/api/demo/gallery/club-02", (route) => route.abort());
  await page.goto("/galeria");
  const gallery = page.getByRole("region", { name: "Fotografías del mes" });
  const filter = gallery
    .getByRole("group", { name: "Filtrar por división" })
    .getByRole("button", { name: "A", exact: true });
  await filter.focus();
  await page.keyboard.press("Enter");
  await expect(filter).toHaveAttribute("aria-pressed", "true");
  await expect(gallery.getByRole("status")).toHaveText("3 fotografías");
  const first = gallery.locator("figure").first();
  await expect(first).toHaveAttribute("data-photo-id", "club-02");
  await expect(first.getByRole("img")).toHaveAccessibleName(
    /fotografía no disponible/i,
  );
  await first.getByRole("button").click();
  const viewer = page.getByRole("dialog");
  await expect(viewer.getByRole("heading")).toHaveText("Línea de costa");
  await expect(
    viewer.getByRole("group", { name: "Fotografía ampliada" }).getByRole("img"),
  ).toHaveAccessibleName(/fotografía no disponible/i);
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByRole("heading")).toHaveText("Constelación de gotas");
  await viewer.getByRole("button", { name: "Cerrar fotografía" }).click();
  await expect(first.getByRole("button")).toBeFocused();
});
