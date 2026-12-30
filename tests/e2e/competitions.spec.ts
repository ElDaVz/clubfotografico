import sharp from "sharp";
import { processMediaJob } from "../../src/modules/media/processing";
import { deleteFiles } from "../../src/modules/media/storage";
import {
  acceptBanner,
  rejectBanner,
} from "../../src/modules/competitions/banners";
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
  eventDetails,
  updateDraft,
} from "../../src/modules/competitions/service";
import { divisions, lastTuesday } from "../../src/modules/competitions/rules";
import { closeDatabase, database } from "../../src/shared/db";
import { sql } from "drizzle-orm";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "una frase sintética para eventos del club #7";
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
    title: "Miradas del club",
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
  await page.goto(`/admin/eventos?seasonYear=${year}`);
  await page
    .getByRole("button", { name: "Preparar siguiente jornada", exact: true })
    .click();
  await page
    .getByLabel("Título del evento", { exact: true })
    .fill("Miradas del club");
  await expect(page.getByLabel("Año de la competencia")).toHaveCount(0);
  await expect(page.getByLabel("Mes de la competencia")).toHaveCount(0);
  await page.getByLabel("Fecha del encuentro").fill(lastTuesday(year, 1));
  await page.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
  await page
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/eventos\/[a-f0-9-]+$/);
  const id = page.url().split("/").at(-1)!;
  await expect(
    page.locator("main > div > header").getByText("Borrador", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Editar borrador", exact: true })
    .click();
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
          headers: {
            Origin: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
          },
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
    await page
      .getByRole("button", { name: "Anunciar competencia", exact: true })
      .click();
    await expect(
      page
        .locator("main > div > header")
        .getByText("Anunciado", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("form", { name: "Editar borrador" }),
    ).toHaveCount(0);
    await page
      .getByRole("button", { name: "Reprogramar encuentro", exact: true })
      .click();
    await expect(page.getByLabel("Nueva fecha")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);

    await member.goto("/eventos");
    await expect(member.getByRole("main")).toContainText(
      `Jornada 1 · Liga ${year}`,
    );
    await member
      .getByRole("link", { name: "Miradas del club", exact: true })
      .click();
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
    await expect(
      member.getByRole("heading", { name: "Mis fotografías", exact: true }),
    ).toBeVisible();
    const photoTrigger = member.getByRole("button", {
      name: "Ver mis fotografías",
      exact: true,
    });
    await expect(photoTrigger).toBeVisible();
    await expect(
      member.getByRole("button", { name: "Subir fotografía", exact: true }),
    ).toHaveCount(0);
    await photoTrigger.click();
    await expect(
      member.getByRole("button", { name: "Subir fotografía", exact: true }),
    ).toHaveCount(1);
    await member
      .getByRole("button", { name: "Cerrar mis fotografías", exact: true })
      .click();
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
      .getByRole("button", { name: "Editar borrador", exact: true })
      .click();
    await other
      .getByRole("button", { name: "Editar borrador", exact: true })
      .click();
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
    page
      .locator("main > div > header")
      .getByText("Convocatoria cerrada", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("form", { name: "Reprogramar competencia" }),
  ).toHaveCount(0);
  await page.goto(`/eventos/${id}`);
  await expect(
    page
      .getByRole("complementary", { name: "Detalles del encuentro" })
      .getByText("Convocatoria cerrada", { exact: true }),
  ).toBeVisible();
});

for (const width of [375, 1280]) {
  test(`EVT-16 creation modal retains input and contains keyboard focus at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page, "admin.eventos");
    await page.goto("/admin/eventos");
    const trigger = page.getByRole("button", {
      name: "Preparar siguiente jornada",
      exact: true,
    });
    const dialog = page.getByRole("dialog", {
      name: /Preparar jornada 1 · Liga/,
    });
    await expect(
      page.getByRole("form", { name: "Nueva competencia" }),
    ).toHaveCount(0);
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Motivo del cambio de horario")).toHaveCount(
      0,
    );
    await dialog.getByLabel("Hora de inicio (Guatemala)").fill("18:30");
    await dialog
      .getByLabel("Temática de Master", { exact: true })
      .fill("Tema retenido");
    await dialog
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .focus();
    await page.keyboard.press("Tab");
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await dialog
      .getByRole("button", { name: /Cerrar preparar jornada/ })
      .focus();
    await page.keyboard.press("Shift+Tab");
    expect(
      await dialog.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
    // Close and reopen in the same task before the queued native close event.
    await page.evaluate(() => {
      const dialog =
        document.querySelector<HTMLDialogElement>("#crear-evento")!;
      document
        .querySelector<HTMLButtonElement>('[aria-controls="crear-evento"]')!
        .click();
      dialog.close();
      document
        .querySelector<HTMLButtonElement>('[aria-controls="crear-evento"]')!
        .click();
    });
    await expect(dialog).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .toBe("hidden");
    await expect(
      dialog.getByLabel("Temática de Master", { exact: true }),
    ).toHaveValue("Tema retenido");
    await dialog
      .getByRole("button", { name: /Cerrar preparar jornada/ })
      .click();
    await expect(dialog).toBeHidden();
    await trigger.click();
    await expect(dialog.getByLabel("Hora de inicio (Guatemala)")).toHaveValue(
      "18:30",
    );
    expect(
      await dialog.evaluate(
        (element) =>
          element.getBoundingClientRect().height <= innerHeight &&
          element.getBoundingClientRect().width <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("create-event-modal.png"),
      fullPage: true,
    });
    await page.mouse.click(1, 1);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
    await trigger.click();
    await dialog.evaluate((element: HTMLDialogElement) => element.close());
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
    await page.goto("/admin");
    await page
      .getByRole("link", { name: "Crear competencia", exact: true })
      .click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Hora de inicio (Guatemala)")).toHaveValue(
      "",
    );
    await page.reload();
    await expect(dialog).toBeVisible();
    await dialog
      .getByRole("button", { name: /Cerrar preparar jornada/ })
      .click();
    await expect(page).toHaveURL(/\/admin\/eventos$/);
  });
}

test("EVT-16 and EVT-17 failed creation retains data and blocks dismissal while saving; only saved schedule changes need reasons", async ({
  page,
}) => {
  await login(page, "admin.eventos");
  await page.goto(`/admin/eventos?seasonYear=${year}#crear-evento`);
  const dialog = page.getByRole("dialog", {
    name: /Preparar jornada 1 · Liga/,
  });
  await expect(dialog).toBeVisible();
  await dialog
    .getByLabel("Título del evento", { exact: true })
    .fill("Miradas del club");
  await dialog.getByLabel("Fecha del encuentro").fill(`${year}-02-01`);
  await dialog.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
  await dialog
    .getByLabel("Temática de Master", { exact: true })
    .fill("Primera configuración");
  await expect(dialog.getByLabel("Motivo del cambio de horario")).toHaveCount(
    0,
  );
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("**/api/admin/eventos", async (route) => {
    requests++;
    await gate;
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "No fue posible guardar; prueba de recuperación.",
      }),
    });
  });
  try {
    await dialog
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(
      dialog.getByRole("button", { name: /Cerrar preparar jornada/ }),
    ).toBeDisabled();
    await page.keyboard.press("Escape");
    await page.mouse.click(1, 1);
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Guardando…", exact: true }),
    ).toBeDisabled();
    expect(requests).toBe(1);
  } finally {
    release();
  }
  await expect(dialog.getByRole("alert")).toContainText(
    "prueba de recuperación",
  );
  await expect(
    dialog.getByLabel("Temática de Master", { exact: true }),
  ).toHaveValue("Primera configuración");
  await expect(dialog.getByLabel("Fecha del encuentro")).toHaveValue(
    `${year}-02-01`,
  );
  await page.unroute("**/api/admin/eventos");
  await dialog
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/eventos\/[a-f0-9-]+$/);
  await expect(page.getByText("Fecha u hora actualizada")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Editar borrador", exact: true })
    .click();
  const edit = page.getByRole("form", { name: "Editar borrador", exact: true });
  await expect(edit.getByLabel("Motivo del cambio de horario")).toHaveCount(0);
  await edit
    .getByLabel("Temática de Master", { exact: true })
    .fill("Solo cambia el tema");
  await edit
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .click();
  await expect(
    page.getByRole("article", { name: "División Master", exact: true }),
  ).toContainText("Solo cambia el tema");
  await edit.getByLabel("Hora de inicio (Guatemala)").fill("19:00");
  await expect(edit.getByLabel("Motivo del cambio de horario")).toBeVisible();
  await expect(
    edit.getByLabel("Motivo del cambio de horario"),
  ).toHaveJSProperty("required", true);
  await edit.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
  await expect(edit.getByLabel("Motivo del cambio de horario")).toHaveCount(0);
  await edit.getByLabel("Hora de inicio (Guatemala)").fill("19:00");
  await edit
    .getByLabel("Motivo del cambio de horario")
    .fill("Cambio acordado después de guardar");
  await edit
    .getByRole("button", { name: "Guardar borrador", exact: true })
    .click();
  await expect(
    page
      .getByRole("main")
      .getByText(
        "Fecha u hora actualizada. Consulta el horario vigente antes del encuentro.",
        { exact: true },
      ),
  ).toBeVisible();
  await expect(edit.getByLabel("Motivo del cambio de horario")).toHaveCount(0);
});

test("EVT-18 deletion requires confirmation and fresh revision; announced events reject deletion", async ({
  page,
  request,
}) => {
  const { id } = await seededEvent();
  await login(page, "admin.eventos");
  await page.goto(`/admin/eventos/${id}`);
  const trigger = page.getByRole("button", {
    name: "Eliminar borrador",
    exact: true,
  });
  const dialog = page.getByRole("dialog", {
    name: "Eliminar borrador",
    exact: true,
  });
  await trigger.click();
  await expect(dialog).toContainText("Jornada 1");
  await expect(dialog).toContainText(String(year));
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  expect((await eventDetails(admin, id, true)).revision).toBe(1);
  await trigger.click();
  await updateDraft(admin, {
    title: "Miradas del club",
    year,
    month: 1,
    startsAt: `${lastTuesday(year, 1)}T18:00`,
    id,
    revision: 1,
    divisions: divisions.map((division) => ({
      division,
      theme: "Edición concurrente",
      category: "bw",
    })),
  });
  await dialog
    .getByRole("button", { name: "Eliminar definitivamente", exact: true })
    .click();
  await expect(dialog.getByRole("alert")).toContainText("El evento cambió");
  expect((await eventDetails(admin, id, true)).revision).toBe(2);
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Eliminar borrador", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Eliminar borrador", exact: true })
    .getByRole("button", { name: "Eliminar definitivamente", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/eventos\?eliminado=1$/);
  await expect(page.getByRole("status")).toHaveText("Borrador eliminado.");
  await expect(page.locator(`a[href="/admin/eventos/${id}"]`)).toHaveCount(0);
  await expect(eventDetails(admin, id, true)).rejects.toMatchObject({
    status: 404,
  });
  await page.goto(`/admin/eventos?seasonYear=${year}`);
  const released = page.getByRole("article", {
    name: "Jornada 1",
    exact: true,
  });
  await expect(released).toContainText("Sin preparar");
  await expect(
    released.getByRole("button", { name: "Preparar jornada 1", exact: true }),
  ).toBeVisible();
  const replacement = await seededEvent();
  await announceEvent(admin, { id: replacement.id, revision: 1 });
  await page.goto(`/admin/eventos/${replacement.id}`);
  await expect(
    page.getByRole("button", { name: "Eliminar borrador", exact: true }),
  ).toHaveCount(0);
  expect(
    (
      await page.request.post("/api/admin/eventos", {
        headers: {
          Origin: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
        },
        data: { action: "delete", id: replacement.id, revision: 2 },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await request.post("/api/admin/eventos", {
        headers: {
          Origin: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
        },
        data: { action: "delete", id: replacement.id, revision: 2 },
      })
    ).status(),
  ).toBe(403);
});

test("EVT-23 and EVT-24 show a custom event name and safely rename announced events", async ({
  page,
  browser,
}) => {
  const event = await seededEvent();
  await announceEvent(admin, { id: event.id, revision: 1 });
  await login(page, "admin.eventos");
  await page.goto(`/admin/eventos/${event.id}`);
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Miradas del club",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Título", exact: true }).click();
  const form = page.getByRole("form", { name: "Cambiar título del evento" });
  await form
    .getByLabel("Título del evento", { exact: true })
    .fill("Luces de Quetzaltenango");
  await form.getByRole("button", { name: "Guardar título" }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Luces de Quetzaltenango",
      exact: true,
    }),
  ).toBeVisible();
  await page.goto("/admin/eventos");
  await page.goto(`/admin/eventos?seasonYear=${year}`);
  const jornada = page.getByRole("article", { name: "Jornada 1", exact: true });
  const title = jornada.getByRole("link", {
    name: "Luces de Quetzaltenango",
    exact: true,
  });
  await expect(title).toBeVisible();
  await expect(title).toHaveAttribute("href", `/admin/eventos/${event.id}`);
  await title.click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Luces de Quetzaltenango",
      exact: true,
    }),
  ).toBeVisible();
  const context = await browser.newContext();
  try {
    const member = await context.newPage();
    await login(member, "socio.eventos");
    await member.goto(`/eventos/${event.id}`);
    await expect(
      member.getByRole("heading", {
        level: 1,
        name: "Luces de Quetzaltenango",
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      member.getByRole("form", { name: "Cambiar título del evento" }),
    ).toHaveCount(0);
  } finally {
    await context.close();
  }
});

for (const width of [375, 834, 1280]) {
  test(`league jornadas reserve their slots and independent December encounters stay separate at ${width}px`, async ({
    page,
  }) => {
    const first = await seededEvent();
    await page.setViewportSize({ width, height: 900 });
    await login(page, "admin.eventos");
    await page.goto(`/admin/eventos?seasonYear=${year}`);
    const firstSlot = page.getByRole("article", {
      name: "Jornada 1",
      exact: true,
    });
    await expect(
      firstSlot.getByRole("link", { name: "Gestionar" }),
    ).toHaveAttribute("href", `/admin/eventos/${first.id}`);
    await expect(firstSlot.getByRole("button")).toHaveCount(0);
    await page
      .getByRole("article", { name: "Jornada 2", exact: true })
      .getByRole("button", { name: "Preparar jornada 2", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: `Preparar jornada 2 · Liga ${year}`,
      exact: true,
    });
    await dialog
      .getByLabel("Título del evento", { exact: true })
      .fill("Jornada de diciembre");
    await dialog.getByLabel("Fecha del encuentro").fill(`${year}-12-10`);
    await dialog.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
    await dialog
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/eventos\/[a-f0-9-]+$/);
    const secondId = page.url().split("/").at(-1)!;
    expect(await eventDetails(admin, secondId, true)).toMatchObject({
      seasonYear: year,
      jornada: 2,
      kind: "league",
    });
    await page
      .getByRole("button", { name: "Editar borrador", exact: true })
      .click();
    await page.getByLabel("Fecha del encuentro").fill(`${year + 1}-01-05`);
    await page
      .getByLabel("Motivo del cambio de horario")
      .fill("Cambió la fecha del encuentro");
    await page
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Borrador guardado");
    expect(await eventDetails(admin, secondId, true)).toMatchObject({
      seasonYear: year,
      jornada: 2,
    });
    await page.goto(`/admin/eventos?seasonYear=${year}`);
    await page
      .getByRole("button", {
        name: "Crear encuentro independiente",
        exact: true,
      })
      .click();
    const independent = page.getByRole("dialog", {
      name: "Crear encuentro independiente",
      exact: true,
    });
    await independent
      .getByLabel("Título del evento", { exact: true })
      .fill("Encuentro adicional");
    await independent.getByLabel("Fecha del encuentro").fill(`${year}-12-11`);
    await independent.getByLabel("Hora de inicio (Guatemala)").fill("18:00");
    await independent
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/eventos\/[a-f0-9-]+$/);
    expect(
      await eventDetails(admin, page.url().split("/").at(-1)!, true),
    ).toMatchObject({
      kind: "independent",
      seasonYear: null,
      jornada: null,
      official: false,
    });
    expect((await eventDetails(admin, first.id, true)).revision).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("PUB-34 event banner and information become public on announcement without exposing draft media", async ({
  page,
  request,
}, testInfo) => {
  const { id } = await seededEvent();
  let fileId: string | null = null;
  try {
    await login(page, "admin.eventos");
    await page.goto(`/admin/eventos/${id}`);
    await page
      .getByRole("button", { name: "Editar borrador", exact: true })
      .click();
    const form = page.getByRole("form", {
      name: "Editar borrador",
      exact: true,
    });
    await form
      .getByLabel("Descripción del evento")
      .fill("Una tarde para compartir miradas.");
    await form
      .getByLabel("Lugar o enlace del encuentro")
      .fill("Casa de la Cultura, Quetzaltenango");
    const jpeg = await sharp({
      create: { width: 1000, height: 400, channels: 3, background: "#d9d2c3" },
    })
      .jpeg()
      .toBuffer();
    await form.getByLabel("Banner del evento (JPEG opcional)").setInputFiles({
      name: "banner.jpg",
      mimeType: "image/jpeg",
      buffer: jpeg,
    });
    await expect(
      form.getByAltText("Vista previa del banner del evento"),
    ).toBeVisible();
    await form
      .getByRole("button", { name: "Guardar borrador", exact: true })
      .click();
    await expect(
      page.getByText("Borrador guardado.", { exact: true }),
    ).toBeVisible();
    const event = await eventDetails(admin, id, true);
    fileId = event.pendingBannerId;
    expect(fileId).not.toBeNull();
    expect((await request.get(`/agenda/${id}`)).status()).toBe(404);
    expect((await request.get(`/api/events/${id}/banner`)).status()).toBe(404);
    await processMediaJob({ accept: acceptBanner, reject: rejectBanner });
    await page.reload();
    await expect(page.getByAltText("Banner de Miradas del club")).toBeVisible();
    // The status chip keeps dark text over the banner's white heading color.
    await expect(
      page
        .locator("header")
        .filter({ has: page.getByAltText("Banner de Miradas del club") })
        .locator("span")
        .first(),
    ).toHaveCSS("color", "rgb(41, 41, 41)");
    await page
      .getByRole("button", { name: "Editar borrador", exact: true })
      .click();
    const announce = page.getByRole("button", {
      name: "Anunciar competencia",
      exact: true,
    });
    await announce.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("announce.png") });
    await announce.click();
    await expect(
      page
        .locator("main > div > header")
        .getByText("Anunciado", { exact: true }),
    ).toBeVisible();
    const bannerResponse = await request.get(`/api/events/${id}/banner`);
    expect(bannerResponse.status()).toBe(200);
    expect(bannerResponse.headers()["content-type"]).toBe("image/jpeg");
    await page.goto(`/agenda/${id}`);
    await expect(
      page.getByRole("heading", { name: "Miradas del club", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Una tarde para compartir miradas.", { exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("complementary", { name: "Detalles del encuentro" })
        .getByText("Casa de la Cultura, Quetzaltenango", { exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 375, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("public-event.png"),
      fullPage: true,
    });
  } finally {
    if (fileId) await deleteFiles(fileId);
  }
});
