import { expect, test } from "@playwright/test";
import sharp from "sharp";
import {
  bootstrapAdmin,
  authenticate,
  issueInvitation,
  redeemInvitation,
  type Claims,
} from "../../src/modules/authentication/service";
import { createMember } from "../../src/modules/membership/service";
import {
  createEvent,
  announceEvent,
} from "../../src/modules/competitions/service";
import { divisions } from "../../src/modules/competitions/rules";
import {
  acceptSubmission,
  rejectSubmission,
  listSubmissions,
} from "../../src/modules/competitions/submissions";
import { processMediaJob } from "../../src/modules/media/processing";
import { deleteFiles } from "../../src/modules/media/storage";
import { closeDatabase, database } from "../../src/shared/db";
import { mediaFiles } from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";

const password = "frase sintética para fotografías del club #7";
let admin: Claims, member: Claims, eventId: string, ownerId: string;
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  if (!process.env.S3_BUCKET?.endsWith("-test"))
    throw new Error(
      "Browser uploads require an isolated S3 bucket ending in -test",
    );
  await resetTestDatabase();
  await bootstrapAdmin("admin.fotos", password);
  admin = (await authenticate("admin.fotos", password, "photo-e2e"))!;
  const owner = await createMember(admin, "Fotógrafa de prueba");
  ownerId = owner.id;
  const invitation = await issueInvitation(admin, ownerId, "activation");
  await redeemInvitation(
    {
      token: new URL(invitation.link).hash.slice(1),
      purpose: "activation",
      username: "socio.fotos",
      password,
    },
    "photo-e2e",
  );
  member = (await authenticate("socio.fotos", password, "photo-e2e"))!;
  const year = new Date().getUTCFullYear() + 2;
  const event = await createEvent(admin, {
    title: "Miradas del club",
    year,
    month: 1,
    startsAt: `${year}-01-30T18:00`,
    divisions: divisions.map((division) => ({
      division,
      theme: `Retrato ${division}`,
      category: "bw",
    })),
  });
  eventId = event.id;
  await announceEvent(admin, { id: eventId, revision: 1 });
});
test.afterEach(async () => {
  for (const file of await database()
    .select({ id: mediaFiles.id })
    .from(mediaFiles))
    await deleteFiles(file.id);
});
test.afterAll(closeDatabase);

for (const width of [375, 1280])
  test(`member submits, edits and withdraws a private JPEG at ${width}px`, async ({
    page,
    request,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/eventos/${eventId}`);
    await expect(page).toHaveURL(/\/ingresar\?returnTo=/);
    await page.getByLabel("Usuario", { exact: true }).fill("socio.fotos");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/eventos/${eventId}$`));
    await expect(
      page.getByRole("heading", { name: "Mis fotografías" }),
    ).toBeVisible();
    await expect(
      page.getByText(/División C · Retrato C · Blanco y negro/),
    ).toBeVisible();
    await expect(
      page.getByRole("article", { name: "Fotografía 1", exact: true }),
    ).toHaveCount(0);
    const trigger = page.getByRole("button", {
      name: "Ver mis fotografías",
      exact: true,
    });
    await page
      .getByRole("link", { name: "Subir fotografías", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`#fotografias-${ownerId}$`));
    const gallery = page.getByRole("dialog", {
      name: "Mis fotografías",
      exact: true,
    });
    await expect(gallery).toBeVisible();
    const slot = page.getByRole("article", {
      name: "Fotografía 1",
      exact: true,
    });
    await slot.getByLabel("Título de la fotografía").fill("Mi retrato");
    await slot.getByText("Datos técnicos (Opcional)", { exact: true }).click();
    await slot.getByLabel("ISO (Opcional)", { exact: true }).fill("200");
    const bytes = await sharp({
      create: { width: 80, height: 120, channels: 3, background: "blue" },
    })
      .jpeg()
      .toBuffer();
    await slot.getByLabel("Archivo JPEG").setInputFiles({
      name: "retrato.jpg",
      mimeType: "image/jpeg",
      buffer: bytes,
    });
    await expect(
      slot.getByRole("img", { name: "Vista previa del archivo seleccionado" }),
    ).toBeVisible();
    await gallery
      .getByRole("button", { name: "Fotografía siguiente", exact: true })
      .click();
    const second = page.getByRole("article", {
      name: "Fotografía 2",
      exact: true,
    });
    await second.getByLabel("Título de la fotografía").fill("Sin guardar");
    await gallery
      .getByRole("button", { name: "Fotografía anterior", exact: true })
      .click();
    await expect(slot.getByLabel("Título de la fotografía")).toHaveValue(
      "Mi retrato",
    );
    await page.keyboard.press("Escape");
    await expect(gallery).toBeHidden();
    await expect(page).not.toHaveURL(/#fotografias/);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(slot.getByLabel("Título de la fotografía")).toHaveValue(
      "Mi retrato",
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/api/submissions/*/upload", async (route) => {
      await gate;
      await route.continue();
    });
    try {
      await slot
        .getByRole("button", { name: "Subir fotografía", exact: true })
        .click();
      await expect(
        gallery.getByRole("button", {
          name: "Fotografía siguiente",
          exact: true,
        }),
      ).toBeDisabled();
      await expect(
        gallery.getByRole("button", {
          name: "Cerrar mis fotografías",
          exact: true,
        }),
      ).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(gallery).toBeVisible();
    } finally {
      release();
    }
    await expect(slot.getByText("Procesando", { exact: true })).toBeVisible();
    expect(
      await processMediaJob({
        accept: acceptSubmission,
        reject: rejectSubmission,
      }),
    ).toBe(true);
    await expect(
      slot.getByRole("img", { name: "Mi retrato", exact: true }),
    ).toBeVisible({ timeout: 15000 });
    expect(
      await slot
        .getByRole("img")
        .evaluate(
          (image: HTMLImageElement) =>
            image.naturalWidth === 80 && image.naturalHeight === 120,
        ),
    ).toBe(true);
    await slot
      .getByRole("button", { name: "Ampliar Mi retrato", exact: true })
      .click();
    const inspection = page.getByRole("dialog", {
      name: "Mi retrato",
      exact: true,
    });
    await expect(inspection).toBeVisible();
    await expect(
      inspection
        .getByRole("group", { name: "Fotografía ampliada" })
        .getByRole("img"),
    ).toBeVisible();
    await expect(
      inspection.getByText("Blanco y negro", { exact: true }),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(inspection).not.toBeVisible();
    await expect(gallery).toBeVisible();
    await expect(
      slot.getByRole("button", { name: "Ampliar Mi retrato", exact: true }),
    ).toBeFocused();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe(
      "hidden",
    );
    const [entry] = await listSubmissions(member, eventId);
    const anonymous = await request.get(
      `/api/submissions/${entry.mediaId}/file`,
    );
    expect(anonymous.status()).toBe(403);
    const file = await page.request.get(
      `/api/submissions/${entry.mediaId}/file?original=1`,
    );
    expect(file.status()).toBe(200);
    expect(await file.body()).toEqual(bytes);
    expect(file.headers()["cache-control"]).toContain("no-store");
    await slot.getByLabel("Título de la fotografía").fill("Retrato editado");
    await slot
      .getByRole("button", { name: "Guardar datos o reemplazar" })
      .click();
    await expect(
      slot.getByRole("img", { name: "Retrato editado", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await gallery
      .getByRole("button", { name: "Fotografía anterior", exact: true })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath("private-submissions.png"),
      fullPage: false,
    });
    await slot
      .getByRole("button", { name: "Retirar fotografía", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Retirar fotografía 1" });
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await expect(slot.getByRole("img")).toBeVisible();
    await slot
      .getByRole("button", { name: "Retirar fotografía", exact: true })
      .click();
    await dialog
      .getByRole("button", { name: "Confirmar retiro", exact: true })
      .click();
    await expect(slot.getByRole("img")).toHaveCount(0);
    expect(
      (
        await page.request.get(`/api/submissions/${entry.mediaId}/file`)
      ).status(),
    ).toBe(404);
  });

test("member opens the photo dialog from the event list", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill("socio.fotos");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  await page.goto("/eventos");
  await page
    .getByRole("link", { name: "Subir fotografías", exact: true })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/eventos/${eventId}#fotografias-${ownerId}$`),
  );
  await expect(
    page.getByRole("dialog", { name: "Mis fotografías", exact: true }),
  ).toBeVisible();
});

test("administrator uploads for an unactivated member and filters entries", async ({
  page,
}) => {
  const owner = await createMember(admin, "Socio sin activar");
  await page.goto("/ingresar");
  await page.getByLabel("Usuario", { exact: true }).fill("admin.fotos");
  await page.getByLabel("Contraseña", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Ingresar", exact: true }).click();
  await expect(page).toHaveURL(/\/mi-cuenta$/);
  await page.goto(`/admin/eventos/${eventId}`);
  await page.getByLabel("Socio", { exact: true }).selectOption(owner.id);
  await page
    .getByRole("button", { name: "Subir por un socio", exact: true })
    .click();
  const slot = page.getByRole("article", { name: "Fotografía 1", exact: true });
  await slot.getByLabel("Título de la fotografía").fill("Del socio");
  const bytes = await sharp({
    create: { width: 80, height: 50, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  await slot.getByLabel("Archivo JPEG").setInputFiles({
    name: "foto.jpeg",
    mimeType: "image/jpeg",
    buffer: bytes,
  });
  await slot.getByRole("button", { name: "Subir fotografía" }).click();
  await expect(slot.getByText("Procesando", { exact: true })).toBeVisible();
  expect(
    await processMediaJob({
      accept: acceptSubmission,
      reject: rejectSubmission,
    }),
  ).toBe(true);
  await expect(slot.getByRole("img", { name: "Del socio" })).toBeVisible({
    timeout: 15000,
  });
  await page
    .getByRole("button", { name: "Cerrar fotografías del socio", exact: true })
    .click();
  await expect(
    page
      .getByText("Fotografías inscritas", { exact: true })
      .locator("..")
      .locator("strong"),
  ).toHaveText("1");
  await page.getByLabel("Estado de fotografía").selectOption("ready");
  await expect(
    page.getByRole("heading", { name: "Del socio", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("group", {
      name: "Filtrar fotografías por división",
      exact: true,
    })
    .getByRole("button", { name: "A", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Del socio", exact: true }),
  ).toHaveCount(0);
});
