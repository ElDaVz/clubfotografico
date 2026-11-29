import { expect, test, type Page } from "@playwright/test";
import {
  bootstrapAdmin,
  authenticate,
  issueInvitation,
  redeemInvitation,
  type Claims,
} from "../../src/modules/authentication/service";
import { createMember } from "../../src/modules/membership/service";
import {
  announceEvent,
  createEvent,
} from "../../src/modules/competitions/service";
import { divisions, lastTuesday } from "../../src/modules/competitions/rules";
import { closeDatabase, database } from "../../src/shared/db";
import { sql } from "drizzle-orm";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase sintética para eventos del club";
const year = new Date().getUTCFullYear() + 2;
let admin: Claims;
async function login(page: Page, username: string) {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}
async function seededEvent() {
  return createEvent(admin, {
    year,
    month: 1,
    startsAt: `${lastTuesday(year, 1)}T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: `Tema ${division}`,
      category: "bw",
    })),
  });
}
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.eventos", password);
  admin = (await authenticate("admin.eventos", password, "event-e2e"))!;
  const member = await createMember(admin, "Socio de Eventos");
  const invitation = await issueInvitation(admin, member.id, "activation");
  await redeemInvitation(
    {
      token: new URL(invitation.link).hash.slice(1),
      purpose: "activation",
      username: "socio.eventos",
      password,
    },
    "event-e2e",
  );
});
test.afterAll(closeDatabase);

test("admin prepares and announces an event; members see themes and rescheduling without audit reasons", async ({
  page,
  browser,
  request,
}, testInfo) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await login(page, "admin.eventos");
  await page
    .getByRole("link", { name: "Administrar competencias", exact: true })
    .click();
  await page.getByLabel("Año de la competencia").fill(String(year));
  await page.getByLabel("Mes de la competencia").selectOption("1");
  await expect(page.getByLabel("Fecha del encuentro")).toHaveValue(
    lastTuesday(year, 1),
  );
  await page.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
  await page
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/eventos\/[a-f0-9-]+$/);
  const id = page.url().split("/").at(-1)!;
  await expect(page.getByText("Borrador", { exact: true })).toBeVisible();
  await page.getByText("Revisar anuncio", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Anunciar competencia", exact: true }),
  ).toBeDisabled();

  const context = await browser.newContext();
  try {
    const member = await context.newPage();
    await login(member, "socio.eventos");
    await member.goto("/eventos");
    await expect(
      member.getByText("Todavía no hay competencias anunciadas."),
    ).toBeVisible();
    await member.goto(`/eventos/${id}`);
    await expect(
      member.getByRole("heading", { name: "No encontramos esta página." }),
    ).toBeVisible();
    await member.goto("/admin/eventos");
    await expect(member).toHaveURL(/\/mi-cuenta$/);
    expect(
      (
        await request.post("/api/admin/eventos", {
          headers: { Origin: "http://127.0.0.1:3000" },
          data: { action: "announce", id, revision: 1 },
        })
      ).status(),
    ).toBe(403);

    for (const division of divisions) {
      await page
        .getByLabel(`Temática de ${division}`, { exact: true })
        .fill(`Fotografía de ${division}`);
      await page
        .getByLabel(`Categoría de ${division}`, { exact: true })
        .selectOption(division === "B" ? "color" : "bw");
    }
    await expect(
      page.getByRole("button", { name: "Anunciar competencia", exact: true }),
    ).toBeDisabled();
    await page
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(
      page.getByRole("article", { name: "División Master", exact: true }),
    ).toContainText("Fotografía de Master");
    await page.getByText("Revisar anuncio", { exact: true }).click();
    await page
      .getByRole("button", { name: "Anunciar competencia", exact: true })
      .click();
    await expect(page.getByText("Anunciado", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("form", { name: "Editar borrador" }),
    ).toHaveCount(0);
    await expect(page.getByLabel("Nueva fecha")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    await member.goto("/eventos");
    await member.getByRole("link", { name: /enero/i }).click();
    await expect(member).toHaveURL(new RegExp(`/eventos/${id}$`));
    for (const division of divisions)
      await expect(
        member.getByRole("article", {
          name: `División ${division}`,
          exact: true,
        }),
      ).toContainText(`Fotografía de ${division}`);
    expect(
      await member.evaluate(
        async (eventId) =>
          (
            await fetch("/api/admin/eventos", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "announce",
                id: eventId,
                revision: 3,
              }),
            })
          ).status,
        id,
      ),
    ).toBe(403);
    expect(
      (
        await page.request.post("/api/admin/eventos", {
          headers: { Origin: "https://invalid.example" },
          data: { action: "announce", id, revision: 3 },
        })
      ).status(),
    ).toBe(403);

    await page.getByLabel("Nueva fecha").fill(`${year}-02-01`);
    await page.getByLabel("Nueva hora (Guatemala)").fill("19:00");
    await page
      .getByLabel("Motivo de reprogramación")
      .fill("Motivo interno no público");
    await page.getByRole("button", { name: "Guardar nuevo horario" }).click();
    await expect(
      page.getByText(
        "Fecha u hora actualizada. Consulta el horario vigente antes del encuentro.",
      ),
    ).toBeVisible();
    await member.reload();
    await expect(
      member.getByText(
        "Fecha u hora actualizada. Consulta el horario vigente antes del encuentro.",
      ),
    ).toBeVisible();
    await expect(member.locator("main time").first()).toHaveAttribute(
      "datetime",
      `${year}-02-02T01:00:00.000Z`,
    );
    await expect(member.locator("body")).not.toContainText(
      "Motivo interno no público",
    );
    await expect(member.getByRole("form")).toHaveCount(0);
    await expect(
      member.getByRole("button", { name: /subir|cargar/i }),
    ).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("admin-event-mobile.png"),
      fullPage: true,
    });
    await member.screenshot({
      path: testInfo.outputPath("member-event.png"),
      fullPage: true,
    });
  } finally {
    await context.close();
  }
});

test("a stale admin form cannot overwrite a saved configuration", async ({
  page,
}) => {
  const { id } = await seededEvent();
  await login(page, "admin.eventos");
  await page.goto(`/admin/eventos/${id}`);
  const other = await page.context().newPage();
  try {
    await other.goto(`/admin/eventos/${id}`);
    await page
      .getByLabel("Temática de Master", { exact: true })
      .fill("Configuración guardada");
    await page
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(
      page.getByRole("article", { name: "División Master" }),
    ).toContainText("Configuración guardada");
    await other
      .getByLabel("Temática de Master", { exact: true })
      .fill("Configuración obsoleta");
    await other
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(other.getByRole("main").getByRole("alert")).toContainText(
      "El evento cambió",
    );
    await page.reload();
    await expect(
      page.getByRole("article", { name: "División Master" }),
    ).toContainText("Configuración guardada");
  } finally {
    await other.close();
  }
});

test("expired announced events display a closed deadline and cannot be reopened", async ({
  page,
}) => {
  const { id } = await seededEvent();
  await announceEvent(admin, { id, revision: 1 });
  await database().execute(
    sql`UPDATE events SET starts_at = clock_timestamp() WHERE id = ${id}::uuid`,
  );
  await login(page, "admin.eventos");
  await page.goto(`/admin/eventos/${id}`);
  await expect(
    page.getByText("Convocatoria cerrada", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("form", { name: "Reprogramar competencia" }),
  ).toHaveCount(0);
  await page.goto(`/eventos/${id}`);
  await expect(
    page.getByText("Convocatoria cerrada", { exact: true }),
  ).toBeVisible();
});
