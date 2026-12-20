import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  reporter: "list",
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:5177",
    browserName: "chromium",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    // E2E_PREVIEW=1 runs the tests against the production build (run `npm run build` first).
    command: process.env.E2E_PREVIEW
      ? "npm run preview -- --port 5177 --strictPort"
      : "npm run dev -- --host 127.0.0.1 --port 5177 --strictPort",
    url: "http://127.0.0.1:5177",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
