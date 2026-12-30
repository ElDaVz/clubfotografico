import { expect, test, type Page } from "@playwright/test";
import { bootstrapAdmin } from "../../src/modules/authentication/service";
import { closeDatabase } from "../../src/shared/db";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase sintética suficientemente larga";
async function login(page: Page, username: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
}
const fits = (page: Page) =>
  page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );

test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.e2e", password, false, "Primera Persona");
});
test.afterAll(closeDatabase);

test("an administrator invites, disables and restores another one", async ({
  page,
  browser,
}, testInfo) => {
  await login(page, "admin.e2e");
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  await page.goto("/admin");
  await page.getByRole("link", { name: "Administradores" }).click();
  await expect(page).toHaveURL(/\/admin\/administradores$/);
  const own = page.getByTestId("administrator-row");
  await expect(own).toContainText("Tu cuenta");
  await own.click();
  await expect(
    page.getByRole("dialog").getByRole("button", { name: /Desactivar/ }),
  ).toHaveCount(0);
  await page.getByLabel("Nombre completo").fill("Persona Corregida");
  await page.screenshot({ path: testInfo.outputPath("own-details.png") });
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
    "Datos actualizados.",
  );
  await page.keyboard.press("Escape");
  await expect(own).toBeFocused();
  await expect(own).toContainText("Persona Corregida");

  await page.getByRole("button", { name: "Invitar administrador" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Nombre completo").fill("Ana Prueba");
  await page.screenshot({ path: testInfo.outputPath("invite.png") });
  await dialog.getByRole("button", { name: "Crear invitación" }).click();
  const replaced = await dialog.getByLabel("Enlace de invitación").inputValue();
  await page.keyboard.press("Escape");

  // A new link for the same invitation replaces the first one.
  const pending = page.getByTestId("administrator-invitation");
  await expect(pending).toContainText("Ana Prueba");
  await pending.click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Crear enlace nuevo" }).click();
  const link = await dialog.getByLabel("Enlace de invitación").inputValue();
  expect(link).not.toBe(replaced);
  await page.keyboard.press("Escape");
  for (const [name, width] of [
    ["desktop", 1280],
    ["mobile", 375],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    expect(await fits(page)).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath(`list-${name}.png`),
      fullPage: true,
    });
  }

  const context = await browser.newContext();
  try {
    const invited = await context.newPage();
    await invited.goto(link);
    await invited.getByLabel("Usuario", { exact: true }).fill("ana.admin");
    await invited.getByLabel("Contraseña", { exact: true }).fill(password);
    await invited.getByLabel("Confirmar contraseña").fill(password);
    await invited.getByRole("button", { name: "Activar cuenta" }).click();
    await expect(invited.getByRole("status")).toContainText("Cuenta activada");
    await login(invited, "ana.admin");
    await expect(
      invited.getByRole("heading", { name: "Hola, Ana Prueba" }),
    ).toBeVisible();
    await invited.goto("/admin");
    await expect(invited).toHaveURL(/\/admin$/);

    await page.reload();
    await expect(pending).toHaveCount(0);
    await page
      .getByTestId("administrator-row")
      .filter({ hasText: "Ana Prueba" })
      .click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Desactivar acceso" }).click();
    await page.screenshot({ path: testInfo.outputPath("disable-mobile.png") });
    await dialog
      .getByRole("button", { name: "Confirmar desactivación" })
      .click();
    await expect(dialog.getByRole("status")).toHaveText("Acceso desactivado.");
    await invited.reload();
    await expect(invited).toHaveURL(/\/ingresar$/);

    await dialog.getByRole("button", { name: "Reactivar acceso" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Acceso reactivado.");
    await login(invited, "ana.admin");
    await expect(invited).toHaveURL(/\/mi-cuenta$/);
  } finally {
    await context.close();
  }
});

test("cancelling a pending invitation removes it and disables its link", async ({
  page,
}) => {
  await login(page, "admin.e2e");
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  await page.goto("/admin/administradores");
  await page.getByRole("button", { name: "Invitar administrador" }).click();
  await page.getByLabel("Nombre completo").fill("Ana Prueba");
  await page.getByRole("button", { name: "Crear invitación" }).click();
  const link = await page.getByLabel("Enlace de invitación").inputValue();
  await page.keyboard.press("Escape");
  await page.getByTestId("administrator-invitation").click();
  await page.getByRole("button", { name: "Cancelar invitación" }).click();
  await expect(page.getByTestId("administrator-invitation")).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto(link);
  await page.getByLabel("Usuario", { exact: true }).fill("ana.admin");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByLabel("Confirmar contraseña").fill(password);
  await page.getByRole("button", { name: "Activar cuenta" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Invitación inválida o vencida",
  );
});
