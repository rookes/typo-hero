import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/**
 * Starting a video from YouTube, which can be slow to load, or be refused by the browser until
 * the player taps. YouTube's script is swapped for the player's stand-in, which says what
 * YouTube says in each case.
 */
const fakeYouTube = readFileSync(
  new URL("../../../packages/player-youtube/test/fake-youtube.js", import.meta.url),
  "utf8",
);

async function start(page: Page, mode: string, youtube: object) {
  await page.addInitScript((switches) => {
    Object.assign(window, { fakeYouTube: { players: [], slowStart: 30, cues: 0, ...switches } });
  }, youtube);
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
  );
  await page.goto("./");
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: mode, exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Start" }).click();
}

const tap = (page: Page) => page.getByRole("button", { name: "Tap to start" });
const loading = (page: Page) => page.locator('.overlay[role="status"]');
/** The state YouTube's player is in: 1 is playing. */
const state = (page: Page) =>
  page.evaluate(() => {
    const { fakeYouTube } = window as unknown as {
      fakeYouTube?: { players: { state: number }[] };
    };
    return fakeYouTube?.players.at(-1)?.state;
  });

for (const mode of ["Last Word", "Rush", "Hunt", "Clips"]) {
  test(`${mode} waits for a slow video, without asking for a tap`, async ({ page }) => {
    await start(page, mode, { slowStart: 4_500 });
    await expect.poll(() => state(page), { timeout: 15_000 }).toBe(-1);
    // Longer than a play with no sign of life is given.
    await page.waitForTimeout(3_500);
    await expect(loading(page)).toBeVisible();
    await expect(tap(page)).toHaveCount(0);
    await expect.poll(() => state(page)).toBe(1);
    await expect(loading(page)).toHaveCount(0);
  });

  test(`${mode} starts on a tap when the browser wants one`, async ({ page }) => {
    await start(page, mode, { refusePlay: true });
    await expect(tap(page)).toBeVisible({ timeout: 15_000 });
    await page.evaluate(() => {
      Object.assign((window as unknown as { fakeYouTube: object }).fakeYouTube, {
        refusePlay: false,
        slowStart: 1_000,
      });
    });
    await tap(page).click();
    // The tap answers at once, while the video loads.
    await expect(tap(page)).toHaveCount(0);
    await expect(loading(page)).toBeVisible();
    await expect.poll(() => state(page)).toBe(1);
    await expect(loading(page)).toHaveCount(0);
  });
}
