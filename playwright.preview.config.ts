import { defineConfig, devices } from "@playwright/test";

// Specs read this variable too: give them the same default when it is unset.
const baseURL = (process.env.PLAYWRIGHT_BASE_URL ??= "http://127.0.0.1:3100");

export default defineConfig({
  testDir: "./tests/preview",
  globalSetup: "./tests/preview/setup.ts",
  outputDir: "test-results/preview",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm exec next dev -- --webpack --hostname 127.0.0.1 --port ${new URL(baseURL).port || "3100"}`,
    url: `${baseURL}/ingresar`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      // Sign-in and uploads reject any origin other than this address.
      NEXTAUTH_URL: baseURL,
      NEXT_DIST_DIR: process.env.NEXT_DIST_DIR ?? ".next-verification",
      NEXT_TELEMETRY_DISABLED: "1",
      // Enables the contact form; tests intercept every submission.
      RESEND_API_KEY: "synthetic-preview-key",
      CONTACT_INBOX_EMAIL: "inbox@example.test",
      CONTACT_FROM_EMAIL: "club@example.test",
    },
  },
});
