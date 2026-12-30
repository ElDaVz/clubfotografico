import { expect, test, type Page } from "@playwright/test";
import { bootstrapAdmin } from "../../src/modules/authentication/service";
import { closeDatabase } from "../../src/shared/db";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase sintética suficientemente larga";
async function login(page: Page, username: string, secret = password) {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}

test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.e2e", password);
});
test.afterAll(closeDatabase);

test("admin creates a member; activation, login, recovery and deactivation work", async ({
  page,
  browser,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await login(page, "admin.e2e");
  await page.getByRole("link", { name: "Administrar socios" }).click();
  await page
    .getByRole("button", { name: "Registrar socio", exact: true })
    .click();
  await page.getByLabel("Nombre del socio").fill("Persona de Prueba");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Registrar socio", exact: true })
    .click();
  const member = page
    .getByTestId("member-row")
    .filter({ hasText: "Persona de Prueba" });
  await member.click();
  await page.getByRole("tab", { name: "Acceso", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Crear invitación de activación" })
    .click();
  const invitation = await page.getByLabel("Enlace de invitación").inputValue();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("roster-mobile.png"),
    fullPage: true,
  });
  const context = await browser.newContext();
  try {
    const memberPage = await context.newPage();
    await memberPage.goto(invitation);
    await memberPage.reload(); // Merely viewing the invitation must not consume it.
    await memberPage
      .getByLabel("Usuario", { exact: true })
      .fill("persona.prueba");
    await memberPage.getByLabel("Contraseña", { exact: true }).fill(password);
    await memberPage.getByLabel("Confirmar contraseña").fill(password);
    await memberPage
      .getByRole("button", { name: "Activar cuenta", exact: true })
      .click();
    await expect(memberPage.getByRole("status")).toContainText(
      "Cuenta activada",
    );
    await login(memberPage, "persona.prueba");
    await expect(memberPage.getByText("División · C").first()).toContainText(
      "C",
    );
    const denied = await memberPage.evaluate(
      async () =>
        (
          await fetch("/api/admin/miembros", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "create", name: "Unauthorized" }),
          })
        ).status,
    );
    expect(denied).toBe(403);
    await memberPage.goto("/admin/socios");
    await expect(memberPage).toHaveURL(/\/mi-cuenta$/);
    await memberPage.getByRole("button", { name: "Cerrar sesión" }).click();
    await memberPage.waitForURL("**/ingresar", { waitUntil: "load" });
    await expect(
      memberPage.getByRole("heading", { name: "Ingresa al club" }),
    ).toBeVisible();
    await memberPage.goto("/mi-cuenta");
    await expect(memberPage).toHaveURL(/\/ingresar\?returnTo=%2Fmi-cuenta$/);
    await login(memberPage, "persona.prueba");

    await page.reload();
    await member.click();
    await page.getByRole("tab", { name: "Acceso", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByLabel("Identidad confirmada")
      .selectOption("whatsapp");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Crear enlace de recuperación" })
      .click();
    const recovery = await page.getByLabel("Enlace de invitación").inputValue();
    await memberPage.goto(recovery);
    const replacement = "una nueva frase sintética suficientemente larga";
    await memberPage
      .getByLabel("Contraseña", { exact: true })
      .fill(replacement);
    await memberPage.getByLabel("Confirmar contraseña").fill(replacement);
    await memberPage
      .getByRole("button", { name: "Guardar contraseña" })
      .click();
    await expect(memberPage.getByRole("status")).toContainText(
      "Contraseña actualizada",
    );
    await memberPage.goto("/mi-cuenta");
    await expect(memberPage).toHaveURL(/\/ingresar\?returnTo=%2Fmi-cuenta$/);
    await login(memberPage, "persona.prueba", replacement);
    await page.getByRole("tab", { name: "Perfil", exact: true }).click();
    await page.getByRole("dialog").getByLabel("Membresía activa").uncheck();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Guardar socio" })
      .click();
    await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
      "Socio actualizado.",
    );
    await memberPage.reload();
    await expect(memberPage).toHaveURL(/\/ingresar\?returnTo=%2Fmi-cuenta$/);
  } finally {
    await context.close();
  }
});

test("CSV import requires a preview and explicit confirmation", async ({
  page,
}) => {
  await login(page, "admin.e2e");
  await page.goto("/admin/socios");
  await page.getByRole("button", { name: "Importar CSV", exact: true }).click();
  await page.getByLabel("Archivo CSV").setInputFiles({
    name: "synthetic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("nombre,division\nPersona Uno,A\nPersona Dos,C"),
  });
  await page.setViewportSize({ width: 375, height: 900 });
  await page.getByRole("button", { name: "Validar y previsualizar" }).click();
  await expect(
    page.getByRole("table", { name: "Vista previa del padrón" }),
  ).toContainText("Persona Uno");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByTestId("member-row")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Confirmar importación de 2 socios" })
    .click();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText(
    "Padrón importado.",
  );
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("member-row")).toHaveCount(2);
});
