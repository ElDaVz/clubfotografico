import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280]) {
  test(`presentation follows the filtered selection and controls its timer at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/galeria");
    await page.getByRole("button", { name: "A", exact: true }).click();
    const trigger = page.getByRole("button", {
      name: "Ver en presentación",
      exact: true,
    });
    await trigger.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => scrollY);
    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
    await trigger.click();
    const viewer = page.getByRole("dialog");
    const title = viewer.getByRole("heading");
    await expect(title).toHaveText("Línea de costa");
    await expect(viewer).toContainText("1 / 3");
    await expect(
      viewer.getByRole("group", { name: "Miniaturas de la selección" }),
    ).toHaveCount(0);
    await expect(viewer.getByRole("img")).toHaveCSS("object-fit", "contain");
    await page.clock.runFor(4999);
    await expect(title).toHaveText("Línea de costa");
    await page.clock.runFor(1);
    await expect(title).toHaveText("Constelación de gotas");
    await page.clock.runFor(4000);
    await viewer.getByRole("button", { name: "Foto siguiente" }).click();
    await expect(title).toHaveText("Flores frente al lago");
    await page.clock.runFor(4999);
    await expect(title).toHaveText("Flores frente al lago");
    await page.clock.runFor(1);
    await expect(title).toHaveText("Línea de costa");
    await viewer.getByRole("button", { name: "Pausar presentación" }).click();
    await page.clock.runFor(15000);
    await expect(title).toHaveText("Línea de costa");
    await page.keyboard.press("ArrowLeft");
    await expect(title).toHaveText("Flores frente al lago");
    await page.clock.runFor(6000);
    await expect(title).toHaveText("Flores frente al lago");
    await viewer.getByRole("button", { name: "Reanudar presentación" }).click();
    await page.clock.runFor(5000);
    await expect(title).toHaveText("Línea de costa");
    expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
    const bounds = (await viewer.boundingBox())!;
    expect(bounds.width).toBeLessThanOrEqual(width);
    expect(bounds.height).toBeLessThanOrEqual(900);
    await page.keyboard.press("Escape");
    await expect(viewer).toBeHidden();
    await expect(trigger).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(scrollBefore, 0);
    await page.clock.runFor(10000);
    await trigger.click();
    await expect(title).toHaveText("Línea de costa");
    await page.clock.runFor(4999);
    await expect(title).toHaveText("Línea de costa");
    await viewer.getByRole("button", { name: "Cerrar fotografía" }).click();
    await expect(trigger).toBeFocused();
    // Opening the regular ficha must neither play nor inherit presentation styling.
    await page
      .getByRole("button", { name: "Abrir Línea de costa", exact: true })
      .click();
    await expect(
      viewer.getByRole("button", { name: /presentación/ }),
    ).toHaveCount(0);
    await expect(
      viewer.getByRole("group", { name: "Miniaturas de la selección" }),
    ).toBeVisible();
    await page.clock.runFor(10000);
    await expect(title).toHaveText("Línea de costa");
  });
}

test("presentation pauses for visibility and motion changes without resuming itself", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/galeria");
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  await page
    .getByRole("button", { name: "Ver en presentación", exact: true })
    .click();
  const viewer = page.getByRole("dialog");
  const resume = viewer.getByRole("button", { name: "Reanudar presentación" });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(resume).toBeVisible();
  await page.clock.runFor(10000);
  await expect(viewer.getByRole("heading")).toHaveText("Hilos de cristal");
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.clock.runFor(10000);
  await expect(resume).toBeVisible();
  await resume.click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(resume).toBeVisible();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.runFor(10000);
  await expect(resume).toBeVisible();
  await expect(viewer.getByRole("heading")).toHaveText("Hilos de cristal");
});

test("reduced motion starts paused and failed photos do not interrupt presentation", async ({
  page,
}) => {
  await page.route("**/api/demo/gallery/club-02", (route) => route.abort());
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/galeria");
  await page.getByRole("button", { name: "A", exact: true }).click();
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T00:00:01Z"));
  const trigger = page.getByRole("button", {
    name: "Ver en presentación",
    exact: true,
  });
  await trigger.click();
  const viewer = page.getByRole("dialog");
  await expect(
    viewer.getByRole("button", { name: "Reanudar presentación" }),
  ).toBeVisible();
  await expect(viewer.getByRole("img")).toHaveAccessibleName(
    /fotografía no disponible/i,
  );
  await page.clock.runFor(10000);
  await expect(viewer.getByRole("heading")).toHaveText("Línea de costa");
  await page.keyboard.press("Escape");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await trigger.click();
  await expect(viewer.getByRole("img")).toHaveAccessibleName(
    /fotografía no disponible/i,
  );
  await page.clock.runFor(5000);
  await expect(viewer.getByRole("heading")).toHaveText("Constelación de gotas");
});
