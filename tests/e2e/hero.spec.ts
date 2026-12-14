import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280]) {
  test(`photographic home follows the reviewed section order at ${width}px`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/home");
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Foto del mes.",
    );
    await expect(page.locator("[data-hero-title]")).toHaveCount(0);
    await expect(page.locator("#inicio")).toHaveCount(0);
    await expect(page.locator("#foto-del-mes img")).toHaveCSS(
      "object-fit",
      "contain",
    );
    await expect(
      page.locator("#sobre-nosotros #ganadores-del-mes"),
    ).toHaveCount(1);
    await expect(page.locator("#sobre-nosotros + #galeria")).toHaveCount(1);
    const community = page.getByRole("region", { name: "Nuestra comunidad" });
    const carousel = community.getByRole("region", {
      name: "Actividades del club",
      exact: true,
    });
    const contact = page.locator("#contacto");
    const ordered = await page.evaluate(() => {
      const nodes = [
        document.querySelector("#foto-del-mes")!,
        document.querySelector("#sobre-nosotros")!,
        document.querySelector("#galeria")!,
        document.querySelector('[aria-labelledby="community-title"]')!,
        document.querySelector("#contacto")!,
      ];
      return nodes
        .slice(1)
        .every((node, index) =>
          Boolean(
            nodes[index].compareDocumentPosition(node) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        );
    });
    expect(ordered).toBe(true);
    expect((await carousel.boundingBox())!.y).toBeLessThan(
      (await contact.boundingBox())!.y,
    );
    const about = await page.locator("#about-title").boundingBox();
    const winners = await page.locator("#ganadores-del-mes").boundingBox();
    if (width > 860)
      expect(winners!.x).toBeGreaterThan(about!.x + about!.width);
    else expect(winners!.y).toBeGreaterThan(about!.y + about!.height);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width <= 1040)
      await page
        .locator("header")
        .getByRole("button", { name: "Menú", exact: true })
        .click();
    await page
      .locator("header")
      .getByRole("link", { name: "Sobre nosotros", exact: true })
      .click();
    await expect(page).toHaveURL(/#sobre-nosotros$/);
    await page.locator("#sobre-nosotros").screenshot({
      path: testInfo.outputPath("about-and-winners.png"),
      animations: "disabled",
    });
    expect(errors).toEqual([]);
  });
}

test("home sharing metadata uses the institutional image and a real local asset", async ({
  page,
  request,
}) => {
  await page.goto("/home");
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Club Fotográfico Quetzaltenango",
  );
  const image = page.locator('meta[property="og:image"]');
  await expect(image).toHaveAttribute(
    "content",
    /^https?:\/\/.*\/brand\/club-social\.png$/,
  );
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
    "content",
    "1200",
  );
  await expect(
    page.locator('meta[property="og:image:height"]'),
  ).toHaveAttribute("content", "630");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
    "content",
    "summary_large_image",
  );
  const response = await request.get("/brand/club-social.png");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toContain("image/png");
  const bytes = await response.body();
  expect(bytes.readUInt32BE(16)).toBe(1200);
  expect(bytes.readUInt32BE(20)).toBe(630);
});
