import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { readZip } from "../zip";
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
    await page.setViewportSize({ width, height: 900 });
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
        await publicPage.request.get(
          `/api/admin/eventos/${event.id}/publicacion/fotografias`,
        )
      ).status(),
    ).toBe(403);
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
    await page.goto("/admin/eventos?seasonYear=2026");
    await page
      .getByRole("article", { name: "Jornada 1", exact: true })
      .getByRole("link", { name: "Resultados", exact: true })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`/admin/eventos/${event.id}/publicacion$`),
    );
    await expect(
      page.getByRole("heading", { name: "Salón 1", exact: true }),
    ).toBeVisible();
    const responseEvent = page.waitForResponse((response) =>
      response
        .url()
        .includes(`/api/admin/eventos/${event.id}/publicacion/fotografias`),
    );
    const downloadEvent = page.waitForEvent("download");
    await page
      .getByRole("link", {
        name: "Descargar fotografías (ZIP)",
        exact: true,
      })
      .click();
    const [download, response] = await Promise.all([
      downloadEvent,
      responseEvent,
    ]);
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers["content-type"]).toBe("application/zip");
    expect(headers["content-disposition"]).toContain(
      'filename="galeria-2026-jornada-1.zip"',
    );
    expect(headers["cache-control"]).toBe("no-store");
    expect(download.suggestedFilename()).toBe("galeria-2026-jornada-1.zip");
    const archivePath = await download.path();
    if (!archivePath) throw new Error("La descarga ZIP no produjo un archivo.");
    const archive = await readFile(archivePath);
    // Next.js streams route responses without Content-Length; readZip below
    // verifies that the whole archive arrived.
    expect(await download.failure()).toBeNull();
    const entries = readZip(archive);
    expect([...entries.keys()]).toEqual([
      "LEEME.txt",
      "A/1-primer-lugar.jpg",
      "A/2-segundo-lugar.jpg",
      "A/3-tercer-lugar.jpg",
      "A/4-cuarto-lugar.jpg",
      "A/5-quinto-lugar.jpg",
      "A/obra-1-5-autor-1-5.jpg",
      "A/obra-1-6-autor-1-6.jpg",
    ]);
    expect(entries.get("LEEME.txt")!.bytes.toString("utf8")).toContain(
      "Fotografías: 7 · Podio: 5 · Galería: 2",
    );
    expect(
      await sharp(entries.get("A/1-primer-lugar.jpg")!.bytes).metadata(),
    ).toMatchObject({ width: 160, height: 100 });
    expect(
      await sharp(entries.get("A/obra-1-5-autor-1-5.jpg")!.bytes).metadata(),
    ).toMatchObject({ width: 120, height: 80 });
    const photos = page.getByRole("region", {
      name: "Fotografías y créditos",
      exact: true,
    });
    const podium = page.getByRole("region", {
      name: "Podio de División A",
      exact: true,
    });
    await expect(podium.getByRole("button")).toHaveCount(5);
    await expect(
      page.getByRole("region", { name: "Podio de División B", exact: true }),
    ).toContainText("Sin puestos registrados.");
    const fifth = podium.getByRole("button", { name: /^Abrir 5\.º puesto/ });
    await fifth.click();
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(
      "Obra 1-4",
    );
    await page.keyboard.press("Escape");
    await expect(fifth).toBeFocused();
    await photos.getByRole("button", { name: "B", exact: true }).click();
    await expect(photos).toContainText("No hay fotografías en esta división.");
    await expect(
      photos.getByRole("button", { name: /^Abrir Obra/ }),
    ).toHaveCount(0);
    await photos.getByRole("button", { name: "Todas", exact: true }).click();
    await expect(
      photos.getByRole("button", { name: /^Abrir Obra/ }),
    ).toHaveCount(7);
    await photos
      .getByRole("button", { name: "Abrir Obra 1-0", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Foto siguiente", exact: true })
      .click();
    await expect(page.getByRole("dialog").getByRole("heading")).toHaveText(
      "Obra 1-1",
    );
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("admin-resultados.png"),
      fullPage: true,
    });
    const endpoint = `**/api/admin/eventos/${event.id}/publicacion`;
    await page.route(endpoint, (route) =>
      route.fulfill({
        status: 503,
        json: { error: "No se pudo publicar. Intenta de nuevo." },
      }),
    );
    await page
      .getByRole("button", { name: "Publicar resultados", exact: true })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "No se pudo publicar. Intenta de nuevo." }),
    ).toHaveText("No se pudo publicar. Intenta de nuevo.");
    await expect(
      page.getByRole("button", { name: "Publicar resultados", exact: true }),
    ).toBeEnabled();
    await page.unroute(endpoint);
    await page
      .getByRole("button", { name: "Publicar resultados", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Resultados publicados" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("link", {
        name: "Descargar fotografías (ZIP)",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Resumen de publicación", exact: true }),
    ).toContainText("Fotos y créditos publicados en ambos espacios.");
    await publicPage.goto("/home");
    await expect(publicPage.locator("#foto-del-mes")).toContainText(
      "Autor 1-0",
    );
    await publicPage
      .getByRole("button", {
        name: "Ver podio de División A",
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
    await publicPage.getByRole("button", { name: "B", exact: true }).click();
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
    await page.reload();
    await expect(
      page.getByRole("region", { name: "Resumen de publicación", exact: true }),
    ).toContainText("Publicada anteriormente.");
    await expect(
      page.getByText(
        "Al publicar, esta jornada reemplazará «Salón 2» en inicio y galería.",
      ),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Publicar resultados", exact: true }),
    ).toBeEnabled();
    await visitor.close();
  });
