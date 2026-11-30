import { expect, test } from "@playwright/test";

test("anonymous visitors reach the public home without sample results or fake contact forms", async ({
  page,
}) => {
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (
      new URL(request.url()).origin !==
      (process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000")
    ) {
      externalRequests.push(request.url());
    }
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Una forma de ver.",
  );
  await expect(
    page.getByText("Aún no hay una Foto del Mes publicada."),
  ).toBeVisible();
  for (const division of ["Master", "A", "B", "C"]) {
    await expect(
      page.getByRole("article", { name: `División ${division}`, exact: true }),
    ).toContainText("Sin resultados publicados");
  }
  await expect(
    page.getByRole("region", { name: "Galería del mes", exact: true }),
  ).toContainText("Aún no hay un salón publicado");
  await expect(
    page.getByRole("region", { name: "Distintas miradas. Una misma pasión." }),
  ).toBeVisible();
  await expect(page.locator("main form, main img")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /participar en/i })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: /participar en/i }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /socios|administrar/i }),
  ).toHaveCount(1);
  await expect(page.locator("header .brand-logo image")).toHaveAttribute(
    "href",
    "/brand/logo-versions.png",
  );
  await expect(
    page.getByRole("heading", { name: "Ganadores del mes", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(externalRequests).toEqual([]);
});

for (const width of [375, 1280]) {
  test(`public navigation and account forms work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath("home.png"),
      fullPage: true,
    });
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "Ir al contenido" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("main")).toBeFocused();
    const navigation = page.getByRole("navigation", {
      name: "Navegación principal",
    });
    for (const [section, anchor] of [
      ["Foto del mes", "foto-del-mes"],
      ["Ganadores del mes", "ganadores-del-mes"],
      ["Galería del mes", "galeria"],
      ["Sobre nosotros", "sobre-nosotros"],
      ["Contacto", "contacto"],
    ]) {
      await navigation
        .getByRole("link", { name: section, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`/home#${anchor}$`));
    }
    await expect(
      page.getByRole("region", { name: /compartes nuestra/i }),
    ).toContainText(
      "El canal de contacto del club estará disponible próximamente.",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    for (const [path, title] of [
      ["/ingresar", "Ingresa al club"],
      ["/activar", "Activa tu cuenta"],
      ["/recuperar", "Recupera tu acceso"],
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      await expect(
        page.getByLabel("Contraseña", { exact: true }),
      ).toBeVisible();
      if (path !== "/ingresar") {
        await expect(
          page.getByLabel("Contraseña", { exact: true }),
        ).toHaveAccessibleDescription(
          "Entre 15 y 128 caracteres. Puedes usar una frase.",
        );
      }
      if (path === "/activar") {
        await expect(
          page.getByLabel("Usuario", { exact: true }),
        ).toHaveAccessibleDescription(
          "Entre 3 y 32 letras, números, puntos, guiones o guiones bajos.",
        );
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${path.slice(1)}.png`),
        fullPage: true,
      });
      await page.getByRole("link", { name: /volver a la galería/i }).click();
      await expect(page).toHaveURL(/\/home$/);
    }
    await page.goto("/home#cuadro-honor");
    await expect(page.locator("#cuadro-honor")).toBeAttached();
    await expect(
      page.getByRole("heading", { name: "Ganadores del mes", exact: true }),
    ).toBeVisible();
    await page.goto("/mi-cuenta");
    await expect(page).toHaveURL(/\/ingresar$/);
    await page.goto("/admin/socios");
    await expect(page).toHaveURL(/\/ingresar$/);
  });
}
