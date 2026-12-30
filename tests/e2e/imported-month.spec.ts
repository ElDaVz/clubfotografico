import { expect, test } from "@playwright/test";
import { publishMonth } from "../../src/modules/publishing/import";
import { closeDatabase } from "../../src/shared/db";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { checkedMonth } from "../import-fixture";
import { publicationActors } from "../publication-fixture";

test.beforeAll(async () => {
  await prepareTestDatabase();
  await resetTestDatabase();
  const [admin] = await publicationActors();
  const { month, photos } = await checkedMonth([
    "1.jpg,Amanecer,,Ana Prueba,Master,,",
    "2.jpg,Lluvia,,,A,1,sí",
    "3.jpg,Sombra,,Beto Prueba,A,2,",
  ]);
  await publishMonth(admin, month, photos);
});
test.afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});

for (const width of [375, 1280]) {
  test(`an imported month shows honest credits at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const featured = page.locator("#foto-del-mes");
    await expect(featured).toContainText("octubre de 2026", {
      ignoreCase: true,
    });
    await expect(featured).toContainText("Lluvia");
    await expect(featured).toContainText("Autor por identificar");
    // Division A has no theme in this list, so its label is absent.
    await expect(featured.getByText("Tema", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("home.png") });

    await page.goto("/galeria");
    await expect(page.getByRole("main")).toContainText("Salón de octubre");
    await expect(
      page.getByText("Colección de demostración", { exact: false }),
    ).toHaveCount(0);
    const photo = page
      .getByRole("img", { name: "Lluvia", exact: true })
      .first();
    await expect(photo).toBeVisible();
    await photo.click();
    const viewer = page.getByRole("dialog");
    await expect(viewer).toContainText("Autor por identificar");
    await expect(viewer).not.toContainText("Fotografía de");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("viewer.png") });
  });
}
