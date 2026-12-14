import { expect, test } from "@playwright/test";
import {
  bootstrapAdmin,
  authenticate,
} from "../../src/modules/authentication/service";
import { createMember } from "../../src/modules/membership/service";
import { manageJudge } from "../../src/modules/judging/service";
import { closeDatabase } from "../../src/shared/db";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "frase sintética para revisar socios y jueces";
const name = "María Alejandra de los Ángeles Quetzaltenango";
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.padron", password);
  const actor = (await authenticate(
    "admin.padron",
    password,
    "roster-preview",
  ))!;
  await createMember(actor, name);
  for (const [firstName, lastName] of [
    ["Daniel", "Vásquez"],
    ["Galilea", "Vásquez"],
    ["Ruth", "Vásquez"],
  ]) {
    await manageJudge(actor, { action: "save", firstName, lastName });
  }
});
test.afterAll(closeDatabase);

for (const width of [375, 834, 1280, 1920]) {
  test(`member drafts, access, judge controls and composition work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("admin.padron");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto("/admin/socios?status=active&activation=pending#padron");
    const row = page.getByTestId("member-row");
    await expect(row).toHaveCount(1);
    await expect(
      page.getByRole("searchbox", { name: "Buscar socio" }),
    ).toHaveAttribute("placeholder", "Buscar nombre o usuario");
    await expect(
      page.getByRole("button", { name: "Limpiar filtros", exact: true }),
    ).toHaveCount(0);
    await row.hover();
    await expect(row).toHaveCSS("color", "rgb(41, 41, 41)");
    await expect(row).toHaveCSS("background-color", "rgb(248, 248, 248)");
    await expect(row.locator('[aria-hidden="true"]').first()).toHaveText("MQ");
    await row.click();
    let dialog = page.getByRole("dialog");
    await dialog
      .getByLabel("Nombre", { exact: true })
      .fill("Nombre sin guardar");
    await dialog.getByRole("tab", { name: "Perfil", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      dialog.getByRole("tab", { name: "División", exact: true }),
    ).toBeFocused();
    await dialog
      .getByLabel("Motivo del cambio de división")
      .fill("Motivo sin guardar");
    await dialog.getByRole("tab", { name: "Perfil", exact: true }).click();
    await expect(dialog.getByLabel("Nombre", { exact: true })).toHaveValue(
      "Nombre sin guardar",
    );
    await page.keyboard.press("Escape");
    await expect(row).toBeFocused();
    await row.click();
    await expect(dialog.getByLabel("Nombre", { exact: true })).toHaveValue(
      name,
    );
    await dialog.getByRole("tab", { name: "División", exact: true }).click();
    await expect(
      dialog.getByLabel("Motivo del cambio de división"),
    ).toBeEmpty();
    await dialog.getByRole("tab", { name: "Acceso", exact: true }).click();
    await dialog
      .getByRole("button", { name: "Crear invitación de activación" })
      .click();
    await expect(dialog.getByLabel("Enlace de invitación")).toHaveValue(
      /activar/,
    );
    await page.keyboard.press("Escape");
    await row.click();
    await dialog.getByRole("tab", { name: "Acceso", exact: true }).click();
    await expect(dialog.getByLabel("Enlace de invitación")).toHaveCount(0);
    await dialog.getByRole("tab", { name: "Perfil", exact: true }).click();
    await dialog.getByLabel("Membresía activa").uncheck();
    // Hold the real request to check that Escape cannot dismiss an in-flight save.
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      "**/api/admin/miembros",
      async (route) => {
        await held;
        await route.continue();
      },
      { times: 1 },
    );
    await dialog.getByRole("button", { name: "Guardar socio" }).click();
    await expect(dialog).toHaveAttribute("aria-busy", "true");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    release();
    await expect(dialog.getByRole("status")).toHaveText("Socio actualizado.");
    await expect(row).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await dialog.getByRole("tab", { name: "Acceso", exact: true }).click();
    await expect(
      dialog.getByText("Activa la membresía para generar un enlace de acceso."),
    ).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Crear invitación de activación" }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("searchbox", { name: "Buscar socio" }),
    ).toBeFocused();
    await page
      .getByRole("group", { name: "Filtrar por división", exact: true })
      .getByRole("button", { name: "Todas", exact: true })
      .click();
    await page
      .getByRole("group", { name: "Estado de membresía", exact: true })
      .getByRole("button", { name: "Todas", exact: true })
      .click();
    await page
      .getByRole("group", { name: "Estado de cuenta", exact: true })
      .getByRole("button", { name: "Todas", exact: true })
      .click();
    await page.getByRole("searchbox", { name: "Buscar socio" }).clear();
    await page.screenshot({
      path: testInfo.outputPath("members.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);

    await page
      .getByRole("button", { name: "Importar CSV", exact: true })
      .click();
    await page.getByLabel("Archivo CSV").setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("nombre,division\nDuplicado,C\nDuplicado,C"),
    });
    await dialog
      .getByRole("button", { name: "Validar y previsualizar" })
      .click();
    await expect(dialog.getByRole("status")).toContainText("duplicado");
    await expect(
      dialog.getByRole("button", { name: /Confirmar importación/ }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(row).toHaveCount(1);

    await page.goto("/admin/jueces");
    const cards = page.locator("main li");
    await expect(cards).toHaveCount(3);
    await expect(page.getByText("En catálogo", { exact: true })).toHaveCount(0);
    await expect(
      page.getByText("Retirar del catálogo", { exact: true }),
    ).toHaveCount(0);
    await expect(
      page
        .getByRole("button", { name: "Registrar juez", exact: true })
        .locator("svg"),
    ).toHaveCount(1);
    const edit = cards
      .first()
      .getByRole("button", { name: "Editar", exact: true });
    await expect(edit.locator("svg")).toHaveCount(1);
    const remove = cards
      .first()
      .getByRole("button", { name: /^Eliminar juez / });
    await expect(remove).toHaveText("");
    await expect(remove.locator("svg")).toHaveCount(1);
    const positions = await cards.evaluateAll((elements) =>
      elements.map((element) => {
        const rect = element.getBoundingClientRect();
        return { top: rect.top, width: rect.width };
      }),
    );
    if (width === 375)
      expect(positions[1].top).toBeGreaterThan(positions[0].top);
    else if (width === 834) {
      expect(positions[1].top).toBe(positions[0].top);
      expect(positions[2].top).toBeGreaterThan(positions[0].top);
    } else {
      expect(positions[2].top).toBe(positions[0].top);
      expect(positions[0].width).toBeLessThan(340);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("judges.png"),
      fullPage: true,
    });
    await edit.click();
    dialog = page.getByRole("dialog", { name: "Editar juez", exact: true });
    await dialog.getByLabel("Nombre", { exact: true }).fill("Descartar");
    await page.keyboard.press("Escape");
    await expect(edit).toBeFocused();
    await edit.click();
    await expect(dialog.getByLabel("Nombre", { exact: true })).not.toHaveValue(
      "Descartar",
    );
    await page.keyboard.press("Escape");
    await remove.click();
    await expect(
      page
        .getByRole("dialog")
        .getByText(
          /Sus asignaciones y participaciones anteriores se conservarán/,
        ),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cards).toHaveCount(3);
  });
}
