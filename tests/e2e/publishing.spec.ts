import { expect, test } from "@playwright/test";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
import {
  publicationActors,
  publicationEvent,
  publicationPassword,
} from "../publication-fixture";
import {
  currentPublication,
  publishResults,
  reviewPublication,
} from "../../src/modules/publishing/service";
test.beforeAll(prepareTestDatabase);
test.beforeEach(resetTestDatabase);
test.afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});
for (const width of [375, 1280])
  test(`administrator publishes and visitors browse the current podium at ${width}px`, async ({
    page,
    browser,
  }, testInfo) => {
    const [admin] = await publicationActors();
    const { event } = await publicationEvent(admin);
    const visitor = await browser.newContext({
      viewport: { width, height: 900 },
      reducedMotion: "reduce",
    });
    const publicPage = await visitor.newPage();
    await publicPage.goto("/galeria");
    await expect(
      publicPage.getByText("Aún no hay un salón publicado", { exact: false }),
    ).toBeVisible();
    expect(
      (
        await publicPage.request.post(
          `/api/admin/eventos/${event.id}/publicacion`,
          {
            headers: { origin: process.env.PLAYWRIGHT_BASE_URL! },
            data: { token: "forged" },
          },
        )
      ).status(),
    ).toBe(403);
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("publicador");
    await page
      .getByLabel("Contraseña", { exact: true })
      .fill(publicationPassword);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto(`/admin/eventos/${event.id}/publicacion`);
    await expect(
      page.getByRole("heading", { name: "Salón 1", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Publicar resultados", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Resultados publicados" }),
    ).toBeDisabled();
    await publicPage.goto("/home");
    await expect(publicPage.locator("#foto-del-mes")).toContainText(
      "Autor 1-0",
    );
    await publicPage
      .getByRole("button", {
        name: "Ver podio de División Master",
        exact: true,
      })
      .click();
    const dialog = publicPage.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading")).toHaveText("Obra 1-4");
    await expect(dialog).toContainText("5.º lugar");
    await expect(
      dialog.getByRole("button", { name: /^Ver [1-5]\.º lugar$/ }),
    ).toHaveCount(5);
    await expect(
      dialog.getByRole("button", { name: "Reanudar podio" }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "Ver 1.º lugar", exact: true })
      .click();
    await expect(dialog).toContainText("Autor 1-0");
    await expect(dialog.getByText(/simulados|pendiente/)).toHaveCount(0);
    await expect(dialog.locator("img").first()).toBeVisible();
    await publicPage.screenshot({ path: testInfo.outputPath("podio.png") });
    await publicPage.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await publicPage.goto("/galeria");
    await expect(
      publicPage.getByRole("button", { name: /^Abrir Obra/ }),
    ).toHaveCount(7);
    await publicPage.getByRole("button", { name: "A", exact: true }).click();
    await expect(
      publicPage.getByText("Aún no hay fotografías en esta división."),
    ).toBeVisible();
    await publicPage
      .getByRole("button", { name: "Ver todas las fotografías" })
      .click();
    expect(
      await publicPage.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await publicPage.screenshot({
      path: testInfo.outputPath("galeria.png"),
      fullPage: true,
    });
    const old = (await currentPublication())!;
    const next = await publicationEvent(admin, 2);
    await publishResults(
      admin,
      next.event.id,
      (await reviewPublication(admin, next.event.id)).token,
    );
    expect((await publicPage.request.get(old.photos[0].src)).status()).toBe(
      404,
    );
    await publicPage.reload();
    await expect(
      publicPage.getByText("Salón 2 · Liga 2026 · Jornada 2"),
    ).toBeVisible();
    await expect(
      publicPage.getByRole("button", { name: "Abrir Obra 1-0", exact: true }),
    ).toHaveCount(0);
    await visitor.close();
  });
