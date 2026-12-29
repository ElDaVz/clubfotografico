import { expect, test } from "@playwright/test";
import photos from "../../fixtures/gallery/photos.json" with { type: "json" };

for (const width of [375, 834, 1280]) {
  for (const scenario of [
    "normal",
    "reduced-motion",
    "missing-image",
  ] as const) {
    test(`four division fans preserve podiums at ${width}px (${scenario})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        reducedMotion:
          scenario === "reduced-motion" ? "reduce" : "no-preference",
      });
      if (scenario === "missing-image")
        await page.route("**/api/demo/gallery/club-02", (route) =>
          route.abort(),
        );
      await page.goto("/home#ganadores-del-mes");
      const winners = page.locator("#ganadores-del-mes");
      await expect(winners.getByRole("article")).toHaveCount(4);
      for (const division of ["Master", "A", "B", "C"]) {
        const article = winners.getByRole("article", {
          name: `División ${division}`,
          exact: true,
        });
        const expected = photos
          .filter((photo) => photo.division === division)
          .slice(0, division === "Master" ? 3 : 5);
        const button = article.getByRole("button", {
          name: `Ver podio de División ${division}`,
          exact: true,
        });
        const frames = button.locator('[class*="fanCard"]');
        await expect(frames).toHaveCount(expected.length);
        await expect(frames.locator(":scope > span")).toHaveCount(0);
        await button.scrollIntoViewIfNeeded();
        for (const frame of await frames.all()) {
          const box = (await frame.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          const image = frame.locator("img");
          if (await image.count())
            await expect(image).toHaveCSS("object-fit", "cover");
        }
        if (scenario === "reduced-motion")
          await expect(frames.first()).toHaveCSS("transition-duration", "0s");
        await button.focus();
        await page.keyboard.press("Enter");
        const viewer = page.getByRole("dialog");
        await expect(viewer).toBeVisible();
        await expect(
          viewer
            .getByRole("group", { name: "Puestos del podio" })
            .getByRole("button")
            .and(viewer.locator(":enabled")),
        ).toHaveCount(expected.length);
        await expect(viewer).toContainText(`División ${division}`);
        await page.keyboard.press("Escape");
        await expect(viewer).toHaveCount(0);
        await expect(button).toBeFocused();
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    });
  }
}
