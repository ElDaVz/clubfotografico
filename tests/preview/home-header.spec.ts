import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280, 1920]) {
  test(`home navigation and enlarged photograph remain usable at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/home");
    const header = page.locator("header");
    await expect(header.locator(".brand-logo")).toBeVisible();
    if (width <= 1040)
      await header.getByRole("button", { name: "Menú", exact: true }).click();
    const navigation = header.getByRole("navigation", {
      name: "Navegación principal",
    });
    await expect(navigation).toBeVisible();
    for (const label of [
      "Inicio",
      "Agenda",
      "Foto del mes",
      "Ganadores del mes",
      "Galería del mes",
      "Fotos del año",
      "Sobre nosotros",
      "Contacto",
      "Ingresar",
    ]) {
      const link = navigation.getByRole("link", { name: label, exact: true });
      await expect(link).toBeVisible();
      await link.scrollIntoViewIfNeeded();
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(
        await link.evaluate((element) => {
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
    await navigation
      .getByRole("link", { name: "Ingresar", exact: true })
      .click();
    await expect(page).toHaveURL(/\/ingresar$/);
    await page.goto("/home");
    await expect(
      page.getByRole("region", { name: "Presentación del club", exact: true }),
    ).toHaveCount(0);
    const photo = page.locator("#foto-del-mes img");
    await expect
      .poll(() =>
        photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    expect((await photo.boundingBox())!.width).toBeGreaterThan(
      width >= 1280 ? 400 : 200,
    );
    expect(
      (await header.locator(".brand-logo").boundingBox())!.width,
    ).toBeLessThanOrEqual(128);
    const closing = page.locator("#contacto").locator("..");
    const brand = closing.locator(".brand");
    await expect(brand).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(
      closing.getByText("Un espacio para nuestra mirada."),
    ).toHaveCSS("text-align", "center");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.locator("#foto-del-mes").screenshot({
      path: testInfo.outputPath("enlarged-photo.png"),
      animations: "disabled",
    });
  });
}
