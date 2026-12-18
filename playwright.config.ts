import { defineConfig, devices } from "@playwright/test";

const port = 4173;

/**
 * Browser tests run against the production build, so they test what players get.
 * Every test runs on a desktop browser and on an emulated Android phone. The speed budget
 * runs once, on its own.
 */
export default defineConfig({
  testDir: "apps/web/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: "speed.spec.ts" },
    { name: "android", use: { ...devices["Pixel 7"] }, testIgnore: "speed.spec.ts" },
    // The speed budget runs alone, once the others are done, so nothing competes for the CPU.
    {
      name: "speed",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "speed.spec.ts",
      dependencies: ["desktop", "android"],
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -w @typo-hero/web -- --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
