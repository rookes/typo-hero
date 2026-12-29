import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { endGame, expectAccessible, expectNoSidewaysScroll, playUntil } from "./helpers";

/**
 * Whole games. Most use the player's own subtitle file with no media, so the timer player
 * runs them and every line is known: the test finds the typo by comparing what is shown with
 * the file.
 */
const story = new URL("./fixtures/story.srt", import.meta.url);
const originals = readFileSync(story, "utf8")
  .split(/\r?\n\r?\n/)
  .map((block) => block.split(/\r?\n/).slice(2).join(" ").trim())
  .filter(Boolean);

const subtitle = (page: Page) => page.locator('[data-part="subtitle"]');
const said = (page: Page) => page.locator(".said");

/** The words on the line now, without anything a theme drew inside it. */
const lineText = (page: Page) =>
  subtitle(page).evaluate((element) =>
    [...element.childNodes]
      .filter((n) => n.nodeType === Node.TEXT_NODE || (n as HTMLElement).dataset?.i !== undefined)
      .map((n) => n.textContent)
      .join(""),
  );

/** How many characters two texts share at the start and at the end. */
function overlap(a: string, b: string) {
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, score: start + end };
}

/** The line a shown text was made from, and where the first change is. */
function originalOf(shown: string) {
  const [best] = originals
    .map((text) => ({ text, ...overlap(text, shown) }))
    .sort((a, b) => b.score - a.score);
  return { text: best!.text, at: best!.start };
}

async function openSetup(page: Page) {
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("heading", { name: "New game" })).toBeVisible();
  // These tests play Clips; the game starts on Proof.
  await page.getByRole("radio", { name: "Clips", exact: true }).check({ force: true });
}

/** Start a game on the story file, with no media, at a fixed seed. */
async function startOwnGame(page: Page, { clips = "3", seed = "7" } = {}) {
  await openSetup(page);
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await page.getByLabel(/^Subtitles/).setInputFiles(fileURLToPath(story));
  // Reading the file adds controls above the ones below, which move down.
  await expect(page.getByText("Read as English")).toBeVisible();
  await page.getByRole("radio", { name: clips, exact: true }).check({ force: true });
  await page.getByText("More options").click();
  await page.getByLabel("Seed").fill(seed);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
  // The subtitle is marked with its language, so the browser picks fonts for its script.
  await expect(subtitle(page)).toHaveAttribute("lang", "en");
}

/** Stop, then step forward line by line until a line with a typo is open. */
async function findTypo(page: Page) {
  if (await page.getByRole("button", { name: "Stop", exact: true }).isVisible())
    await page.keyboard.press("Space");
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press("ArrowDown");
    await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
    const shown = await lineText(page);
    if (shown && !originals.includes(shown)) return { shown, ...originalOf(shown) };
  }
  throw new Error("No typo found in this clip.");
}

/** Replace the whole line with new text. */
async function retype(page: Page, text: string) {
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(text);
}

test("a typo is caught and fixed with the keyboard, and the results show it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await startOwnGame(page);

  const typo = await findTypo(page);
  await retype(page, typo.text);
  await page.keyboard.press("Enter");
  await expect(said(page)).toHaveText("Caught it! And fixed.");
  await expect(subtitle(page).locator('[data-effect="splat"]')).toHaveCount(1);
  // Play carries on by itself after a catch.
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();

  await endGame(page, "game");
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.getByText(/ clip · Normal$/)).toBeVisible();
  await expect(page.locator(".stat.good dd")).toHaveText("1");
  await expect(page.locator(".card.caught")).toHaveCount(1);
  await expect(page.locator("img.share-image")).toHaveAttribute("alt", /\n● Clip 1\n/);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test(
  "a wrong spot keeps the line open, and a false alarm plays on",
  { tag: "@once" },
  async ({ page }) => {
    await startOwnGame(page, { seed: "11" });
    const typo = await findTypo(page);

    // Change a correct word far from the typo.
    const shown = [...typo.shown];
    const far = typo.at > shown.length / 2 ? 0 : shown.length - 2;
    shown[far] = shown[far] === "Q" ? "Z" : "Q";
    await retype(page, shown.join(""));
    await page.keyboard.press("Enter");
    await expect(said(page)).toHaveText("Not there. Try another spot.");
    await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
    await expect.poll(() => lineText(page)).toBe(typo.shown);

    // Now find it properly; the catch is still counted (a "rare find" at the very top).
    await retype(page, typo.text);
    await page.keyboard.press("Enter");
    await expect(said(page)).toHaveText(/^(Caught it|Rare find)! And fixed\.$/);

    // A change to a line with no typo is a false alarm, and play goes on.
    await page.keyboard.press("Space");
    for (let step = 0; step < 40; step++) {
      await page.keyboard.press("ArrowDown");
      await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
      if (originals.includes(await lineText(page))) break;
    }
    await page.keyboard.press("End");
    await page.keyboard.type("x");
    await page.keyboard.press("Enter");
    await expect(said(page)).toHaveText("That line had no typo.");
    await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
  },
);

test("Esc undoes the edits, then plays on", { tag: "@once" }, async ({ page }) => {
  await startOwnGame(page);
  const typo = await findTypo(page);
  await page.keyboard.type("zzz");
  expect(await lineText(page)).not.toBe(typo.shown);
  await page.keyboard.press("Escape");
  await expect.poll(() => lineText(page)).toBe(typo.shown);
  await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
  await expect(subtitle(page)).not.toHaveAttribute("contenteditable");
});

test("tapping a letter stops play with that letter chosen", async ({ page }) => {
  await startOwnGame(page);
  const letter = subtitle(page).locator("[data-i]").nth(2);
  await expect(letter).toBeVisible();
  await letter.click();
  await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
  const selected = await page.evaluate(() => getSelection()?.toString());
  expect(selected).toHaveLength(1);
  await expectAccessible(page);
});

test(
  "on Normal, a clip pauses after a fast line, keeping the line on screen",
  { tag: "@once" },
  async ({ page }) => {
    // This line is 8 words in 2.6 seconds, which a player who reads 1.5 words a second needs
    // about 3 seconds more for. It is a few lines in, and the watch begins before the clock runs, so
    // it is not on screen yet then.
    const chosen = "Somewhere behind her a small bird was singing.";
    await page.clock.install();
    await startOwnGame(page);
    const watch = await subtitle(page).evaluateHandle((element, chosen) => {
      const seen = { from: 0, to: 0 };
      const look = () => {
        const here = element.textContent === chosen;
        if (here) seen.from ||= performance.now();
        else if (seen.from) return void (seen.to = performance.now());
        requestAnimationFrame(look);
      };
      look();
      return seen;
    }, chosen);
    await page.clock.runFor(45_000);
    const shownFor = await watch.evaluate(({ from, to }) => to - from);
    expect(shownFor).toBeGreaterThan(5300);
    expect(shownFor).toBeLessThan(5900);
  },
);

test("on Easy, a clip waits after every line, and can be stopped there", async ({ page }) => {
  await page.clock.install();
  await openSetup(page);
  await page.getByRole("radio", { name: "Easy", exact: true }).check({ force: true });
  await startOwnGame(page);
  const next = page.locator('[data-part="next-line"] button');
  await playUntil(page, next);
  await expect(next).toBeInViewport({ ratio: 1 });
  // Not `lineText`, which reads a line that is open for editing.
  const shown = () => subtitle(page).innerText();
  const first = await shown();
  await page.clock.runFor(60_000);
  expect(await shown()).toBe(first);
  await page.keyboard.press("Enter");
  await expect(next).toHaveCount(0);
  await playUntil(page, next);
  const second = await shown();
  expect(second).not.toBe(first);
  // Space opens the waiting line for editing, as it does while a line plays.
  await page.keyboard.press("Space");
  await expect(subtitle(page)).toHaveAttribute("contenteditable", "plaintext-only");
  await expect(next).toHaveCount(0);
  expect(await lineText(page)).toBe(second);
  await page.keyboard.press("Escape");
  await playUntil(page, next);
  expect(await shown()).not.toBe(second);
  await next.click();
  await expect(next).toHaveCount(0);
});

test("clips can be skipped, and the last one leads to the results", async ({ page }) => {
  await startOwnGame(page);
  const progress = page.getByRole("progressbar", { name: "Progress" });
  await expect(progress).toHaveAttribute("aria-valuenow", "1");
  const skip = page.getByRole("button", { name: "Skip the rest of this clip" });
  await skip.click();
  await expect(progress).toHaveAttribute("aria-valuenow", "2");
  await skip.click();
  await expect(progress).toHaveAttribute("aria-valuenow", "3");
  await skip.click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();

  // Play again starts the same story with a new seed.
  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
});

test("the setup screen remembers the last choices, and passes the accessibility check", async ({
  page,
}) => {
  await openSetup(page);
  await page.getByRole("radio", { name: "Hard", exact: true }).check({ force: true });
  await page.getByRole("radio", { name: "10", exact: true }).check({ force: true });
  // Fruit is for typos, so the page takes no fruit's color here.
  await expect(page.locator("html")).not.toHaveAttribute("data-level");
  await expectAccessible(page);
  await page.reload();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Hard", exact: true })).toBeChecked();
  await expect(page.getByRole("radio", { name: "10", exact: true })).toBeChecked();
});

test("choosing your own files fits a narrow phone", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 675 });
  await openSetup(page);
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await expect(page.getByLabel(/^Subtitles/)).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("own files need a subtitle file", async ({ page }) => {
  await openSetup(page);
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("alert")).toHaveText("Choose a subtitle file first.");
});

test("a sample story plays its audio, stops and goes on", async ({ page }) => {
  await openSetup(page);
  await page.getByRole("button", { name: "Start" }).click();
  // Some browsers ask for a tap before playing sound.
  const tap = page.getByRole("button", { name: "Tap to start" });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(tap.or(stop)).toBeVisible({ timeout: 15_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(stop).toBeEnabled();
  await expect(subtitle(page).locator("[data-i]").first()).toBeAttached({ timeout: 15_000 });

  await stop.click();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(said(page)).toContainText("Stopped");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(stop).toBeEnabled();
  await expectAccessible(page);
});
