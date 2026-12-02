import { expect, test } from "@playwright/test";
import sharp from "sharp";
import type { JudgingView } from "../../src/modules/judging/service";

// Presentation-only coverage with synthetic responses. Real authorization,
// persistence and panel continuity are exercised in judging.spec.ts.
test("monthly projection fits desktop/phone, preserves compositions and switches from candidates to inspection and winner", async ({
  page,
}, testInfo) => {
  const eventId = "00000000-0000-4000-8000-000000000010";
  const candidates = [1, 2, 3, 4].map((n) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    label: `Candidata ${n}`,
  }));
  const view: JudgingView = {
    eventId,
    state: "active",
    revision: 1,
    division: null,
    theme: "",
    category: null,
    photo: null,
    progress: 0,
    results: null,
    round: null,
    confirmed: 0,
    bubbles: [],
    judge: null,
    myVote: null,
    admin: null,
    monthly: {
      candidates,
      focusedId: candidates[0].id,
      inspecting: false,
      winnerId: null,
    },
  };
  await page.route(`**/api/judging/${eventId}`, (route) =>
    route.fulfill({ json: view }),
  );
  for (const [i, candidate] of candidates.entries()) {
    const image = await sharp({
      create: {
        width: i % 2 ? 900 : 600,
        height: i % 2 ? 600 : 900,
        channels: 3,
        background: ["#53664e", "#927755", "#536b81", "#7d5351"][i],
      },
    })
      .jpeg()
      .toBuffer();
    await page.route(
      `**/api/judging/${eventId}/photo/${candidate.id}*`,
      (route) => route.fulfill({ contentType: "image/jpeg", body: image }),
    );
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/proyeccion/${eventId}#synthetic-test-capability`);
  const screen = page.getByRole("region", { name: "Elección de Foto del mes" });
  await expect(screen.getByRole("img")).toHaveCount(5);
  await expect(screen.getByRole("img").first()).toBeVisible();
  await expect(page.locator("main button, main a, main progress")).toHaveCount(
    0,
  );
  for (const size of [
    { width: 1280, height: 900 },
    { width: 375, height: 900 },
  ]) {
    await page.setViewportSize(size);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const bounds = await screen.boundingBox();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(size.height + 1);
    for (const img of await screen.getByRole("img").all()) {
      await expect(img).toBeVisible();
      expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe(
        "contain",
      );
      const rect = await img.boundingBox();
      expect(rect!.height).toBeGreaterThan(20);
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(size.height);
    }
    await page.screenshot({
      path: testInfo.outputPath(`monthly-projection-${size.width}.png`),
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  view.monthly!.focusedId = candidates[2].id;
  view.monthly!.inspecting = true;
  await expect(screen.getByRole("img")).toHaveCount(1);
  await expect(screen.getByText("Candidata 3", { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("monthly-projection-inspection.png"),
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(screen.locator('[class*="monthlySpotlight"]')).toHaveCSS(
    "animation-name",
    "none",
  );
  view.monthly!.winnerId = candidates[2].id;
  await expect(
    screen.getByText("Foto del mes · Candidata 3", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("monthly-projection-winner.png"),
  });
});
