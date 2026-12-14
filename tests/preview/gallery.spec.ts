import { expect, test } from "@playwright/test";
import sharp from "sharp";

for (const width of [375, 834, 1280]) {
  test(`club photographs and simulated metadata appear in the real routes at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home#galeria");
    await page.evaluate(() => document.fonts.ready);
    const cover = page.getByRole("region", {
      name: "Galería del mes",
      exact: true,
    });
    await expect(cover).toContainText("Colección de demostración");
    await expect(cover.locator("figure")).toHaveCount(7);
    const mosaic = cover.locator("figure").first().locator("..");
    await expect(mosaic).toHaveCSS("column-count", width <= 1040 ? "2" : "3");
    if (width <= 640) await expect(mosaic).toHaveCSS("column-gap", "8px");
    await expect(cover).not.toContainText("Aún no hay un salón publicado");
    await cover.screenshot({
      path: testInfo.outputPath("club-cover.png"),
      animations: "disabled",
    });
    await cover.getByRole("link", { name: "Ver galería", exact: true }).click();
    await expect(page).toHaveURL(/\/galeria$/);
    const gallery = page.getByRole("region", { name: "Fotografías del mes" });
    await expect(gallery.locator("figure")).toHaveCount(13);
    await expect(gallery).toContainText("ajustes de cámara simulados");
    const tile = gallery.locator("figure").first();
    await expect(tile).toHaveCSS("padding", "0px");
    await expect(tile).toHaveCSS("border-width", "0px");
    await expect(gallery.locator("figcaption, details")).toHaveCount(0);
    for (const image of await gallery.getByRole("img").all()) {
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBeGreaterThan(0);
      await expect(image).toHaveCSS("object-fit", "contain");
      const size = await image.evaluate((element: HTMLImageElement) => {
        const box = element.getBoundingClientRect();
        return {
          rendered: box.width / box.height,
          natural: element.naturalWidth / element.naturalHeight,
        };
      });
      expect(size.rendered).toBeCloseTo(size.natural, 2);
    }
    const thumbnail = gallery.getByRole("button", {
      name: "Abrir Hilos de cristal",
      exact: true,
    });
    await thumbnail.click();
    const viewer = page.getByRole("dialog");
    await expect(viewer.getByRole("heading")).toHaveText("Hilos de cristal");
    if (width <= 860)
      await viewer
        .getByRole("button", { name: "Mostrar detalles", exact: true })
        .click();
    await expect(viewer).toContainText("no son los datos EXIF originales");
    await expect(viewer).toContainText("f/8");
    await viewer.screenshot({ path: testInfo.outputPath("photo-viewer.png") });
    const strip = viewer.getByRole("group", {
      name: "Miniaturas de la selección",
    });
    await expect(strip.getByRole("button")).toHaveCount(13);
    await strip.getByRole("button").last().focus();
    await page.keyboard.press("Tab");
    await expect(
      viewer.getByRole("button", { name: "Cerrar fotografía" }),
    ).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(strip.getByRole("button").last()).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await expect(viewer.getByRole("heading")).toHaveText(
      "Palabras bajo la lluvia",
    );
    await page.keyboard.press("ArrowRight");
    await expect(viewer.getByRole("heading")).toHaveText("Hilos de cristal");
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(thumbnail).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
    await thumbnail.click();
    await viewer.getByRole("button", { name: "Cerrar fotografía" }).click();
    await thumbnail.click();
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
    if (width > 860) await page.mouse.click(1, 1);
    else
      await viewer
        .getByRole("button", { name: "Cerrar fotografía", exact: true })
        .click();
    await expect(viewer).toBeHidden();
    await expect(thumbnail).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("club-gallery.png"),
      fullPage: true,
    });
  });
}

test("missing club image preserves the title and shows an honest fallback", async ({
  page,
}) => {
  await page.route("**/api/demo/gallery/club-01", (route) => route.abort());
  await page.goto("/galeria");
  const first = page
    .getByRole("region", { name: "Fotografías del mes" })
    .locator("figure")
    .first();
  await expect(
    first.getByRole("img", { name: /fotografía no disponible/i }),
  ).toBeVisible();
  await first.getByRole("button", { name: "Abrir Hilos de cristal" }).click();
  const viewer = page.getByRole("dialog");
  await expect(viewer.getByRole("heading")).toHaveText("Hilos de cristal");
  await expect(viewer).toContainText("f/8");
  await expect(
    viewer.getByRole("img", { name: /fotografía no disponible/i }),
  ).toBeVisible();
  await expect(
    viewer.getByRole("group", { name: "Fotografía ampliada" }).locator("img"),
  ).toHaveCount(0);
});

for (const width of [375, 834, 1280, 1440]) {
  test(`sample winners and the closing contact section work at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/home#ganadores-del-mes");
    const winners = page.getByRole("region", {
      name: "Ganadores del mes",
      exact: true,
    });
    await expect(winners.getByRole("article")).toHaveCount(4);
    await expect(winners).toContainText("Ganadores de demostración");
    const allIds = new Set<string>();
    for (const division of ["Master", "A", "B", "C"]) {
      const button = winners.getByRole("button", {
        name: `Ver podio de División ${division}`,
        exact: true,
      });
      await button.focus();
      await button.click();
      const viewer = page.getByRole("dialog");
      await expect(viewer).toContainText(`División ${division}`);
      await expect(viewer).toContainText(
        "Podio de demostración · Puestos simulados.",
      );
      await expect(
        viewer.getByRole("group", { name: "Puestos del podio" }),
      ).toBeVisible();
      await expect(
        viewer.getByRole("button", { name: "Reanudar podio" }),
      ).toBeVisible();
      const image = viewer.locator("img");
      await expect(image).toBeVisible();
      await expect(image).toHaveCSS("object-fit", "contain");
      const source = (await image.getAttribute("src"))!;
      allIds.add(source);
      await page.keyboard.press("ArrowRight");
      await expect(image).not.toHaveAttribute("src", source);
      const lastControl = viewer.getByRole("button", {
        name: "Ver 1.º lugar",
        exact: true,
      });
      await lastControl.focus();
      await page.keyboard.press("Tab");
      await expect(
        viewer.getByRole("button", { name: "Cerrar fotografía", exact: true }),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(button).toBeFocused();
      await expect
        .poll(() => page.evaluate(() => document.body.style.overflow))
        .not.toBe("hidden");
    }
    expect(allIds.size).toBe(4);
    await expect(page.locator("#galeria + #sobre-nosotros")).toHaveCount(1);
    const about = page.locator("#sobre-nosotros");
    await expect(
      about
        .getByRole("list", { name: "Actividades del club" })
        .getByRole("listitem"),
    ).toHaveCount(6);
    await expect(page.locator("#contacto")).toHaveCount(1);
    const heading = about.getByRole("heading", { level: 2 });
    const copy = about
      .getByRole("list", { name: "Actividades del club" })
      .locator("..");
    const contact = about.locator("#contacto");
    const copyBox = (await copy.boundingBox())!;
    const contactBox = (await contact.boundingBox())!;
    const headingBox = (await heading.boundingBox())!;
    expect(contactBox.y).toBeGreaterThanOrEqual(copyBox.y + copyBox.height);
    if (width > 860) {
      expect(Math.abs(contactBox.x - copyBox.x)).toBeLessThan(1);
      expect(Math.abs(contactBox.width - copyBox.width)).toBeLessThan(1);
      expect(contactBox.x).toBeGreaterThan(headingBox.x + headingBox.width);
    } else {
      expect(copyBox.y).toBeGreaterThanOrEqual(
        headingBox.y + headingBox.height,
      );
      expect(Math.abs(contactBox.x - copyBox.x)).toBeLessThan(1);
    }
    await expect(page.locator("main")).toHaveCSS("color", "rgb(20, 20, 20)");
    await expect(page.locator("#galeria")).toHaveCSS(
      "background-color",
      "rgb(237, 230, 214)",
    );
    await expect(page.locator("#galeria")).toHaveCSS("border-top-width", "0px");
    await expect(page.locator("#galeria")).toHaveCSS(
      "border-bottom-width",
      "0px",
    );
    const form = page.getByRole("form", { name: "Sigamos en contacto." });
    await expect(form).toHaveCSS("background-color", "rgb(237, 230, 214)");
    await expect(form.locator("input").first()).toHaveCSS(
      "background-color",
      "rgb(250, 245, 236)",
    );
    await expect(heading).toHaveCSS("font-weight", "700");
    await expect(heading.locator("em")).toHaveCSS("font-style", "italic");
    if (width >= 1280)
      expect(
        parseFloat(
          await heading.evaluate(
            (element) => getComputedStyle(element).fontSize,
          ),
        ),
      ).toBeGreaterThan(100);

    await expect(form.getByRole("textbox")).toHaveCount(2);
    await expect(form.locator("textarea")).toHaveCount(0);
    const submissions: string[] = [];
    page.on("request", (request) => {
      if (request.method() !== "GET") submissions.push(request.url());
    });
    await form.getByRole("button", { name: "Probar formulario" }).click();
    await expect(form.locator('[role="status"]')).toBeEmpty();
    await form.getByLabel("Correo electrónico").fill("not-an-email");
    await form.getByRole("button", { name: "Probar formulario" }).click();
    await expect(form.locator('[role="status"]')).toBeEmpty();
    await form.getByLabel("Correo electrónico").fill("persona@example.com");
    await form
      .getByLabel("Número de teléfono (opcional)")
      .fill("+502 5555 5555");
    await form.getByRole("button", { name: "Probar formulario" }).click();
    await expect(form.locator('[role="status"]')).toHaveText(
      "Formulario válido. Esta demostración no envía datos.",
    );
    await expect(form.getByLabel("Correo electrónico")).toHaveValue(
      "persona@example.com",
    );
    expect(submissions).toEqual([]);
    await form.getByLabel("Número de teléfono (opcional)").fill("");
    await expect(form.locator('[role="status"]')).toBeEmpty();
    await form.getByRole("button", { name: "Probar formulario" }).click();
    await expect(form.locator('[role="status"]')).toContainText(
      "Formulario válido",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await about.screenshot({
      path: testInfo.outputPath("closing-section.png"),
      animations: "disabled",
    });
  });
}

test("the same gentle image enlargement works in both galleries and respects reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const path of ["/home#galeria", "/galeria"]) {
    await page.goto(path);
    const region = page.getByRole("region", {
      name: path === "/galeria" ? "Fotografías del mes" : "Galería del mes",
      exact: true,
    });
    const tile = region.locator("figure").first();
    await tile.hover();
    await expect(tile).toHaveCSS("transform", "matrix(1.04, 0, 0, 1.04, 0, 0)");
    await expect(tile).toHaveCSS("border-width", "0px");
    await expect(tile.locator("img")).toHaveCSS("object-fit", "contain");
    const trigger = tile.getByRole("button");
    await trigger.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar fotografía", exact: true })
      .click();
    await page.mouse.move(0, 0);
    await expect(trigger).toBeFocused();
    await expect(tile).toHaveCSS("transform", "none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(tile).toHaveCSS("transform", "none");
    await expect(tile).toHaveCSS("transition-duration", "0s");
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
});

test.describe("contact before hydration", () => {
  test.use({ javaScriptEnabled: false });
  test("the demo cannot navigate or send contact details without JavaScript", async ({
    page,
  }) => {
    await page.goto("/home#contacto");
    const form = page.getByRole("form", { name: "Sigamos en contacto." });
    await form.getByLabel("Correo electrónico").fill("persona@example.com");
    await form
      .getByLabel("Número de teléfono (opcional)")
      .fill("+502 5555 5555");
    const navigations: string[] = [];
    page.on("request", (request) => {
      if (request.isNavigationRequest()) navigations.push(request.url());
    });
    await form.getByRole("button", { name: "Probar formulario" }).click();
    await form.getByLabel("Correo electrónico").press("Enter");
    await expect(page).toHaveURL(/\/home#contacto$/);
    await expect(form.getByLabel("Correo electrónico")).toHaveValue(
      "persona@example.com",
    );
    expect(navigations).toEqual([]);
  });
});

test("the featured photograph keeps its credits and a single complete image on load and reload without hydration warnings", async ({
  page,
}) => {
  const hydrationErrors: string[] = [];
  page.on("console", (message) => {
    if (
      /hydration|hydrated|didn't match|did not match|server rendered/i.test(
        message.text(),
      )
    )
      hydrationErrors.push(message.text());
  });
  page.on("pageerror", (error) => hydrationErrors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (let attempt = 0; attempt < 2; attempt++) {
    const response =
      attempt === 0 ? await page.goto("/home") : await page.reload();
    const html = await response!.text();
    const feature = page.locator("#foto-del-mes");
    await expect(feature).toHaveAttribute("data-opening", "done");
    await expect
      .poll(() =>
        feature
          .getByRole("img")
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBe(720);
    const markup = await page.evaluate((source) => {
      const server = new DOMParser()
        .parseFromString(source, "text/html")
        .querySelector("#foto-del-mes")!;
      const client = document.querySelector("#foto-del-mes")!;
      const read = (root: Element) => ({
        text: root.textContent!.replace(/\s+/g, " ").trim(),
        images: root.querySelectorAll("img").length,
        svg: root.querySelectorAll("svg").length,
        decorativeImages: root.querySelectorAll('[aria-hidden="true"] img')
          .length,
      });
      return { server: read(server), client: read(client) };
    }, html);
    expect(markup.server.images).toBe(1);
    expect(markup.server.svg).toBe(0);
    expect(markup.server.decorativeImages).toBe(0);
    expect(markup.client.images).toBe(1);
    expect(markup.client.svg).toBe(0);
    for (const credit of [
      "Hector Urizar",
      "Fotografía de archivo",
      "Agosto 2026",
      "Flor minimalista (color)",
    ]) {
      expect(markup.server.text).toContain(credit);
      expect(markup.client.text).toContain(credit);
    }
  }
  expect(hydrationErrors).toEqual([]);
});

test("activity labels use the reference hover without pretending to be actions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/home#sobre-nosotros");
  const list = page.getByRole("list", { name: "Actividades del club" });
  const chip = list.getByRole("listitem").nth(1);
  await chip.hover();
  await expect(chip).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -3)");
  await expect(chip).toHaveCSS("border-color", "rgb(232, 100, 27)");
  await expect(chip).toHaveCSS("color", "rgb(146, 59, 18)");
  await expect(list.getByRole("button")).toHaveCount(0);
  await expect(list.getByRole("link")).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(chip).toHaveCSS("transform", "none");
  await expect(chip).toHaveCSS("transition-duration", "0s");
  await page
    .getByRole("button", { name: "Ver podio de División A", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCSS("animation-name", "none");
});

for (const width of [375, 834, 1280]) {
  for (const scenario of [
    "normal",
    "reduced-motion",
    "missing-image",
  ] as const) {
    test(`winner cards contain their 4:5 previews through scrolling and navigation at ${width}px (${scenario})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({
        reducedMotion:
          scenario === "reduced-motion" ? "reduce" : "no-preference",
      });
      if (scenario === "missing-image")
        await page.route("**/api/demo/gallery/club-02", (route) =>
          route.abort(),
        );
      await page.goto("/home#ganadores-del-mes");
      const group = page.getByRole("group", { name: "Ganadores por división" });

      async function checkFrames() {
        await group.scrollIntoViewIfNeeded();
        // Spread the desktop fan through its real keyboard interaction.
        await group.focus();
        await group.evaluate(async (element) => {
          await Promise.all(
            element
              .getAnimations({ subtree: true })
              .map((animation) => animation.finished.catch(() => {})),
          );
        });
        for (const division of ["Master", "A", "B", "C"]) {
          const button = group.getByRole("button", {
            name: `Ver podio de División ${division}`,
            exact: true,
          });
          // Each card enters independently when IntersectionObserver sees it.
          // Waiting once on the group misses animations triggered by later scrolls.
          await button.scrollIntoViewIfNeeded();
          await button.evaluate(async (element) => {
            await new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              );
            });
            await Promise.all(
              element
                .closest("article")!
                .getAnimations({ subtree: true })
                .map((animation) => animation.finished.catch(() => {})),
            );
          });
          const photo = button.getByRole("img");
          await expect(photo).toBeVisible();
          if (scenario === "missing-image" && division === "A") {
            await expect(photo).toHaveAccessibleName(
              /fotografía no disponible/i,
            );
          } else {
            await expect
              .poll(() =>
                photo.evaluate(
                  (element: HTMLImageElement) => element.naturalWidth,
                ),
              )
              .toBeGreaterThan(0);
          }
          const geometry = await button.evaluate((element) => {
            const frame = element.firstElementChild!;
            const image = frame.firstElementChild!;
            const label = element.querySelector("h3")!;
            const f = frame.getBoundingClientRect();
            const i = image.getBoundingClientRect();
            const frameStyle = getComputedStyle(frame);
            return {
              // CSS dimensions describe the actual frame, without fan rotation.
              layoutRatio:
                parseFloat(frameStyle.width) / parseFloat(frameStyle.height),
              frame: { width: f.width, height: f.height, x: f.x, y: f.y },
              image: { width: i.width, height: i.height, x: i.x, y: i.y },
              labelTop: label.getBoundingClientRect().top,
              overflow: frameStyle.overflow,
              fit: getComputedStyle(image).objectFit,
              position: getComputedStyle(image).objectPosition,
              cardBorder: getComputedStyle(element.closest("article")!)
                .borderWidth,
              cardPadding: getComputedStyle(element.closest("article")!)
                .padding,
              cardShadow: getComputedStyle(element.closest("article")!)
                .boxShadow,
              imageShadow: frameStyle.boxShadow,
            };
          });
          expect(geometry.layoutRatio).toBeCloseTo(4 / 5, 2);
          expect(geometry.overflow).toBe("hidden");
          expect(geometry.cardBorder).toBe("0px");
          expect(geometry.cardPadding).toBe("0px");
          expect(geometry.cardShadow).toBe("none");
          expect(geometry.imageShadow).not.toBe("none");
          if (!(scenario === "missing-image" && division === "A")) {
            expect(geometry.fit).toBe("cover");
            expect(geometry.position).toBe("50% 50%");
          }
          await expect(
            button.getByText(`División ${division}`, { exact: true }),
          ).toBeVisible();
          await expect(
            button.getByText("1.º lugar", { exact: true }),
          ).toBeVisible();
          await expect(
            button.getByText("Ver podio", { exact: true }),
          ).toHaveCSS("text-decoration-line", "underline");
          for (const key of ["width", "height", "x", "y"] as const)
            expect(
              Math.abs(geometry.image[key] - geometry.frame[key]),
            ).toBeLessThan(1);
          expect(geometry.image.y + geometry.image.height).toBeLessThanOrEqual(
            geometry.labelTop + 1,
          );
        }
      }

      await checkFrames();
      if (width === 1280 && scenario === "normal") {
        await group.getByRole("button").first().hover();
        await checkFrames();
      }
      await page.locator("#contacto").scrollIntoViewIfNeeded();
      await checkFrames();
      await group.getByRole("button").first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await checkFrames();
      await page
        .locator("#galeria")
        .getByRole("link", { name: "Ver galería", exact: true })
        .click();
      await expect(page).toHaveURL(/\/galeria$/);
      await page.getByRole("link", { name: /Volver al inicio/ }).click();
      await expect(page).toHaveURL(/\/home#galeria$/);
      await checkFrames();
    });
  }
}

test("winner cards crop a square source only in the preview", async ({
  page,
}) => {
  const square = await sharp({
    create: { width: 600, height: 600, channels: 3, background: "#496658" },
  })
    .jpeg()
    .toBuffer();
  await page.route("**/api/demo/gallery/club-01", (route) =>
    route.fulfill({ contentType: "image/jpeg", body: square }),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/home#ganadores-del-mes");
  const button = page.getByRole("button", {
    name: "Ver podio de División Master",
    exact: true,
  });
  const preview = button.getByRole("img");
  await expect
    .poll(() =>
      preview.evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(600);
  await expect(preview).toHaveCSS("object-fit", "cover");
  await expect(preview.locator("..")).toHaveCSS("aspect-ratio", "4 / 5");
  await button.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Ver 1.º lugar", exact: true })
    .click();
  const fullImage = page.getByRole("dialog").getByRole("img");
  await expect(fullImage).toHaveCSS("object-fit", "contain");
  await expect
    .poll(() =>
      fullImage.evaluate((image: HTMLImageElement) => {
        const box = image.getBoundingClientRect();
        return box.width / box.height;
      }),
    )
    .toBeCloseTo(1, 2);
});

for (const width of [834, 1280]) {
  test(`winner captions reveal without moving the following section at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/home#ganadores-del-mes");
    const group = page.getByRole("group", { name: "Ganadores por división" });
    const first = group.getByRole("button").first();
    const details = first.locator(":scope > div").nth(1);
    await page.mouse.move(0, 0);
    await expect(details).toHaveCSS("opacity", width >= 1056 ? "0" : "1");
    const top = await page
      .locator("#galeria")
      .evaluate((element) => element.getBoundingClientRect().top + scrollY);
    if (width >= 1056) {
      await group.hover();
      await expect(details).toHaveCSS("opacity", "1");
      await expect(details).toHaveCSS("transform", "none");
      await page.mouse.move(0, 0);
      await expect(details).toHaveCSS("opacity", "0");
    }
    await first.focus();
    await expect(details).toHaveCSS("opacity", "1");
    expect(
      await page
        .locator("#galeria")
        .evaluate((element) => element.getBoundingClientRect().top + scrollY),
    ).toBeCloseTo(top, 0);
    await page.mouse.move(0, 0);
    await first.evaluate((element: HTMLElement) => element.blur());
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(details).toHaveCSS("opacity", "1");
    await expect(details).toHaveCSS("transform", "none");
  });
}

test("touch winner captions remain visible without hover", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto("/home#ganadores-del-mes");
    const group = page.getByRole("group", { name: "Ganadores por división" });
    for (const button of await group.getByRole("button").all()) {
      await expect(button.locator(":scope > div").nth(1)).toHaveCSS(
        "opacity",
        "1",
      );
    }
  } finally {
    await context.close();
  }
});
