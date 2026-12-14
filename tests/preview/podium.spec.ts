import { expect, test } from "@playwright/test";
import { database, closeDatabase } from "../../src/shared/db";
import { publications } from "../../src/modules/publishing/schema";
import { reviewPublication } from "../../src/modules/publishing/service";
import { publicationActors, publicationEvent } from "../publication-fixture";
import { resetTestDatabase } from "../database";

// Seed only an isolated UI snapshot. Official publication is covered by publishing.spec.ts.
test.beforeEach(async () => {
  await resetTestDatabase();
  const [admin] = await publicationActors();
  const { event } = await publicationEvent(admin, 1, false);
  const { snapshot } = await reviewPublication(admin, event.id);
  const places = [1, 2, 3, 4, 5, null, null];
  snapshot.photos.forEach((photo, index) => {
    photo.place = places[index];
  });
  await database()
    .insert(publications)
    .values({ eventId: event.id, publishedBy: admin.id, snapshot });
});
test.afterAll(async () => {
  await resetTestDatabase();
  await closeDatabase();
});

for (const width of [375, 1280]) {
  test(`podium counts down through resolved places and stops at first place at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/api/publicaciones/*/fotos/*", (route) =>
      route.fulfill({
        path: "public/photographs/foto-del-mes-agosto-2026.jpg",
        contentType: "image/jpeg",
      }),
    );
    await page.goto("/home");
    await page.clock.install({ time: new Date("2026-12-01T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-12-01T00:00:01Z"));
    const trigger = page.getByRole("button", {
      name: "Ver podio de División Master",
      exact: true,
    });
    await trigger.click();
    const viewer = page.getByRole("dialog");
    const title = viewer.getByRole("heading");
    await expect(title).toHaveText("Obra 1-4");
    await expect(
      viewer.getByRole("button", { name: "Ver 3.º lugar", exact: true }),
    ).toBeEnabled();
    await expect(
      viewer.getByRole("button", { name: "Foto anterior", exact: true }),
    ).toBeDisabled();
    await page.clock.runFor(4000);
    await expect(title).toHaveText("Obra 1-4");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(
      viewer.getByRole("button", { name: "Reanudar podio" }),
    ).toBeVisible();
    await viewer.getByRole("button", { name: "Reanudar podio" }).click();
    await page.clock.runFor(1899);
    await expect(title).toHaveText("Obra 1-4");
    await page.clock.runFor(1);
    await expect(title).toHaveText("Obra 1-3");
    await viewer.getByRole("button", { name: "Pausar podio" }).click();
    await page.clock.runFor(6000);
    await expect(title).toHaveText("Obra 1-3");
    await viewer.getByRole("button", { name: "Reanudar podio" }).click();
    for (const name of ["Obra 1-2", "Obra 1-1", "Obra 1-0"]) {
      await page.clock.runFor(1900);
      await expect(title).toHaveText(name);
    }
    await expect(
      viewer.getByRole("button", { name: "Foto siguiente", exact: true }),
    ).toBeDisabled();
    await expect(
      viewer.getByRole("button", { name: "Reanudar podio" }),
    ).toBeDisabled();
    await page.clock.runFor(6000);
    await expect(title).toHaveText("Obra 1-0");
    await viewer.getByRole("button", { name: "Repetir podio" }).click();
    await expect(title).toHaveText("Obra 1-4");
    await viewer
      .getByRole("button", { name: "Ver 2.º lugar", exact: true })
      .click();
    await expect(title).toHaveText("Obra 1-1");
    await page.clock.runFor(4000);
    await expect(title).toHaveText("Obra 1-1");
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
    await expect(page.locator("body")).not.toHaveCSS("overflow", "hidden");
    await trigger.click();
    await expect(title).toHaveText("Obra 1-4");
    await expect(
      viewer.getByRole("button", { name: "Pausar podio" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}

test("podium pauses on hiding and tolerates unavailable photographs", async ({
  page,
}) => {
  await page.route("**/api/publicaciones/*/fotos/*", (route) => route.abort());
  await page.goto("/home");
  await page
    .getByRole("button", { name: "Ver podio de División Master", exact: true })
    .click();
  const viewer = page.getByRole("dialog");
  await expect(
    viewer.getByRole("img", {
      name: "Obra 1-4: fotografía no disponible",
      exact: true,
    }),
  ).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    viewer.getByRole("button", { name: "Reanudar podio" }),
  ).toBeVisible();
  await page.evaluate(() => {
    delete (document as unknown as { hidden?: boolean }).hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(
    viewer.getByRole("button", { name: "Reanudar podio" }),
  ).toBeVisible();
  await viewer
    .getByRole("button", { name: "Foto siguiente", exact: true })
    .click();
  await expect(viewer.getByRole("heading")).toHaveText("Obra 1-3");
  await expect(viewer).toContainText("Autor 1-3");
});

test("podium with a single awarded photo stays still and keeps empty places disabled", async ({
  page,
}) => {
  const [publication] = await database().select().from(publications);
  const photo = publication.snapshot.photos[0];
  await database()
    .update(publications)
    .set({
      snapshot: {
        ...publication.snapshot,
        photos: [photo],
        coverIds: [photo.id],
      },
    });
  await page.route("**/api/publicaciones/*/fotos/*", (route) =>
    route.fulfill({
      path: "public/photographs/foto-del-mes-agosto-2026.jpg",
      contentType: "image/jpeg",
    }),
  );
  await page.goto("/home");
  await page
    .getByRole("button", { name: "Ver podio de División Master", exact: true })
    .click();
  const viewer = page.getByRole("dialog");
  await expect(viewer.getByRole("heading")).toHaveText("Obra 1-0");
  await expect(
    viewer.getByRole("button", { name: "Reanudar podio" }),
  ).toBeDisabled();
  for (const place of [5, 4, 3, 2])
    await expect(
      viewer.getByRole("button", { name: `Ver ${place}.º lugar`, exact: true }),
    ).toBeDisabled();
  await viewer.getByRole("button", { name: "Repetir podio" }).click();
  await expect(viewer.getByRole("heading")).toHaveText("Obra 1-0");
  await expect(
    viewer.getByRole("group", { name: "Miniaturas de la selección" }),
  ).toHaveCount(0);
});
