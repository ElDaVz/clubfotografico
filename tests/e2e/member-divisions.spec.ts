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
  changeMemberDivision,
} from "../../src/modules/membership/service";
import { closeDatabase, database } from "../../src/shared/db";
import { members } from "../../src/shared/db/schema";
import { prepareTestDatabase, resetTestDatabase } from "../database";
const password = "frase sintética para cambiar divisiones #7";
let admin: Claims, ownerId: string;
test.beforeAll(prepareTestDatabase);
test.beforeEach(async () => {
  await resetTestDatabase();
  await bootstrapAdmin("admin.divisiones", password);
  admin = (await authenticate("admin.divisiones", password, "division-e2e"))!;
  const owner = await createMember(admin, "Socio de divisiones");
  ownerId = owner.id;
  const invitation = await issueInvitation(admin, ownerId, "activation");
  await redeemInvitation(
    {
      token: new URL(invitation.link).hash.slice(1),
      purpose: "activation",
      username: "socio.divisiones",
      password,
    },
    "division-e2e",
  );
});
test.afterAll(closeDatabase);
for (const width of [375, 1280])
  test(`MEM-08 administrator changes a division and receives stale feedback at ${width}px`, async ({
    page,
    browser,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ingresar");
    await page.getByLabel("Usuario", { exact: true }).fill("admin.divisiones");
    await page.getByLabel("Contraseña", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Ingresar", exact: true }).click();
    await expect(page).toHaveURL(/\/mi-cuenta$/);
    await page.goto("/admin/socios");
    const row = page
      .getByTestId("member-row")
      .filter({ hasText: "Socio de divisiones" });
    await row.click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: "División", exact: true }).click();
    const form = dialog.getByRole("form", {
      name: "Cambiar división de Socio de divisiones",
    });
    await form.getByLabel("Nueva división", { exact: true }).selectOption("A");
    await form.getByRole("button", { name: "Guardar división" }).click();
    expect(
      await form
        .getByLabel("Motivo del cambio de división")
        .evaluate((input: HTMLTextAreaElement) => input.validity.valueMissing),
    ).toBe(true);
    await form
      .getByLabel("Motivo del cambio de división")
      .fill("Corrección autorizada del padrón");
    await form.getByRole("button", { name: "Guardar división" }).click();
    await expect(row).toContainText("División A");
    await form.getByLabel("Nueva división", { exact: true }).selectOption("B");
    await form
      .getByLabel("Motivo del cambio de división")
      .fill("Otra corrección");
    await changeMemberDivision(admin, {
      id: ownerId,
      previousDivision: "A",
      division: "C",
      reason: "Cambio desde otra sesión",
    });
    await form.getByRole("button", { name: "Guardar división" }).click();
    await expect(form.getByRole("status")).toContainText(
      "Recarga antes de continuar",
    );
    expect(
      (
        await database().select().from(members).where(eq(members.id, ownerId))
      )[0].division,
    ).toBe("C");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("manual-member-division.png"),
      fullPage: true,
    });
    const context = await browser.newContext();
    try {
      const member = await context.newPage();
      await member.goto("/ingresar");
      await member
        .getByLabel("Usuario", { exact: true })
        .fill("socio.divisiones");
      await member.getByLabel("Contraseña", { exact: true }).fill(password);
      await member
        .getByRole("button", { name: "Ingresar", exact: true })
        .click();
      await expect(member).toHaveURL(/\/mi-cuenta$/);
      const result = await member.evaluate(
        async (id) =>
          (
            await fetch("/api/admin/miembros", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "change-division",
                id,
                previousDivision: "C",
                division: "Master",
                reason: "No autorizado",
              }),
            })
          ).status,
        ownerId,
      );
      expect(result).toBe(403);
      await expect(
        member.getByRole("button", { name: "Guardar división" }),
      ).toHaveCount(0);
    } finally {
      await context.close();
    }
  });
