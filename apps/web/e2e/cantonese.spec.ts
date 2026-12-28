import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { endGame, expectAccessible, expectNoSidewaysScroll, playUntil } from "./helpers";

/**
 * Cantonese: the language choice on the title screen, and the Doraemon samples, which play
 * from YouTube. YouTube's script is swapped for the player's stand-in, with a clock in place
 * of a video, so these tests need no connection.
 */
const fakeYouTube = readFileSync(
  new URL("../../../packages/player-youtube/test/fake-youtube.js", import.meta.url),
  "utf8",
);

test.beforeEach(async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
  );
});

const subtitle = (page: Page) => page.locator('[data-part="subtitle"]').first();
const iframe = (page: Page) => page.locator("iframe[data-fake-youtube]");

async function chooseCantonese(page: Page) {
  await page.goto("./");
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-language", "cantonese");
}

/** Start a game on the first Cantonese sample, tapping to start if the browser asks. */
async function startSample(page: Page, mode: "Clips" | "Hunt") {
  await chooseCantonese(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: mode, exact: true }).check({ force: true });
  await page.getByRole("button", { name: "Start" }).click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  const shown = page.locator('[data-part="subtitle"] [data-i]').first();
  // Hunt's lines are there before its media starts, so both can show at once.
  await expect(tap.or(shown).first()).toBeAttached({ timeout: 20_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(shown).toBeAttached({ timeout: 15_000 });
}

test("the title screen offers each language, and the choice is kept", async ({ page }) => {
  await chooseCantonese(page);
  await expectAccessible(page);
  await page.reload();
  await expect(page.getByRole("radio", { name: "Cantonese" })).toBeChecked();
  await expect(page.locator("html")).toHaveAttribute("data-language", "cantonese");

  // Setup offers the chosen language's samples, and reads own files in it.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  // The game starts on Proof, and Cantonese on its own house style.
  await expect(page.getByRole("radio", { name: "Proof", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "CantoCaptions" })).toBeChecked();
  await expect(page.getByRole("radio", { name: /慢慢嚟、快快脆/ })).toBeAttached();
  await expect(page.getByRole("radio", { name: /The Open Window/ })).toHaveCount(0);
  await expect(page.getByText(/need a connection/)).toBeVisible();
  // A long list shows its first few, and the rest on request.
  await expect(page.getByRole("radio", { name: /蛇頭怪人/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Show all 23" }).click();
  await expect(page.getByRole("radio", { name: /蛇頭怪人/ })).toBeAttached();
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await expect(page.getByText(/^Read as Cantonese\./)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("radio", { name: "English" }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("radio", { name: /The Open Window/ })).toBeAttached();
});

test(
  "a Cantonese sample plays from YouTube, with the game's subtitles in Chiron Hei HK",
  {
    tag: "@once",
  },
  async ({ page }) => {
    await startSample(page, "Clips");
    await expect(subtitle(page)).toHaveAttribute("lang", "yue");
    // The video shows, takes no taps, and YouTube's captions are off.
    await expect(iframe(page)).toBeVisible();
    await expect(iframe(page)).toHaveCSS("pointer-events", "none");
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { fakeYouTube: { players: { unloaded: string[] }[] } }).fakeYouTube
            .players[0]!.unloaded,
      ),
    ).toContain("captions");
    // The Chinese font was ready before the first line showed.
    expect(
      await page.evaluate(() => document.fonts.check('bold 1em "Chiron Hei HK"', "多啦A夢")),
    ).toBe(true);
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
  },
);

test("Hunt plays a Cantonese sample, and shows its video", async ({ page }) => {
  await startSample(page, "Hunt");
  await expect(iframe(page)).toBeVisible();
  const box = await iframe(page).boundingBox();
  // YouTube asks that its player be at least 200 by 200 pixels.
  expect(box!.height).toBeGreaterThanOrEqual(200);
  expect(box!.width).toBeGreaterThanOrEqual(200);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test(
  "the daily climb plays segments of two scenes, and goes dark between them",
  { tag: "@once" },
  async ({ page }) => {
    test.setTimeout(90_000);
    // A fixed day, so the climb is always the same one: a story with a break between its scenes.
    await page.clock.install({ time: new Date("2026-12-29T12:00:00") });
    await chooseCantonese(page);
    await page.getByRole("button", { name: /^Daily climb #\d+$/ }).click();
    const tap = page.getByRole("button", { name: "Tap to start" });
    await playUntil(page, tap);
    // Note each jump the game makes from here on, and whether the picture was dark.
    await page.evaluate(() => {
      type Player = { seekTo(to: number): void; now(): number };
      const { fakeYouTube } = window as unknown as { fakeYouTube: { players: Player[] } };
      const player = fakeYouTube.players.at(-1)!;
      const jumps: { by: number; dark: boolean }[] = [];
      const seekTo = player.seekTo.bind(player);
      player.seekTo = (to) => {
        const dark = !!document.querySelector(".host.skipping");
        jumps.push({ by: to - player.now(), dark });
        seekTo(to);
      };
      Object.assign(window, { jumps });
    });
    await tap.click();
    const lock = page.getByRole("button", { name: "Lock in" });
    const segments = await page.locator(".tray .place").count();
    for (let segment = 0; segment < segments; segment++) {
      await playUntil(page, page.locator(".lock:enabled"));
      await lock.click();
      await page.clock.runFor(1000);
      if (segment < segments - 1)
        await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    const jumps = await page.evaluate(
      () => (window as unknown as { jumps: { by: number; dark: boolean }[] }).jumps,
    );
    const dark = jumps.filter((jump) => jump.dark);
    expect(dark).toHaveLength(1);
    expect(dark[0]!.by).toBeGreaterThan(0);
    // Within a scene it only skips the pauses between lines, and never far.
    for (const { by } of jumps.filter((jump) => !jump.dark)) expect(Math.abs(by)).toBeLessThan(6);
    await page.getByRole("button", { name: "See results" }).click();
    await expect(page.locator(".card")).toHaveCount(segments);
    await expectNoSidewaysScroll(page);
  },
);

test("each language keeps its own daily climb", { tag: "@once" }, async ({ page }) => {
  await chooseCantonese(page);
  const daily = page.getByRole("button", { name: /^Daily climb #\d+$/ });
  await daily.click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  // A line's place is there before it is said, so wait for one that shows.
  const line = page.locator('[data-part="subtitle"][data-line]:not([aria-hidden])').first();
  await expect(tap.or(line).first()).toBeVisible({ timeout: 20_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(line).toContainText(/\p{Script=Han}/u, { timeout: 15_000 });
  await endGame(page, "game");
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();

  await page.getByRole("button", { name: "Home" }).first().click();
  await expect(page.getByText(/^Today: 0 points\.$/)).toBeVisible();
  // English has its own climb, not played yet today.
  await page.getByRole("radio", { name: "English" }).check({ force: true });
  await expect(page.getByText(/^Today:/)).toHaveCount(0);
  await expect(daily).toBeVisible();
});
