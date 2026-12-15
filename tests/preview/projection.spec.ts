import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`projection preview shares revealed totals and round results at ${viewport.width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const judgingRequests: string[] = [];
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") browserErrors.push(message.text());
    });
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/judging"))
        judgingRequests.push(request.url());
    });
    await page.goto("/dev/proyeccion");
    const controls = page.getByRole("navigation", {
      name: "Escenarios de proyección",
    });
    const stage = page.getByRole("main");
    const total = stage.getByLabel("Total de la fotografía", { exact: true });
    await expect(total).toHaveText("12 de 15 puntos");
    await expect(
      stage.getByText("Total · Ronda 1", { exact: true }),
    ).toBeVisible();
    expect(
      await total.evaluate((element) =>
        parseFloat(getComputedStyle(element.querySelector("b")!).fontSize),
      ),
    ).toBeGreaterThanOrEqual(90);
    await expect(stage.locator('svg[viewBox="0 0 200 200"] line')).toHaveCount(
      15,
    );
    await expect(stage.locator('line[data-on="true"]')).toHaveCount(12);
    const photoBox = await stage.getByRole("img").boundingBox();
    const totalBox = await total.boundingBox();
    expect(photoBox!.x + photoBox!.width).toBeLessThan(totalBox!.x);
    await expect(stage.getByRole("button")).toHaveCount(0);
    await expect(stage.getByRole("link")).toHaveCount(0);
    await page
      .getByRole("combobox", { name: "Formato", exact: true })
      .selectOption("horizontal");
    await expect(stage.getByRole("img")).toHaveCSS("object-fit", "contain");
    await page.screenshot({
      path: testInfo.outputPath("projection-total.png"),
    });
    await controls
      .getByRole("button", { name: "Votación", exact: true })
      .click();
    await expect(total).toHaveCount(0);
    await expect(
      stage.getByLabel("2 de 3 votos confirmados", { exact: true }),
    ).toBeVisible();
    await controls
      .getByRole("button", { name: "Total revelado", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Ronda", exact: true })
      .selectOption("2");
    await expect(total).toHaveText("9 de 15 puntos");
    await expect(
      stage.getByText("Total · Ronda 2", { exact: true }),
    ).toBeVisible();
    await controls
      .getByRole("button", { name: "Desconexión", exact: true })
      .click();
    await expect(total).toHaveCount(0);
    await expect(
      stage.getByRole("heading", { name: "Reconectando…", exact: true }),
    ).toBeVisible();
    await expect(stage.getByRole("img")).toHaveCount(0);
    await controls
      .getByRole("button", { name: "Resultados", exact: true })
      .click();
    const results = stage.getByRole("region", {
      name: "Resultados de la ronda",
      exact: true,
    });
    await expect(
      results.getByRole("heading", { name: "Resultados", exact: true }),
    ).toBeVisible();
    for (const count of [1, 4, 6]) {
      await page
        .getByRole("combobox", { name: "Fotografías", exact: true })
        .selectOption(String(count));
      await expect(results.getByRole("figure")).toHaveCount(count);
      await expect(
        results.getByLabel("Total de la ronda", { exact: true }),
      ).toHaveCount(count);
      await expect
        .poll(() =>
          results
            .getByRole("img")
            .evaluateAll((images) =>
              images.every(
                (image) => (image as HTMLImageElement).naturalWidth > 0,
              ),
            ),
        )
        .toBe(true);
      const bounds = await stage.evaluate((element) => {
        const stageBox = element.getBoundingClientRect();
        return [...element.querySelectorAll("figure")].map((figure) => {
          const image = figure.querySelector("img")!;
          const caption = figure.querySelector("figcaption")!;
          const figureBox = figure.getBoundingClientRect();
          const imageBox = image.getBoundingClientRect();
          const captionBox = caption.getBoundingClientRect();
          const position = figure.querySelector(
            '[aria-label^="Posición de ronda:"]',
          )!;
          const score = caption.querySelector("strong")!;
          return {
            fits: figureBox.bottom <= stageBox.bottom + 1,
            imageHeight: image.getBoundingClientRect().height,
            imageWithinTile:
              imageBox.left >= figureBox.left - 1 &&
              imageBox.top >= figureBox.top - 1 &&
              imageBox.right <= figureBox.right + 1 &&
              imageBox.bottom <= figureBox.bottom + 1,
            captionOverPhoto:
              captionBox.top <= imageBox.bottom &&
              captionBox.bottom >= imageBox.top,
            cardBorder: getComputedStyle(figure).borderWidth,
            cardBackground: getComputedStyle(figure).backgroundColor,
            positionOverlay: getComputedStyle(position).position,
            scoreOverlay: getComputedStyle(score).position,
            scoreSize: parseFloat(getComputedStyle(score).fontSize),
            objectFit: getComputedStyle(image).objectFit,
          };
        });
      });
      for (const result of bounds) {
        expect(result.fits).toBe(true);
        expect(result.imageWithinTile).toBe(true);
        expect(result.captionOverPhoto).toBe(true);
        expect(result.cardBorder).toBe("0px");
        expect(result.cardBackground).toBe("rgba(0, 0, 0, 0)");
        expect(result.positionOverlay).toBe("absolute");
        expect(result.scoreOverlay).toBe("absolute");
        expect(result.imageHeight).toBeGreaterThan(30);
        expect(result.scoreSize).toBeGreaterThanOrEqual(32);
        expect(result.objectFit).toBe("contain");
      }
    }
    await expect(
      results.getByText("Empate", { exact: true }).first(),
    ).toBeVisible();
    await expect(results.getByText("Clasificada", { exact: true })).toHaveCount(
      0,
    );
    await page.getByLabel("Decisión confirmada", { exact: true }).check();
    await expect(
      results.getByText("Resultado confirmado", { exact: true }),
    ).toBeVisible();
    await expect(
      results.getByText("Clasificada", { exact: true }).first(),
    ).toBeVisible();
    expect(
      await results.getByRole("figure").evaluateAll((figures) =>
        figures.every((figure) => {
          const photo = figure.querySelector("img")!.getBoundingClientRect();
          const caption = figure
            .querySelector("figcaption")!
            .getBoundingClientRect();
          return photo.top < caption.bottom && photo.bottom > caption.top;
        }),
      ),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("projection-results.png"),
    });
    expect(
      await results
        .locator('[aria-label^="Posición de ronda:"]')
        .evaluateAll((labels) =>
          labels.every((label) => {
            const box = label.getBoundingClientRect();
            return (
              document.elementFromPoint(
                box.left + 2,
                box.top + box.height / 2,
              ) === label &&
              document.elementFromPoint(
                box.right - 2,
                box.top + box.height / 2,
              ) === label
            );
          }),
        ),
    ).toBe(true);
    await page
      .getByRole("combobox", { name: "Fotografías", exact: true })
      .selectOption("1");
    await expect(
      results.getByText("1.º puesto", { exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight,
      ),
    ).toBe(true);
    expect(
      await results.evaluate(
        (element) => getComputedStyle(element).animationName,
      ),
    ).toBe("none");
    await controls.getByRole("button", { name: "Espera", exact: true }).click();
    await expect(
      stage.getByRole("heading", { name: "Una mirada. Muchas historias." }),
    ).toBeVisible();
    expect(judgingRequests).toEqual([]);
    expect(browserErrors).toEqual([]);
  });
}

test("projection keeps the photo, dial and vote indicators inside a mobile viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dev/proyeccion");
  const stage = page.getByRole("main");
  const total = stage.getByLabel("Total de la fotografía", { exact: true });
  await expect(total).toHaveText("12 de 15 puntos");
  for (const format of ["vertical", "horizontal"]) {
    await page
      .getByRole("combobox", { name: "Formato", exact: true })
      .selectOption(format);
    await expect(stage.getByRole("img")).toHaveJSProperty("complete", true);
    const fits = await stage.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [...element.querySelectorAll("img, svg, p")].every((child) => {
        const rect = child.getBoundingClientRect();
        return (
          rect.left >= box.left - 1 &&
          rect.right <= box.right + 1 &&
          rect.top >= box.top - 1 &&
          rect.bottom <= box.bottom + 1
        );
      });
    });
    expect(fits).toBe(true);
  }
  await page.getByRole("button", { name: "Votación", exact: true }).click();
  await expect(total).toHaveCount(0);
  const votes = stage.getByLabel("2 de 3 votos confirmados", { exact: true });
  await expect(votes.locator('svg[data-on="true"]')).toHaveCount(2);
  await expect(stage.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "25",
  );
  await page.getByRole("button", { name: "Espera", exact: true }).click();
  await expect(
    stage.getByRole("img", { name: "Club Fotográfico Quetzaltenango" }),
  ).toBeVisible();
  expect(
    await stage
      .locator("svg")
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
  await page.getByRole("button", { name: "Resultados", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Fotografías", exact: true })
    .selectOption("40");
  for (const index of [0, 3]) {
    await page
      .getByRole("combobox", { name: "Página", exact: true })
      .selectOption({ value: String(index) });
    const fits = await stage.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return [...element.querySelectorAll("figure, figcaption, img")].every(
        (child) => {
          const rect = child.getBoundingClientRect();
          return (
            rect.left >= box.left - 1 &&
            rect.right <= box.right + 1 &&
            rect.top >= box.top - 1 &&
            rect.bottom <= box.bottom + 1
          );
        },
      );
    });
    expect(fits).toBe(true);
  }
});

test("reveal counts up once and reduced motion immediately completes an ongoing count", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/dev/proyeccion");
  const stage = page.getByRole("main");
  const total = stage.getByLabel("Total de la fotografía", { exact: true });
  await expect(total).toHaveText("12 de 15 puntos");
  await page
    .getByRole("combobox", { name: "Ronda", exact: true })
    .selectOption("2");
  await expect
    .poll(async () => Number(await total.locator("b").textContent()), {
      intervals: [20],
    })
    .toBeLessThan(9);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(total).toHaveText("9 de 15 puntos");
  expect(
    await stage
      .locator('line[data-on="true"]')
      .first()
      .evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
});

test("forty-photo results keep six-photo pages, global ties and confirmed outcomes", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dev/proyeccion");
  await page.getByRole("button", { name: "Resultados", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Fotografías", exact: true })
    .selectOption("40");
  const results = page.getByRole("region", { name: "Resultados de la ronda" });
  const pager = page.getByRole("combobox", { name: "Página", exact: true });
  await expect(
    results.getByText("Pendiente de confirmación", { exact: true }),
  ).toBeVisible();
  const pageSizes = [6, 6, 6, 6, 6, 6, 4];
  const firstPositions = [1, 2, 2, 14, 14, 26, 26];
  for (const [index, size] of pageSizes.entries()) {
    await pager.selectOption({ value: String(index) });
    await expect(
      results.getByText(`Página ${index + 1} de 7 · 40 fotografías`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(results.getByRole("figure")).toHaveCount(size);
    const first = results.getByRole("figure").first();
    await expect(
      first.getByLabel(`Posición de ronda: ${firstPositions[index]}`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(results.getByText("Clasificada", { exact: true })).toHaveCount(
      0,
    );
  }
  await pager.selectOption({ value: "0" });
  await page.getByLabel("Decisión confirmada", { exact: true }).check();
  await expect(results.locator('figure[data-emphasis="true"]')).toHaveCount(6);
  await pager.selectOption({ value: "4" });
  await expect(results.locator('figure[data-emphasis="true"]')).toHaveCount(1);
  await expect(results.locator('figure[data-muted="true"]')).toHaveCount(5);
  await pager.selectOption({ value: "6" });
  await expect(results.getByText("Clasificada", { exact: true })).toHaveCount(
    0,
  );
  await expect(results.locator('figure[data-muted="true"]')).toHaveCount(4);
  await page.screenshot({
    path: testInfo.outputPath("projection-last-page.png"),
  });
  await page.getByRole("button", { name: "Desconexión", exact: true }).click();
  await expect(page.getByRole("main").getByRole("figure")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("img")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Reconectando…", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Acceso no disponible", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Proyección no disponible",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Abre de nuevo la proyección desde administración.",
  );
  await page.getByRole("button", { name: "Resultados", exact: true }).click();
  await expect(
    results.getByText("Página 7 de 7 · 40 fotografías", { exact: true }),
  ).toBeVisible();
});

test("result confirmation preserves photo nodes and does not restart entrance animations", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/dev/proyeccion");
  await page.getByRole("button", { name: "Resultados", exact: true }).click();
  const first = page.getByRole("figure").first();
  const photo = await first.getByRole("img").elementHandle();
  const start = await first.evaluate(async (element) => {
    const animation = element.getAnimations()[0];
    await animation.finished;
    return animation.startTime;
  });
  await page.getByLabel("Decisión confirmada", { exact: true }).check();
  await expect(first).toHaveAttribute("data-emphasis", "true");
  expect(await photo!.evaluate((element) => element.isConnected)).toBe(true);
  expect(
    await first.evaluate(
      (element) =>
        element
          .getAnimations()
          .find((animation) => animation instanceof CSSAnimation)?.startTime,
    ),
  ).toBe(start);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(
    await first.evaluate((element) => getComputedStyle(element).animationName),
  ).toBe("none");
  expect(
    await first.evaluate(
      (element) => getComputedStyle(element).transitionDuration,
    ),
  ).toBe("0s");
});
