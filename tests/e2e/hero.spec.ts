import { expect, test } from "@playwright/test";

for (const width of [375, 834, 900, 901, 1440]) {
  test(`text-only hero title fits at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/hydration|hydrated|didn't match|did not match/i.test(message.text()))
        errors.push(message.text());
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await page.reload();
      else await page.goto("/home");
      const title = page.getByRole("heading", { level: 1 });
      await expect(title).toHaveAccessibleName(
        "Compartiendo lo que nuestros ojos ven.",
      );
      await expect(title.locator(":scope > span")).toHaveText([
        "Compartiendo lo que",
        "nuestros ojos ven.",
      ]);
      await expect(title).toHaveCSS("font-style", "normal");
      const root = page.locator("[data-hero-title]");
      await expect(root).toHaveAttribute("data-calibrated", "true");
      await expect(root.locator("[data-hero-eye]")).toHaveCount(2);
      await expect(root.locator("[data-hero-eye] i").first()).toBeVisible();
      await expect(page.locator("#inicio img, #inicio figure")).toHaveCount(0);
      await expect(root.locator("h1")).toHaveCount(1);
      await expect(title).toHaveCSS("color", "rgb(20, 20, 20)");
      await expect(title).toHaveCSS("clip-path", "none");
      const expectedFontSize =
        width <= 900
          ? width * 0.084
          : Math.min(160, Math.max(40, width * 0.08));
      expect(
        await title.evaluate((element) =>
          parseFloat(getComputedStyle(element).fontSize),
        ),
      ).toBeCloseTo(expectedFontSize, 1);
      const heroBox = (await page.locator("#inicio").boundingBox())!;
      for (const line of await title.locator(":scope > span").all()) {
        for (const word of await line.locator(":scope > span").all()) {
          const box = (await word.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          expect(box.y + box.height).toBeLessThanOrEqual(
            heroBox.y + heroBox.height,
          );
        }
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath("hero.png"),
      animations: "disabled",
      fullPage: false,
    });
  });
}

test("hero retains readable text without any photo panel", async ({ page }) => {
  await page.goto("/home");
  const hero = page.locator("#inicio");
  await expect(hero.getByRole("img")).toHaveCount(0);
  await expect(hero.getByRole("heading", { level: 1 })).toHaveAccessibleName(
    "Compartiendo lo que nuestros ojos ven.",
  );
  await expect(
    hero.getByRole("link", { name: "Ver foto del mes" }),
  ).toBeVisible();
  await hero.getByRole("link", { name: "Ver foto del mes" }).click();
  await expect(page).toHaveURL(/#foto-del-mes$/);
  await expect(page.locator("#foto-del-mes")).toContainText("Hector Urizar");
});

for (const width of [375, 834, 1440]) {
  test(`hero lines travel in opposite directions without clipping at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/home");
    const root = page.locator("[data-hero-title]");
    await expect(root).toHaveAttribute("data-calibrated", "true");
    await page.evaluate(() => window.scrollTo(0, 80));
    const lines = page.locator("#home-title > span");
    await expect
      .poll(() =>
        lines
          .first()
          .evaluate(
            (line) =>
              new DOMMatrixReadOnly(getComputedStyle(line).transform).m41,
          ),
      )
      .toBeGreaterThan(0);
    await expect
      .poll(() =>
        lines
          .last()
          .evaluate(
            (line) =>
              new DOMMatrixReadOnly(getComputedStyle(line).transform).m41,
          ),
      )
      .toBeLessThan(0);
    const limits = await root.evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        forward: parseFloat(style.getPropertyValue("--ht-forward")),
        backward: parseFloat(style.getPropertyValue("--ht-backward")),
      };
    });
    for (const limit of Object.values(limits)) {
      expect(limit).toBeGreaterThanOrEqual(0);
      expect(limit).toBeLessThanOrEqual(width * 0.09);
    }
    // Inspect the complete travel range, not just the small current scroll offset.
    // Pausing through reduced motion also verifies the real runtime preference change.
    for (let cycle = 0; cycle < 2; cycle++) {
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect
        .poll(() =>
          page.evaluate(
            () => matchMedia("(prefers-reduced-motion: reduce)").matches,
          ),
        )
        .toBe(true);
      await expect(root).toHaveAttribute("data-running", "false");
      for (const line of await lines.all())
        await expect(line).toHaveCSS("transform", "none");
      expect(
        await root.evaluate((element) =>
          element.style.getPropertyValue("--ht-progress"),
        ),
      ).toBe("0");
      for (const eye of await root.locator("[data-hero-eye]").all()) {
        expect(
          await eye.evaluate((element) =>
            ["--ht-px", "--ht-py", "--ht-blink"].map((property) =>
              element.style.getPropertyValue(property),
            ),
          ),
        ).toEqual(["0px", "0px", "1"]);
      }
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect(root).toHaveAttribute("data-running", "true");
    }
    await page.locator("#sobre-nosotros").scrollIntoViewIfNeeded();
    await expect(root).toHaveAttribute("data-running", "false");
    await page.evaluate(() => window.scrollTo(0, 80));
    await expect(root).toHaveAttribute("data-running", "true");
    const extremes = await lines.evaluateAll(
      (elements, travel) =>
        elements.map((line, index) => {
          const bounds = line.getBoundingClientRect();
          const x = new DOMMatrixReadOnly(getComputedStyle(line).transform).m41;
          const maximum = index === 0 ? travel.forward : -travel.backward;
          return {
            left: bounds.left - x + maximum,
            right: bounds.right - x + maximum,
          };
        }),
      limits,
    );
    for (const bounds of extremes) {
      expect(bounds.left).toBeGreaterThanOrEqual(0);
      expect(bounds.right).toBeLessThanOrEqual(width);
    }
    await page.setViewportSize({
      width: width === 1440 ? 375 : 1440,
      height: 900,
    });
    await expect
      .poll(() =>
        root.evaluate((element) => {
          const style = getComputedStyle(element);
          const first = element.querySelector<HTMLElement>("h1 > span")!;
          return (
            first.offsetWidth +
              parseFloat(style.getPropertyValue("--ht-forward")) <=
            element.clientWidth + 1
          );
        }),
      )
      .toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const line of await lines.all()) {
      await expect
        .poll(() =>
          line.evaluate(
            (element) =>
              new DOMMatrixReadOnly(getComputedStyle(element).transform).m41,
          ),
        )
        .toBe(0);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("hero pauses even if the reduced-motion change notification is unavailable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 834, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = original(query);
      if (query === "(prefers-reduced-motion: reduce)") {
        // Simulate a missing change notification while retaining native matches.
        media.addEventListener("change", (event) =>
          event.stopImmediatePropagation(),
        );
      }
      return media;
    };
  });
  await page.goto("/home");
  const root = page.locator("[data-hero-title]");
  await expect(root).toHaveAttribute("data-running", "true");
  await page.evaluate(() => window.scrollTo(0, 80));
  await expect
    .poll(() =>
      root.evaluate((element) =>
        Number(element.style.getPropertyValue("--ht-progress")),
      ),
    )
    .toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      page.evaluate(
        () => matchMedia("(prefers-reduced-motion: reduce)").matches,
      ),
    )
    .toBe(true);
  await expect(root).toHaveAttribute("data-running", "false");
  for (const line of await page.locator("#home-title > span").all())
    await expect(line).toHaveCSS("transform", "none");
  const read = () =>
    root.evaluate((element) => ({
      progress: element.style.getPropertyValue("--ht-progress"),
      eyes: [...element.querySelectorAll<HTMLElement>("[data-hero-eye]")].map(
        (eye) =>
          ["--ht-px", "--ht-py", "--ht-blink"].map((property) =>
            eye.style.getPropertyValue(property),
          ),
      ),
    }));
  const paused = await read();
  expect(paused).toEqual({
    progress: "0",
    eyes: [
      ["0px", "0px", "1"],
      ["0px", "0px", "1"],
    ],
  });
  await page.mouse.move(100, 100);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect(await read()).toEqual(paused);
});
