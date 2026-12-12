import { randomUUID } from "node:crypto";
import sharp from "sharp";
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
import { incorporateHistory } from "../../src/modules/standings/service";
import { database, closeDatabase } from "../../src/shared/db";
import {
  entries,
  mediaFiles,
  judgingEvents,
  monthlyAwards,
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
    await page.goto(`/admin/tablas?year=${year}&division=all`);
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
    ).toHaveAttribute(
      "href",
      `/api/admin/tablas?seasonYear=${year}&export=summary`,
    );
    await page.keyboard.press("Escape");
    await expect(exports).not.toBeVisible();
    await expect(
      page.getByText(
        "No hay participantes con puntos registrados para estos filtros.",
        { exact: true },
      ),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Incorporar resultados (1)", exact: true })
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
    await expect(
      row.getByRole("cell", { name: "Total: 54 puntos", exact: true }),
    ).toHaveText("54");
    await expect(
      page.getByText(/Foto del mes pendiente en 1 evento/),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Ana de Tablas", exact: true })
      .click();
    const detail = page.getByRole("dialog", {
      name: "Desglose de puntos",
      exact: true,
    });
    await expect(detail.getByLabel("Socio del desglose")).toHaveValue(ownerId);
    await detail
      .getByText("Foto de tabla 1 · 21 puntos", { exact: true })
      .click();
    expect(
      await detail.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    await detail.screenshot({
      path: testInfo.outputPath("standings-drawer.png"),
    });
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
    await expect(
      row.getByRole("cell", { name: "Total: 53 puntos", exact: true }),
    ).toHaveText("53");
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
    await expect(
      row.getByRole("cell", { name: "Total: 54 puntos", exact: true }),
    ).toHaveText("54");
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
    await page.getByLabel("Jornada", { exact: true }).selectOption("2");
    await expect(page).toHaveURL(/jornada=2/);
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
test("admin photo detail includes the monthly bonus and keeps missing previews independent of points", async ({
  page,
}, testInfo) => {
  const admin = (await authenticate(
    "admin.tablas",
    password,
    "standings-monthly-ui",
  ))!;
  const [event] = await database()
    .select()
    .from(judgingEvents)
    .where(eq(judgingEvents.eventId, eventId));
  const winner = event.placements.find((p) => p.place === 1)!.id;
  await database()
    .insert(monthlyAwards)
    .values({
      eventId,
      candidates: [winner],
      focusedId: winner,
      winnerId: winner,
      selectedBy: admin.id,
      selectedAt: new Date(),
    });
  await incorporateHistory(admin, { eventId, revision: event.revision });
  const image = await sharp({
    create: { width: 60, height: 90, channels: 3, background: "#53664e" },
  })
    .jpeg()
    .toBuffer();
  const previews: string[] = [];
  await page.route("**/api/submissions/*/file", (route) => {
    previews.push(route.request().url());
    return previews.length === 1
      ? route.fulfill({ status: 404, json: { error: "No disponible" } })
      : route.fulfill({ contentType: "image/jpeg", body: image });
  });
  await login(page);
  await page.goto(`/admin/tablas?seasonYear=${year}&division=C`);
  await page
    .getByRole("button", { name: "Ana de Tablas", exact: true })
    .click();
  const detail = page.getByRole("dialog", {
    name: "Desglose de puntos",
    exact: true,
  });
  await detail
    .getByText("Foto de tabla 1 · 26 puntos", { exact: true })
    .click();
  const photo = detail
    .getByRole("article")
    .filter({ hasText: "Foto de tabla 1" });
  await expect(
    photo.getByLabel("Composición del total").locator("strong"),
  ).toHaveText(["1", "20", "5", "0", "26"]);
  const data = await page.request.get(
    `/api/admin/tablas?seasonYear=${year}&division=C&memberId=${ownerId}`,
  );
  const body = await data.json();
  expect(
    body.photos.reduce((sum: number, p: { total: number }) => sum + p.total, 0),
  ).toBe(59);
  expect(
    body.photos.every((p: { previewUrl: string }) =>
      /^\/api\/submissions\/[a-f0-9-]+\/file$/.test(p.previewUrl),
    ),
  ).toBe(true);
  await expect(detail.getByLabel(/Miniatura no disponible/)).toHaveCount(1);
  await expect(detail.getByRole("img")).toHaveCount(3);
  await expect(
    detail.getByLabel("Composición del total").first(),
  ).toContainText("59Total");
  await detail.screenshot({
    path: testInfo.outputPath("standings-detail.png"),
  });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Ana de Tablas", exact: true }),
  ).toBeFocused();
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

// Persist historical facts through the same incorporation path as reviewed results.
async function masterStandings(count: number) {
  const admin = (await authenticate(
    "admin.tablas",
    password,
    "standings-ui-seed",
  ))!;
  await incorporateHistory(admin, { eventId, revision: 1 });
  const league = await createEvent(admin, {
    kind: "league",
    seasonYear: year,
    jornada: 2,
    title: "Jornada Master",
    startsAt: `${year + 2}-02-10T18:00`,
    divisions: (["Master", "A", "B", "C"] as const).map((division) => ({
      division,
      theme: "Tema",
      category: "bw",
    })),
  });
  await announceEvent(admin, { id: league.id, revision: 1 });
  const snapshot = [];
  const placements = [];
  for (let index = 0; index < count; index++) {
    const member = await createMember(
      admin,
      `Master ${String(index + 1).padStart(2, "0")}`,
    );
    const mediaId = randomUUID();
    await database().insert(mediaFiles).values({
      id: mediaId,
      state: "accepted",
      judgingReady: true,
      title: "Foto Master",
      technical: {},
    });
    const [entry] = await database()
      .insert(entries)
      .values({
        eventId: league.id,
        memberId: member.id,
        slot: 1,
        division: "Master",
        mediaId,
        title: "Foto Master",
      })
      .returning();
    snapshot.push({
      id: entry.id,
      mediaId,
      division: "Master" as const,
      title: entry.title,
      label: "Foto",
      code: entry.id,
    });
    if (index < 5)
      placements.push({ id: entry.id, division: "Master", place: index + 1 });
  }
  await database()
    .insert(judgingEvents)
    .values({
      eventId: league.id,
      state: "finished",
      completed: ["Master", "A", "B", "C"],
      snapshot,
      placements,
    });
  await incorporateHistory(admin, { eventId: league.id, revision: 1 });
}

test("admin drawer ignores a late member response and keeps the selected filters", async ({
  page,
}) => {
  await masterStandings(2);
  await login(page);
  await page.goto(`/admin/tablas?seasonYear=${year}&division=all`);
  let captured!: () => void, release!: () => void;
  const capturedResponse = new Promise<void>((resolve) => {
    captured = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `**/api/admin/tablas?*memberId=${ownerId}`,
    async (route) => {
      const response = await route.fetch();
      captured();
      await held;
      await route.fulfill({ response });
    },
  );
  const opener = page.getByRole("button", {
    name: "Ana de Tablas",
    exact: true,
  });
  await opener.click();
  const detail = page.getByRole("dialog", {
    name: "Desglose de puntos",
    exact: true,
  });
  try {
    await capturedResponse;
    const loaded = page.waitForResponse(
      (r) =>
        r.url().includes("/api/admin/tablas?") && !r.url().endsWith(ownerId),
    );
    await detail
      .getByRole("button", { name: "Socio siguiente", exact: true })
      .click();
    const current = await (await loaded).json();
    await expect(
      detail.getByRole("heading", { name: "Master 01", exact: true }),
    ).toBeVisible();
    await expect(
      detail.getByText("Foto Master · 21 puntos", { exact: true }),
    ).toBeVisible();
    release();
    await expect(detail.getByLabel("Socio del desglose")).toHaveValue(
      current.photos[0].memberId,
    );
    await expect(detail.getByText(/Foto de tabla/)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    await page.getByLabel("Jornada", { exact: true }).selectOption("2");
    await expect(page).toHaveURL(/jornada=2/);
    await page.getByRole("button", { name: "Master 01", exact: true }).click();
    await expect(detail.getByRole("article")).toHaveCount(1);
    await expect(detail.getByText("Jornada 2", { exact: true })).toBeVisible();
    await expect(detail.getByText("Jornada 1", { exact: true })).toHaveCount(0);
  } finally {
    release();
  }
});

for (const width of [375, 834, 1280]) {
  test(`standings open in Master and filter immediately without a document reload at ${width}px`, async ({
    page,
  }, testInfo) => {
    await masterStandings(2);
    await page.setViewportSize({ width, height: 900 });
    await login(page);
    await page.goto(`/admin/tablas?year=${year}`);
    await expect(
      page.getByRole("tab", { name: "Master", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("heading", { name: "División Master", exact: true }),
    ).toBeVisible();
    const table = page.getByRole("table", {
      name: "Clasificación de liga",
      exact: true,
    });
    await expect(table.getByRole("columnheader")).toHaveText([
      "Puesto",
      "Socio",
      "Participación",
      "Premios",
      "Foto del mes",
      "Ajustes",
      "Total",
      "Victorias del mes",
      "1.º",
      "2.º",
      "3.º",
      "4.º",
      "5.º",
    ]);
    await expect(table.getByRole("rowheader")).toHaveText([
      "Master 01",
      "Master 02",
    ]);
    await expect(
      page.getByRole("button", { name: "Aplicar filtros" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Siguiente", exact: true }),
    ).toHaveCount(0);
    const winner = table.getByRole("row").filter({
      has: page.getByRole("rowheader", { name: "Master 01", exact: true }),
    });
    await expect(winner.getByRole("cell")).toHaveText([
      "1",
      "1",
      "20",
      "0",
      "0",
      "21",
      "0",
      "1",
      "0",
      "0",
      "0",
      "0",
    ]);
    const scroll = page.getByRole("region", {
      name: "Clasificación completa, desplazamiento horizontal",
      exact: true,
    });
    await scroll.scrollIntoViewIfNeeded();
    // Every scoring column remains present; scrolling preserves member identity.
    const name = winner.getByRole("rowheader");
    const initialName = await name.boundingBox();
    await scroll.evaluate((node) => {
      node.scrollLeft = node.scrollWidth;
    });
    await expect(
      table.getByRole("columnheader", { name: "5.º", exact: true }),
    ).toBeInViewport();
    const scrolledName = await name.boundingBox();
    expect(scrolledName!.x).toBeCloseTo(initialName!.x, 1);
    await expect(name).toBeInViewport();
    await scroll.evaluate((node) => {
      node.scrollLeft = 0;
    });
    await page.screenshot({
      path: testInfo.outputPath("standings-division.png"),
      fullPage: true,
    });
    await page.evaluate(() => {
      Object.assign(window, { __standingsSession: "retained" });
    });
    let documents = 0;
    page.on("request", (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame())
        documents++;
    });
    // Keyboard selection and empty divisions do not fall back to General.
    await page.getByRole("tab", { name: "Master", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("heading", { name: "División A", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        "No hay participantes con puntos registrados para estos filtros.",
        { exact: true },
      ),
    ).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(
      page.getByRole("heading", { name: "División B", exact: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "C", exact: true }).click();
    await expect(table.getByRole("rowheader")).toHaveText(["Ana de Tablas"]);
    await page.getByRole("tab", { name: "General", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Clasificación general", exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL(/division=all/);
    await expect(table.getByRole("rowheader")).toHaveText([
      "Ana de Tablas",
      "Master 01",
      "Master 02",
    ]);
    await expect(
      table.getByRole("columnheader", { name: "División", exact: true }),
    ).toHaveCount(1);
    for (const [memberName, division] of [
      ["Ana de Tablas", "C"],
      ["Master 01", "Master"],
      ["Master 02", "Master"],
    ]) {
      const memberRow = table.getByRole("row").filter({
        has: page.getByRole("rowheader", { name: memberName, exact: true }),
      });
      await expect(
        memberRow.getByRole("cell", { name: division, exact: true }),
      ).toHaveCount(1);
    }
    // These selections overlap; the latest combination must win in URL and results.
    await page.getByLabel("Jornada", { exact: true }).selectOption("2");
    await page.getByLabel("Categoría", { exact: true }).selectOption("color");
    await page.getByLabel("Categoría", { exact: true }).selectOption("bw");
    await page.getByRole("tab", { name: "Master", exact: true }).click();
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === "/admin/tablas" &&
        url.searchParams.get("seasonYear") === String(year) &&
        url.searchParams.get("jornada") === "2" &&
        url.searchParams.get("division") === "Master" &&
        url.searchParams.get("category") === "bw",
    );
    await expect(page.getByRole("tabpanel")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await expect(table.getByRole("rowheader")).toHaveText([
      "Master 01",
      "Master 02",
    ]);
    expect(documents).toBe(0);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __standingsSession: string })
            .__standingsSession,
      ),
    ).toBe("retained");
    await page.getByRole("button", { name: "Exportar", exact: true }).click();
    await expect(
      page.getByRole("link", {
        name: "Exportar clasificación CSV",
        exact: true,
      }),
    ).toHaveAttribute(
      "href",
      `/api/admin/tablas?seasonYear=${year}&jornada=2&division=Master&category=bw&export=summary`,
    );
    await page.keyboard.press("Escape");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.reload();
    await expect(
      page.getByRole("tab", { name: "Master", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByLabel("Jornada", { exact: true })).toHaveValue("2");
    await expect(page.getByLabel("Categoría", { exact: true })).toHaveValue(
      "bw",
    );
    const general = await page.request.get(`/api/admin/tablas?year=${year}`);
    expect((await general.json()).rankings).toHaveLength(3);
  });
}

test("standings pagination and shared ranks survive automatic filter changes", async ({
  page,
}) => {
  await masterStandings(27);
  await login(page);
  await page.goto(`/admin/tablas?seasonYear=${year}`);
  const table = page.getByRole("table", {
    name: "Clasificación de liga",
    exact: true,
  });
  await expect(table.getByRole("rowheader")).toHaveCount(25);
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(page.getByText("Página 2 de 2", { exact: true })).toBeVisible();
  await expect(table.getByRole("rowheader")).toHaveText([
    "Master 26",
    "Master 27",
  ]);
  for (const row of await table.locator("tbody > tr").all())
    await expect(row.getByRole("cell").first()).toHaveText("6");
  await page.getByLabel("Jornada", { exact: true }).selectOption("2");
  await expect(page).toHaveURL(/jornada=2/);
  await expect(page.getByText("Página 1 de 2", { exact: true })).toBeVisible();
  await expect(table.getByRole("rowheader").first()).toHaveText("Master 01");
});

test("season filters debounce valid input and Enter applies immediately", async ({
  page,
}) => {
  await masterStandings(1);
  await login(page);
  await page.goto(`/admin/tablas?seasonYear=${year}`);
  const season = page.getByLabel("Temporada", { exact: true });
  let filterRequests = 0;
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (
      url.pathname === "/admin/tablas" &&
      url.searchParams.has("seasonYear") &&
      request.headers().rsc === "1" &&
      request.headers()["next-router-prefetch"] !== "1"
    )
      filterRequests++;
  });
  await season.fill("");
  await page.waitForTimeout(550);
  await season.fill("20");
  await page.waitForTimeout(550);
  expect(filterRequests).toBe(0);
  await season.fill(String(year + 1));
  await expect(page).toHaveURL(new RegExp(`seasonYear=${year + 1}`));
  await expect(
    page.getByRole("heading", { name: "División Master", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("table", { name: "Clasificación de liga", exact: true }),
  ).toHaveCount(0);
  expect(filterRequests).toBe(1);
  await season.fill(String(year));
  await season.press("Enter");
  await expect(page).toHaveURL(new RegExp(`seasonYear=${year}`));
  await expect(
    page
      .getByRole("table", { name: "Clasificación de liga", exact: true })
      .getByRole("rowheader"),
  ).toHaveText(["Master 01"]);
  expect(filterRequests).toBe(2);
});

test("invalid standings links show recovery to the default division", async ({
  page,
}) => {
  await login(page);
  await page.goto(`/admin/tablas?seasonYear=${year}&division=invalid`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Filtros inválidos.",
  );
  await page.getByRole("link", { name: "Quitar filtros", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Master", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("heading", { name: "División Master", exact: true }),
  ).toBeVisible();
});
