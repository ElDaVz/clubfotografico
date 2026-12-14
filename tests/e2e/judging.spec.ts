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
import { events, mediaFiles, judgeVotes } from "../../src/shared/db/schema";
import {
  adminAction,
  manageJudge,
  prepareJudging,
  readJudging,
  type JudgingView,
} from "../../src/modules/judging/service";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { readTable } from "../../src/modules/standings/service";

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
async function setupEvent(monthly = false, candidateCount = 4) {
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
  for (let i = 0; i < (monthly ? 1 : 2); i++) {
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
  if (!monthly || candidateCount > 1) {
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
    await processMediaJob({
      accept: acceptSubmission,
      reject: rejectSubmission,
    });
  }
  if (monthly) {
    for (const [division, background] of (
      [
        ["Master", "#455a76"],
        ["B", "#897345"],
      ] as const
    ).slice(0, Math.max(0, candidateCount - 2))) {
      const candidate = await createMember(admin, `Autor oculto ${division}`);
      await changeMemberDivision(admin, {
        id: candidate.id,
        previousDivision: "C",
        division,
        reason: "División sintética de candidata",
      });
      const file = await reserveSubmission(admin, {
        eventId: e.id,
        memberId: candidate.id,
        slot: 1,
        revision: 0,
        title: `Título privado ${division}`,
        technical: {},
      });
      const image = await sharp({
        create: { width: 800, height: 600, channels: 3, background },
      })
        .jpeg()
        .toBuffer();
      await uploadSubmission(
        admin,
        file.fileId,
        new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(image);
            controller.close();
          },
        }),
        image.length,
      );
      await processMediaJob({
        accept: acceptSubmission,
        reject: rejectSubmission,
      });
    }
  }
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

async function readyJudge(page: Page, baseURL: string) {
  const { eventId, panel } = await setupEvent();
  const assignmentIds: string[] = [];
  for (const judge of panel) {
    const response = await page.request.post("/api/judging/login", {
      data: judge,
      headers: { Origin: new URL(baseURL).origin },
    });
    expect(response.status()).toBe(200);
    assignmentIds.push((await response.json()).assignmentId);
  }
  await action(eventId, "start");
  await action(eventId, "division", { division: "C" });
  const response = await page.request.get(`/api/judging/${eventId}`, {
    headers: { "x-judge-assignment": assignmentIds[0] },
  });
  expect(response.status()).toBe(200);
  return {
    eventId,
    assignmentId: assignmentIds[0],
    assignmentIds,
    view: (await response.json()) as JudgingView,
  };
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

test("judging recovery bounds a stuck poll and preserves the ballot until fresh state arrives", async ({
  page,
  baseURL,
}) => {
  const { eventId, assignmentId, view } = await readyJudge(page, baseURL!);
  await page.goto(`/juez/${assignmentId}`);
  const score = page.getByRole("button", { name: "4", exact: true });
  await expect(score).toBeEnabled();
  await score.click();
  await page
    .getByLabel("Comentario", { exact: false })
    .fill("Borrador conservado");
  const captured = gate(),
    late = gate(),
    fresh = gate();
  let reads = 0;
  await page.route(`**/api/judging/${eventId}`, async (route) => {
    reads++;
    if (reads === 1) {
      captured.release();
      await late.promise;
      await route.fulfill({ json: { ...view, confirmed: 2 } });
    } else {
      await fresh.promise;
      await route.continue();
    }
  });
  try {
    await captured.promise;
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "No fue posible actualizar el estado. Reconectando…",
      { timeout: 13_000 },
    );
    await expect(score).toBeDisabled();
    await expect(page.getByLabel("Comentario", { exact: false })).toHaveValue(
      "Borrador conservado",
    );
    fresh.release();
    await expect(score).toBeEnabled();
    await expect(score).toHaveAttribute("aria-pressed", "true");
    late.release();
    // A subsequent successful poll proves the aborted response cannot restore its old state.
    await expect.poll(() => reads).toBeGreaterThanOrEqual(3);
    await expect(
      page.getByText(/Ronda 1 · Foto 1 de 2 · 0\/3 votos/),
    ).toBeVisible();
    await expect(page.getByLabel("Comentario", { exact: false })).toHaveValue(
      "Borrador conservado",
    );
  } finally {
    late.release();
    fresh.release();
  }
});

for (const committed of [false, true]) {
  test(`judging recovery reconciles a timed out vote ${committed ? "saved with a lost response" : "that never reached the server"}`, async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const { eventId, assignmentId } = await readyJudge(page, baseURL!);
    await page.goto(`/juez/${assignmentId}`);
    const score = page.getByRole("button", { name: "4", exact: true });
    await expect(score).toBeEnabled();
    await score.click();
    await page
      .getByLabel("Comentario", { exact: false })
      .fill("Comentario definitivo");
    await page
      .getByRole("button", { name: "Revisar voto", exact: true })
      .click();
    const sent = gate(),
      lost = gate(),
      reads = gate();
    let posts = 0;
    await page.route(`**/api/judging/${eventId}`, async (route) => {
      await reads.promise;
      await route.continue();
    });
    await page.route(`**/api/judging/${eventId}/vote`, async (route) => {
      posts++;
      if (posts > 1) return route.continue();
      const response = committed ? await route.fetch() : undefined;
      if (response) expect(response.status()).toBe(200);
      sent.release();
      await lost.promise;
      if (response) await route.fulfill({ response });
      else await route.abort("failed");
    });
    try {
      await page
        .getByRole("button", { name: "Confirmar voto", exact: true })
        .click();
      await sent.promise;
      await expect(
        page.getByText(
          "No se recibió confirmación. Revisa el estado antes de repetir la acción.",
          { exact: true },
        ),
      ).toBeVisible({ timeout: 18_000 });
      await expect(score).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Guardando…", exact: true }),
      ).toBeDisabled();
      expect(posts).toBe(1);
      reads.release();
      if (!committed) {
        const confirm = page.getByRole("button", {
          name: "Confirmar voto",
          exact: true,
        });
        await expect(confirm).toBeEnabled();
        await expect(score).toHaveAttribute("aria-pressed", "true");
        await expect(
          page.getByLabel("Comentario", { exact: false }),
        ).toHaveValue("Comentario definitivo");
        expect(posts).toBe(1);
        await confirm.click();
      }
      await expect(
        page.getByRole("region", { name: "Voto confirmado" }),
      ).toBeVisible();
      expect(posts).toBe(committed ? 1 : 2);
      const votes = await database().select().from(judgeVotes);
      expect(votes).toHaveLength(1);
      expect(votes[0]).toMatchObject({
        assignmentId,
        score: 4,
        comment: "Comentario definitivo",
      });
    } finally {
      reads.release();
      lost.release();
    }
  });
}

test("judging recovery reconciles a committed advance without repeating it", async ({
  page,
  baseURL,
}) => {
  const { eventId, assignmentIds, view } = await readyJudge(page, baseURL!);
  for (const assignmentId of assignmentIds) {
    const response = await page.request.post(`/api/judging/${eventId}/vote`, {
      headers: {
        "x-judge-assignment": assignmentId,
        Origin: new URL(baseURL!).origin,
      },
      data: {
        roundId: view.round!.id,
        entryId: view.photo!.id,
        score: 4,
        comment: "",
      },
    });
    expect(response.status()).toBe(200);
  }
  await adminLogin(page);
  await page.goto(`/admin/eventos/${eventId}/juzgamiento`);
  const advance = page.getByRole("button", {
    name: "Avanzar · Mostrar punteos",
    exact: true,
  });
  await expect(advance).toBeEnabled();
  const sent = gate(),
    lost = gate(),
    reads = gate();
  let posts = 0;
  await page.route(`**/api/judging/${eventId}`, async (route) => {
    await reads.promise;
    await route.continue();
  });
  await page.route(`**/api/admin/judging/${eventId}`, async (route) => {
    posts++;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    sent.release();
    await lost.promise;
    await route.fulfill({ response });
  });
  try {
    await advance.click();
    await sent.promise;
    await expect(
      page.getByText(
        "No se recibió confirmación. Revisa el estado antes de repetir la acción.",
        {
          exact: true,
        },
      ),
    ).toBeVisible({ timeout: 18_000 });
    await expect(
      page.getByRole("button", { name: "Actualizando…", exact: true }),
    ).toBeDisabled();
    expect(posts).toBe(1);
    reads.release();
    await expect(
      page.getByRole("button", { name: "Siguiente foto", exact: true }),
    ).toBeEnabled();
    const current = await readJudging(eventId, {
      kind: "admin",
      claims: admin,
    });
    expect(current.photo!.id).toBe(view.photo!.id);
    expect(current.round!.state).toBe("revealed");
    expect(posts).toBe(1);
  } finally {
    reads.release();
    lost.release();
  }
});

test("judge image readiness blocks voting while the current image is downloading", async ({
  page,
  baseURL,
}) => {
  const { eventId, assignmentId, view } = await readyJudge(page, baseURL!);
  let image = gate();
  const requested = gate();
  let votes = 0;
  let reads = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === `/api/judging/${eventId}/vote`
    )
      votes++;
  });
  page.on("response", (response) => {
    if (new URL(response.url()).pathname === `/api/judging/${eventId}`) reads++;
  });
  await page.route(
    `**/api/judging/${eventId}/photo/${view.photo!.id}`,
    async (route) => {
      requested.release();
      await image.promise;
      await route.continue();
    },
  );
  try {
    await page.goto(`/juez/${assignmentId}`);
    await requested.promise;
    const scores = page.getByRole("group", { name: "Punteo", exact: true });
    await expect(scores.getByRole("button")).toHaveCount(5);
    for (const button of await scores.getByRole("button").all())
      await expect(button).toBeDisabled();
    await expect(
      page.getByLabel("Comentario", { exact: false }),
    ).toBeDisabled();
    expect(votes).toBe(0);
    image.release();
    await expect(
      scores.getByRole("button", { name: "4", exact: true }),
    ).toBeEnabled();
    await scores.getByRole("button", { name: "4", exact: true }).click();
    const comment = page.getByLabel("Comentario", { exact: false });
    await comment.fill("Comentario conservado durante la actualización");
    const previousReads = reads;
    await expect.poll(() => reads).toBeGreaterThan(previousReads);
    await expect(
      scores.getByRole("button", { name: "4", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(comment).toHaveValue(
      "Comentario conservado durante la actualización",
    );
    await page
      .getByRole("button", { name: "Revisar voto", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirmar voto", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Voto confirmado", exact: true }),
    ).toBeVisible();
    expect(votes).toBe(1);
    // A recorded vote remains acknowledged even if a reload's image is pending.
    image = gate();
    await page.reload();
    await expect(
      page.getByRole("region", { name: "Voto confirmado", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Punteo", exact: true }),
    ).toHaveCount(0);
    expect(votes).toBe(1);
    image.release();
    await expect(
      page.getByRole("img", { name: "Fotografía anónima", exact: true }),
    ).toBeVisible();
  } finally {
    image.release();
  }
});

for (const failure of ["unavailable", "missing", "invalid"] as const) {
  test(`judge image readiness blocks a ${failure} image and recovers`, async ({
    page,
    baseURL,
  }) => {
    const { eventId, assignmentId, view } = await readyJudge(page, baseURL!);
    const retry = gate();
    let attempts = 0;
    let votes = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname === `/api/judging/${eventId}/vote`
      )
        votes++;
    });
    await page.route(
      `**/api/judging/${eventId}/photo/${view.photo!.id}`,
      async (route) => {
        attempts++;
        if (attempts === 1) {
          await route.fulfill({
            status:
              failure === "unavailable"
                ? 503
                : failure === "missing"
                  ? 404
                  : 200,
            contentType:
              failure === "invalid" ? "image/jpeg" : "application/json",
            body:
              failure === "invalid"
                ? "invalid JPEG bytes"
                : JSON.stringify({ error: "Fallo de imagen de prueba" }),
          });
        } else {
          await retry.promise;
          await route.continue();
        }
      },
    );
    try {
      await page.goto(`/juez/${assignmentId}`);
      const message =
        failure === "invalid"
          ? "No fue posible mostrar esta fotografía. Recarga para intentar de nuevo."
          : failure === "missing"
            ? "El archivo de la fotografía no está disponible. Avisa al administrador."
            : "No fue posible cargar la fotografía. Comprueba el almacenamiento.";
      await expect(page.getByText(message, { exact: true })).toBeVisible();
      const scores = page.getByRole("group", { name: "Punteo", exact: true });
      await expect(scores.getByRole("button")).toHaveCount(5);
      for (const button of await scores.getByRole("button").all())
        await expect(button).toBeDisabled();
      await expect(
        page.getByLabel("Comentario", { exact: false }),
      ).toBeDisabled();
      await expect(
        page.getByRole("button", { name: "Revisar voto", exact: true }),
      ).toHaveCount(0);
      expect(votes).toBe(0);
      retry.release();
      if (failure !== "unavailable") await page.reload();
      await expect(
        scores.getByRole("button", { name: "4", exact: true }),
      ).toBeEnabled();
      await expect(
        page.getByRole("img", { name: "Fotografía anónima", exact: true }),
      ).toBeVisible();
      expect(attempts).toBe(2);
      expect(votes).toBe(0);
    } finally {
      retry.release();
    }
  });
}

test("judge image readiness resets for another photo and a new round, ignoring the old download", async ({
  page,
  baseURL,
}) => {
  const { eventId, assignmentId, view } = await readyJudge(page, baseURL!);
  let current = view;
  const snapshot = (
    await readJudging(eventId, { kind: "admin", claims: admin })
  ).admin!.snapshot;
  const next = snapshot.find(
    (p) => p.division === "C" && p.id !== view.photo!.id,
  )!;
  const downloads = [gate(), gate(), gate()];
  const requested = [gate(), gate(), gate()];
  const completed = [gate(), gate(), gate()];
  let attempts = 0;
  const bytes = await sharp({
    create: { width: 600, height: 400, channels: 3, background: "#405c45" },
  })
    .jpeg()
    .toBuffer();
  await page.route(`**/api/judging/${eventId}`, (route) =>
    route.fulfill({ json: current }),
  );
  await page.route(`**/api/judging/${eventId}/photo/*`, async (route) => {
    const index = attempts++;
    requested[index].release();
    await downloads[index].promise;
    await route.fulfill({ contentType: "image/jpeg", body: bytes });
    completed[index].release();
  });
  try {
    await page.goto(`/juez/${assignmentId}`);
    await requested[0].promise;
    current = {
      ...current,
      revision: current.revision + 1,
      photo: { id: next.id },
      round: { ...current.round!, index: 2 },
    };
    await requested[1].promise;
    const four = page
      .getByRole("group", { name: "Punteo", exact: true })
      .getByRole("button", { name: "4", exact: true });
    await expect(four).toBeDisabled();
    downloads[0].release();
    await completed[0].promise;
    await expect(four).toBeDisabled();
    downloads[1].release();
    await expect(four).toBeEnabled();
    await four.click();
    await page
      .getByLabel("Comentario", { exact: false })
      .fill("Borrador de la ronda anterior");
    current = {
      ...current,
      revision: current.revision + 1,
      round: {
        ...current.round!,
        id: "00000000-0000-4000-8000-000000000999",
        number: 2,
        index: 1,
      },
    };
    await requested[2].promise;
    await expect(four).toBeDisabled();
    await expect(four).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByLabel("Comentario", { exact: false })).toHaveValue(
      "",
    );
    downloads[2].release();
    await expect(four).toBeEnabled();
    expect(attempts).toBe(3);
  } finally {
    for (const download of downloads) download.release();
  }
});

for (const candidateCount of [1, 2, 3, 4]) {
  test(`Foto del mes opens ${candidateCount} candidates, supports carousel/inspection and confirms the judges' choice without a ballot`, async ({
    page,
    browser,
    request,
    baseURL,
  }, testInfo) => {
    test.setTimeout(120_000);
    const { eventId, panel } = await setupEvent(true, candidateCount);
    const chosen = candidateCount === 1 ? 1 : 2;
    const judgeContext = await browser.newContext({
      viewport: { width: 375, height: 900 },
    });
    const judgePage = await judgeContext.newPage();
    let projector: Page | undefined;
    try {
      // Keep Next.js cookie handling inside the running application, not the
      // standalone Playwright process. The first judge signs in through the UI.
      for (const judge of panel.slice(1)) {
        const response = await request.post("/api/judging/login", {
          data: judge,
          headers: { Origin: new URL(baseURL!).origin },
        });
        expect(response.status()).toBe(200);
      }
      await judgePage.goto("/ingresar");
      await judgePage
        .getByRole("button", { name: "Soy juez", exact: true })
        .click();
      await judgePage
        .getByLabel("Nombre", { exact: true })
        .fill(panel[0].firstName);
      await judgePage
        .getByLabel("Apellido", { exact: true })
        .fill(panel[0].lastName);
      await judgePage
        .getByLabel("Código del evento", { exact: true })
        .fill(panel[0].code);
      await judgePage
        .getByRole("button", { name: "Ingresar como juez", exact: true })
        .click();
      await expect(judgePage).toHaveURL(/\/juez\/[0-9a-f-]{36}$/);
      await adminLogin(page);
      await page.goto(`/admin/eventos/${eventId}/juzgamiento`);
      await page
        .getByRole("button", { name: "Iniciar evento", exact: true })
        .click();
      const monthly = page.getByRole("button", {
        name: "Foto del mes",
        exact: true,
      });
      await expect(monthly).toBeDisabled();
      for (const division of ["Master", "A", "B", "C"]) {
        await expect(monthly).toBeDisabled();
        const snapshot = (
          await readJudging(eventId, { kind: "admin", claims: admin })
        ).admin!.snapshot;
        const count = snapshot.filter((p) => p.division === division).length;
        await page
          .getByRole("button", {
            name: `${division} · ${count} fotos`,
            exact: true,
          })
          .click();
        await page
          .getByRole("dialog", {
            name: `Iniciar división ${division}`,
            exact: true,
          })
          .getByRole("button", { name: "Confirmar inicio", exact: true })
          .click();
        await expect(
          page.getByRole("dialog", {
            name: `Iniciar división ${division}`,
            exact: true,
          }),
        ).not.toBeVisible();
      }
      await expect(monthly).toBeEnabled();
      // Hold a poll with the pre-projection revision while the mutation commits.
      let releasePoll!: () => void;
      let capturedPoll!: () => void;
      const pollGate = new Promise<void>((resolve) => {
        releasePoll = resolve;
      });
      const pollCaptured = new Promise<void>((resolve) => {
        capturedPoll = resolve;
      });
      let heldPoll = false;
      await page.route(`**/api/judging/${eventId}`, async (route) => {
        if (
          !heldPoll &&
          route.request().headers()["x-judging-view"] === "admin"
        ) {
          heldPoll = true;
          const response = await route.fetch();
          capturedPoll();
          await pollGate;
          await route.fulfill({ response });
        } else await route.continue();
      });
      await pollCaptured;
      const projectionSaved = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/admin/judging/${eventId}`) &&
          response.request().method() === "POST" &&
          response.request().postDataJSON().action === "projection",
      );
      const popup = page.waitForEvent("popup");
      await page
        .getByRole("button", { name: "Abrir proyección", exact: true })
        .click();
      projector = await popup;
      expect((await projectionSaved).status()).toBe(200);
      await expect(monthly).toBeDisabled();
      releasePoll();
      const monthlySaved = page.waitForResponse(
        (response) =>
          response.url().endsWith(`/api/admin/judging/${eventId}`) &&
          response.request().method() === "POST" &&
          response.request().postDataJSON().action === "monthly-start",
      );
      await monthly.click();
      expect((await monthlySaved).status()).toBe(200);
      const showcase = page.getByRole("region", {
        name: "Elección de Foto del mes",
      });
      const projection = projector.getByRole("region", {
        name: "Elección de Foto del mes",
      });
      await expect(showcase).toBeVisible();
      await expect(projection.getByRole("img")).toHaveCount(candidateCount + 1);
      await expect(projector.getByRole("button")).toHaveCount(0);
      await expect(
        judgePage.getByRole("group", { name: "Punteo", exact: true }),
      ).toHaveCount(0);
      await expect(
        judgePage.getByRole("region", { name: "Elección de Foto del mes" }),
      ).toBeVisible();
      if (candidateCount > 1) {
        const next = showcase.getByRole("button", {
          name: "Siguiente candidata",
          exact: true,
        });
        const previous = showcase.getByRole("button", {
          name: "Anterior candidata",
          exact: true,
        });
        await previous.click();
        await expect(
          showcase.getByText(`${candidateCount} / ${candidateCount}`, {
            exact: true,
          }),
        ).toBeVisible();
        await next.click();
        await expect(
          showcase.getByText(`1 / ${candidateCount}`, { exact: true }),
        ).toBeVisible();
        await next.click();
        await expect(
          showcase.getByText(`2 / ${candidateCount}`, { exact: true }),
        ).toBeVisible();
      } else {
        await expect(
          showcase.getByRole("button", {
            name: /Anterior candidata|Siguiente candidata/,
          }),
        ).toHaveCount(0);
      }
      await page.reload();
      await expect(
        showcase.getByRole("button", {
          name: "Inspeccionar fotografía",
          exact: true,
        }),
      ).toBeVisible();
      await showcase
        .getByRole("button", { name: "Inspeccionar fotografía", exact: true })
        .click();
      await expect(projection.getByRole("img")).toHaveCount(1);
      await expect(
        projection.getByText(`Candidata ${chosen}`, { exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("monthly-inspect-desktop.png"),
        fullPage: true,
      });
      await showcase
        .getByRole("button", { name: "Ver candidatas", exact: true })
        .click();
      await expect(projection.getByRole("img")).toHaveCount(candidateCount + 1);
      await projector.screenshot({
        path: testInfo.outputPath("monthly-projection.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 375, height: 900 });
      await page.screenshot({
        path: testInfo.outputPath("monthly-candidates-phone.png"),
        fullPage: true,
      });
      for (const p of [page, judgePage])
        expect(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      expect(await projector.locator("main").innerText()).not.toMatch(
        /Título privado|Autor oculto|puntos|votos|Ronda/,
      );
      await showcase
        .getByRole("button", { name: "Elegir como Foto del mes", exact: true })
        .click();
      let dialog = page.getByRole("dialog", {
        name: `¿Elegir candidata ${chosen}?`,
        exact: true,
      });
      await dialog.getByRole("button", { name: /Cerrar/ }).click();
      expect(
        (await readJudging(eventId, { kind: "admin", claims: admin })).monthly!
          .winnerId,
      ).toBeNull();
      await showcase
        .getByRole("button", { name: "Elegir como Foto del mes", exact: true })
        .click();
      dialog = page.getByRole("dialog", {
        name: `¿Elegir candidata ${chosen}?`,
        exact: true,
      });
      await page.route(
        `**/api/admin/judging/${eventId}`,
        (route) =>
          route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ error: "Error de elección de prueba" }),
          }),
        { times: 1 },
      );
      await dialog
        .getByRole("button", { name: "Confirmar Foto del mes", exact: true })
        .click();
      await expect(dialog.getByRole("alert")).toHaveText(
        "Error de elección de prueba",
      );
      await dialog
        .getByRole("button", { name: "Confirmar Foto del mes", exact: true })
        .click();
      await expect(dialog).not.toBeVisible();
      await expect(
        projection.getByText(`Foto del mes · Candidata ${chosen}`, {
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        showcase.getByRole("button", {
          name: "Elegir como Foto del mes",
          exact: true,
        }),
      ).toHaveCount(0);
      await projector.screenshot({
        path: testInfo.outputPath("monthly-winner.png"),
        fullPage: true,
      });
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
      const table = await readTable(admin, {
        year: new Date().getUTCFullYear() + 2,
      });
      expect(table.rankings[0]).toMatchObject({
        total: 26,
        monthlyBonus: 5,
        monthlyWins: 1,
      });
      await expect(
        judgePage
          .getByRole("alert")
          .filter({ hasText: "El juzgamiento terminó." }),
      ).toBeVisible();
    } finally {
      await judgeContext.close();
      await projector?.close();
    }
  });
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
  await page
    .getByRole("button", { name: "Eliminar juez Ana Pérez", exact: true })
    .click();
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
  const judgeContext = await browser.newContext();
  await judgeContext.addCookies([
    {
      name: "club_judge",
      value: "legacy-session",
      url: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
      httpOnly: true,
      sameSite: "Strict",
    },
  ]);
  const judgePages = await Promise.all(panel.map(() => judgeContext.newPage()));
  const duplicateKeyErrors: string[] = [];
  for (const judgePage of judgePages)
    judgePage.on("console", (message) => {
      if (message.type() === "error" && /same key/i.test(message.text()))
        duplicateKeyErrors.push(message.text());
    });
  let projector: Page | undefined;
  try {
    for (let i = 0; i < 3; i++) {
      const p = judgePages[i];
      await p.setViewportSize({ width: i ? 1280 : 375, height: 900 });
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
      if (i === 0) {
        const state = await readJudging(eventId, {
          kind: "admin",
          claims: admin,
        });
        const another = state.admin!.panel.find(
          (j) => j.name !== `${panel[0].firstName} ${panel[0].lastName}`,
        )!;
        const selection = { headers: { "x-judge-assignment": another.id } };
        expect(
          (
            await judgeContext.request.get(`/api/judging/${eventId}`, selection)
          ).status(),
        ).toBe(401);
        const own = (await judgeContext.cookies()).find((c) =>
          c.name.startsWith("club_judge_"),
        )!;
        expect(own.httpOnly).toBe(true);
        await judgeContext.addCookies([
          { ...own, name: `club_judge_${another.id}` },
        ]);
        expect(
          (
            await judgeContext.request.get(`/api/judging/${eventId}`, selection)
          ).status(),
        ).toBe(401);
      }
    }
    expect(
      (await judgeContext.cookies()).some((c) => c.name === "club_judge"),
    ).toBe(false);
    expect(new Set(judgePages.map((p) => p.url())).size).toBe(3);
    await expect(
      page.getByRole("button", { name: "Iniciar evento", exact: true }),
    ).toBeEnabled();
    const popup = page.waitForEvent("popup");
    await page
      .getByRole("button", { name: "Abrir proyección", exact: true })
      .click();
    projector = await popup;
    await expect(projector).toHaveURL(/\/proyeccion\/[0-9a-f-]{36}#/);
    const initialProjection = projector.url();
    const windowCount = page.context().pages().length;
    await page
      .getByRole("button", { name: "Abrir proyección", exact: true })
      .click();
    expect(page.context().pages()).toHaveLength(windowCount);
    await expect(projector).toHaveURL(initialProjection);
    await expect(
      page.getByRole("button", {
        name: "Generar enlace de proyección",
        exact: true,
      }),
    ).toHaveCount(0);
    await expect(
      page.getByLabel("Enlace de proyección", { exact: true }),
    ).toHaveCount(0);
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
    await expect(
      projector.getByRole("img", { name: "Fotografía anónima", exact: true }),
    ).toBeVisible();
    const firstPhoto = await projector
      .getByRole("img", { name: "Fotografía anónima", exact: true })
      .getAttribute("src");
    await expect(
      judgePages[0].getByRole("button", { name: "Ampliar", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Ampliar", exact: true }),
    ).toBeVisible();
    await expect(projector.locator("main").getByRole("button")).toHaveCount(0);
    await expect(projector.locator("main").getByRole("link")).toHaveCount(0);
    await expect(
      projector.getByRole("progressbar", { name: "Progreso de ronda" }),
    ).toHaveAttribute("value", "0");
    const firstJudgeImages = await Promise.all(
      judgePages.map((p) =>
        p
          .getByRole("img", { name: "Fotografía anónima", exact: true })
          .getAttribute("src"),
      ),
    );
    expect(
      await judgePages[0]
        .locator('meta[name="viewport"]')
        .getAttribute("content"),
    ).not.toMatch(/user-scalable=no|maximum-scale=1(?:,|$)/);
    const advance = page.getByRole("button", {
      name: "Avanzar · Mostrar punteos",
      exact: true,
    });
    await expect(advance).toBeDisabled();
    for (let index = 0; index < 2; index++) {
      await expect(
        projector.getByLabel("Total de la fotografía", { exact: true }),
      ).toHaveCount(0);
      for (let i = 0; i < 3; i++) {
        const p = judgePages[i];
        await expect(
          p.getByRole("img", { name: "Fotografía anónima", exact: true }),
        ).toHaveCount(1);
        expect(await p.locator("main").innerText()).not.toMatch(
          /Título privado|C-[0-9A-F]{8}/,
        );
        await expect(
          p.getByText(`Juez: ${panel[i].firstName} ${panel[i].lastName}`, {
            exact: true,
          }),
        ).toBeVisible();
        await expect(
          p.getByRole("group", { name: "Punteo", exact: true }),
        ).toBeVisible();
        await p
          .getByRole("group", { name: "Punteo", exact: true })
          .getByRole("button", {
            name: String(index ? [1, 2, 3][i] : [5, 3, 4][i]),
            exact: true,
          })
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
          dialog.getByText(`Juez: ${panel[i].firstName} ${panel[i].lastName}`, {
            exact: true,
          }),
        ).toBeVisible();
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
        if (i === 0 && index === 0) {
          await p.route(
            `**/api/judging/${eventId}/vote`,
            (route) =>
              route.fulfill({
                status: 503,
                contentType: "application/json",
                body: JSON.stringify({ error: "Error de guardado de prueba" }),
              }),
            { times: 1 },
          );
          await dialog
            .getByRole("button", { name: "Confirmar voto", exact: true })
            .click();
          await expect(dialog.getByRole("alert")).toHaveText(
            "Error de guardado de prueba",
          );
          await expect(
            p.getByRole("region", { name: "Voto confirmado", exact: true }),
          ).toHaveCount(0);
          await p.waitForResponse(
            (response) =>
              response.request().method() === "GET" &&
              new URL(response.url()).pathname === `/api/judging/${eventId}`,
          );
          await expect(
            p.getByLabel("Comentario", { exact: false }),
          ).toHaveValue("Detalle bien logrado");
        }
        await dialog
          .getByRole("button", { name: "Confirmar voto", exact: true })
          .click();
        await expect(p.getByText(/Voto registrado/)).toBeVisible();
        if (i < 2) await expect(advance).toBeDisabled();
        if (i === 0 && index === 0) {
          for (const other of judgePages.slice(1)) {
            await expect(other.getByText(/Voto registrado/)).toHaveCount(0);
            await expect(
              other.getByRole("group", { name: "Punteo", exact: true }),
            ).toBeVisible();
          }
          const progress = await page.request.get(`/api/judging/${eventId}`, {
            headers: { "x-judging-view": "admin" },
          });
          expect((await progress.json()).confirmed).toBe(1);
        }
      }
      await expect(advance).toBeEnabled();
      await expect(projector.getByLabel(/Punteos:/)).toHaveCount(0);
      // Enter reveals only; right arrow is a second, independently guarded command.
      await page.locator("h1").click();
      await page.keyboard.press("Enter");
      await expect(
        projector.getByLabel("Total de la fotografía", { exact: true }),
      ).toHaveText(index ? "6 / 15" : "12 / 15");
      await expect(projector.getByLabel(/Punteos:/)).toHaveCount(0);
      if (index === 1) {
        const snapshotUrl = `**/api/judging/${eventId}`;
        await projector.route(snapshotUrl, (route) =>
          route.fulfill({
            status: 503,
            json: { error: "Sin conexión de prueba" },
          }),
        );
        await expect(
          projector.getByRole("heading", { name: "Proyección en espera" }),
        ).toBeVisible();
        await expect(
          projector.getByLabel("Total de la fotografía", { exact: true }),
        ).toHaveCount(0);
        await projector.unroute(snapshotUrl);
        await expect(
          projector.getByLabel("Total de la fotografía", { exact: true }),
        ).toHaveText("6 / 15");
      }
      await expect(
        projector.getByRole("progressbar", { name: "Progreso de ronda" }),
      ).toHaveAttribute("value", index === 0 ? "50" : "99");
      if (index === 0) {
        await expect(
          projector.getByRole("img", {
            name: "Fotografía anónima",
            exact: true,
          }),
        ).toHaveAttribute("src", firstPhoto!);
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
        const firstJudgeRoute = judgePages[0].url();
        await judgePages[0]
          .getByRole("button", { name: "Salir", exact: true })
          .click();
        await expect(judgePages[0]).toHaveURL(/\/ingresar$/);
        for (const other of judgePages.slice(1)) {
          await other.reload();
          await expect(other.getByText(/Voto registrado/)).toBeVisible();
        }
        await judgePages[0]
          .getByRole("button", { name: "Soy juez", exact: true })
          .click();
        await judgePages[0]
          .getByLabel("Nombre", { exact: true })
          .fill(panel[0].firstName);
        await judgePages[0]
          .getByLabel("Apellido", { exact: true })
          .fill(panel[0].lastName);
        await judgePages[0]
          .getByLabel("Código del evento", { exact: true })
          .fill(panel[0].code);
        await judgePages[0]
          .getByRole("button", { name: "Ingresar como juez", exact: true })
          .click();
        await expect(judgePages[0]).toHaveURL(firstJudgeRoute);
        await expect(judgePages[0].getByText(/Voto registrado/)).toBeVisible();
      }
      await page.keyboard.press("ArrowRight");
      if (index === 0) {
        await expect(
          projector.getByRole("img", {
            name: "Fotografía anónima",
            exact: true,
          }),
        ).not.toHaveAttribute("src", firstPhoto!);
        for (const [judgeIndex, judgePage] of judgePages.entries()) {
          await expect(
            judgePage.getByRole("img", {
              name: "Fotografía anónima",
              exact: true,
            }),
          ).toHaveCount(1);
          await expect(
            judgePage.getByRole("img", {
              name: "Fotografía anónima",
              exact: true,
            }),
          ).not.toHaveAttribute("src", firstJudgeImages[judgeIndex]!);
          await expect(
            judgePage.getByRole("group", { name: "Punteo", exact: true }),
          ).toHaveCount(1);
          await expect(judgePage.getByText(/Voto registrado/)).toHaveCount(0);
        }
        await expect(projector.getByLabel(/Punteos:/)).toHaveCount(0);
      }
    }
    await expect(
      page.getByRole("heading", { name: "Ronda terminada", exact: true }),
    ).toBeVisible();
    await expect(
      projector.getByRole("progressbar", { name: "Progreso de ronda" }),
    ).toHaveAttribute("value", "100");
    await expect(
      projector.getByRole("region", { name: "Resultados de la ronda" }),
    ).toBeVisible();
    await projector.screenshot({
      path: testInfo.outputPath("judging-round-results.png"),
    });
    await expect(
      projector.getByRole("img", { name: "Fotografía anónima", exact: true }),
    ).toHaveCount(2);
    await expect(
      projector.getByText("Pendiente de decisión administrativa", {
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", {
        name: "Confirmar resultado y continuar",
        exact: true,
      })
      .click();
    await page.getByRole("tab", { name: "Puestos", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Puestos confirmados", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("tabpanel").getByRole("img")).toHaveCount(2);
    await page.setViewportSize({ width: 375, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("judging-places-phone.png"),
      fullPage: true,
    });
    await page.getByLabel("División", { exact: true }).selectOption("A");
    await expect(
      page.getByText("Aún no hay puestos confirmados para esta selección.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "Rondas", exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page.getByRole("table")).toBeVisible();
    await expect(
      page.getByRole("cell", { name: "12", exact: true }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "En vivo", exact: true }).click();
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
    await page.getByRole("tab", { name: "Comentarios", exact: true }).click();

    await page
      .getByRole("button", { name: "Ver comentario", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Detalle del comentario", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("dialog", { name: "Detalle del comentario", exact: true })
        .locator("blockquote"),
    ).toHaveText("Detalle bien logrado");
    await page
      .getByRole("dialog", { name: "Detalle del comentario", exact: true })
      .getByRole("button", { name: /Cerrar/ })
      .click();
    await page
      .getByLabel("Juez del comentario", { exact: true })
      .selectOption({ label: "Juez2 Invitado" });
    await expect(
      page.getByText("No hay comentarios para esta selección.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.getByRole("tab", { name: "En vivo", exact: true }).click();
    // Projection and judge HTML never include private titles, authors or others' comments.
    expect(await projector.locator("body").innerText()).not.toMatch(
      /Autor oculto|Título privado|Detalle bien logrado|Invitado|[CMAB]-[0-9A-F]{8}/,
    );
    await page
      .getByRole("button", { name: "Foto del mes", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Elegir como Foto del mes", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "¿Elegir candidata 1?", exact: true })
      .getByRole("button", { name: "Confirmar Foto del mes", exact: true })
      .click();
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
    await judgeContext.close();
    await projector?.close();
  }
  expect(duplicateKeyErrors).toEqual([]);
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

test("projection opening reports blocked windows and failures without leaking a credential", async ({
  page,
}) => {
  const year = new Date().getUTCFullYear() + 2;
  const event = await createEvent(admin, {
    year,
    month: 3,
    title: "Proyección sencilla",
    startsAt: `${year}-03-27T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: "Tema",
      category: "bw",
    })),
  });
  await announceEvent(admin, { id: event.id, revision: 1 });
  await prepareJudging(admin, event.id);
  await adminLogin(page);
  await page.goto(`/admin/eventos/${event.id}/juzgamiento`);
  const open = page.getByRole("button", {
    name: "Abrir proyección",
    exact: true,
  });
  await expect(open).toBeVisible();
  const before = await readJudging(event.id, { kind: "admin", claims: admin });
  await page.evaluate(() => {
    window.open = () => null;
  });
  await open.click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "El navegador bloqueó la proyección." }),
  ).toBeVisible();
  expect(
    (await readJudging(event.id, { kind: "admin", claims: admin })).revision,
  ).toBe(before.revision);
  await page.reload();
  await page.route(`**/api/admin/judging/${event.id}`, (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "No fue posible abrir la proyección de prueba.",
      }),
    }),
  );
  const popup = page.waitForEvent("popup");
  await open.click();
  const failedWindow = await popup;
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "No fue posible abrir la proyección de prueba." }),
  ).toBeVisible();
  await expect.poll(() => failedWindow.isClosed()).toBe(true);
  expect(
    (await readJudging(event.id, { kind: "admin", claims: admin })).revision,
  ).toBe(before.revision);
  await page.unroute(`**/api/admin/judging/${event.id}`);
  const opened = page.waitForEvent("popup");
  await open.click();
  const projection = await opened;
  try {
    await expect(projection).toHaveURL(/\/proyeccion\/[0-9a-f-]{36}#/);
    await expect(
      page.getByLabel("Enlace de proyección", { exact: true }),
    ).toHaveCount(0);
  } finally {
    await projection.close();
  }
});
