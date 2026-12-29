import { expect, test } from "@playwright/test";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
import {
  finishedAnnualEvent,
  publicationActors,
  publicationPassword,
} from "../publication-fixture";
test.beforeAll(prepareTestDatabase);
test.beforeEach(resetTestDatabase);
test.afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});
for (const width of [375, 1280])
  test(`administrator publishes the annual jornada into Fotos del año at ${width}px`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const [admin] = await publicationActors();
    const { event, winners } = await finishedAnnualEvent(admin);
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("publicador");
    await page
      .getByLabel("Contraseña", { exact: true })
      .fill(publicationPassword);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto(`/admin/eventos/${event.id}`);
    await page
      .getByRole("link", { name: "Publicar resultados anuales" })
      .click();
    await expect(
      page
        .getByRole("region", { name: "Ganadoras anuales" })
        .getByRole("article"),
    ).toHaveCount(3);
    await page
      .getByRole("button", { name: "Publicar resultados anuales" })
      .click();
    await expect(
      page.getByRole("button", { name: "Publicada en Fotos del año" }),
    ).toBeDisabled();
    await page.goto(`/admin/eventos/${event.id}`);
    await expect(
      page
        .getByRole("list", { name: "Progreso del evento" })
        .locator('[aria-current="step"]'),
    ).toContainText("Publicada");

    const visitor = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const publicPage = await visitor.newPage();
    for (const [index, category] of [
      "master-shot",
      "color",
      "blanco-y-negro",
    ].entries()) {
      await publicPage.goto(`/fotos-del-ano?categoria=${category}`);
      const image = publicPage
        .getByRole("article")
        .locator(`img[src$="/fotos/${winners[index].id}"]`)
        .first();
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((node) => (node as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
    }
    await visitor.close();
  });
