import { expect, test } from "@playwright/test";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
import {
  closableSeason,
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
  test(`administrator reviews the diff, adjusts it and closes the season at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const [admin] = await publicationActors();
    await closableSeason(admin);
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("publicador");
    await page
      .getByLabel("Contraseña", { exact: true })
      .fill(publicationPassword);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto("/admin/eventos?seasonYear=2026");
    await page.getByRole("link", { name: "Cierre de temporada" }).click();
    await expect(page).toHaveURL(/\/admin\/temporadas\/2026\/cierre$/);
    await expect(
      page.getByRole("row").filter({ hasText: "Ana Primera" }),
    ).toContainText("Asciende");
    await page
      .getByLabel("Próxima división de Dani Nuevo", { exact: true })
      .selectOption("B");
    const open = page.getByRole("button", {
      name: "Revisar y cerrar temporada",
    });
    await open.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("region", { name: "Ascensos" })).toHaveText(
      /Ascensos \(2\).*Ana Primera.*A → Master.*Dani Nuevo.*C → B/,
    );
    await expect(dialog.getByRole("region", { name: "Descensos" })).toHaveText(
      /Descensos \(1\).*Beto Segundo.*A → B/,
    );
    await dialog.getByLabel("Motivo de los ajustes").fill("Vacante en B");
    await page.screenshot({ path: testInfo.outputPath("season-diff.png") });
    await dialog.getByRole("button", { name: "Confirmar cierre" }).click();
    const result = page.getByRole("region", { name: "Resultado del cierre" });
    await expect(result).toContainText("Motivo de los ajustes: Vacante en B");
    await expect(result).toContainText("Ana Primera");
    await expect(open).toHaveCount(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.goto("/admin/socios");
    await expect(
      page.locator("main").getByText("Ana Primera").first(),
    ).toBeVisible();
  });
