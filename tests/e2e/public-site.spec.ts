import { expect, test } from "@playwright/test";
import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
test.beforeAll(async () => {
  await prepareTestDatabase();
  await resetTestDatabase();
});
test.afterAll(closeDatabase);

for (const width of [320, 768, 1280]) {
  test(`division cards remain readable and honest at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home#ganadores-del-mes");
    await page.evaluate(() => document.fonts.ready);
    const section = page.getByRole("region", { name: "Ganadores del mes" });
    await section.scrollIntoViewIfNeeded();
    const cards = section.getByRole("article");
    await expect(cards).toHaveCount(4);
    await expect(section.locator("img, button, a")).toHaveCount(0);
    // The dense desktop fan opens on keyboard focus so every label is readable.
    if (width === 1280) {
      await section
        .getByRole("group", { name: "Ganadores por división" })
        .focus();
      await expect(cards.nth(1)).toHaveCSS("margin-left", "14px");
    }
    for (const division of ["Master", "A", "B", "C"]) {
      const card = section.getByRole("article", {
        name: `División ${division}`,
        exact: true,
      });
      await expect(
        card.getByRole("heading", {
          name: `División ${division}`,
          exact: true,
        }),
      ).toBeVisible();
      await expect(card).toContainText("Sin resultados publicados");
      const bounds = await card.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
      // A visible element can still be covered by a neighbouring fanned card.
      for (const label of [
        card.locator("h3"),
        card.getByText("Sin resultados publicados"),
      ]) {
        await label.scrollIntoViewIfNeeded();
        expect(
          await label.evaluate((element) => {
            const box = element.getBoundingClientRect();
            return element.contains(
              document.elementFromPoint(
                box.x + box.width / 2,
                box.y + box.height / 2,
              ),
            );
          }),
        ).toBe(true);
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await section.screenshot({
      path: testInfo.outputPath("division-cards.png"),
      animations: "disabled",
    });

    if (width === 1280) {
      await page.mouse.move(0, 0);
      await section
        .getByRole("group")
        .evaluate((element: HTMLElement) => element.blur());
      const second = cards.nth(1);
      await expect
        .poll(() =>
          second.evaluate(
            (element) =>
              new DOMMatrixReadOnly(getComputedStyle(element).transform).b,
          ),
        )
        .not.toBe(0);
      const group = cards.first().locator("..");
      const bounds = await group.boundingBox();
      await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + 2);
      await expect
        .poll(() =>
          second.evaluate(
            (element) =>
              new DOMMatrixReadOnly(getComputedStyle(element).transform).b,
          ),
        )
        .toBe(0);
      await section.screenshot({
        path: testInfo.outputPath("division-cards-spread.png"),
        animations: "disabled",
      });
    }

    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const card of await cards.all()) {
      await expect(card).toHaveCSS("transform", "none");
      await expect(card).toHaveCSS("transition-duration", "0s");
    }
  });
}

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
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
    "Compartiendo lo que nuestros ojos ven.",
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
  await expect(page.locator("#galeria + section")).toHaveAttribute(
    "id",
    "sobre-nosotros",
  );
  await expect(page.locator("#sobre-nosotros")).toHaveCount(1);
  await expect(page.locator("#sobre-nosotros")).toContainText(
    "sin fines de lucro que reúne amantes de la fotografía",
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
      if (width === 375)
        await page.getByRole("button", { name: "Menú", exact: true }).click();
      await navigation
        .getByRole("link", { name: section, exact: true })
        .click();
      await expect(page).toHaveURL(new RegExp(`/home#${anchor}$`));
      if (width === 375)
        await expect(page.locator("header details")).not.toHaveAttribute(
          "open",
        );
    }
    await expect(
      page.getByRole("region", { name: "Sigamos en contacto.", exact: true }),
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
    const blades = feature.locator("polygon").first().locator("..");
    const housing = blades.locator("..");
    await expect(housing).toHaveCSS("display", "block");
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
    await scrollToProgress(0.8);
    await expect(housing).toHaveCSS("display", "none");
    await expect(frame).not.toHaveCSS("clip-path", "none");
    await scrollToProgress(1);
    await expect(frame).toHaveCSS("clip-path", "none");
    await expect(housing).toHaveCSS("display", "none");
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
    // Re-entering after leaving must restore both clipping and the aperture blades.
    await page.locator("#ganadores-del-mes").scrollIntoViewIfNeeded();
    await scrollToProgress(0.25);
    await expect(housing).toHaveCSS("display", "block");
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
    await page.setViewportSize({ width: 375, height: 900 });
    await page.goto(`${baseURL}/home`);
    await page.getByRole("button", { name: "Menú", exact: true }).click();
    await expect(
      page
        .getByRole("navigation", { name: "Navegación principal" })
        .getByRole("link", { name: "Contacto", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Menú", exact: true }),
    ).toBeVisible();
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveAccessibleName(
      "Compartiendo lo que nuestros ojos ven.",
    );
    const lines = title.locator(":scope > span");
    await expect(lines).toHaveText([
      "Compartiendo lo que",
      "nuestros ojos ven.",
    ]);
    for (const line of await lines.all()) await expect(line).toBeVisible();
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

for (const width of [320, 768, 1041, 1280, 1920]) {
  test(`the typographic introduction and header fit at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    if (width <= 1040)
      await expect(
        page.getByRole("button", { name: "Menú", exact: true }),
      ).toBeVisible();
    const intro = page.locator("#inicio");
    const title = intro.getByRole("heading", { level: 1 });
    await expect(title).toHaveAccessibleName(
      "Compartiendo lo que nuestros ojos ven.",
    );
    await expect(intro.getByRole("img")).toHaveCount(0);
    await expect(title.locator(":scope > span")).toHaveText([
      "Compartiendo lo que",
      "nuestros ojos ven.",
    ]);
    const header = (await page.locator("header").boundingBox())!;
    expect(header.height).toBeLessThanOrEqual(width <= 1040 ? 110 : 145);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width, height: 1200 });
    await expect(title).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: testInfo.outputPath("typographic-home.png"),
      animations: "disabled",
    });
    // The anchor must land on screen; its visual offset is adjustable.
    await intro.getByRole("link", { name: "Ver foto del mes" }).click();
    await expect(page).toHaveURL(/#foto-del-mes$/);
    const feature = page.locator("#foto-del-mes");
    await expect
      .poll(() =>
        feature.evaluate((element) => element.getBoundingClientRect().top),
      )
      .toBeGreaterThanOrEqual(0);
    await expect
      .poll(() =>
        feature.evaluate((element) => element.getBoundingClientRect().top),
      )
      .toBeLessThan(900);
  });
}

for (const width of [375, 768]) {
  test(`the mobile navigation supports keyboard, dismissal, resizing and login at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const toggle = page.getByRole("button", { name: "Menú", exact: true });
    const navigation = page.locator("#public-navigation");
    await expect(toggle.locator("..")).not.toHaveAttribute("open");
    await expect(navigation).toBeHidden();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle.locator("..")).toHaveAttribute("open", "");
    const headerBounds = (await page.locator("header").boundingBox())!;
    const menuBounds = (await navigation.boundingBox())!;
    expect(menuBounds.y).toBeGreaterThanOrEqual(
      headerBounds.y + headerBounds.height,
    );
    expect(menuBounds.y + menuBounds.height).toBeLessThanOrEqual(900);
    await page.keyboard.press("Tab");
    await expect(
      navigation.getByRole("link", { name: "Inicio", exact: true }),
    ).toBeFocused();
    for (const link of await navigation.getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.keyboard.press("Escape");
    await expect(navigation).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.click();
    await page.mouse.click(4, 150);
    await expect(toggle.locator("..")).not.toHaveAttribute("open");
    await toggle.click();
    await page.keyboard.press("Shift+Tab");
    await expect(navigation).toBeHidden();
    await toggle.click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(toggle).toBeHidden();
    await expect(
      page.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeVisible();
    await page.setViewportSize({ width, height: 900 });
    await expect(toggle.locator("..")).not.toHaveAttribute("open");
    await expect(navigation).toBeHidden();
    await toggle.click();
    await navigation
      .getByRole("link", { name: "Contacto", exact: true })
      .click();
    await expect(page).toHaveURL(/\/home#contacto$/);
    await expect(navigation).toBeHidden();
    await toggle.click();
    await navigation
      .getByRole("link", { name: "Ingresar", exact: true })
      .click();
    await expect(page).toHaveURL(/\/ingresar$/);
  });
}

for (const [width, height] of [
  [320, 740],
  [375, 900],
  [768, 1024],
  [820, 1180],
  [834, 1194],
  [1024, 1366],
  [1180, 820],
  [1366, 1024],
]) {
  test(`the complete aperture fits at ${width}x${height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height });
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    const feature = page.locator("#foto-del-mes");
    await expect(feature).toHaveAttribute("data-reveal", "true");
    for (const progress of [0, 0.5, 1]) {
      await feature.evaluate((element, value) => {
        const stage = element.firstElementChild as HTMLElement;
        window.scrollTo({
          top:
            element.getBoundingClientRect().top +
            window.scrollY +
            (element.clientHeight - stage.offsetHeight) * value,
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
      const dial = await feature
        .locator('svg[viewBox="-100 -100 200 200"]')
        .first()
        .evaluate((element) => {
          const box = element.getBoundingClientRect();
          const radius = parseFloat(getComputedStyle(element).width) / 2;
          return {
            x: box.x + box.width / 2,
            y: box.y + box.height / 2,
            radius,
          };
        });
      expect(dial.x - dial.radius).toBeGreaterThanOrEqual(-1);
      expect(dial.x + dial.radius).toBeLessThanOrEqual(width + 1);
      expect(dial.y - dial.radius).toBeGreaterThanOrEqual(-1);
      expect(dial.y + dial.radius).toBeLessThanOrEqual(height + 1);
      if (width <= 1040) expect(dial.x).toBeCloseTo(width / 2, 0);
      if (progress === 1) {
        const caption = (await feature.locator("figcaption").boundingBox())!;
        expect(caption.y + caption.height).toBeLessThanOrEqual(height + 1);
        if (width <= 1040)
          expect(caption.y).toBeGreaterThanOrEqual(dial.y + dial.radius);
      }
    }
    await page.screenshot({
      path: testInfo.outputPath("aperture-responsive.png"),
    });
    await page.setViewportSize({ width: height, height: width });
    await expect(feature.getByRole("img")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("mobile navigation is closed before hydration and remains usable without scripts", async ({
  page,
}) => {
  await page.setViewportSize({ width: 834, height: 1194 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/*.js*", async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto("/home", { waitUntil: "commit" });
    const details = page.locator("header details");
    await expect(details.locator("summary")).toBeVisible();
    await expect(details).not.toHaveAttribute("open");
    await expect(details.locator("nav")).toBeHidden();
    const before = await page.locator("header").boundingBox();
    await details.locator("summary").click();
    await expect(
      details.getByRole("link", { name: "Contacto", exact: true }),
    ).toBeVisible();
    await details.locator("summary").click();
    release();
    await page.waitForLoadState("networkidle");
    await expect(details).not.toHaveAttribute("open");
    expect((await page.locator("header").boundingBox())!.height).toBeCloseTo(
      before!.height,
      0,
    );
  } finally {
    release();
  }
});

test("touch winner cards enter once without hiding content or replaying on scroll", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    viewport: { width: 834, height: 1194 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await page.goto(`${baseURL}/home`);
    const card = page.getByRole("article", {
      name: "División Master",
      exact: true,
    });
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-entered", "true");
    await expect(card).toHaveCSS("animation-name", /winner-enter/);
    await card.evaluate(async (element) => {
      await Promise.all(
        element.getAnimations().map((animation) => animation.finished),
      );
    });
    await expect(card).toHaveCSS("transform", "none");
    await page.locator("#inicio").scrollIntoViewIfNeeded();
    await card.scrollIntoViewIfNeeded();
    expect(
      await card.evaluate((element) =>
        element
          .getAnimations()
          .some((animation) => animation.playState === "running"),
      ),
    ).toBe(false);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(card).toHaveCSS("animation-name", "none");
    await expect(card).toContainText("Sin resultados publicados");
  } finally {
    await context.close();
  }
});
