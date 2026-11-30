import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import {
  bootstrapAdmin,
  authenticate,
  type Claims,
} from "../../src/modules/authentication/service";
import {
  changeMemberDivision,
  createMember,
} from "../../src/modules/membership/service";
import {
  createEvent,
  announceEvent,
} from "../../src/modules/competitions/service";
import { divisions } from "../../src/modules/competitions/rules";
import {
  reserveSubmission,
  uploadSubmission,
  acceptSubmission,
  rejectSubmission,
} from "../../src/modules/competitions/submissions";
import { processMediaJob } from "../../src/modules/media/processing";
import { deleteFiles } from "../../src/modules/media/storage";
import { database, closeDatabase } from "../../src/shared/db";
import { events, mediaFiles } from "../../src/shared/db/schema";
import {
  adminAction,
  manageJudge,
  prepareJudging,
  readJudging,
} from "../../src/modules/judging/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "frase sintética para juzgamiento de prueba";
let admin: Claims;
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.jueces", password);
  admin = (await authenticate("admin.jueces", password, "judging-e2e"))!;
});
test.afterEach(async () => {
  for (const row of await database()
    .select({ id: mediaFiles.id })
    .from(mediaFiles))
    await deleteFiles(row.id);
});
test.afterAll(closeDatabase);
async function adminLogin(page: Page) {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill("admin.jueces");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
}
async function action(
  eventId: string,
  action: string,
  extra: Record<string, unknown> = {},
) {
  const view = await readJudging(eventId, { kind: "admin", claims: admin });
  return adminAction(admin, eventId, {
    action,
    revision: view.revision,
    ...extra,
  });
}
async function setupEvent() {
  const owner = await createMember(admin, "Autor oculto");
  const ownerA = await createMember(admin, "Otra autora oculta");
  await changeMemberDivision(admin, {
    id: ownerA.id,
    previousDivision: "C",
    division: "A",
    reason: "División sintética para validar juzgamiento",
  });
  const year = new Date().getUTCFullYear() + 2;
  const e = await createEvent(admin, {
    year,
    month: 1,
    title: "Luz y memoria",
    startsAt: `${year}-01-28T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: "Tema de prueba",
      category: "bw",
    })),
  });
  await announceEvent(admin, { id: e.id, revision: 1 });
  for (let i = 0; i < 2; i++) {
    const reserved = await reserveSubmission(admin, {
      eventId: e.id,
      memberId: owner.id,
      slot: i + 1,
      revision: 0,
      title: `Título privado ${i}`,
      technical: { camera: "Cámara secreta" },
    });
    const bytes = await sharp({
      create: {
        width: 600,
        height: 900,
        channels: 3,
        background: i ? "#c6ab84" : "#405c45",
      },
    })
      .jpeg()
      .withMetadata({
        orientation: 1,
        exif: { IFD0: { Artist: "Autor oculto" } },
      })
      .toBuffer();
    await uploadSubmission(
      admin,
      reserved.fileId,
      new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(bytes);
          controller.close();
        },
      }),
      bytes.length,
    );
    await processMediaJob({
      accept: acceptSubmission,
      reject: rejectSubmission,
    });
  }
  const r = await reserveSubmission(admin, {
    eventId: e.id,
    memberId: ownerA.id,
    slot: 1,
    revision: 0,
    title: "Otra foto privada",
    technical: {},
  });
  const bytes = await sharp({
    create: { width: 900, height: 600, channels: 3, background: "#9d523d" },
  })
    .jpeg()
    .toBuffer();
  await uploadSubmission(
    admin,
    r.fileId,
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    bytes.length,
  );
  await processMediaJob({ accept: acceptSubmission, reject: rejectSubmission });
  await database()
    .update(events)
    .set({
      startsAt: new Date(Date.now() - 1000),
      announcedAt: new Date(Date.now() - 60_000),
    })
    .where(eq(events.id, e.id));
  await prepareJudging(admin, e.id);
  const panel = [];
  for (let i = 0; i < 3; i++) {
    const j = await manageJudge(admin, {
      action: "save",
      firstName: `Juez${i + 1}`,
      lastName: "Invitado",
    });
    const { code } = await action(e.id, "assign", { judgeId: j!.id });
    panel.push({ firstName: j!.firstName, lastName: j!.lastName, code: code! });
  }
  return { eventId: e.id, panel };
}

test("administrator creates, edits and removes invited judges with clear modal feedback", async ({
  page,
}) => {
  await adminLogin(page);
  await page.goto("/admin/jueces");
  await page
    .getByRole("button", { name: "Registrar juez", exact: true })
    .click();
  let dialog = page.getByRole("dialog", {
    name: "Registrar juez",
    exact: true,
  });
  await dialog.getByLabel("Nombre", { exact: true }).fill("Ana");
  await dialog.getByLabel("Apellido", { exact: true }).fill("López");
  await dialog
    .getByRole("button", { name: "Guardar juez", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(
    page.locator("li > strong").filter({ hasText: "Ana López" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Editar juez", exact: true });
  await dialog.getByLabel("Apellido", { exact: true }).fill("Pérez");
  await dialog
    .getByRole("button", { name: "Guardar juez", exact: true })
    .click();
  await expect(
    page.locator("li > strong").filter({ hasText: "Ana Pérez" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Eliminar", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Eliminar juez", exact: true });
  await dialog
    .getByRole("button", { name: "Eliminar juez", exact: true })
    .click();
  await expect(
    page.getByText("No hay jueces registrados.", { exact: true }),
  ).toBeVisible();
});

test("three judges and a separate projection follow immutable votes, reveal, manual rounds and finalization", async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(120_000);
  if (!process.env.S3_BUCKET?.endsWith("-test"))
    throw new Error("Judging requires isolated test storage");
  const { eventId, panel } = await setupEvent();
  await adminLogin(page);
  await page.goto(`/admin/eventos/${eventId}/juzgamiento`);
  await expect(
    page.getByRole("button", { name: "Iniciar evento", exact: true }),
  ).toBeDisabled();
  const contexts = await Promise.all(
    panel.map((_, i) =>
      browser.newContext({ viewport: { width: i ? 1280 : 375, height: 900 } }),
    ),
  );
  const judgePages = await Promise.all(contexts.map((c) => c.newPage()));
  const projectorContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const projector = await projectorContext.newPage();
  try {
    for (let i = 0; i < 3; i++) {
      const p = judgePages[i];
      await p.goto("/ingresar");
      await p.getByRole("button", { name: "Soy juez", exact: true }).click();
      await p.getByLabel("Nombre", { exact: true }).fill(panel[i].firstName);
      await p.getByLabel("Apellido", { exact: true }).fill(panel[i].lastName);
      await p
        .getByLabel("Código del evento", { exact: true })
        .fill(panel[i].code);
      await p
        .getByRole("button", { name: "Ingresar como juez", exact: true })
        .click();
      await expect(p).toHaveURL(/\/juez\/[0-9a-f-]{36}$/);
    }
    await expect(
      page.getByRole("button", { name: "Iniciar evento", exact: true }),
    ).toBeEnabled();
    await page.getByText("Proyección", { exact: true }).click();
    await page
      .getByRole("button", {
        name: "Generar enlace de proyección",
        exact: true,
      })
      .click();
    const link = await page
      .getByRole("link", { name: "Abrir proyección ↗", exact: true })
      .getAttribute("href");
    await projector.goto(link!);
    await page
      .getByRole("button", { name: "Iniciar evento", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: "Selecciona la división",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "C · 2 fotos", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Iniciar división C", exact: true })
      .getByRole("button", { name: "Confirmar inicio", exact: true })
      .click();
    await expect(
      judgePages[0].getByRole("heading", { name: "División C", exact: true }),
    ).toBeVisible();
    await expect(projector.getByRole("img")).toBeVisible();
    const firstPhoto = await projector.getByRole("img").getAttribute("alt");
    const advance = page.getByRole("button", {
      name: "Avanzar · Mostrar punteos",
      exact: true,
    });
    await expect(advance).toBeDisabled();
    for (let index = 0; index < 2; index++) {
      for (let i = 0; i < 3; i++) {
        const p = judgePages[i];
        await expect(
          p.getByRole("group", { name: "Punteo", exact: true }),
        ).toBeVisible();
        await p
          .getByRole("group", { name: "Punteo", exact: true })
          .getByRole("button", { name: index ? "1" : "5", exact: true })
          .click();
        if (i === 0 && index === 0)
          await p
            .getByLabel("Comentario", { exact: false })
            .fill("Detalle bien logrado");
        await p
          .getByRole("button", { name: "Revisar voto", exact: true })
          .click();
        const dialog = p.getByRole("dialog", { name: /¿Confirmar voto de/ });
        await expect(
          dialog.getByText("El punteo y el comentario quedarán definitivos.", {
            exact: true,
          }),
        ).toBeVisible();
        if (i === 0 && index === 0) {
          await expect(
            dialog.getByText("Detalle bien logrado", { exact: true }),
          ).toBeVisible();
          await dialog
            .getByRole("button", { name: "Cerrar", exact: false })
            .click();
          await p
            .getByRole("button", { name: "Revisar voto", exact: true })
            .click();
        }
        await dialog
          .getByRole("button", { name: "Confirmar voto", exact: true })
          .click();
        await expect(p.getByText(/Voto registrado/)).toBeVisible();
        if (i < 2) await expect(advance).toBeDisabled();
      }
      await expect(advance).toBeEnabled();
      await expect(projector.getByLabel(/Punteos:/)).toHaveCount(0);
      // Enter reveals only; right arrow is a second, independently guarded command.
      await page.locator("h1").click();
      await page.keyboard.press("Enter");
      await expect(
        projector.getByLabel(index ? "Punteos: 1, 1, 1" : "Punteos: 5, 5, 5", {
          exact: true,
        }),
      ).toBeVisible();
      if (index === 0) {
        await expect(projector.getByRole("img")).toHaveAttribute(
          "alt",
          firstPhoto!,
        );
        await projector.screenshot({
          path: testInfo.outputPath("judging-projection.png"),
        });
        await judgePages[0].screenshot({
          path: testInfo.outputPath("judging-phone.png"),
        });
        await page.screenshot({
          path: testInfo.outputPath("judging-admin.png"),
          fullPage: true,
        });
        await judgePages[0].reload();
        await expect(judgePages[0].getByText(/Voto registrado/)).toBeVisible();
      }
      await page.keyboard.press("ArrowRight");
      if (index === 0) {
        await expect(projector.getByRole("img")).not.toHaveAttribute(
          "alt",
          firstPhoto!,
        );
        await expect(projector.getByLabel(/Punteos:/)).toHaveCount(0);
      }
    }
    await expect(
      page.getByRole("heading", { name: "Ronda terminada", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Confirmar resultado y continuar",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("heading", { name: "Puestos confirmados", exact: true }),
    ).toBeVisible();
    for (const [d, count] of [
      ["A", 1],
      ["Master", 0],
      ["B", 0],
    ] as const) {
      await page
        .getByRole("button", { name: `${d} · ${count} fotos`, exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: `Iniciar división ${d}`,
        exact: true,
      });
      if (count === 1)
        await expect(
          dialog.getByText(/primer puesto automáticamente/),
        ).toBeVisible();
      await dialog
        .getByRole("button", { name: "Confirmar inicio", exact: true })
        .click();
      await expect(dialog).not.toBeVisible();
    }
    await page.getByText("Comentarios privados", { exact: true }).click();
    await expect(
      page.getByText("Detalle bien logrado", { exact: true }),
    ).toBeVisible();
    // Projection and judge HTML never include private titles, authors or others' comments.
    expect(await projector.locator("body").innerText()).not.toMatch(
      /Autor oculto|Título privado|Detalle bien logrado|Invitado/,
    );
    await page
      .getByRole("button", { name: "Finalizar juzgamiento", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Finalizar juzgamiento", exact: true })
      .getByRole("button", { name: "Confirmar finalización", exact: true })
      .click();
    await expect(
      page.getByText(/Modo evento · Juzgamiento finalizado/),
    ).toBeVisible();
    await expect(
      projector
        .getByRole("alert")
        .filter({ hasText: "El juzgamiento terminó." }),
    ).toHaveText("El juzgamiento terminó.");
    await expect(
      judgePages[0]
        .getByRole("alert")
        .filter({ hasText: "El juzgamiento terminó." }),
    ).toHaveText("El juzgamiento terminó.");
    for (const p of [page, ...judgePages, projector])
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
  } finally {
    await Promise.all(contexts.map((c) => c.close()));
    await projectorContext.close();
  }
});

test("event panel issues single-display codes, revokes sessions and isolates judge access from administrator login", async ({
  page,
  browser,
}) => {
  const year = new Date().getUTCFullYear() + 2;
  const event = await createEvent(admin, {
    year,
    month: 2,
    title: "Panel de invitados",
    startsAt: `${year}-02-25T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: "Tema",
      category: "color",
    })),
  });
  await announceEvent(admin, { id: event.id, revision: 1 });
  const judge = await manageJudge(admin, {
    action: "save",
    firstName: "Elena",
    lastName: "Díaz",
  });
  await adminLogin(page);
  await page.goto(`/admin/eventos/${event.id}/juzgamiento`);
  await page
    .getByRole("button", { name: "Preparar juzgamiento", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Juez", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Juez", exact: true })
    .selectOption(judge!.id);
  await page
    .getByRole("button", { name: "Asignar y generar código", exact: true })
    .click();
  const secret = page.getByLabel(/^Código individual/);
  await expect(secret).toBeVisible();
  const code = await secret.inputValue();
  expect(code).toMatch(/^[a-zA-Z0-9_-]{43}$/);
  const context = await browser.newContext();
  const invited = await context.newPage();
  try {
    await invited.goto("/ingresar");
    await invited
      .getByRole("button", { name: "Soy juez", exact: true })
      .click();
    await invited.getByLabel("Nombre", { exact: true }).fill("Elena");
    await invited.getByLabel("Apellido", { exact: true }).fill("Díaz");
    await invited.getByLabel("Código del evento", { exact: true }).fill(code);
    await invited
      .getByRole("button", { name: "Ingresar como juez", exact: true })
      .click();
    await expect(invited).toHaveURL(/\/juez\/[0-9a-f-]{36}$/);
    const denied = await context.request.get(`/api/judging/${event.id}`, {
      headers: { "x-judging-view": "admin" },
    });
    expect(denied.status()).toBe(403);
    await page
      .getByRole("button", { name: "Nuevo código", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Regenerar código", exact: true })
      .getByRole("button", { name: "Regenerar código", exact: true })
      .click();
    await expect(secret).not.toHaveValue(code);
    const updated = await secret.inputValue();
    await expect(
      invited
        .getByRole("alert")
        .filter({ hasText: "El acceso de juez venció." }),
    ).toBeVisible();
    // Use the judge form in a browser that is also signed in as administrator.
    await page.goto("/ingresar");
    await page.getByRole("button", { name: "Soy juez", exact: true }).click();
    await page.getByLabel("Nombre", { exact: true }).fill("Elena");
    await page.getByLabel("Apellido", { exact: true }).fill("Díaz");
    await page.getByLabel("Código del evento", { exact: true }).fill(updated);
    await page
      .getByRole("button", { name: "Ingresar como juez", exact: true })
      .click();
    await expect(page).toHaveURL(/\/juez\/[0-9a-f-]{36}$/);
    const assignmentId = new URL(page.url()).pathname.split("/").at(-1)!;
    const judgeView = await page.request.get(`/api/judging/${event.id}`, {
      headers: { "x-judge-assignment": assignmentId },
    });
    expect((await judgeView.json()).admin).toBeNull();
    const adminView = await page.request.get(`/api/judging/${event.id}`, {
      headers: { "x-judging-view": "admin" },
    });
    expect((await adminView.json()).admin.panel).toHaveLength(1);
  } finally {
    await context.close();
  }
});
