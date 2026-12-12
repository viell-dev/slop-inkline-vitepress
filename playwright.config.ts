import { defineConfig, devices } from "@playwright/test";

const ci = process.env.CI !== undefined;

export default defineConfig({
  testDir: "test/browser",
  outputDir: "test-results/browser",
  forbidOnly: ci,
  retries: 0,
  reporter: ci
    ? [
        ["list"],
        [
          "html",
          { open: "never", outputFolder: "test-results/browser-report" },
        ],
      ]
    : "list",
  use: {
    baseURL: "http://localhost:4173/",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "node test/browser/serve.ts",
    url: "http://localhost:4173/",
    timeout: 180_000,
    reuseExistingServer: !ci,
    stdout: "pipe",
  },
});
