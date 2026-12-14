import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";

test.beforeAll(async () => {
  await prepareTestDatabase();
  await resetTestDatabase();
});
test.afterAll(closeDatabase);

async function waitForImage(photo: Locator, width: number) {
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(width);
}

async function deferOpening(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
  });
}

async function expose(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function settleIntersection(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

for (const width of [375, 1280]) {
  test(`the photograph opens once and settles complete at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/home");
    const feature = page.locator("#foto-del-mes");
    const photo = feature.getByRole("img");
    const frame = photo.locator("..");
    await expect(feature).toHaveAttribute("data-ready", "true");
    await waitForImage(photo, 720);
    await feature.scrollIntoViewIfNeeded();
    await expect(feature).toHaveAttribute("data-opening", "done", {
      timeout: 15_000,
    });
    await expect(photo).toHaveCSS("object-fit", "contain");
    await expect(photo).toHaveCSS("clip-path", "none");
    await expect(photo).toHaveCSS("filter", "none");
    const caption = feature.locator('[class*="caption"]').first();
    await expect(caption).toHaveCSS("opacity", "1");
    await expect(caption).toContainText("Hector Urizar");
    await expect(caption).toContainText("Agosto 2026");
    await expect(caption).toContainText("Flor minimalista (color)");
    await expect(feature.locator("[data-focus]")).toHaveCSS("opacity", "1");
    const scaleBounds = (await feature
      .locator('[class*="scale"]')
      .first()
      .boundingBox())!;
    const markerBounds = (await feature
      .locator("[data-marker]")
      .boundingBox())!;
    expect(markerBounds.x + markerBounds.width / 2).toBeCloseTo(
      scaleBounds.x + scaleBounds.width * (2 / 7),
      0,
    );
    expect(
      await feature.evaluate(
        (element) => element.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    const bounds = (await photo.boundingBox())!;
    expect(bounds.width / bounds.height).toBeCloseTo(4 / 3, 2);
    expect(bounds.width).toBeLessThanOrEqual(720);
    await page.screenshot({
      path: testInfo.outputPath("featured-settled.png"),
      fullPage: false,
      animations: "disabled",
    });
    // Leaving and returning must not replay the one-shot opening.
    await page.locator("#contacto").scrollIntoViewIfNeeded();
    await page.locator("#foto-del-mes").scrollIntoViewIfNeeded();
    await expect(feature).toHaveAttribute("data-opening", "done");
    expect(
      await feature.evaluate(
        (element) => element.getAnimations({ subtree: true }).length,
      ),
    ).toBe(0);
    await expect(frame).toHaveCSS("overflow", "hidden");
  });
}

test("hidden documents and offscreen positions pause the opening, which resumes in place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await deferOpening(page);
  await page.goto("/home");
  const feature = page.locator("#foto-del-mes");
  const photo = feature.getByRole("img");
  await expect(feature).toHaveAttribute("data-ready", "true");
  await waitForImage(photo, 720);
  await feature.scrollIntoViewIfNeeded();
  await settleIntersection(page);
  await expect(feature).toHaveAttribute("data-opening", "idle");
  await page.addStyleTag({
    content:
      "#foto-del-mes * { animation-duration: 12s !important; animation-delay: 1s !important; }",
  });
  await expose(page);
  await expect(feature).toHaveAttribute("data-opening", "running");
  await expect(feature).toHaveAttribute("data-suspended", "false");
  await expect(photo).toHaveCSS("animation-play-state", "running");
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await expect(feature).toHaveAttribute(
      "data-suspended",
      hidden ? "true" : "false",
    );
    await expect(photo).toHaveCSS(
      "animation-play-state",
      hidden ? "paused" : "running",
    );
  }
  await page.locator("#contacto").scrollIntoViewIfNeeded();
  await expect(feature).toHaveAttribute("data-suspended", "true");
  await expect(photo).toHaveCSS("animation-play-state", "paused");
  await feature.scrollIntoViewIfNeeded();
  await expect(feature).toHaveAttribute("data-suspended", "false");
  await expect(photo).toHaveCSS("animation-play-state", "running");
});

for (const width of [375, 1280]) {
  for (const shape of [
    { name: "horizontal", width: 900, height: 600 },
    { name: "vertical", width: 600, height: 900 },
    { name: "square", width: 600, height: 600 },
    { name: "panoramic", width: 1800, height: 150 },
  ]) {
    test(`the complete ${shape.name} photograph stays centered with its decorative focus at ${width}px`, async ({
      page,
    }) => {
      const image = await sharp({
        create: {
          width: shape.width,
          height: shape.height,
          channels: 3,
          background: "#343a32",
        },
      })
        .jpeg()
        .toBuffer();
      await page.route("**/photographs/foto-del-mes-agosto-2026.jpg", (route) =>
        route.fulfill({ contentType: "image/jpeg", body: image }),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/home");
      const feature = page.locator("#foto-del-mes");
      const photo = feature.getByRole("img");
      const frame = photo.locator("..");
      const focus = feature.locator("[data-focus]");
      await waitForImage(photo, shape.width);
      await feature.scrollIntoViewIfNeeded();
      await expect
        .poll(async () => {
          const box = (await frame.boundingBox())!;
          return box.width / box.height;
        })
        .toBeCloseTo(shape.width / shape.height, 2);
      await expect(photo).toHaveCSS("object-fit", "contain");
      await expect(photo).toHaveCSS("clip-path", "none");
      await expect(photo).toHaveCSS("filter", "none");
      await expect(feature).toHaveAttribute("data-opening", "done");
      const bounds = (await photo.boundingBox())!;
      const frameBounds = (await frame.boundingBox())!;
      const focusBounds = (await focus.boundingBox())!;
      const rootFontSize = await page.evaluate(() =>
        parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
      expect(focusBounds.width).toBeCloseTo(
        Math.min(
          Math.min(bounds.width, bounds.height) * 0.14,
          rootFontSize * 5.5,
        ),
        0,
      );
      expect(bounds.width / bounds.height).toBeCloseTo(
        shape.width / shape.height,
        2,
      );
      for (const key of ["x", "y", "width", "height"] as const)
        expect(Math.abs(bounds[key] - frameBounds[key])).toBeLessThan(1);
      expect(focusBounds.x + focusBounds.width / 2).toBeCloseTo(
        bounds.x + bounds.width / 2,
        0,
      );
      expect(focusBounds.y + focusBounds.height / 2).toBeCloseTo(
        bounds.y + bounds.height / 2,
        0,
      );
      expect(focusBounds.x).toBeGreaterThanOrEqual(bounds.x);
      expect(focusBounds.y).toBeGreaterThanOrEqual(bounds.y);
      expect(focusBounds.x + focusBounds.width).toBeLessThanOrEqual(
        bounds.x + bounds.width,
      );
      expect(focusBounds.y + focusBounds.height).toBeLessThanOrEqual(
        bounds.y + bounds.height,
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    });
  }
}
