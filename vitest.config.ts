import { playwright } from "@vitest/browser-playwright";
import { configDefaults, defineConfig } from "vitest/config";

/** Tests named *.browser.test.ts need a real browser, such as the players' playback tests. */
const browserTests = "packages/*/test/**/*.browser.test.ts";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: [
            "packages/*/test/**/*.test.ts",
            "apps/*/src/**/*.test.ts",
            "tools/**/*.test.ts",
          ],
          exclude: [...configDefaults.exclude, browserTests],
          environment: "node",
        },
      },
      {
        test: {
          name: "browser",
          include: [browserTests],
          browser: {
            enabled: true,
            headless: true,
            // The app only plays after a tap; the tests have no one to tap, so allow it.
            provider: playwright({
              launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
            }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
