import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./tests/preview",
  outputDir: "test-results/preview",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm exec next dev -- --webpack --hostname 127.0.0.1 --port ${new URL(baseURL).port || "3100"}`,
    url: `${baseURL}/galeria`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "",
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR ?? ".next-verification",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
