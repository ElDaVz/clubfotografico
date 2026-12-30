import { expect, test, type Locator } from "@playwright/test";
import sharp from "sharp";
import photos from "../../fixtures/gallery/photos.json" with { type: "json" };
import { database, closeDatabase } from "../../src/shared/db";
import { publications } from "../../src/modules/publishing/schema";
import { reviewPublication } from "../../src/modules/publishing/service";
import { publicationActors, publicationEvent } from "../publication-fixture";
import { resetTestDatabase } from "../database";

test.afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});

type Region = { region: Locator; ids: string[] };

/** Every photo is present, in order, loaded and shown complete. */
async function inspectPhotos({ region, ids }: Region) {
  await expect(region.locator("figure")).toHaveCount(ids.length);
  expect(
    await region
      .locator("figure")
      .evaluateAll((items) =>
        items.map((item) => item.getAttribute("data-photo-id")),
      ),
  ).toEqual(ids);
  // Load every image before checking the final geometry.
  await region.locator("img").evaluateAll((images: HTMLImageElement[]) =>
    images.forEach((image) => {
      image.loading = "eager";
    }),
  );
  await expect
    .poll(() =>
      region
        .locator("img")
        .evaluateAll((images: HTMLImageElement[]) =>
          images.every((image) => image.naturalWidth > 0),
        ),
    )
    .toBe(true);
  const images = await region
    .locator("img")
    .evaluateAll((items: HTMLImageElement[]) =>
      items.map((image) => {
        const box = image.getBoundingClientRect();
        return {
          ratio: box.width / box.height,
          natural: image.naturalWidth / image.naturalHeight,
          fit: getComputedStyle(image).objectFit,
        };
      }),
    );
  for (const image of images) {
    expect(image.ratio).toBeCloseTo(image.natural, 1);
    expect(image.fit).toBe("contain");
  }
  return region.locator("figure").evaluateAll((items) =>
    items.map((item) => {
      const box = item.getBoundingClientRect();
      return {
        x: box.x,
        y: box.y,
        width: box.width,
        right: box.right,
        bottom: box.bottom,
      };
    }),
  );
}

async function inspectColumns(target: Region, width: number) {
  const mosaic = target.region.locator("figure").first().locator("..");
  await expect(mosaic).toHaveCSS("column-count", width <= 1040 ? "2" : "3");
  const boxes = await inspectPhotos(target);
  for (let index = 1; index < boxes.length; index++) {
    const previous = boxes[index - 1],
      current = boxes[index];
    if (Math.abs(current.x - previous.x) < 1)
      expect(current.y).toBeGreaterThanOrEqual(previous.bottom);
    else {
      expect(current.x).toBeGreaterThan(previous.x + previous.width);
      expect(current.y).toBeCloseTo(boxes[0].y, 0);
    }
  }
}

/** The cover reads left to right in rows that end level on every side. */
async function inspectRows(target: Region, filled = true) {
  const boxes = await inspectPhotos(target);
  const mosaic = (await target.region
    .locator("figure")
    .first()
    .locator("..")
    .boundingBox())!;
  const rows: (typeof boxes)[] = [];
  for (const box of boxes) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - box.y) < 1) {
      expect(box.x).toBeGreaterThan(row.at(-1)!.right);
      row.push(box);
    } else {
      if (row) expect(box.y).toBeGreaterThan(row[0].bottom);
      rows.push([box]);
    }
  }
  for (const row of rows) {
    for (const box of row)
      expect(Math.abs(box.bottom - row[0].bottom)).toBeLessThan(1);
    const left = row[0].x - mosaic.x;
    const right = mosaic.x + mosaic.width - row.at(-1)!.right;
    // A short row may be narrower, but it always stays centred.
    expect(Math.abs(left - right)).toBeLessThan(1);
    if (filled) expect(left).toBeLessThan(1);
  }
  return rows;
}

for (const width of [375, 834, 1280, 1920]) {
  test(`the home cover fills complete, level rows at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/home#galeria");
    await page.evaluate(() => document.fonts.ready);
    const region = page.getByRole("region", {
      name: "Galería del mes",
      exact: true,
    });
    const rows = await inspectRows({
      region,
      ids: photos.slice(0, 7).map((photo) => photo.id),
    });
    expect(rows.length).toBeGreaterThan(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await region.screenshot({
      path: testInfo.outputPath("cover-rows.png"),
      animations: "disabled",
    });
  });
}

for (const width of [375, 1280]) {
  for (const shape of ["portrait", "landscape"] as const) {
    test(`monthly mosaics keep complete ${shape} photos in ordered columns at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      const image = await sharp({
        create: {
          width: shape === "portrait" ? 240 : 480,
          height: 360,
          channels: 3,
          background: "#4b594f",
        },
      })
        .jpeg()
        .toBuffer();
      await page.route("**/api/demo/gallery/*", (route) =>
        route.fulfill({ body: image, contentType: "image/jpeg" }),
      );
      await page.goto("/galeria");
      await page.evaluate(() => document.fonts.ready);
      await inspectColumns(
        {
          region: page.getByRole("region", {
            name: "Fotografías del mes",
            exact: true,
          }),
          ids: photos.map((photo) => photo.id),
        },
        width,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }
}

test("monthly mosaics handle zero, one and two published photos and keep cover upload order", async ({
  page,
}) => {
  await resetTestDatabase();
  const [admin] = await publicationActors();
  const { event } = await publicationEvent(admin, 1, false);
  const { snapshot } = await reviewPublication(admin, event.id);
  await database()
    .insert(publications)
    .values({ eventId: event.id, publishedBy: admin.id, snapshot });
  await page.setViewportSize({ width: 375, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/publicaciones/*/fotos/*", (route) =>
    route.fulfill({
      path: "public/photographs/foto-del-mes-agosto-2026.jpg",
      contentType: "image/jpeg",
    }),
  );
  for (const count of [0, 1, 2]) {
    const selected = snapshot.photos.slice(0, count);
    await database()
      .update(publications)
      .set({
        snapshot: {
          ...snapshot,
          photos: selected,
          coverIds: selected.map((photo) => photo.id).reverse(),
          winnerId: selected[0]?.id ?? null,
        },
      });
    for (const path of ["/home#galeria", "/galeria"]) {
      await page.goto(path);
      const region = page.getByRole("region", {
        name: path === "/galeria" ? "Fotografías del mes" : "Galería del mes",
        exact: true,
      });
      const target = { region, ids: selected.map((photo) => photo.id) };
      if (count && path === "/galeria") await inspectColumns(target, 375);
      else if (count) await inspectRows(target, false);
      else {
        await expect(region.locator("figure")).toHaveCount(0);
        await expect(region).toContainText("La galería está por comenzar.");
      }
    }
  }
});
