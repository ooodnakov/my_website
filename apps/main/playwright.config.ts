import { defineConfig, devices } from "@playwright/test";

const production = process.env.PLAYWRIGHT_TEST_PRODUCTION === "1";
const port = process.env.PLAYWRIGHT_PORT || "5000";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./client/e2e",
  testMatch: production ? ["**/terminal.spec.ts", "**/routes.spec.ts"] : "**/terminal.spec.ts",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 2,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: production
      ? "bun run --cwd ../.. start"
      : `bunx --bun vite dev --port ${port} --host 127.0.0.1`,
    url: baseURL,
    reuseExistingServer: false,
    env: { PORT: port },
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
