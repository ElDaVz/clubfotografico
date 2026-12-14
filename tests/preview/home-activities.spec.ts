import { expect, test } from "@playwright/test";

for (const width of [375, 1280]) {
  test(`home activities pause and open their own collection at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/home");
    const carousel = page.getByRole("region", {
      name: "Actividades del club",
      exact: true,
    });
    await carousel.scrollIntoViewIfNeeded();
    const photos = carousel.getByRole("button", {
      name: /^Ampliar Actividades del club/,
    });
    await expect(photos).toHaveCount(19);
    await expect(page.locator('#inicio a[href="#foto-del-mes"]')).toHaveCount(
      0,
    );
    await expect(
      page.locator('#sobre-nosotros a[href="#contacto"]'),
    ).toHaveCount(0);
    await expect(page.locator("#contacto")).toHaveCount(1);
    const wall = carousel.getByRole("group", {
      name: "Fotografías de actividades del club",
    });
    await expect(carousel).toHaveAttribute("data-paused", "false");
    await page.mouse.move(0, 0);
    const start = await wall.evaluate((el) => el.scrollLeft);
    await expect
      .poll(() => wall.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(start);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(carousel).toHaveAttribute("data-paused", "true");
    await page.evaluate(() => {
      delete (document as unknown as { hidden?: boolean }).hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(carousel).toHaveAttribute("data-paused", "false");
    await expect(
      carousel.getByRole("button", { name: /Pausar|Reanudar/ }),
    ).toHaveCount(0);
    await expect(wall).toHaveCSS("scrollbar-width", "none");
    await expect(carousel.locator("figure").first()).toHaveCSS(
      "transform",
      "none",
    );
    await expect(carousel.locator("figure").first()).toHaveCSS(
      "padding",
      "0px",
    );
    await photos.first().focus();
    await expect(carousel).toHaveAttribute("data-paused", "true");
    const focusedPosition = await wall.evaluate((el) => el.scrollLeft);
    await page.locator("h1").evaluate((el) => {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    });
    await expect(carousel).toHaveAttribute("data-paused", "false");
    await expect
      .poll(() => wall.evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(focusedPosition);
    // Closing with the mouse restores focus without keeping keyboard-only pause.
    await photos.first().click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cerrar fotografía", exact: true })
      .click();
    await page.mouse.move(0, 0);
    await expect(photos.first()).toBeFocused();
    await expect(carousel).toHaveAttribute("data-paused", "false");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(carousel).toHaveAttribute("data-paused", "true");
    await photos.first().click();
    const viewer = page.getByRole("dialog");
    await expect(viewer.getByRole("heading")).toHaveText(
      "Actividades del club · 1",
    );
    await expect(
      viewer
        .getByRole("group", { name: "Miniaturas de la selección" })
        .getByRole("button"),
    ).toHaveCount(19);
    await viewer
      .getByRole("button", { name: "Foto siguiente", exact: true })
      .click();
    await expect(viewer.getByRole("heading")).toHaveText(
      "Actividades del club · 2",
    );
    await page.keyboard.press("Escape");
    await expect(photos.first()).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const feature = page.locator("#foto-del-mes");
    await expect(feature.locator('[class*="plaque"]')).toContainText(
      "Hector Urizar",
    );
    await expect(feature.locator('[class*="mat"]')).toBeVisible();
  });
}

test("home activities remain scrollable without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 375, height: 900 },
  });
  const page = await context.newPage();
  await page.goto("/home");
  const wall = page.getByRole("group", {
    name: "Fotografías de actividades del club",
  });
  await expect(wall.getByRole("button")).toHaveCount(19);
  await expect(
    page.getByRole("button", { name: "Pausar carrusel" }),
  ).toHaveCount(0);
  expect(await wall.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(
    true,
  );
  await context.close();
});

test("home activities wrap native mobile swipes in both directions", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 850 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.goto("/home");
  const carousel = page.getByRole("region", {
    name: "Actividades del club",
    exact: true,
  });
  await carousel.scrollIntoViewIfNeeded();
  await expect(carousel).toHaveAttribute("data-loop", "ready");
  const wall = carousel.getByRole("group", {
    name: "Fotografías de actividades del club",
  });
  const span = await wall.evaluate(
    (el) =>
      el.firstElementChild!.firstElementChild!.getBoundingClientRect().width,
  );
  const client = await context.newCDPSession(page);
  for (const direction of [-1, 1, -1, 1]) {
    await wall.evaluate(
      (el, position) => {
        el.scrollLeft = position;
      },
      direction < 0 ? span * 2 - 100 : span / 2 + 100,
    );
    const box = (await wall.boundingBox())!;
    await client.send("Input.synthesizeScrollGesture", {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height / 2),
      xDistance: direction * 900,
      yDistance: 0,
      speed: 1800,
      gestureSourceType: "touch",
    });
    await expect
      .poll(() =>
        wall.evaluate((el) => {
          const w =
            el.firstElementChild!.firstElementChild!.getBoundingClientRect()
              .width;
          return el.scrollLeft >= w / 2 && el.scrollLeft < 2 * w;
        }),
      )
      .toBe(true);
    expect(
      await wall.evaluate((el) => {
        const viewport = el.getBoundingClientRect();
        return [...el.querySelectorAll("img")].some((image) => {
          const box = image.getBoundingClientRect();
          return box.right > viewport.left && box.left < viewport.right;
        });
      }),
    ).toBe(true);
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(carousel).toHaveAttribute("data-paused", "false");
  const position = await wall.evaluate((el) => el.scrollLeft);
  await expect
    .poll(() => wall.evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(position);
  await context.close();
});
