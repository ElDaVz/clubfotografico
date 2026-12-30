import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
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
  incorporateHistory,
  adjustPoints,
} from "../../src/modules/standings/service";
import { database, closeDatabase } from "../../src/shared/db";
import {
  events,
  eventDivisions,
  entries,
  mediaFiles,
  judgingEvents,
  monthlyAwards,
  judges,
  judgeAssignments,
  judgingRounds,
  judgeVotes,
} from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";
const password = "frase sintética privada de clasificación #7";
const year = new Date().getUTCFullYear();
let admin: Claims;
let ownerId: string,
  otherId: string,
  ownEntry: string,
  otherEntry: string,
  otherMedia: string,
  eventId: string;
test.beforeAll(prepareTestDatabase);
test.afterAll(closeDatabase);
async function source(
  jornada: number,
  people: { memberId: string; title: string; place?: number }[],
  monthly = false,
) {
  const [event] = await database()
    .insert(events)
    .values({
      year,
      month: jornada,
      title: `Liga de prueba ${jornada}`,
      startsAt: new Date(`${year}-01-27`),
      announcedAt: new Date(`${year}-01-01`),
      createdBy: admin.id,
    })
    .returning();
  await database()
    .insert(eventDivisions)
    .values(
      (["Master", "A", "B", "C"] as const).map((division) => ({
        eventId: event.id,
        division,
        category: "bw" as const,
        theme: "Tema",
      })),
    );
  const snapshot = [],
    placements = [],
    files = [];
  for (const person of people) {
    const mediaId = randomUUID();
    await database()
      .insert(mediaFiles)
      .values({
        id: mediaId,
        state: "accepted",
        title: person.title,
        technical: { camera: "EXIF privado" },
        judgingReady: true,
      });
    const [entry] = await database()
      .insert(entries)
      .values({
        eventId: event.id,
        memberId: person.memberId,
        title: person.title,
        slot: 1,
        division: "C",
        mediaId,
      })
      .returning();
    snapshot.push({
      id: entry.id,
      mediaId,
      division: "C" as const,
      title: entry.title,
      label: "Foto",
      code: `C-${entry.id.slice(0, 8)}`,
    });
    if (person.place)
      placements.push({ id: entry.id, division: "C", place: person.place });
    files.push({ entryId: entry.id, mediaId });
  }
  await database()
    .insert(judgingEvents)
    .values({
      eventId: event.id,
      state: "finished",
      snapshot,
      placements,
      completed: ["Master", "A", "B", "C"],
    });
  if (monthly)
    await database()
      .insert(monthlyAwards)
      .values({
        eventId: event.id,
        candidates: [snapshot[0].id],
        focusedId: snapshot[0].id,
        winnerId: snapshot[0].id,
        selectedBy: admin.id,
        selectedAt: new Date(),
      });
  await incorporateHistory(admin, { eventId: event.id, revision: 1 });
  return { eventId: event.id, files };
}
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.liga", password);
  admin = (await authenticate(
    "admin.liga",
    password,
    "member-standings-fixture",
  ))!;
  const people = [];
  for (const [name, username] of [
    ["Ana Socia", "ana.liga"],
    ["Beto Socio", "beto.liga"],
  ]) {
    const person = await createMember(admin, name);
    const invite = await issueInvitation(admin, person.id, "activation");
    await redeemInvitation(
      {
        token: new URL(invite.link).hash.slice(1),
        purpose: "activation",
        username,
        password,
      },
      `member-${username}`,
    );
    people.push(person);
  }
  [ownerId, otherId] = people.map((p) => p.id);
  const seeded = await source(
    1,
    [
      { memberId: ownerId, title: "Luz propia", place: 1 },
      { memberId: otherId, title: "TITULO_PRIVADO_AJENO", place: 2 },
    ],
    true,
  );
  eventId = seeded.eventId;
  ownEntry = seeded.files[0].entryId;
  otherEntry = seeded.files[1].entryId;
  otherMedia = seeded.files[1].mediaId;
  await adjustPoints(admin, {
    photoId: ownEntry,
    revision: 1,
    operationId: randomUUID(),
    delta: -5,
    reason: "MOTIVO_PRIVADO_ADMIN",
  });
  await adjustPoints(admin, {
    photoId: otherEntry,
    revision: 1,
    operationId: randomUUID(),
    delta: 10,
    reason: "OTRO_MOTIVO_PRIVADO",
  });
  const [judge] = await database()
    .insert(judges)
    .values({ firstName: "JUEZ_PRIVADO", lastName: "Reservado" })
    .returning();
  const [assignment] = await database()
    .insert(judgeAssignments)
    .values({
      eventId,
      judgeId: judge.id,
      firstName: judge.firstName,
      lastName: judge.lastName,
      codeHash: randomUUID(),
    })
    .returning();
  for (const number of [1, 2]) {
    const [round] = await database()
      .insert(judgingRounds)
      .values({
        eventId,
        division: "C",
        number,
        ruleVersion: "median-placements-immutable-v1",
        state: "closed",
        plan: {
          kind: number === 1 ? "elimination" : "tie",
          entries: [ownEntry, otherEntry],
        },
      })
      .returning();
    await database()
      .insert(judgeVotes)
      .values([
        {
          roundId: round.id,
          entryId: ownEntry,
          assignmentId: assignment.id,
          score: 4,
          comment: `Comentario propio ronda ${number}`,
        },
        {
          roundId: round.id,
          entryId: otherEntry,
          assignmentId: assignment.id,
          score: 5,
          comment: "COMENTARIO_PRIVADO_AJENO",
        },
      ]);
  }
});
async function login(page: Page, username = "ana.liga") {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill(username);
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}
for (const width of [375, 1280])
  test(`member league reconciles own points and loads anonymous comments at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    const image = await sharp({
      create: { width: 60, height: 90, channels: 3, background: "#53664e" },
    })
      .jpeg()
      .toBuffer();
    await page.route("**/api/submissions/*/file", (route) =>
      route.fulfill({ contentType: "image/jpeg", body: image }),
    );
    let commentReads = 0;
    page.on("request", (request) => {
      if (request.url().includes("/comentarios")) commentReads++;
    });
    await login(page);
    await page
      .getByRole("link", { name: "Consultar mi liga", exact: true })
      .click();
    await expect(page).toHaveURL(/\/tablas$/);
    await expect(
      page.getByRole("tab", { name: "C", exact: true }),
    ).toHaveAttribute("aria-selected", "true");
    const personal = page.getByRole("region", {
      name: "Mi posición",
      exact: true,
    });
    await expect(
      personal.getByRole("heading", {
        name: "Estás a 5 puntos del primer lugar",
        exact: true,
      }),
    ).toBeVisible();
    await expect(personal).toContainText("21 puntos de liga");
    await expect(personal).toContainText("Ajustes del club: -5 puntos");
    expect(commentReads).toBe(0);
    await expect(page.getByRole("article")).toHaveCount(1);
    const data = await (
      await page.request.get(
        `/api/tablas?seasonYear=${year}&memberId=${otherId}`,
      )
    ).json();
    expect(data.personal.total).toBe(21);
    expect(data.photos.map((p: { id: string }) => p.id)).toEqual([ownEntry]);
    const html = await (await page.request.get("/tablas")).text();
    for (const secret of [
      "TITULO_PRIVADO_AJENO",
      "COMENTARIO_PRIVADO_AJENO",
      "MOTIVO_PRIVADO_ADMIN",
      "JUEZ_PRIVADO",
      otherEntry,
      otherMedia,
    ]) {
      expect(JSON.stringify(data)).not.toContain(secret);
      expect(html).not.toContain(secret);
    }
    await page.getByText("Luz propia", { exact: true }).click();
    await expect(
      page.getByText("Comentario propio ronda 1", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Comentario propio ronda 2", { exact: true }),
    ).toBeVisible();
    expect(commentReads).toBe(1);
    await page
      .getByRole("button", { name: "Ampliar Luz propia", exact: true })
      .click();
    const viewer = page.getByRole("dialog");
    await expect(
      viewer.getByRole("heading", { name: "Luz propia", exact: true }),
    ).toBeVisible();
    await expect(viewer).not.toContainText("TITULO_PRIVADO_AJENO");
    await expect(viewer).not.toContainText("COMENTARIO_PRIVADO_AJENO");
    await expect(viewer).not.toContainText("MOTIVO_PRIVADO_ADMIN");
    await expect(
      viewer.getByRole("button", { name: /Foto anterior|Foto siguiente/ }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Ampliar Luz propia", exact: true }),
    ).toBeFocused();
    await expect(
      page
        .getByRole("article")
        .getByLabel("Composición del total")
        .locator("strong"),
    ).toHaveText(["1", "20", "5", "-5", "21"]);
    await page
      .getByRole("button", { name: "Ver desempate", exact: true })
      .click();
    await expect(
      page.getByRole("columnheader", {
        name: "Victorias del mes",
        exact: true,
      }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("member-league.png"),
      fullPage: true,
    });
  });

test("member filters keep personal summary and photos consistent without reloading", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tablas");
  await page.evaluate(() => {
    (window as unknown as { marker: string }).marker = "retained";
  });
  await page.getByLabel("Jornada", { exact: true }).selectOption("2");
  await expect(page).toHaveURL(/jornada=2/);
  await expect(
    page.getByRole("heading", {
      name: "Sin participación registrada",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByLabel("Jornada", { exact: true }).selectOption("1");
  await page.getByLabel("Categoría", { exact: true }).selectOption("color");
  await page.getByLabel("Categoría", { exact: true }).selectOption("bw");
  await page.getByRole("tab", { name: "General", exact: true }).click();
  await expect(page).toHaveURL(
    (url) =>
      url.searchParams.get("jornada") === "1" &&
      url.searchParams.get("category") === "bw" &&
      url.searchParams.get("division") === "all",
  );
  await expect(page.getByText("Luz propia", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { marker: string }).marker),
  ).toBe("retained");
  await page.goto(`/tablas?seasonYear=${year}&division=invalid`);
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Filtros inválidos.",
  );
  await page.getByRole("link", { name: "Quitar filtros", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "C", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});

test("member comments and images enforce ownership and revoke an existing session when membership ends", async ({
  page,
  request,
  browser,
}) => {
  expect((await request.get("/api/tablas")).status()).toBe(403);
  expect(
    (await request.get(`/api/tablas/fotos/${ownEntry}/comentarios`)).status(),
  ).toBe(403);
  await page.goto("/tablas");
  await expect(page).toHaveURL(/\/ingresar\?returnTo=%2Ftablas$/);
  const judge = await browser.newContext();
  await judge.addCookies([
    {
      name: "club_judge",
      value: "not-a-member",
      url: process.env.PLAYWRIGHT_BASE_URL!,
    },
  ]);
  expect((await judge.request.get("/api/tablas")).status()).toBe(403);
  await judge.close();
  await login(page, "admin.liga");
  await page.goto("/tablas");
  await expect(page).toHaveURL(/\/admin\/tablas$/);
  expect((await page.request.get("/api/tablas")).status()).toBe(403);
  await page.context().clearCookies();
  await login(page);
  expect(
    (
      await page.request.get(`/api/tablas/fotos/${otherEntry}/comentarios`)
    ).status(),
  ).toBe(404);
  expect(
    (await page.request.get(`/api/submissions/${otherMedia}/file`)).status(),
  ).toBe(403);
  const own = await page.request.get(
    `/api/tablas/fotos/${ownEntry}/comentarios`,
  );
  expect(own.status()).toBe(200);
  // The global security headers enforce no-store on every route.
  expect(own.headers()["cache-control"].split(/,\s*/)).toContain("no-store");
  await database()
    .update(judgingEvents)
    .set({ state: "active" })
    .where(eq(judgingEvents.eventId, eventId));
  expect(
    (
      await page.request.get(`/api/tablas/fotos/${ownEntry}/comentarios`)
    ).status(),
  ).toBe(404);
  await updateMember(admin, { id: ownerId, name: "Ana Socia", active: false });
  expect((await page.request.get("/api/tablas")).status()).toBe(403);
  expect(
    (
      await page.request.get(`/api/tablas/fotos/${ownEntry}/comentarios`)
    ).status(),
  ).toBe(403);
  await page.goto("/tablas");
  await expect(page).toHaveURL(/\/ingresar\?returnTo=%2Ftablas$/);
});

test("member rank remains global beyond pagination and a zero balance remains a participation", async ({
  page,
}) => {
  await login(page);
  await adjustPoints(admin, {
    photoId: ownEntry,
    revision: 2,
    operationId: randomUUID(),
    delta: 5,
    reason: "Igualar puntos",
  });
  await page.goto("/tablas");
  // Foto del mes wins the tie even though Beto reached the same net points.
  await expect(
    page.getByRole("heading", { name: "Vas en primer lugar", exact: true }),
  ).toBeVisible();
  await adjustPoints(admin, {
    photoId: otherEntry,
    revision: 2,
    operationId: randomUUID(),
    delta: 1,
    reason: "Adelantar al líder",
  });
  const extras = [];
  for (let i = 0; i < 26; i++) {
    const person = await createMember(
      admin,
      `Participante ${String(i).padStart(2, "0")}`,
    );
    extras.push({
      memberId: person.id,
      title: `Foto ${i}`,
      place: i < 5 ? i + 1 : undefined,
    });
  }
  const extra = await source(2, extras);
  for (const file of extra.files)
    await adjustPoints(admin, {
      photoId: file.entryId,
      revision: 1,
      operationId: randomUUID(),
      delta: 99,
      reason: "Ajuste sintético de paginación",
    });
  await page.goto("/tablas");
  const personal = page.getByRole("region", {
    name: "Mi posición",
    exact: true,
  });
  await expect(personal).toContainText("28.º");
  await expect(
    page.getByRole("rowheader", { name: "Ana SociaTú", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(
    page.getByRole("rowheader").filter({ hasText: "Ana Socia" }),
  ).toBeVisible();
  await adjustPoints(admin, {
    photoId: ownEntry,
    revision: 3,
    operationId: randomUUID(),
    delta: -26,
    reason: "Saldo cero",
  });
  await page.goto(`/tablas?seasonYear=${year}&jornada=1`);
  await expect(personal).toContainText("0 puntos de liga");
  await expect(
    page.getByRole("heading", {
      name: "Sin participación registrada",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("equal points with a lower sporting rank do not claim a points deficit", async ({
  page,
}) => {
  await adjustPoints(admin, {
    photoId: ownEntry,
    revision: 2,
    operationId: randomUUID(),
    delta: 5,
    reason: "Igualar puntos sin alterar premios",
  });
  await login(page, "beto.liga");
  await page.goto("/tablas");
  const personal = page.getByRole("region", {
    name: "Mi posición",
    exact: true,
  });
  await expect(personal).toContainText("2.º");
  await expect(
    personal.getByRole("heading", {
      name: "Tienes los mismos puntos que el primer lugar",
      exact: true,
    }),
  ).toBeVisible();
  await expect(personal).toContainText("26 puntos de liga");
  await expect(personal).toContainText("Ajustes del club: +10 puntos");
});

test("own photo comments can retry a failed read without loading another photo", async ({
  page,
}) => {
  await login(page);
  await page.goto("/tablas");
  let reads = 0;
  await page.route(`**/api/tablas/fotos/${ownEntry}/comentarios`, (route) => {
    reads++;
    return reads === 1
      ? route.fulfill({
          status: 503,
          json: { error: "Comentarios temporalmente no disponibles." },
        })
      : route.continue();
  });
  await page.getByText("Luz propia", { exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Comentarios temporalmente no disponibles.",
  );
  await page.getByRole("button", { name: "Reintentar", exact: true }).click();
  await expect(
    page.getByText("Comentario propio ronda 1", { exact: true }),
  ).toBeVisible();
  expect(reads).toBe(2);
});
