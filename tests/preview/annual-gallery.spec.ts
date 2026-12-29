import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280]) {
  test(`annual categories and the Master Shot exhibition work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/fotos-del-ano");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fotos del año.",
    );
    await expect(page.getByRole("complementary")).toHaveCount(0);
    const categories = page.getByRole("navigation", {
      name: "Categorías de Fotos del año",
    });
    await expect(
      categories.getByRole("link", { name: "Color", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    let archive = page.getByRole("region", {
      name: "Archivo · Color",
      exact: true,
    });
    await expect(archive.getByRole("article")).toHaveCount(9);
    expect(
      await archive
        .locator("[data-year]")
        .evaluateAll((items) =>
          items.map((item) => Number((item as HTMLElement).dataset.year)),
        ),
    ).toEqual([2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    // Color photographs carry only their year, never a sequence number.
    await expect(archive.getByText(/^0\d$/)).toHaveCount(0);
    const trigger = archive.getByRole("button", { name: /^Ampliar/ }).first();
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Foto del año · Color · 2018");
    if (width <= 860)
      await dialog
        .getByRole("button", { name: "Mostrar detalles", exact: true })
        .click();
    await dialog
      .getByRole("button", { name: "Foto siguiente", exact: true })
      .click();
    await expect(dialog).toContainText("Foto del año · Color · 2019");
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await categories
      .getByRole("link", { name: "Blanco y negro", exact: true })
      .click();
    await expect(page).toHaveURL(/categoria=blanco-y-negro/);
    await expect(
      page
        .getByRole("region", { name: "Archivo · Blanco y negro", exact: true })
        .getByRole("article"),
    ).toHaveCount(9);
    await page.goBack();
    await expect(
      categories.getByRole("link", { name: "Color", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.goForward();
    await expect(
      categories.getByRole("link", { name: "Blanco y negro", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await categories
      .getByRole("link", { name: "Master Shot", exact: true })
      .click();
    archive = page.getByRole("region", {
      name: "Archivo · Master Shot",
      exact: true,
    });
    await expect(archive.getByRole("article")).toHaveCount(1);
    await expect(archive.locator("[data-ambient]")).not.toHaveCSS(
      "background-image",
      "none",
    );
    await page.screenshot({
      path: testInfo.outputPath("master-shot-empty.png"),
    });
    await archive
      .getByRole("button", { name: /^Ampliar/ })
      .first()
      .click();
    await expect(dialog).toContainText("Master Shot · 2026");
    // A single photograph needs no filmstrip.
    await expect(dialog.getByRole("button", { name: /^Ver / })).toHaveCount(0);
    const image = dialog
      .getByRole("group", { name: "Fotografía ampliada", exact: true })
      .getByRole("img");
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      )
      .toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await archive.getByRole("article").first().scrollIntoViewIfNeeded();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("master-shot-populated.png"),
    });
    await page.reload();
    await expect(archive.getByRole("article")).toHaveCount(1);
  });
}

test("annual category changes preserve scroll and reveal the archive smoothly", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/fotos-del-ano");
  const categories = page.getByRole("navigation", {
    name: "Categorías de Fotos del año",
  });
  const blackAndWhite = categories.getByRole("link", {
    name: "Blanco y negro",
    exact: true,
  });
  await blackAndWhite.scrollIntoViewIfNeeded();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await blackAndWhite.click();
  await expect(page).toHaveURL(/categoria=blanco-y-negro$/);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBe(scrollBefore);
  const bwArchive = page.getByRole("region", {
    name: "Archivo · Blanco y negro",
    exact: true,
  });
  await expect(bwArchive.locator("[data-archive-content]")).not.toHaveCSS(
    "animation-name",
    "none",
  );

  await categories.getByRole("link", { name: "Color", exact: true }).click();
  const colorArchive = page.getByRole("region", {
    name: "Archivo · Color",
    exact: true,
  });
  const backdrop = page.locator("[data-backdrop]");
  await expect(backdrop).toHaveCount(1);
  await expect(backdrop).toHaveCSS("position", "fixed");
  const firstEntry = colorArchive.getByRole("article").first();
  await firstEntry.scrollIntoViewIfNeeded();
  await expect(firstEntry).toHaveAttribute("data-current", "true");
  const firstYear = firstEntry.locator("[data-year-label]");
  await expect(firstYear).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  await expect(firstYear).toHaveCSS("background-image", /linear-gradient/);
  await expect(backdrop).toHaveAttribute("data-backdrop-year", "2018");
  const timeline = colorArchive.locator("[data-timeline]");
  const progressBefore = await timeline.evaluate((element) =>
    Number(element.style.getPropertyValue("--progress")),
  );
  const thirdEntry = colorArchive.getByRole("article").nth(2);
  await thirdEntry.scrollIntoViewIfNeeded();
  await expect(thirdEntry).toHaveAttribute("data-current", "true");
  await expect(backdrop).toHaveAttribute("data-backdrop-year", "2020");
  await expect
    .poll(() =>
      timeline.evaluate((element) =>
        Number(element.style.getPropertyValue("--progress")),
      ),
    )
    .toBeGreaterThan(progressBefore);
  await expect
    .poll(() =>
      backdrop.boundingBox().then((box) => Math.abs(box?.y ?? Infinity)),
    )
    .toBeLessThan(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(backdrop.locator('[data-on="true"]')).toHaveCSS(
    "transition-duration",
    "0s",
  );

  await page.emulateMedia({ reducedMotion: "reduce" });
  await categories
    .getByRole("link", { name: "Master Shot", exact: true })
    .click();
  const masterArchive = page.getByRole("region", {
    name: "Archivo · Master Shot",
    exact: true,
  });
  await expect(masterArchive.locator("[data-archive-content]")).toHaveCSS(
    "animation-name",
    "none",
  );
});

test("each color year washes the page with its own photograph and develops like black and white", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/fotos-del-ano?categoria=color");
  const veil = page.locator("[data-backdrop]");
  await expect(veil).toHaveCount(1);
  const tones = new Set<string>();
  for (const article of await page.getByRole("article").all()) {
    await article.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        article.evaluate((node) => node.style.getPropertyValue("--tone")),
      )
      .toMatch(/^oklch/);
    tones.add(
      await article.evaluate((node) => node.style.getPropertyValue("--tone")),
    );
    await expect(article.getByRole("img")).toHaveCSS(
      "animation-name",
      /reveal-mono/,
    );
  }
  expect(tones.size).toBe(9);
  const washes = await veil
    .locator("[data-on]")
    .evaluateAll((layers) =>
      layers.map((layer) => getComputedStyle(layer).backgroundImage),
    );
  expect(new Set(washes).size).toBe(9);
  expect(washes.every((wash) => wash.startsWith('url("data:image/'))).toBe(
    true,
  );
  await expect(veil.locator('[data-on="true"]')).toHaveCSS("opacity", "1");
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(veil).toHaveCSS("opacity", "0");
});

test("monochrome years stay legible and Master Shot cover shines", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/fotos-del-ano?categoria=blanco-y-negro");
  const firstEntry = page.getByRole("article").first();
  await firstEntry.scrollIntoViewIfNeeded();
  const year = firstEntry.locator("[data-year-label]");
  await expect(year).toHaveText("2018");
  await expect(year).toHaveCSS("color", "rgb(23, 23, 23)");
  await expect(year).toHaveCSS("font-weight", "700");

  await page.goto("/fotos-del-ano");
  const masterCard = page.locator('a[data-kind="master-shot"]');
  await expect
    .poll(() =>
      masterCard.evaluate(
        (card) => getComputedStyle(card, "::before").animationName,
      ),
    )
    .not.toBe("none");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await masterCard.evaluate(
      (card) => getComputedStyle(card, "::before").animationName,
    ),
  ).toBe("none");
});

test("annual archive images can fail while their title and season remain", async ({
  page,
}) => {
  await page.route("**/photographs/annual/**", (route) => route.abort());
  await page.goto("/fotos-del-ano?categoria=blanco-y-negro");
  const archive = page.getByRole("region", {
    name: "Archivo · Blanco y negro",
    exact: true,
  });
  await archive
    .getByRole("button", { name: /^Ampliar/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Foto del año · Blanco y negro · 2018");
  await expect(dialog.getByRole("img")).toHaveAttribute(
    "aria-label",
    /fotografía no disponible/,
  );
});

test("annual animation pauses when hidden and reduced motion reveals the full image", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/fotos-del-ano?categoria=master-shot");
  await page.addStyleTag({
    content: "[data-motion] img { animation-duration: 30s !important; }",
  });
  const article = page
    .getByRole("region", { name: "Archivo · Master Shot", exact: true })
    .getByRole("article")
    .first();
  await article.scrollIntoViewIfNeeded();
  await expect(article).toHaveAttribute("data-active", "true");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(article).toHaveAttribute("data-active", "false");
  await expect(article.locator("img")).toHaveCSS(
    "animation-play-state",
    "paused",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(article.locator("img")).toHaveCSS("opacity", "1");
  await expect(article.locator("img")).toHaveCSS("clip-path", "none");
});

test("annual category links and photographs remain available without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 900 },
  });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/fotos-del-ano?categoria=blanco-y-negro`);
    const archive = page.getByRole("region", {
      name: "Archivo · Blanco y negro",
      exact: true,
    });
    await expect(archive.getByRole("article")).toHaveCount(9);
    const image = archive.getByRole("img").first();
    // Playwright's stability check needs page scripts, which are disabled here.
    await image.evaluate((node) => node.scrollIntoView());
    await expect(image).toHaveCSS("opacity", "1");
    await page
      .getByRole("navigation", { name: "Categorías de Fotos del año" })
      .getByRole("link", { name: "Master Shot", exact: true })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Archivo · Master Shot", exact: true })
        .getByRole("article"),
    ).toHaveCount(1);
  } finally {
    await context.close();
  }
});
