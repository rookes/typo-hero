import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { skipWalk } from "./helpers";

/**
 * Starting a video from YouTube, which can be slow to load, or be refused by the browser. A
 * cover hides it until it is ready, and then offers a button to start it. YouTube's script is swapped for the player's stand-in, which says what
 * YouTube says in each case.
 */
const fakeYouTube = readFileSync(
  new URL("../../../packages/player-youtube/test/fake-youtube.js", import.meta.url),
  "utf8",
);

async function start(page: Page, mode: string, youtube: object, seed?: string) {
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
  if (seed) {
    await page.getByText("More options").click();
    await page.getByLabel("Seed").fill(seed);
  }
  await page.getByRole("button", { name: "Start" }).click();
  if (mode === "Last Word") await skipWalk(page);
}

const tap = (page: Page) => page.getByRole("button", { name: "Tap to start" });
const loading = (page: Page) => page.locator('.overlay[role="status"]');
const video = (page: Page) => page.locator("iframe[data-fake-youtube]");
/** The state YouTube's player is in: 1 is playing. */
const state = (page: Page) =>
  page.evaluate(() => {
    const { fakeYouTube } = window as unknown as {
      fakeYouTube?: { players: { state: number }[] };
    };
    return fakeYouTube?.players.at(-1)?.state;
  });

/** True once the app has asked for the video to play, and it is loading. */
const asked = (page: Page) =>
  page.evaluate(() => {
    const { fakeYouTube } = window as unknown as {
      fakeYouTube?: { players: { state: number; starting?: unknown }[] };
    };
    const player = fakeYouTube?.players.at(-1);
    return player?.starting !== undefined && player.state === -1;
  });
/** Put YouTube's player in a state of its own accord. */
const become = (page: Page, state: number) =>
  page.evaluate(
    (state) =>
      (
        window as unknown as { fakeYouTube: { players: { set(state: number): void }[] } }
      ).fakeYouTube.players
        .at(-1)!
        .set(state),
    state,
  );
/** The video has loaded, and plays. */
const arrive = (page: Page) => become(page, 1);

for (const mode of ["Last Word", "Rush", "Hunt", "Clips"]) {
  test(`${mode} hides a slow video until it has loaded, then starts on a press`, async ({
    page,
  }) => {
    // It loads until the test says so, however busy the computer is.
    await start(page, mode, { slowStart: 60_000 });
    await expect.poll(() => asked(page), { timeout: 15_000 }).toBe(true);
    await expect(loading(page)).toBeVisible();
    await expect(page.getByText("Loading the clip")).toBeVisible();
    await expect(tap(page)).toHaveCount(0);
    // Nothing of YouTube's shows: the cover is over all of it, and solid.
    const [cover, under] = [
      (await loading(page).boundingBox())!,
      (await video(page).boundingBox())!,
    ];
    expect(cover.x).toBeLessThanOrEqual(under.x + 0.5);
    expect(cover.y).toBeLessThanOrEqual(under.y + 0.5);
    expect(cover.x + cover.width).toBeGreaterThanOrEqual(under.x + under.width - 0.5);
    expect(cover.y + cover.height).toBeGreaterThanOrEqual(under.y + under.height - 0.5);
    expect(await loading(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toMatch(
      /^rgb\(/,
    );

    await arrive(page);
    await expect(tap(page)).toBeVisible();
    await expect(loading(page)).toHaveCount(0);
    // Ready, and waiting for the player.
    expect(await state(page)).toBe(2);
    await tap(page).click();
    await expect(tap(page)).toHaveCount(0);
    await expect.poll(() => state(page)).toBe(1);
  });

  test(
    `${mode} asks again when the browser refuses to start`,
    { tag: "@once" },
    async ({ page }) => {
      await start(page, mode, { refusePlay: true });
      await expect(tap(page)).toBeVisible({ timeout: 15_000 });
      await tap(page).click();
      await expect(tap(page)).toBeVisible();
      await page.evaluate(() => {
        (window as unknown as { fakeYouTube: { refusePlay: boolean } }).fakeYouTube.refusePlay =
          false;
      });
      await tap(page).click();
      await expect(tap(page)).toHaveCount(0);
      await expect.poll(() => state(page)).toBe(1);
    },
  );
}

for (const mode of ["Last Word", "Rush", "Hunt", "Clips"]) {
  test(
    `${mode} goes on by itself after a video stops part-way to load more`,
    { tag: "@once" },
    async ({ page }) => {
      await page.clock.install();
      // The same lines each time, with no pause for reading in the first second.
      await start(page, mode, {}, "1");
      await tap(page).click();
      await expect.poll(() => state(page)).toBe(1);
      await page.clock.runFor(300);
      const players = await page.evaluate(() => {
        const { fakeYouTube } = window as unknown as {
          fakeYouTube: { players: { seekTo(to: number): void }[] };
        };
        const moves = { seeks: 0 };
        Object.assign(window, { moves });
        const player = fakeYouTube.players.at(-1)!;
        const seek = player.seekTo.bind(player);
        player.seekTo = (to) => {
          moves.seeks++;
          seek(to);
        };
        return fakeYouTube.players.length;
      });
      expect(players).toBe(1);
      await become(page, 3);
      // Longer than any mode once waited before it stopped the video for good.
      await page.clock.runFor(3_600);
      expect(await state(page)).toBe(3);
      await expect(tap(page)).toHaveCount(0);
      await become(page, 1);
      await page.clock.runFor(300);
      expect(await state(page)).toBe(1);
      // Nor did it start again from somewhere else.
      expect(await page.evaluate(() => (window as unknown as { moves: object }).moves)).toEqual({
        seeks: 0,
      });
    },
  );
}

test(
  "the cover's words glow in place when the device asks for less motion",
  { tag: "@once" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await start(page, "Rush", { slowStart: 60_000 });
    await expect(loading(page)).toBeVisible();
    const moves = await loading(page).evaluate((cover) =>
      cover.getAnimations({ subtree: true }).map((animation) => {
        const frames = (animation.effect as KeyframeEffect).getKeyframes();
        return {
          running: animation.playState,
          moves: frames.some((frame) => "transform" in frame),
        };
      }),
    );
    // It still shows that something is happening, though nothing moves.
    expect(moves.length).toBeGreaterThan(3);
    for (const word of moves) expect(word).toEqual({ running: "running", moves: false });
  },
);
