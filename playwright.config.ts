import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL: "http://127.0.0.1:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1",
    url: "http://127.0.0.1:3000/ingresar",
    reuseExistingServer: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      NEXTAUTH_URL: "http://127.0.0.1:3000",
      NEXTAUTH_SECRET:
        process.env.NEXTAUTH_SECRET ??
        "synthetic-test-secret-not-for-real-use-2026",
      TRUST_PROXY: "false",
    },
  },
});
