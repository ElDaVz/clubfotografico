import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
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
import { divisions } from "../../src/modules/competitions/rules";
import { closeDatabase, database } from "../../src/shared/db";
import { audit, events } from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "contraseña sintética para revisar el resumen 2030 #7";
let actor: Claims;
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.overview", password);
  actor = (await authenticate("admin.overview", password, "overview-test"))!;
  const member = await createMember(actor, "Socio con cuenta");
  const invitation = await issueInvitation(actor, member.id, "activation");
  await redeemInvitation(
    {
      token: new URL(invitation.link).hash.slice(1),
      purpose: "activation",
      username: "socio.overview",
      password,
    },
    "overview-test",
  );
  await createMember(actor, "Socio pendiente");
  const inactive = await createMember(actor, "Socio inactivo");
  await updateMember(actor, {
    id: inactive.id,
    name: inactive.name,
    active: false,
  });
  const event = await createEvent(actor, {
    title: "Competencia del resumen",
    year: 2030,
    month: 2,
    startsAt: "2030-02-26T18:00",
    divisions: divisions.map((division) => ({
      division,
      theme: "Luz",
      category: "color",
    })),
  });
  await announceEvent(actor, { id: event.id, revision: 1 });
  await database()
    .update(events)
    .set({
      startsAt: new Date("2020-02-01T00:00:00Z"),
      announcedAt: new Date("2020-01-01T00:00:00Z"),
    })
    .where(eq(events.id, event.id));
  await database()
    .insert(audit)
    .values(
      Array.from({ length: 7 }, (_, index) => ({
        actorId: actor.id,
        action: "results.published",
        targetId: randomUUID(),
        metadata: { token: "private-overview-token" },
        createdAt: new Date(Date.parse("2020-01-01T00:00:00Z") + index * 1000),
      })),
    );
});
test.afterAll(closeDatabase);
for (const width of [375, 834, 1280, 1920]) {
  test(`overview metrics, filters and mock composition work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("admin.overview");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto("/admin");
    const metrics = page.getByRole("region", {
      name: "Resumen del padrón y calendario",
    });
    await expect(metrics.locator("strong")).toHaveText(["3", "2", "1", "1"]);
    for (const [name, value, max] of [
      ["Cuentas activadas", "1", "3"],
      ["Activas en el padrón", "2", "3"],
      ["Inactivas en el padrón", "1", "3"],
      ["Eventos finalizados", "0", "1"],
    ]) {
      await expect(
        metrics.getByRole("progressbar", { name, exact: true }),
      ).toHaveAttribute("aria-valuenow", value);
      await expect(
        metrics.getByRole("progressbar", { name, exact: true }),
      ).toHaveAttribute("aria-valuemax", max);
    }
    const pending = (await page
      .getByRole("region", { name: "Acciones pendientes" })
      .boundingBox())!;
    const competition = (await page
      .getByRole("region", { name: "Pendiente de juzgar", exact: true })
      .boundingBox())!;
    if (width > 1100) expect(competition.x).toBeGreaterThan(pending.x);
    else
      expect(competition.y).toBeGreaterThanOrEqual(pending.y + pending.height);
    const filters = page.getByRole("navigation", { name: "Filtrar actividad" });
    const activity = page.getByRole("region", { name: "Actividad reciente" });
    const origin = await page.evaluate(() => performance.timeOrigin);
    await filters
      .getByRole("link", { name: "Publicaciones", exact: true })
      .click();
    await expect(page).toHaveURL(/actividad=publicaciones/);
    await expect(activity.getByRole("listitem")).toHaveCount(5);
    await expect(
      activity.getByText("Resultados publicados", { exact: true }),
    ).toHaveCount(5);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
    expect(await page.content()).not.toContain("private-overview-token");
    await page.reload();
    await expect(
      filters.getByRole("link", { name: "Publicaciones", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await filters.getByRole("link", { name: "Rondas", exact: true }).click();
    await expect(activity).toContainText(
      "No hay actividad de rondas para mostrar.",
    );
    await page.goto("/admin?actividad=invalid");
    await expect(
      filters.getByRole("link", { name: "Todo", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("overview.png"),
      fullPage: true,
    });
  });
}
