import { expect, test, type Locator } from "@playwright/test";
import sharp from "sharp";

async function reveal(feature: Locator, progress: number) {
  await feature.evaluate((element, value) => {
    window.scrollTo({
      top:
        element.getBoundingClientRect().top +
        window.scrollY +
        (element.clientHeight - window.innerHeight) * value,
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
}

async function seek(reticle: Locator, time: number) {
  await reticle.evaluate((element, currentTime) => {
    const animation = element.getAnimations()[0];
    animation.pause();
    animation.currentTime = currentTime;
  }, time);
}

for (const width of [375, 1280]) {
  for (const shape of [
    { name: "landscape", width: 900, height: 600 },
    { name: "portrait", width: 600, height: 900 },
    { name: "square", width: 600, height: 600 },
  ]) {
    test(`focus stays aligned with a ${shape.name} photo at ${width}px`, async ({
      page,
    }, testInfo) => {
      const image = await sharp({
        create: {
          width: shape.width,
          height: shape.height,
          channels: 3,
          background: "#343a32",
        },
      })
        .jpeg()
        .toBuffer();
      await page.route("**/photographs/foto-del-mes-agosto-2026.jpg", (route) =>
        route.fulfill({ contentType: "image/jpeg", body: image }),
      );
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.goto("/home");
      const feature = page.locator("#foto-del-mes");
      const photo = feature.getByRole("img");
      const layer = feature.locator("[data-focus-layer]");
      const reticle = layer.locator("span");
      await expect
        .poll(() =>
          photo.evaluate((element: HTMLImageElement) => element.naturalWidth),
        )
        .toBe(shape.width);
      await expect(feature).toHaveAttribute("data-reveal", "true");
      await reveal(feature, 0.9);
      await expect(layer).toHaveAttribute("data-running", "false");
      await expect(reticle).toBeHidden();
      await reveal(feature, 0.96);
      await expect(layer).toHaveAttribute("data-running", "true");
      await expect(layer).toHaveAttribute("aria-hidden", "true");
      await expect(layer).toHaveCSS("pointer-events", "none");
      await expect(reticle).toHaveCSS("animation-duration", "5s");
      await expect(reticle).toHaveCSS("animation-iteration-count", "infinite");
      const bounds = (await photo.boundingBox())!;
      const overlayBounds = (await layer.boundingBox())!;
      expect(bounds.width / bounds.height).toBeCloseTo(
        shape.width / shape.height,
        2,
      );
      expect(overlayBounds).toEqual(bounds);
      await expect(photo).toHaveCSS("object-fit", "contain");
      for (const time of [0, 1500, 2600, 5100]) {
        await seek(reticle, time);
        const box = (await reticle.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(bounds.x);
        expect(box.y).toBeGreaterThanOrEqual(bounds.y);
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
        expect(box.y + box.height).toBeLessThanOrEqual(
          bounds.y + bounds.height,
        );
        if (time === 2600) {
          await expect(reticle).toHaveCSS(
            "border-top-color",
            "rgb(46, 158, 79)",
          );
          expect(box.x + box.width / 2).toBeCloseTo(
            bounds.x + bounds.width / 2,
            0,
          );
          expect(box.y + box.height / 2).toBeCloseTo(
            bounds.y + bounds.height / 2,
            0,
          );
          await page.screenshot({
            path: testInfo.outputPath("focus-confirmed.png"),
          });
        }
        if (time === 5100)
          await expect(reticle).toHaveCSS(
            "border-top-color",
            "rgb(232, 100, 27)",
          );
      }
      await reveal(feature, 0.5);
      await expect(layer).toHaveAttribute("data-running", "false");
      await expect(reticle).toHaveCSS("animation-name", "none");
      await reveal(feature, 1);
      await expect(layer).toHaveAttribute("data-running", "true");
      await page.locator("#ganadores-del-mes").scrollIntoViewIfNeeded();
      await expect(layer).toHaveAttribute("data-running", "false");
      await reveal(feature, 1);
      await expect(layer).toHaveAttribute("data-running", "true");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(reticle).toBeHidden();
      await expect(reticle).toHaveCSS("animation-name", "none");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    });
  }
}

test("focus suspends in a hidden document and is disabled when the viewport needs static layout", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/home");
  const feature = page.locator("#foto-del-mes");
  const layer = feature.locator("[data-focus-layer]");
  await expect(feature).toHaveAttribute("data-reveal", "true");
  await reveal(feature, 1);
  await expect(layer).toHaveAttribute("data-running", "true");
  // Drive the browser's visibility event without depending on desktop window focus.
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await expect(layer).toHaveAttribute("data-running", String(!hidden));
  }
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(feature).toHaveAttribute("data-reveal", "false");
  await expect(layer).toHaveAttribute("data-running", "false");
  await expect(layer.locator("span")).toBeHidden();
});

for (const width of [375, 834, 1280]) {
  test(`aperture waits for initialization without flashing the full photo at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    let releaseScripts!: () => void;
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await scriptsReady;
      await route.continue();
    });
    try {
      await page.goto("/home", { waitUntil: "commit" });
      const feature = page.locator("#foto-del-mes");
      const composition = feature.locator("figure");
      await expect(feature).not.toHaveAttribute("data-ready");
      await expect(composition).toHaveCSS("visibility", "hidden");
      releaseScripts();
      await expect(feature).toHaveAttribute("data-ready", "true");
      await expect(feature).toHaveAttribute("data-reveal", "true");
      await expect(composition).toHaveCSS("visibility", "visible");
      await expect
        .poll(() =>
          feature.evaluate((element) =>
            element.style.getPropertyValue("--reveal"),
          ),
        )
        .toBe("0");
      await reveal(feature, 0.5);
      await page.reload();
      await expect(feature).toHaveAttribute("data-ready", "true");
      await expect(composition).toHaveCSS("visibility", "visible");
      await expect
        .poll(() =>
          feature.evaluate((element) =>
            Number(element.style.getPropertyValue("--reveal")),
          ),
        )
        .toBeCloseTo(0.5, 1);
    } finally {
      releaseScripts();
    }
  });
}

test("hero words enter without blur and the eyes respect motion and visibility", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/home");
  const title = page.getByRole("heading", {
    name: "Compartiendo lo que nuestros ojos ven.",
    exact: true,
  });
  await expect(title).toBeVisible();
  const root = page.locator("[data-hero-title]");
  await expect(root).toHaveAttribute("data-calibrated", "true");
  const words = title.locator(":scope > span > span > span");
  await expect(words).toHaveCount(6);
  const frames = await words.evaluateAll((elements) =>
    elements.map((element) => ({
      delay: getComputedStyle(element).animationDelay,
      duration: getComputedStyle(element).animationDuration,
      properties: element
        .getAnimations()
        .flatMap((animation) =>
          (animation.effect as KeyframeEffect)
            .getKeyframes()
            .flatMap((frame) => Object.keys(frame)),
        ),
    })),
  );
  expect(frames.map((frame) => Number.parseFloat(frame.delay))).toEqual([
    0.25, 0.34, 0.43, 0.52, 0.61, 0.7,
  ]);
  for (const frame of frames) {
    expect(frame.duration).toBe("1s");
    expect(frame.properties).toContain("transform");
    expect(frame.properties).not.toContain("filter");
  }
  await expect(root).toHaveAttribute("data-running", "true");
  await page.mouse.move(10, 10);
  await expect
    .poll(() =>
      root
        .locator("[data-hero-eye]")
        .first()
        .evaluate((eye) => eye.style.getPropertyValue("--ht-px")),
    )
    .not.toBe("");
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await expect(root).toHaveAttribute("data-running", String(!hidden));
  }
  await page.locator("#sobre-nosotros").scrollIntoViewIfNeeded();
  await expect(root).toHaveAttribute("data-running", "false");
  await title.scrollIntoViewIfNeeded();
  await expect(root).toHaveAttribute("data-running", "true");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(root).toHaveAttribute("data-running", "false");
  for (const word of await words.all()) {
    await expect(word).toHaveCSS("animation-name", "none");
    await expect(word).toHaveCSS("transform", "none");
  }
  for (const eye of await root.locator("[data-hero-eye]").all()) {
    expect(
      await eye.evaluate((element) =>
        element.style.getPropertyValue("--ht-px"),
      ),
    ).toBe("0px");
    expect(
      await eye.evaluate((element) =>
        element.style.getPropertyValue("--ht-py"),
      ),
    ).toBe("0px");
  }
});

test("archival photograph remains visible without JavaScript", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL,
    viewport: { width: 1280, height: 900 },
  });
  try {
    const page = await context.newPage();
    await page.goto("/home");
    const feature = page.locator("#foto-del-mes");
    await expect(feature.getByRole("img")).toBeVisible();
    await expect(feature.locator("figure")).toHaveCSS("visibility", "visible");
    await expect(
      feature.getByRole("heading", { name: "Foto del mes." }),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
