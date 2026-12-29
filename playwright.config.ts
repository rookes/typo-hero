import { defineConfig, devices } from "@playwright/test";

/** Set E2E_PORT to run beside another copy of the tests, whose server would be used otherwise. */
const port = Number(process.env.E2E_PORT ?? 4173);
/** GitHub Pages serves the app from a folder named after the repository, so the tests do too. */
const folder = "/typo-hero/";
/**
 * Tests start as a returning player, with a difficulty for each language, so Play goes to setup.
 * Normal is read slowly, so its pauses leave the tests time.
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
            version: 4,
            difficulties: { english: "normal", bulgarian: "normal", cantonese: "normal" },
            paces: { english: -0.5, bulgarian: -0.5, cantonese: -0.5 },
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
  testDir: "apps",
  testMatch: "*/e2e/**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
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
