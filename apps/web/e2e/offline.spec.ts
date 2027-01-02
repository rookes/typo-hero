import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { endGame, playUntil } from "./helpers";

/**
 * Offline play: once the app has been opened, it starts and plays with no connection. A
 * sample story's audio plays offline once a game with it has ended.
 */
const story = fileURLToPath(new URL("./fixtures/story.srt", import.meta.url));

const episode = fileURLToPath(
  new URL(
    "../../../packages/library-cantocaptions-samples/media/doraemon-004.srt",
    import.meta.url,
  ),
);

const stop = (page: Page) => page.getByRole("button", { name: "Stop", exact: true });

/** Start a game on the first sample story, tapping to start if the browser asks. */
async function startSample(page: Page) {
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Clips", exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Start" }).click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  await expect(tap.or(stop(page))).toBeVisible({ timeout: 15_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(stop(page)).toBeEnabled();
  await expect(page.locator('[data-part="subtitle"] [data-i]').first()).toBeAttached({
    timeout: 15_000,
  });
}

/** How many media files are saved for offline play. */
const savedMedia = (page: Page) =>
  page.evaluate(async () => (await (await caches.open("typo-hero-media")).keys()).length);

test(
  "the app starts and plays offline once it has been opened",
  { tag: "@once" },
  async ({ page, context }) => {
    await page.goto("./");
    await page.evaluate(() => navigator.serviceWorker.ready);

    // A first game with a sample story saves its audio when it ends.
    await startSample(page);
    expect(await savedMedia(page)).toBe(0);
    await endGame(page, "game");
    await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
    await expect.poll(() => savedMedia(page)).toBe(1);

    await context.setOffline(true);
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await expect(page.getByRole("heading", { name: "Typo Hero" })).toBeVisible();

    // The sample's audio now comes from the saved copy.
    const audio = page.waitForResponse((r) => r.url().endsWith(".mp3"));
    await startSample(page);
    expect((await audio).fromServiceWorker()).toBe(true);
    await endGame(page, "game");

    // The player's own files play offline too: they never left the device.
    await page.getByRole("button", { name: "New game" }).click();
    await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
    await page.getByLabel(/^Subtitles/).setInputFiles(story);
    await page.getByRole("button", { name: "Start" }).click();
    await expect(stop(page)).toBeEnabled();
  },
);

test(
  "the dictionary is not saved with the app, but works offline once a word was looked up",
  { tag: "@once" },
  async ({ page, context }) => {
    /** The word card, once a Cantonese game of Proof is up and its first word reached. */
    async function lookUp() {
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await page.getByRole("radio", { name: "Proof", exact: true }).check({ force: true });
      await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
      await page.getByLabel(/^Subtitles/).setInputFiles(episode);
      await page.getByRole("button", { name: "Start" }).click();
      await playUntil(page, page.locator(".lock:enabled"));
      await page.getByRole("button", { name: "Look up a word" }).click();
      await expect(page.getByText("Point at a word")).toBeVisible();
      const word = page.locator('[data-part="word"]');
      // Rounds are picked at random, and a line may open with a 「, which is no word.
      await expect(async () => {
        await page.keyboard.press("ArrowRight");
        await expect(word).toBeVisible({ timeout: 500 });
      }).toPass({ timeout: 10_000 });
      return word;
    }
    const saved = () =>
      page.evaluate(async () => {
        const names = await caches.keys();
        const urls = await Promise.all(
          names.map(async (name) => (await (await caches.open(name)).keys()).map((r) => r.url)),
        );
        return urls.flat().filter((url) => /\/glossary-/.test(url)).length;
      });
    await page.clock.install();
    await page.goto("./");
    await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
    await page.evaluate(() => navigator.serviceWorker.ready);
    expect(await saved()).toBe(0);
    await expect(await lookUp()).toBeVisible();
    await expect.poll(saved).toBe(1);

    await context.setOffline(true);
    await page.goto("./");
    await expect(await lookUp()).toBeVisible();
  },
);
