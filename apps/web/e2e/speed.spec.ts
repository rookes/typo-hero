import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * The speed budget (DESIGN.md, Session builder): a ten-clip game must be ready within two
 * seconds of Start on a phone-class CPU, in every language. Chrome slows the CPU four times
 * to stand in for a phone, from the moment setup opens, where the pack loads while the player
 * chooses; the test takes three seconds to choose. It runs on its own, after the other tests,
 * one game at a time, so nothing competes for the CPU.
 */
test.describe.configure({ mode: "serial" });

const fakeYouTube = readFileSync(
  new URL("../../../packages/player-youtube/test/fake-youtube.js", import.meta.url),
  "utf8",
);

/** Start a ten-clip game on the first sample, and give the time it took to build. */
async function buildTime(page: Page): Promise<number> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Clips", exact: true }).check({ force: true });
  await page.getByRole("radio", { name: "10", exact: true }).check({ force: true });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("progressbar", { name: "Progress" })).toBeVisible({
    timeout: 20_000,
  });
  const [ms] = await page.evaluate(() =>
    performance.getEntriesByName("prepare").map((e) => e.duration),
  );
  return ms!;
}

for (const language of ["English", "Bulgarian", "Cantonese"]) {
  test(`a ten-clip game in ${language} is ready within two seconds on a slow phone`, async ({
    page,
  }, info) => {
    await page.route("https://www.youtube.com/iframe_api", (route) =>
      route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
    );
    await page.goto("./");
    await page.getByRole("radio", { name: language }).check({ force: true });
    const ms = await buildTime(page);
    info.annotations.push({ type: "build time", description: `${Math.round(ms)} ms` });
    expect(ms).toBeLessThan(2000);
  });
}
