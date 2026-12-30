import { expect, test } from "@playwright/test";

for (const width of [375, 1280])
  test(`home links to the real annual archive and keeps accent copy readable at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/home");
    const annual = page.getByRole("region", { name: "Fotos del año" });
    expect(
      await page.locator("#galeria").evaluate((gallery) => {
        const annualSection = document.querySelector("#fotos-del-ano");
        return Boolean(
          annualSection &&
            gallery.compareDocumentPosition(annualSection) &
              Node.DOCUMENT_POSITION_FOLLOWING,
        );
      }),
    ).toBe(true);
    await expect(
      annual.getByRole("heading", { name: "Fotos del año" }),
    ).toBeVisible();
    const annualLink = annual.getByRole("link", {
      name: /Ver las fotos del año/,
    });
    await expect(annualLink).toHaveAttribute("href", "/fotos-del-ano");
    await annualLink.click();
    await expect(page).toHaveURL(/\/fotos-del-ano/);
    await expect(page.getByRole("article")).toHaveCount(9);
    await page.goto("/home");
    await expect(
      page.getByRole("heading", { name: /Una misma pasión/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Ganadores del mes/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Nuestra comunidad/ }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

test("annual collage spreads using the podium hover motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/home#fotos-del-ano");
  const collage = page.getByRole("link", {
    name: "Explorar las fotos del año",
  });
  const cards = collage.locator("span[data-index]");
  const secondCard = cards.nth(1);
  const before = await secondCard.evaluate((element) =>
    parseFloat(getComputedStyle(element).marginLeft),
  );
  await collage.hover();
  await expect
    .poll(() =>
      secondCard.evaluate((element) =>
        parseFloat(getComputedStyle(element).marginLeft),
      ),
    )
    .toBeGreaterThan(before);
  await expect(secondCard).toHaveCSS(
    "transition-property",
    "transform, margin-left",
  );
});

for (const width of [320, 390, 860])
  test(`the decorative year stays clear of the annual link at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/home");
    const annual = page.getByRole("region", { name: "Fotos del año" });
    const link = await annual
      .getByRole("link", { name: /Ver las fotos del año/ })
      .boundingBox();
    const year = await annual.getByText("2026", { exact: true }).boundingBox();
    expect(year!.y).toBeGreaterThanOrEqual(link!.y + link!.height);
  });
