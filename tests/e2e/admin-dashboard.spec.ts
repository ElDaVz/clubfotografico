import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import {
  bootstrapAdmin,
  authenticate,
  issueInvitation,
  redeemInvitation,
  type Claims,
} from "../../src/modules/authentication/service";
import {
  createMember,
  updateMember,
} from "../../src/modules/membership/service";
import {
  createEvent,
  announceEvent,
} from "../../src/modules/competitions/service";
import {
  divisions,
  lastTuesday,
  periodLabel,
} from "../../src/modules/competitions/rules";
import { closeDatabase, database } from "../../src/shared/db";
import { audit, events, members } from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "frase sintética para probar el panel del club #7";
const year = new Date().getUTCFullYear() + 2;
let admin: Claims;
async function login(page: Page, username = "admin.dashboard") {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}
async function seedMembers() {
  await createMember(admin, "Ana Pendiente");
  const bruno = await createMember(admin, "Bruno Activado");
  await database()
    .update(members)
    .set({ division: "B" })
    .where(eq(members.id, bruno.id));
  const invitation = await issueInvitation(admin, bruno.id, "activation");
  await redeemInvitation(
    {
      token: new URL(invitation.link).hash.slice(1),
      purpose: "activation",
      username: "camara.bruno",
      password,
    },
    "dashboard-e2e",
  );
  const celia = await createMember(admin, "Celia Inactiva");
  await updateMember(admin, { id: celia.id, name: celia.name, active: false });
}
async function seedEvent(month: number, eventYear = year, announced = false) {
  const event = await createEvent(admin, {
    title: "Miradas del club",
    year: eventYear,
    month,
    startsAt: `${lastTuesday(eventYear, month)}T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: `Tema ${division}`,
      category: "bw",
    })),
  });
  if (announced) await announceEvent(admin, { id: event.id, revision: 1 });
  return event;
}
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.dashboard", password);
  admin = (await authenticate("admin.dashboard", password, "dashboard-e2e"))!;
});
test.afterAll(closeDatabase);

for (const width of [375, 1280]) {
  test(`PUB-27 through PUB-29 overview and combined filters work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await seedMembers();
    const draft = await seedEvent(1);
    await seedEvent(2, year + 1, true);
    const closed = await seedEvent(3, year, true);
    await database()
      .update(events)
      .set({
        startsAt: new Date("2020-01-01T00:00:00Z"),
        announcedAt: new Date("2019-12-01T00:00:00Z"),
      })
      .where(eq(events.id, closed.id));
    await database()
      .insert(audit)
      .values({
        actorId: admin.id,
        action: "event.created",
        targetId: draft.id,
        metadata: {
          reason: "private-dashboard-fixture",
          token: "private-token-fixture",
        },
      });
    await page.setViewportSize({ width, height: 900 });
    await login(page);
    await page
      .getByRole("link", { name: "Resumen general", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(
      page.getByRole("heading", { name: "Resumen general", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: "El siguiente paso del club",
        exact: true,
      }),
    ).toHaveCount(0);
    const menu = page.getByRole("button", { name: "Menú", exact: true });
    const navigation = page.getByRole("navigation", { name: "Administración" });
    if (width === 375) {
      const bar = page.locator("aside");
      expect((await bar.boundingBox())!.height).toBeLessThan(90);
      await page.evaluate(() => window.scrollTo(0, 600));
      expect((await bar.boundingBox())!.y).toBe(0);
      await menu.click();
      for (const label of [
        "Resumen general",
        "Socios",
        "Eventos",
        "Jueces",
        "Tabla de liga",
        "Administradores",
      ]) {
        const link = navigation.getByRole("link", { name: label, exact: true });
        await expect(link).toBeInViewport({ ratio: 1 });
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await expect(
        page.getByRole("button", { name: "Cerrar sesión" }),
      ).toBeInViewport();
      await page.screenshot({ path: testInfo.outputPath("admin-menu.png") });
    } else await expect(menu).toHaveCount(0);
    await expect(
      navigation.getByRole("link", { name: "Resumen general" }),
    ).toHaveAttribute("aria-current", "page");
    if (width === 375) {
      await page.keyboard.press("Escape");
      await expect(navigation).toHaveCount(0);
      await expect(menu).toBeFocused();
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    const metrics = page.getByRole("region", {
      name: "Resumen del padrón y calendario",
    });
    for (const [label, count] of [
      ["Socios registrados", "3"],
      ["Membresías activas", "2"],
      ["Membresías inactivas", "1"],
      ["Eventos registrados", "3"],
    ]) {
      await expect(
        metrics
          .getByRole("article")
          .filter({ hasText: label })
          .locator("strong"),
      ).toHaveText(count);
    }
    const pending = page.getByRole("region", { name: "Pendiente de juzgar" });
    await expect(pending).toContainText(periodLabel(year, 3));
    await expect(
      pending.getByRole("listitem").filter({ hasText: "Convocatoria cerrada" }),
    ).toHaveAttribute("aria-current", "step");
    await expect(page.locator("aside .brand-logo")).toHaveAttribute(
      "src",
      "/brand/club-logo.svg",
    );
    await expect(
      page.getByRole("region", { name: "Acciones pendientes" }),
    ).toContainText("1 socio activo con cuenta sin activar.");
    expect(await page.content()).not.toMatch(
      /private-dashboard-fixture|private-token-fixture/,
    );
    expect(await page.locator("main").count()).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("overview.png"),
      fullPage: true,
    });
    await page
      .getByRole("link", { name: "Revisar cuentas pendientes" })
      .click();
    await expect(page.getByTestId("member-row")).toHaveCount(1);
    await expect(page.getByTestId("member-row")).toContainText("Ana Pendiente");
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
    await expect(page.getByTestId("member-row")).toHaveCount(3);
    await page.getByLabel("Buscar socio", { exact: true }).fill("CAMARA.BRUNO");
    await page
      .getByRole("group", { name: "Filtrar por división", exact: true })
      .getByRole("button", { name: "C", exact: true })
      .click();
    await expect(
      page.getByText("No hay socios que coincidan con los filtros."),
    ).toBeVisible();
    await page
      .getByRole("group", { name: "Filtrar por división", exact: true })
      .getByRole("button", { name: "B", exact: true })
      .click();
    await page
      .getByRole("group", { name: "Estado de cuenta", exact: true })
      .getByRole("button", { name: "Activada", exact: true })
      .click();
    await page
      .getByRole("group", { name: "Estado de membresía", exact: true })
      .getByRole("button", { name: "Activa", exact: true })
      .click();
    await expect(page.getByTestId("member-row")).toHaveCount(1);
    await expect(page.getByTestId("member-row")).toContainText(
      "Bruno Activado",
    );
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
    await page
      .getByRole("group", { name: "Estado de membresía", exact: true })
      .getByRole("button", { name: "Inactiva", exact: true })
      .click();
    await expect(page.getByTestId("member-row")).toHaveCount(1);
    await expect(page.getByTestId("member-row")).toContainText(
      "Celia Inactiva",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("members.png"),
      fullPage: true,
    });
    if (width === 375) await menu.click();
    await navigation
      .getByRole("link", { name: "Eventos", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/eventos$/);
    if (width === 375) await expect(navigation).toHaveCount(0);
    await page.goto(`/admin/eventos?seasonYear=${year}`);
    const firstJornada = page.getByRole("article", {
      name: "Jornada 1",
      exact: true,
    });
    await expect(
      firstJornada.getByRole("link", { name: "Gestionar" }),
    ).toHaveAttribute("href", `/admin/eventos/${draft.id}`);
    await expect(
      page.getByRole("article", { name: "Jornada 3", exact: true }),
    ).toContainText("Convocatoria cerrada");
    await page.goto(`/admin/eventos?seasonYear=${year + 1}`);
    await expect(
      page.getByRole("article", { name: "Jornada 1", exact: true }),
    ).toContainText("Sin preparar");
    await expect(
      page.getByRole("article", { name: "Jornada 2", exact: true }),
    ).toContainText("Anunciado");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
test("PUB-28 empty dashboard is honest and member/anonymous access is rejected", async ({
  page,
}) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/ingresar$/);
  await login(page);
  await page.goto("/admin");
  await expect(
    page.getByText("No hay competencias para mostrar."),
  ).toBeVisible();
  await expect(page.getByText("No hay borradores pendientes.")).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Resumen del padrón y calendario" })
      .locator("strong"),
  ).toHaveText(["0", "0", "0", "0"]);
  await seedMembers();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  await expect(
    page.getByRole("heading", { name: "Ingresa al club" }),
  ).toBeVisible();
  await login(page, "camara.bruno");
  for (const path of ["/admin", "/admin/socios", "/admin/eventos"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await expect(
      page.getByRole("heading", { name: "Resumen general", exact: true }),
    ).toHaveCount(0);
  }
});
