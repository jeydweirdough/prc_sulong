import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the Sulong web app.
 *
 * Requires the real stack: the Rust API on API_ORIGIN (default http://127.0.0.1:8080)
 * with a seeded learner, and the web app (started here with `next start` after a build,
 * or point E2E_BASE_URL at a running instance).
 *
 *   E2E_EMAIL=learner@example.com E2E_PASSWORD=... pnpm --dir tests/e2e test
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts$/,
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  // E2E_CHANNEL=chrome uses the installed Chrome instead of downloading Playwright's Chromium.
  use: { baseURL, trace: "retain-on-failure", ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}) },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "pnpm --filter @sulong/web start",
        cwd: "../..",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
