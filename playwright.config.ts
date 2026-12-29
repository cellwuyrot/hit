import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT || 3107);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "./test-results/playwright",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: { baseURL, headless: true, launchOptions: { ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}), args: ["--no-sandbox"] } },
  webServer: { command: `npm run start -- --hostname 127.0.0.1 --port ${port}`, url: `${baseURL}/api/categories`, reuseExistingServer: false, timeout: 60_000 },
  reporter: "list",
});
