import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280]) {
  test(`club identity stays light, local and readable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    const externalFonts: string[] = [];
    page.on("request", (request) => {
      if (/fonts\.(googleapis|gstatic)\.com/.test(request.url()))
        externalFonts.push(request.url());
    });
    for (const route of ["/home", "/ingresar"]) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const logo = page.locator("header .brand-logo");
      await expect(logo).toHaveAttribute("src", "/brand/club-logo.svg");
      await expect
        .poll(() =>
          logo.evaluate((image: HTMLImageElement) => image.naturalWidth),
        )
        .toBe(804);
      const proportions = await logo.evaluate((image) => {
        const box = image.getBoundingClientRect();
        return box.width / box.height;
      });
      expect(proportions).toBeCloseTo(804 / 356, 2);
      const identity = await page.evaluate(() => {
        const root = getComputedStyle(document.documentElement);
        const heading = document.querySelector("h1")!;
        return {
          scheme: root.colorScheme,
          background: getComputedStyle(document.body).backgroundColor,
          accent: root.getPropertyValue("--accent").trim(),
          heading: getComputedStyle(heading).fontFamily,
          body: getComputedStyle(document.body).fontFamily,
          headingFont: root
            .getPropertyValue("--font-heading")
            .trim()
            .split(",")[0]
            .replace(/["']/g, ""),
          bodyFont: root
            .getPropertyValue("--font-body")
            .trim()
            .split(",")[0]
            .replace(/["']/g, ""),
          fits: document.documentElement.scrollWidth <= innerWidth,
        };
      });
      expect(identity.scheme).toBe("light");
      expect(identity.background).toBe("rgb(248, 248, 248)");
      expect(identity.accent).toBe("#ff9c00");
      expect(identity.headingFont).not.toBe("");
      expect(identity.bodyFont).not.toBe("");
      expect(identity.heading).toContain(identity.headingFont);
      expect(identity.body).toContain(identity.bodyFont);
      expect(identity.fits).toBe(true);
      await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
        "href",
        /\/icon\.png/,
      );
      await expect(
        page.locator('link[rel="apple-touch-icon"]'),
      ).toHaveAttribute("href", /\/apple-icon\.png/);
    }
    expect(externalFonts).toEqual([]);
  });
}
