import { expect, test } from "@playwright/test";

test("projection preview is unavailable in production", async ({ request }) => {
  const response = await request.get("/dev/proyeccion");
  expect(response.status()).toBe(404);
  expect(await response.text()).not.toContain("Punteos de ejemplo");
});
