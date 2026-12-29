import { expect, test, type Page } from "@playwright/test";

async function swipe(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

for (const width of [375, 1280])
  test(`photo viewer inspects, zooms and navigates a filtered collection at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/galeria");
    await page.getByRole("button", { name: "A", exact: true }).click();
    const trigger = page.getByRole("button", {
      name: "Abrir Línea de costa",
      exact: true,
    });
    await trigger.click();
    const viewer = page.getByRole("dialog");
    const stage = viewer.getByRole("group", {
      name: "Fotografía ampliada",
      exact: true,
    });
    const image = stage.getByRole("img");
    await expect
      .poll(() =>
        image.evaluate((element: HTMLImageElement) => element.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(image).toHaveCSS("object-fit", "contain");
    await expect(
      viewer
        .getByRole("group", { name: "Miniaturas de la selección" })
        .getByRole("button"),
    ).toHaveCount(3);
    if (width === 375) {
      const details = viewer.getByRole("button", {
        name: "Mostrar detalles",
        exact: true,
      });
      await expect(details).toHaveAttribute("aria-expanded", "false");
      await details.click();
      await expect(
        viewer.getByRole("button", { name: "Ocultar detalles", exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
    }
    await expect(
      viewer.getByText("Orientación", { exact: true }),
    ).toBeVisible();
    await expect(viewer.getByText("Vertical", { exact: true })).toBeVisible();
    await viewer
      .getByRole("button", { name: "Ampliar fotografía", exact: true })
      .click();
    await expect(stage).toHaveAttribute("data-zoom", "2.4");
    await viewer
      .getByRole("button", { name: "Foto siguiente", exact: true })
      .click();
    await expect(viewer.getByRole("heading")).toHaveText(
      "Constelación de gotas",
    );
    await expect(stage).toHaveAttribute("data-zoom", "1");
    await page.keyboard.press("ArrowLeft");
    await expect(viewer.getByRole("heading")).toHaveText("Línea de costa");
    const box = (await stage.boundingBox())!;
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await swipe(
      page,
      { x: center.x + 60, y: center.y },
      { x: center.x - 60, y: center.y },
    );
    await expect(viewer.getByRole("heading")).toHaveText(
      "Constelación de gotas",
    );
    await expect
      .poll(() =>
        image.evaluate(
          (element: HTMLImageElement) =>
            element.complete && element.naturalWidth > 0,
        ),
      )
      .toBe(true);
    await page.mouse.dblclick(center.x, center.y);
    await expect(stage).toHaveAttribute("data-zoom", "2.4");
    await swipe(page, center, { x: center.x - 120, y: center.y });
    await expect(viewer.getByRole("heading")).toHaveText(
      "Constelación de gotas",
    );
    await expect(stage).toHaveAttribute("data-zoom", "2.4");
    await viewer
      .getByRole("button", { name: "Restablecer ampliación", exact: true })
      .click();
    await page.screenshot({ path: testInfo.outputPath("photo-viewer.png") });
    await swipe(page, center, { x: center.x, y: center.y + 150 });
    await expect(viewer).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await expect
      .poll(() => page.evaluate(() => document.body.style.overflow))
      .not.toBe("hidden");
    await expect(
      page.getByRole("button", { name: "A", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });

test("home preview and Foto del mes open their own photo collections", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/home");
  const preview = page.getByRole("region", {
    name: "Galería del mes",
    exact: true,
  });
  const viewer = page.getByRole("dialog");
  // A click before the page becomes interactive is lost, so try until it opens.
  await expect(async () => {
    await preview
      .getByRole("button", { name: /^Abrir / })
      .first()
      .click({ timeout: 1000 });
    await expect(viewer).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15000 });
  await expect(
    viewer
      .getByRole("group", { name: "Miniaturas de la selección" })
      .getByRole("button"),
  ).toHaveCount(7);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", {
      name: "Ampliar Foto del mes · Agosto 2026",
      exact: true,
    })
    .click();
  await expect(viewer.getByRole("heading")).toHaveText(
    "Foto del mes · Agosto 2026",
  );
  await expect(viewer).toContainText("Hector Urizar");
  await expect(
    viewer.getByRole("button", { name: /Foto anterior|Foto siguiente/ }),
  ).toHaveCount(0);
  await page.keyboard.press("Escape");
});

test("photo viewer retains metadata after media failure and closes without trapping focus", async ({
  page,
}) => {
  await page.route("**/api/demo/gallery/club-02", (route) => route.abort());
  await page.goto("/galeria");
  await page
    .getByRole("button", { name: "Abrir Línea de costa", exact: true })
    .click();
  const viewer = page.getByRole("dialog");
  await expect(
    viewer.getByRole("group", { name: "Fotografía ampliada" }).getByRole("img"),
  ).toHaveAccessibleName(/fotografía no disponible/);
  await expect(viewer.getByRole("heading")).toHaveText("Línea de costa");
  await expect(
    viewer.getByRole("button", { name: "Ampliar fotografía", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(viewer.getByRole("heading")).toHaveText(
    "Un instante en la copa",
  );
  await viewer
    .getByRole("button", { name: "Cerrar fotografía", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Abrir Línea de costa", exact: true }),
  ).toBeFocused();
});
