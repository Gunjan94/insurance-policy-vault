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
    // Tests run against the production bundle, so the meta Content-Security-Policy in index.html is what they exercise.
    command: "npm run build && npm run preview -- --port 5177 --strictPort",
    url: "http://127.0.0.1:5177",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
