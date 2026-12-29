import { defineConfig, devices } from "@playwright/test";

// Specs read this variable too: give them the same default when it is unset.
const baseURL = (process.env.PLAYWRIGHT_BASE_URL ??= "http://127.0.0.1:3000");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run start -- --hostname 127.0.0.1 --port ${new URL(baseURL).port || "3000"}`,
    url: `${baseURL}/ingresar`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      NEXTAUTH_URL: baseURL,
      NEXTAUTH_SECRET:
        process.env.NEXTAUTH_SECRET ??
        "synthetic-test-secret-not-for-real-use-2026",
      TRUST_PROXY: "false",
    },
  },
});
