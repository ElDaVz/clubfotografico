import { expect, test } from "@playwright/test";

for (const width of [375, 834, 1280, 1920]) {
  test(`public header and gallery typography agree at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const states = [];
    for (const route of ["/home", "/galeria"]) {
      await page.goto(route);
      await page.evaluate(() => document.fonts.ready);
      const header = page.locator("header").first();
      if (width <= 1040)
        await header.getByRole("button", { name: "Menú", exact: true }).click();
      const navigation = header.getByRole("navigation", {
        name: "Navegación principal",
      });
      await expect(
        navigation.getByRole("link", { name: "Ingresar", exact: true }),
      ).toBeVisible();
      const title =
        route === "/home"
          ? page.locator("#gallery-title")
          : page.getByRole("heading", { level: 1 });
      states.push({
        header: await header.evaluate((element) => {
          const css = getComputedStyle(element);
          return {
            position: css.position,
            background: css.backgroundColor,
            border: css.borderBottom,
            height: element.getBoundingClientRect().height,
          };
        }),
        logo: await header
          .locator(".brand-logo")
          .evaluate((element) => element.getBoundingClientRect().width),
        login: await navigation
          .getByRole("link", { name: "Ingresar", exact: true })
          .evaluate((element) => {
            const css = getComputedStyle(element);
            return {
              background: css.backgroundColor,
              color: css.color,
              font: css.font,
            };
          }),
        title: await title.evaluate((element) => {
          const css = getComputedStyle(element),
            em = getComputedStyle(element.querySelector("em")!);
          return {
            text: element.textContent,
            font: css.font,
            color: css.color,
            italic: em.fontStyle,
            emphasis: em.color,
          };
        }),
      });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(states[0]).toEqual(states[1]);
    expect(states[0].header.background).toBe("rgb(248, 248, 248)");
    expect(states[0].header.position).toBe(
      width <= 1200 ? "sticky" : "relative",
    );
  });
}
