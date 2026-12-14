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
    await expect(
      page.getByRole("complementary", {
        name: "Demostración del archivo anual",
      }),
    ).toBeVisible();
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
    await expect(archive.getByRole("article")).toHaveCount(5);
    expect(
      await archive
        .locator("[data-year]")
        .evaluateAll((items) =>
          items.map((item) => Number((item as HTMLElement).dataset.year)),
        ),
    ).toEqual([2021, 2022, 2023, 2024, 2025]);
    const trigger = archive.getByRole("button", { name: /^Ampliar/ }).first();
    await trigger.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Foto del año · Color · 2021");
    if (width <= 860)
      await dialog
        .getByRole("button", { name: "Mostrar detalles", exact: true })
        .click();
    await expect(dialog).toContainText("no son resultados oficiales");
    await dialog
      .getByRole("button", { name: "Foto siguiente", exact: true })
      .click();
    await expect(dialog).toContainText("Foto del año · Color · 2022");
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
    ).toHaveCount(5);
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
    await expect(archive.getByRole("article")).toHaveCount(0);
    await expect(archive).toContainText(
      "Aquí se revelará la primera Master Shot",
    );
    await page.screenshot({
      path: testInfo.outputPath("master-shot-empty.png"),
    });
    await page
      .getByRole("link", {
        name: "Mostrar Master Shot con fotografías de ejemplo",
        exact: true,
      })
      .click();
    await expect(page).toHaveURL(/muestra=1/);
    await expect(archive.getByRole("article")).toHaveCount(3);
    await archive
      .getByRole("button", { name: /^Ampliar/ })
      .first()
      .click();
    await expect(dialog).toContainText("Master Shot · 2021");
    await expect(dialog.getByRole("button", { name: /^Ver / })).toHaveCount(3);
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
    await expect(archive.getByRole("article")).toHaveCount(3);
  });
}

test("annual example images can fail while their title and season remain", async ({
  page,
}) => {
  await page.route("**/api/demo/gallery/*", (route) => route.abort());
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
  await expect(dialog).toContainText("Foto del año · Blanco y negro · 2021");
  await expect(dialog.getByRole("img")).toHaveAttribute(
    "aria-label",
    /fotografía no disponible/,
  );
});

test("annual animation pauses when hidden and reduced motion reveals the full image", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/fotos-del-ano?categoria=master-shot&muestra=1");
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
    await expect(archive.getByRole("article")).toHaveCount(5);
    const image = archive.getByRole("img").first();
    await image.scrollIntoViewIfNeeded();
    await expect(image).toHaveCSS("opacity", "1");
    await page
      .getByRole("navigation", { name: "Categorías de Fotos del año" })
      .getByRole("link", { name: "Master Shot", exact: true })
      .click();
    await expect(
      page.getByText("Aquí se revelará la primera Master Shot", {
        exact: false,
      }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
