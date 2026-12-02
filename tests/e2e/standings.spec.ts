import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { parse } from "csv-parse/sync";
import {
  bootstrapAdmin,
  authenticate,
  issueInvitation,
  redeemInvitation,
} from "../../src/modules/authentication/service";
import { createMember } from "../../src/modules/membership/service";
import {
  createEvent,
  announceEvent,
} from "../../src/modules/competitions/service";
import { database, closeDatabase } from "../../src/shared/db";
import {
  entries,
  mediaFiles,
  judgingEvents,
  events,
} from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";
const password = "frase sintética para las tablas del club";
const year = new Date().getUTCFullYear();
let eventId: string, ownerId: string;
const origin = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000";
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.tablas", password);
  const admin = (await authenticate(
    "admin.tablas",
    password,
    "standings-e2e",
  ))!;
  const owner = await createMember(admin, "Ana de Tablas");
  ownerId = owner.id;
  const invite = await issueInvitation(admin, ownerId, "activation");
  await redeemInvitation(
    {
      token: new URL(invite.link).hash.slice(1),
      purpose: "activation",
      username: "socio.tablas",
      password,
    },
    "standings-e2e",
  );
  const event = await createEvent(admin, {
    title: "Evento histórico de tablas",
    year,
    month: 1,
    startsAt: `${year + 2}-01-27T18:00`,
    divisions: (["Master", "A", "B", "C"] as const).map((division) => ({
      division,
      theme: "Tema",
      category: "bw",
    })),
  });
  eventId = event.id;
  await announceEvent(admin, { id: eventId, revision: 1 });
  await database()
    .update(events)
    .set({
      startsAt: new Date(`${year}-01-27`),
      announcedAt: new Date(`${year}-01-01`),
    })
    .where(eq(events.id, eventId));
  const snapshot = [];
  const placements = [];
  for (let slot = 1; slot <= 4; slot++) {
    const mediaId = randomUUID();
    await database()
      .insert(mediaFiles)
      .values({
        id: mediaId,
        state: "accepted",
        judgingReady: true,
        title: `Foto de tabla ${slot}`,
        technical: {},
      });
    const [entry] = await database()
      .insert(entries)
      .values({
        eventId,
        memberId: ownerId,
        slot,
        division: "C",
        mediaId,
        title: `Foto de tabla ${slot}`,
      })
      .returning();
    snapshot.push({
      id: entry.id,
      mediaId,
      division: "C" as const,
      title: entry.title,
      label: "Foto",
      code: entry.id,
    });
    placements.push({ id: entry.id, division: "C", place: slot });
  }
  await database()
    .insert(judgingEvents)
    .values({
      eventId,
      state: "finished",
      completed: ["Master", "A", "B", "C"],
      snapshot,
      placements,
    });
});
test.afterAll(closeDatabase);
async function login(page: Page, username = "admin.tablas") {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}
for (const width of [375, 1280])
  test(`PTS-09–14 reviewed history, photo adjustments, compensation and exports work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await login(page);
    await page.goto(`/admin/tablas?year=${year}`);
    const rulesButton = page.getByRole("button", {
      name: "Reglas de puntos",
      exact: true,
    });
    await rulesButton.click();
    const rules = page.getByRole("dialog", {
      name: "Reglas de puntos",
      exact: true,
    });
    await expect(rules).toContainText("Foto del mes: 5 puntos adicionales.");
    await page.keyboard.press("Escape");
    await expect(rules).not.toBeVisible();
    await expect(rulesButton).toBeFocused();
    await page.getByRole("button", { name: "Exportar", exact: true }).click();
    const exports = page.getByRole("dialog", {
      name: "Exportar CSV",
      exact: true,
    });
    await expect(
      exports.getByRole("link", {
        name: "Exportar clasificación CSV",
        exact: true,
      }),
    ).toHaveAttribute("href", `/api/admin/tablas?year=${year}&export=summary`);
    await page.keyboard.press("Escape");
    await expect(exports).not.toBeVisible();
    await expect(
      page.getByText(
        "No hay participantes con puntos registrados para estos filtros.",
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Revisar historial (1)", exact: true })
      .click();
    const history = page.getByRole("dialog", {
      name: "Incorporar resultados anteriores",
      exact: true,
    });
    await history.getByLabel("Evento finalizado").selectOption(eventId);
    await expect(
      history.getByText(
        "4 puntos por participación + 50 por premios + 0 por Foto del mes = 54 puntos.",
        { exact: true },
      ),
    ).toBeVisible();
    await expect(
      history.getByRole("button", {
        name: "Incorporar puntos del evento",
        exact: true,
      }),
    ).toBeDisabled();
    await history
      .getByLabel(
        "Revisé los resultados completos y confirmo su incorporación.",
      )
      .check();
    await history
      .getByRole("button", {
        name: "Incorporar puntos del evento",
        exact: true,
      })
      .click();
    await expect(
      history.getByText("Resultados incorporados a la tabla.", { exact: true }),
    ).toBeVisible();
    await history
      .getByRole("button", {
        name: "Cerrar incorporar resultados anteriores",
        exact: true,
      })
      .click();
    const row = page.getByRole("row").filter({
      has: page.getByRole("rowheader", {
        name: "Ana de Tablas",
        exact: true,
      }),
    });
    await expect(row.getByRole("cell").nth(5)).toHaveText("54");
    await expect(
      page.getByText(/Foto del mes pendiente en 1 evento/),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Consultar desglose", exact: true })
      .click();
    const detail = page.getByRole("dialog", {
      name: "Desglose de puntos",
      exact: true,
    });
    await detail.getByLabel("Socio del desglose").selectOption(ownerId);
    await detail
      .getByText("Foto de tabla 1 · 21 puntos", { exact: true })
      .click();
    let form = detail.getByRole("form", {
      name: "Ajustar puntos de Foto de tabla 1",
      exact: true,
    });
    await form.getByLabel("Puntos a sumar o descontar").fill("-1");
    await form
      .getByLabel("Motivo del ajuste")
      .fill("Corrección revisada por administración");
    await form.getByLabel("Revisé el efecto y confirmo este ajuste.").check();
    await expect(
      form.getByText("Saldo actual: 21. Saldo después del ajuste: 20.", {
        exact: true,
      }),
    ).toBeVisible();
    await form
      .getByRole("button", { name: "Registrar ajuste", exact: true })
      .click();
    await expect(
      detail.getByText("Ajuste registrado. La clasificación se actualizó.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(row.getByRole("cell").nth(5)).toHaveText("53");
    await expect(
      detail.getByText("Foto de tabla 1 · 20 puntos", { exact: true }),
    ).toBeVisible();
    form = detail.getByRole("form", {
      name: "Ajustar puntos de Foto de tabla 1",
      exact: true,
    });
    await expect(form).toBeVisible();
    await form.getByLabel("Operación", { exact: true }).selectOption({
      label: "Compensar -1: Corrección revisada por administración",
    });
    await form.getByLabel("Motivo del ajuste").fill("Compensación revisada");
    await form.getByLabel("Revisé el efecto y confirmo este ajuste.").check();
    await form
      .getByRole("button", { name: "Registrar ajuste", exact: true })
      .click();
    await expect(row.getByRole("cell").nth(5)).toHaveText("54");
    await detail
      .getByRole("button", { name: "Cerrar desglose de puntos", exact: true })
      .click();
    const summary = await page.request.get(
      `/api/admin/tablas?year=${year}&export=summary`,
    );
    expect(summary.status()).toBe(200);
    const records = parse(await summary.text(), {
      columns: true,
      bom: true,
    }) as Record<string, string>[];
    expect(records[0]).toMatchObject({
      total: "54",
      ajustes: "0",
      participacion: "4",
      premios: "50",
      foto_del_mes: "0",
      victorias_mes: "0",
    });
    const ledger = await page.request.get(
      `/api/admin/tablas?year=${year}&export=ledger`,
    );
    const movements = parse(await ledger.text(), {
      columns: true,
      bom: true,
    }) as Record<string, string>[];
    expect(movements).toHaveLength(10);
    expect(movements.some((movement) => movement.tipo === "monthly")).toBe(
      false,
    );
    expect(movements.reduce((sum, m) => sum + Number(m.puntos), 0)).toBe(54);
    await page.getByLabel("Mes", { exact: true }).selectOption("2");
    await page
      .getByRole("button", { name: "Aplicar filtros", exact: true })
      .click();
    await expect(
      page.getByText(
        "No hay participantes con puntos registrados para estos filtros.",
        { exact: true },
      ),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("standings.png"),
      fullPage: true,
    });
  });
test("PTS-09 anonymous visitors, judges and members cannot read private tables, history, exports or post points", async ({
  page,
  request,
  browser,
}) => {
  for (const path of [
    `/api/admin/tablas?year=${year}`,
    `/api/admin/tablas?year=${year}&export=ledger`,
    `/api/admin/puntos?eventId=${eventId}`,
  ])
    expect((await request.get(path)).status()).toBe(403);
  expect(
    (
      await request.post("/api/admin/puntos", {
        headers: { Origin: origin },
        data: { action: "incorporate", eventId, revision: 1 },
      })
    ).status(),
  ).toBe(403);
  const judge = await browser.newContext();
  try {
    await judge.addCookies([
      { name: "club_judge", value: "legacy-session", url: origin },
    ]);
    expect(
      (await judge.request.get(`/api/admin/tablas?year=${year}`)).status(),
    ).toBe(403);
  } finally {
    await judge.close();
  }
  await login(page, "socio.tablas");
  await page.goto("/admin/tablas");
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  expect(
    (
      await page.request.get(`/api/admin/tablas?year=${year}&export=summary`)
    ).status(),
  ).toBe(403);
  expect(
    (
      await page.request.post("/api/admin/puntos", {
        headers: { Origin: origin },
        data: { action: "incorporate", eventId, revision: 1 },
      })
    ).status(),
  ).toBe(403);
});
