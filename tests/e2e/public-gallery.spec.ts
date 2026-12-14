import { expect, test } from "@playwright/test";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
test.beforeAll(async () => {
  await prepareTestDatabase();
  await resetTestDatabase();
});
test.afterAll(closeDatabase);

for (const width of [320, 834, 1280]) {
  test(`gallery cover and full route remain honest and navigable at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const privateRequests: string[] = [];
    page.on("request", (request) => {
      if (
        /^\/api\/(submissions|judging)(\/|$)/.test(
          new URL(request.url()).pathname,
        )
      )
        privateRequests.push(request.url());
    });
    await page.goto("/home#galeria");
    await page.evaluate(() => document.fonts.ready);
    const cover = page.getByRole("region", {
      name: "Galería del mes",
      exact: true,
    });
    await expect(cover).toContainText("Aún no hay un salón publicado");
    await expect(cover.getByRole("img")).toHaveCount(0);
    await cover.screenshot({
      path: testInfo.outputPath("gallery-cover.png"),
      animations: "disabled",
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await cover.getByRole("link", { name: "Ver galería", exact: true }).click();
    await expect(page).toHaveURL(/\/galeria$/);
    await expect(page).toHaveTitle(/Galería del mes/);
    await expect(
      page.getByRole("heading", { level: 1, name: "Galería del mes" }),
    ).toBeVisible();
    const main = page.getByRole("main");
    await expect(main).toContainText("Aún no hay un salón publicado");
    await expect(main.locator("img, button, select, input")).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("gallery-empty.png"),
      fullPage: true,
    });
    await page.reload();
    await expect(main).toContainText("Aún no hay un salón publicado");
    await main.getByRole("link", { name: "Volver al inicio" }).click();
    await expect(page).toHaveURL(/\/home#galeria$/);
    await expect(cover.getByRole("heading", { level: 2 })).toBeInViewport();
    expect(privateRequests).toEqual([]);
  });
}

test("gallery is accessible directly without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 900 },
  });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/galeria`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Galería del mes",
    );
    await expect(page.getByRole("main")).toContainText(
      "Aún no hay un salón publicado",
    );
    await page.getByRole("link", { name: "Volver al inicio" }).click();
    await expect(page).toHaveURL(/\/home#galeria$/);
    await page
      .getByRole("region", { name: "Galería del mes", exact: true })
      .getByRole("link", { name: "Ver galería", exact: true })
      .click();
    await expect(page).toHaveURL(/\/galeria$/);
  } finally {
    await context.close();
  }
});
