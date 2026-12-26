import { defineConfig, devices } from "@playwright/test";

const port = 4173;
/** GitHub Pages serves the app from a folder named after the repository, so the tests do too. */
const folder = "/typo-hero/";
/**
 * Tests start as a returning player, with a difficulty for each language, so Play goes to setup.
 * The trial's own tests start with nothing stored.
 */
const returning = {
  cookies: [],
  origins: [
    {
      origin: `http://localhost:${port}`,
      localStorage: [
        {
          name: "typo-hero:settings",
          value: JSON.stringify({
            version: 3,
            difficulties: { english: "easy", cantonese: "easy" },
          }),
        },
      ],
    },
  ],
};
/** Tests that each run once, on their own, after the others. */
const alone = ["update.spec.ts", "speed.spec.ts"];

/**
 * Browser tests run against the production build, so they test what players get.
 * Tests run on a desktop browser and on an emulated Android phone, which differ in the size of
 * the screen and in touch. A test that depends on neither is tagged @once, and runs on the
 * desktop only. A few run on their own, after the rest.
 */
export default defineConfig({
  testDir: "apps/web/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // By default only half the cores are used; the machine that runs CI has nothing else to do.
  workers: process.env.CI ? "100%" : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}${folder}`,
    storageState: returning,
    // Recording a trace slows every test, so CI records one only when a failed test runs again.
    trace: process.env.CI ? "on-first-retry" : "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: alone },
    {
      name: "android",
      use: { ...devices["Pixel 7"] },
      testIgnore: alone,
      grepInvert: /@once/,
    },
    // Publishing a new version changes the files every test is served, so it waits for them.
    {
      name: "update",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "update.spec.ts",
      dependencies: ["desktop", "android"],
    },
    // The speed budget runs last and alone, so nothing competes for the CPU.
    {
      name: "speed",
      use: { ...devices["Desktop Chrome"] },
      testMatch: "speed.spec.ts",
      dependencies: ["update"],
    },
  ],
  webServer: {
    command: `npm run build && npm run preview -w @typo-hero/web -- --port ${port} --strictPort --base ${folder}`,
    url: `http://localhost:${port}${folder}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
