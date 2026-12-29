import { expect, test } from "@playwright/test";
import {
  bootstrapAdmin,
  authenticate,
} from "../../src/modules/authentication/service";
import {
  createEvent,
  announceEvent,
} from "../../src/modules/competitions/service";
import { divisions } from "../../src/modules/competitions/rules";
import { closeDatabase } from "../../src/shared/db";
import { prepareTestDatabase, resetTestDatabase } from "../database";
const password = "frase sintética para la composición de eventos";
let eventId: string;
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.event-layout", password);
  const actor = (await authenticate(
    "admin.event-layout",
    password,
    "event-layout",
  ))!;
  const event = await createEvent(actor, {
    title: "Una mirada extensa de la ciudad y sus paisajes",
    seasonYear: 2035,
    jornada: 1,
    startsAt: "2035-05-15T18:00",
    divisions: divisions.map((division) => ({
      division,
      theme: "La ciudad y su luz",
      category: "color",
    })),
  });
  eventId = event.id;
  await announceEvent(actor, { id: event.id, revision: 1 });
});
test.afterAll(closeDatabase);
for (const width of [375, 834, 1280, 1920]) {
  test(`event mock layout, next slot and functional controls at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/ingresar");
    await page
      .getByLabel("Usuario", { exact: true })
      .fill("admin.event-layout");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto("/admin/eventos?seasonYear=2035");
    await expect(
      page.getByRole("article", { name: /^Jornada \d/ }),
    ).toHaveCount(11);
    await expect(
      page
        .getByRole("article", { name: "Jornada 2", exact: true })
        .getByRole("button", { name: "Preparar jornada 2", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("article", { name: "Jornada 3", exact: true })
        .getByRole("button"),
    ).toHaveCount(0);
    await expect(
      page.getByRole("article", { name: "Jornada anual 2035", exact: true }),
    ).toContainText("Requiere las 11 jornadas finalizadas (0/11).");
    const origin = await page.evaluate(() => performance.timeOrigin);
    await page
      .getByRole("link", { name: "Temporada anterior", exact: true })
      .click();
    await expect(page).toHaveURL(/seasonYear=2034/);
    await expect(
      page.getByRole("heading", { name: "Liga 2034", exact: true }),
    ).toBeVisible();
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
    await page
      .getByRole("link", { name: "Temporada siguiente", exact: true })
      .click();
    await expect(page).toHaveURL(/seasonYear=2035/);
    await page.screenshot({
      path: testInfo.outputPath("events.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("article", { name: "Jornada 1", exact: true })
      .getByRole("link", { name: "Gestionar", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/admin/eventos/${eventId}$`));
    await expect(
      page.getByRole("heading", {
        name: "Una mirada extensa de la ciudad y sus paisajes",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Resumen del evento" }),
    ).toContainText("0");
    await expect(
      page
        .getByRole("list", { name: "Progreso del evento" })
        .locator('[aria-current="step"]'),
    ).toHaveText(/Anunciada/);
    await expect(
      page.getByRole("button", { name: "Cambiar imagen", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByRole("article", { name: /^División / })).toHaveCount(
      4,
    );
    await page
      .getByRole("button", { name: "Subir por un socio", exact: true })
      .click();
    await expect(
      page.getByRole("dialog").getByLabel("Socio para fotografías"),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Título", exact: true }).click();
    await expect(
      page.getByRole("dialog").getByLabel("Título del evento", { exact: true }),
    ).toHaveValue("Una mirada extensa de la ciudad y sus paisajes");
    await page.keyboard.press("Escape");
    await page.screenshot({
      path: testInfo.outputPath("manage-event.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
