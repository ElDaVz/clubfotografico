import { expect, test } from "@playwright/test";

for (const width of [375, 1041, 1280])
  test(`the real annual archive is available at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/fotos-del-ano");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Fotos del año.",
    );
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await expect(
      page
        .getByRole("link", { name: "Fotos del año", exact: true })
        .filter({ visible: true }),
    ).toHaveCount(width === 375 ? 0 : 1);
    const categories = page.getByRole("navigation", {
      name: "Categorías de Fotos del año",
    });
    const expectedCounts = [8, 8, 1];
    for (const [index, name] of [
      "Color",
      "Blanco y negro",
      "Master Shot",
    ].entries()) {
      await categories.getByRole("link", { name, exact: true }).click();
      const archive = page.getByRole("region", {
        name: `Archivo · ${name}`,
        exact: true,
      });
      await expect(archive.getByRole("article")).toHaveCount(
        expectedCounts[index],
      );
      const image = archive.getByRole("img").first();
      await image.scrollIntoViewIfNeeded();
      await expect(image).toHaveAttribute(
        "src",
        /\/photographs\/annual\/.*\.webp/,
      );
    }
    await page.goto("/fotos-del-ano?categoria=master-shot&muestra=1");
    await expect(page.getByRole("article")).toHaveCount(1);
    await expect(page.getByRole("complementary")).toHaveCount(0);
    await page.goto("/fotos-del-ano?categoria=inexistente");
    await expect(
      categories.getByRole("link", { name: "Color", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
