import { expect, test } from "@playwright/test";

test("anonymous visitors reach the public home with an archival highlight and no invented results or fake forms", async ({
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
    "Revelando miradas.",
  );
  const hero = page.locator("#foto-del-mes");
  await expect(hero).toContainText("Agosto 2026");
  await expect(hero).toContainText("Fotografía de archivo");
  await expect(hero).toContainText("Hector Urizar");
  await expect(hero).toContainText("Flor minimalista (color)");
  await expect(hero.getByRole("img")).toBeVisible();
  await expect
    .poll(() =>
      hero
        .getByRole("img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(720);
  await expect(page.locator("#foto-del-mes + section")).toHaveAttribute(
    "id",
    "sobre-nosotros",
  );
  await expect(page.locator("#sobre-nosotros")).toHaveCount(1);
  await expect(page.locator("#sobre-nosotros")).toContainText(
    "Asociación sin fines de lucro que reúne amantes de la fotografía",
  );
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
  await expect(page.locator("main form")).toHaveCount(0);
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
    const photo = page.locator("#foto-del-mes").getByRole("img");
    await expect
      .poll(() =>
        photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(720);
    await expect(photo).toHaveCSS("object-fit", "contain");
    const dimensions = await photo.boundingBox();
    expect(dimensions).not.toBeNull();
    expect(dimensions!.width).toBeLessThanOrEqual(720);
    expect(dimensions!.width / dimensions!.height).toBeCloseTo(4 / 3, 2);
    await page.screenshot({
      path: testInfo.outputPath("home.png"),
      fullPage: true,
      animations: "disabled",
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

test("an unavailable archive keeps its real credit without a broken image or decorative duplicate", async ({
  page,
}) => {
  await page.route("**/photographs/foto-del-mes-agosto-2026.jpg", (route) =>
    route.abort(),
  );
  await page.goto("/home");
  const hero = page.locator("#foto-del-mes");
  await expect(hero.getByRole("status")).toHaveText("Fotografía no disponible");
  await expect(hero.getByRole("img")).toHaveCount(0);
  await expect(hero.locator("[data-focus-layer]")).toHaveCount(0);
  await expect(hero.locator('[style*="background-image"]')).toHaveCount(0);
  await expect(hero).toContainText("Hector Urizar");
  await expect(hero).toContainText("Agosto 2026");
  await expect(hero).toContainText("Flor minimalista (color)");
});

test("the featured photograph stays still when reduced motion is requested", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/home");
  const photo = page.locator("#foto-del-mes").getByRole("img");
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(720);
  await expect(photo.locator("..")).toHaveCSS("animation-name", "none");
  await expect(photo).toHaveCSS("filter", "none");
  await expect(page.locator("[data-focus-layer] span")).toBeHidden();
});

for (const width of [375, 1280]) {
  test(`the aperture follows scroll, reverses and reveals the complete photograph at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/home");
    const feature = page.locator("#foto-del-mes");
    await expect(feature).toHaveAttribute("data-reveal", "true");
    await page
      .getByRole("link", { name: "Ver foto del mes", exact: true })
      .click();
    await expect(page).toHaveURL(/#foto-del-mes$/);
    const scrollToProgress = async (progress: number) => {
      await feature.evaluate((element, value) => {
        const top = element.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({
          top: top + (element.clientHeight - window.innerHeight) * value,
          behavior: "instant",
        });
      }, progress);
      await expect
        .poll(() =>
          feature.evaluate((element) =>
            Number((element as HTMLElement).style.getPropertyValue("--reveal")),
          ),
        )
        .toBeCloseTo(progress, 2);
    };
    await scrollToProgress(0);
    const frame = feature.getByRole("img").locator("..");
    await expect
      .poll(() =>
        frame.evaluate((element) =>
          parseFloat(getComputedStyle(element).clipPath.slice(7)),
        ),
      )
      .toBeCloseTo(14, 0);
    await scrollToProgress(0.5);
    await expect
      .poll(() =>
        frame.evaluate((element) =>
          parseFloat(getComputedStyle(element).clipPath.slice(7)),
        ),
      )
      .toBeCloseTo(44, 0);
    await page.screenshot({
      path: testInfo.outputPath("aperture-half.png"),
      animations: "disabled",
    });
    await scrollToProgress(1);
    await expect
      .poll(() =>
        frame.evaluate((element) =>
          parseFloat(getComputedStyle(element).clipPath.slice(7)),
        ),
      )
      .toBeCloseTo(74, 0);
    await expect(feature.locator("figcaption")).toHaveCSS("opacity", "1");
    if (width === 375) {
      const dial = await feature
        .locator('svg[viewBox="-100 -100 200 200"]')
        .first()
        .evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          // Rotation enlarges an SVG element's bounding box, while the circular dial retains its diameter.
          const diameter = parseFloat(getComputedStyle(element).width);
          return bounds.y + bounds.height / 2 + diameter / 2;
        });
      const caption = await feature.locator("figcaption").boundingBox();
      expect(caption!.y).toBeGreaterThan(dial);
    }
    const stageBounds = await feature.locator("figure").boundingBox();
    expect(stageBounds!.y).toBeGreaterThanOrEqual(0);
    expect(stageBounds!.y + stageBounds!.height).toBeLessThanOrEqual(901);
    await page.screenshot({
      path: testInfo.outputPath("aperture-open.png"),
      animations: "disabled",
    });
    await scrollToProgress(0.25);
    await expect
      .poll(() =>
        frame.evaluate((element) =>
          parseFloat(getComputedStyle(element).clipPath.slice(7)),
        ),
      )
      .toBeCloseTo(29, 0);
    await page.setViewportSize({ width: 812, height: 375 });
    await expect(feature).toHaveAttribute("data-reveal", "false");
    await expect(frame).toHaveCSS("clip-path", "none");
    await expect(feature.locator("figcaption")).toHaveCSS("opacity", "1");
    await page.setViewportSize({ width, height: 900 });
    await expect(feature).toHaveAttribute("data-reveal", "true");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(feature).toHaveAttribute("data-reveal", "false");
    await expect(frame).toHaveCSS("clip-path", "none");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}

test("without JavaScript the introduction, complete photograph and credits remain available", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/home`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Revelando miradas.",
    );
    const feature = page.locator("#foto-del-mes");
    const photo = feature.getByRole("img");
    await expect
      .poll(() =>
        photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(720);
    await expect(photo.locator("..")).toHaveCSS("clip-path", "none");
    await expect(feature.locator("figcaption")).toHaveCSS("opacity", "1");
    await expect(feature).toContainText("Hector Urizar");
    await expect(feature).not.toHaveAttribute("data-reveal", "true");
    await expect(feature.locator("[data-focus-layer] span")).toBeHidden();
  } finally {
    await context.close();
  }
});
