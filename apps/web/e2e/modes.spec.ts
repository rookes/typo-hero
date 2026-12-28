import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { endGame, expectAccessible, expectFitsSideways, playUntil } from "./helpers";

/**
 * Rush, Hunt and the daily climb. Rush and Hunt play the story file with no media, so the
 * timer player runs them and every line is known: a line that differs from the file has a
 * typo, and the first difference is where it is.
 */
const story = new URL("./fixtures/story.srt", import.meta.url);
const originals = readFileSync(story, "utf8")
  .split(/\r?\n\r?\n/)
  .map((block) => block.split(/\r?\n/).slice(2).join(" ").trim())
  .filter(Boolean);

const said = (page: Page) => page.locator("[aria-live]");
const lines = (page: Page) => page.locator('[data-part="subtitle"][data-line]');

/** A line's text, without anything a theme drew inside it. */
const textOf = (line: Locator) =>
  line.evaluate((element) =>
    [...element.querySelectorAll("[data-i]")].map((span) => span.textContent).join(""),
  );

/** Where a shown line first differs from the line it was made from, or null for a clean line. */
function typoAt(shown: string): { at: number; original: string } | null {
  if (originals.includes(shown)) return null;
  let best = { at: 0, score: -1, original: "" };
  for (const text of originals) {
    let start = 0;
    while (start < text.length && text[start] === shown[start]) start++;
    let end = 0;
    while (end < text.length - start && text.at(-1 - end) === shown.at(-1 - end)) end++;
    if (start + end > best.score) best = { at: start, score: start + end, original: text };
  }
  return best;
}

async function startOwn(page: Page, mode: "Rush" | "Hunt" | "Clips", seed = "7") {
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: mode, exact: true }).check({ force: true });
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await page.getByLabel(/^Subtitles/).setInputFiles(fileURLToPath(story));
  await page.getByText("More options").click();
  await page.getByLabel("Seed").fill(seed);
  await page.getByRole("button", { name: "Start" }).click();
}

test("Rush: tap a typo before its line leaves; mistakes never end the run", async ({ page }) => {
  test.setTimeout(60_000);
  await page.clock.install();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await startOwn(page, "Rush");
  await expect(page.getByRole("img", { name: "0 caught" })).toBeVisible();

  // Wait for a line with a typo, and tap the word where it is.
  let caught = false;
  let wrong = 0;
  for (let tries = 0; tries < 160 && !(caught && wrong >= 4); tries++) {
    for (const line of await lines(page).all()) {
      const text = await textOf(line).catch(() => "");
      if (!text) continue;
      const typo = typoAt(text);
      if (typo && !caught) {
        await line
          .locator(`[data-i="${Math.min(typo.at, text.length - 1)}"]`)
          .dispatchEvent("pointerdown");
        await expect(said(page).last()).toHaveText(/^(Caught it|Rare find)!$/);
        await expect(page.getByRole("img", { name: "1 caught" })).toBeVisible();
        caught = true;
      } else if (
        !typo &&
        wrong < 4 &&
        (await line.getAttribute("class"))?.includes("done") === false
      ) {
        await line.locator('[data-i="0"]').dispatchEvent("pointerdown");
        // More mistakes than any number of lives, and the run plays on.
        await expect(page.getByText("Not a typo", { exact: true }).first()).toBeAttached();
        wrong++;
      }
    }
    await page.clock.runFor(250);
  }
  expect(caught && wrong).toBe(4);

  // Space pauses; ending the run shows the results.
  await page.keyboard.press("Space");
  await expect(page.getByText("Paused")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "End the run" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.locator(".card.caught")).toHaveCount(1);
  await expect(page.locator(".stat").filter({ hasText: "Accuracy" })).toContainText("%");
  await expect(page.getByRole("heading", { name: "Highlights" })).toBeVisible();
  await expect(page.getByText(/ clip · Normal$/)).toBeVisible();
  // The share image is drawn, with the share text as its description.
  const image = page.locator("img.share-image");
  await expect(image).toHaveAttribute("alt", /^Typo Hero · Rush\n[^]*●/);
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(960);
  // A splotch and its card are chosen together.
  await page.locator("button.spot.caught").click();
  await expect(page.locator(".card.chosen")).toHaveCount(1);
  // The chosen card shows the line as it was shown, above the line as it should read.
  const versions = page.locator(".card.chosen .version");
  await expect(versions).toHaveCount(2);
  await expect(versions.nth(0)).toContainText("As shown");
  await expect(versions.nth(1)).toContainText("Should read");
  await expect(versions.nth(0).locator("mark.slip")).toBeVisible();
  // The open card's text can be selected without closing it; the splotch closes it.
  const sentence = versions.nth(1).locator(".sentence");
  await sentence.click({ clickCount: 3 });
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toBeTruthy();
  await expect(page.locator(".card.chosen")).toHaveCount(1);
  await page.locator(".card.chosen .toggle").click();
  await expect(page.locator(".card.chosen")).toHaveCount(0);
  // Clicking a closed card's text opens it again.
  await page.locator(".card.caught .sentence").click();
  await expect(page.locator(".card.chosen")).toHaveCount(1);
  // A highlight opens its typo in the list.
  await page.locator(".card.chosen .toggle").click();
  await page.getByRole("button", { name: /^Quickest catch/ }).click();
  await expect(page.locator(".card.caught.chosen")).toHaveCount(1);
  await expectAccessible(page);
  expect(errors).toEqual([]);
});

test("Rush climbs through the fruits, a stage at a time", { tag: "@once" }, async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Hard", exact: true }).check({ force: true });
  await startOwn(page, "Rush");
  const tier = page.locator(".tier");
  await expect(tier).toHaveText("Mango");
  await expect(page.locator("html")).toHaveAttribute("data-level", "1");
  await expect(page.locator(".track > span")).toHaveCount(5);
  // The news goes once it has been read, so it is looked for first.
  await playUntil(page, page.locator(".banner").filter({ hasText: "Persimmon" }));
  await expect(tier).toHaveText("Persimmon");
  await expect(page.locator("html")).toHaveAttribute("data-level", "2");
});

test("on Easy, Rush waits after every line, with a prompt to go on", async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Easy", exact: true }).check({ force: true });
  await expect(page.getByRole("slider", { name: "Reading speed" })).toHaveCount(0);
  await startOwn(page, "Rush");
  const next = page.locator('[data-part="next-line"] button');
  await playUntil(page, next);
  await expect(next).toBeInViewport({ ratio: 1 });
  await expectAccessible(page);
  const newest = async () =>
    Math.max(
      ...(await lines(page).evaluateAll((all) =>
        all.map((line) => Number((line as HTMLElement).dataset.line)),
      )),
    );
  // However long the player takes, the next line does not come.
  const line = await newest();
  await page.clock.runFor(60_000);
  expect(await newest()).toBe(line);
  await next.click();
  await expect(next).toHaveCount(0);
  await playUntil(page, next);
  expect(await newest()).toBe(line + 1);
  await page.keyboard.press("Space");
  await expect(next).toHaveCount(0);
  await playUntil(page, next);
  expect(await newest()).toBe(line + 2);
  // Paused and resumed, it still waits.
  await page.keyboard.press("Escape");
  await expect(page.getByText("Paused")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).last().click();
  await expect(next).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(next).toHaveCount(0);
});

test(
  "after a pause, a real recording plays on from just before the next line",
  { tag: "@once" },
  async ({ page }) => {
    test.setTimeout(60_000);
    // Where the media is each time it starts.
    await page.addInitScript(() => {
      const starts: number[] = ((window as { starts?: number[] }).starts = []);
      const { play } = HTMLMediaElement.prototype;
      HTMLMediaElement.prototype.play = function () {
        starts.push(this.currentTime);
        return play.call(this);
      };
    });
    await page.goto("./");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("radio", { name: "Rush", exact: true }).check({ force: true });
    await page.getByRole("radio", { name: /Gift of the Magi/ }).check({ force: true });
    await page.getByRole("radio", { name: "Easy", exact: true }).check({ force: true });
    await page.getByRole("button", { name: "Start" }).click();
    const PAUSES = 5;
    const read = () => page.evaluate(() => (window as { starts?: number[] }).starts!);
    for (let i = 1; i <= PAUSES; i++) {
      await page.getByRole("button", { name: "Next line" }).click({ timeout: 15_000 });
      await expect.poll(async () => (await read()).length).toBe(i + 1);
    }
    const starts = await read();

    const sample = "../../../packages/library-english-samples/media/gift-of-the-magi.srt";
    const begins = readFileSync(new URL(sample, import.meta.url), "utf8")
      .split(/\r?\n/)
      .flatMap((row) => {
        const time = /^(\d+):(\d+):(\d+),(\d+) -->/.exec(row);
        return time ? [+time[1]! * 3600 + +time[2]! * 60 + +time[3]! + +time[4]! / 1000] : [];
      });
    // The run starts a little before its first line, and each later line has its lead-in too.
    const first = begins.findIndex((at) => at > starts[0]!);
    for (const [i, at] of starts.entries()) {
      expect(at, `line ${i}`).toBeLessThan(begins[first + i]! - 0.19);
      if (i) expect(at, `line ${i}`).toBeGreaterThan(begins[first + i - 1]!);
    }
  },
);

test("a stage's news stays clear of the lines, the frenzy's included", async ({ page }) => {
  await page.clock.install();
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Hard", exact: true }).check({ force: true });
  await startOwn(page, "Rush");
  for (const news of ["Persimmon", "Lychee", "Cherry frenzy!", "Plum"]) {
    const banner = page.locator(".banner").filter({ hasText: news });
    await playUntil(page, banner);
    // Measured where the news stands, not part-way through landing.
    await banner.evaluate((element) => (element.style.animation = "none"));
    // The smallest phone the app is checked on, the same held sideways, and a wide window.
    for (const [width, height] of [
      [360, 675],
      [675, 360],
      [1280, 800],
    ] as const) {
      await page.setViewportSize({ width, height });
      const room = await page.evaluate(() => {
        const tops = [...document.querySelectorAll('.slots [data-part="subtitle"]')].map(
          (line) => line.getBoundingClientRect().top,
        );
        return (
          Math.min(...tops) - document.querySelector(".banner")!.getBoundingClientRect().bottom
        );
      });
      expect(room, `${news} at ${width} by ${height}`).toBeGreaterThanOrEqual(0);
    }
  }
});

/** Phones held sideways: a small one inside another app, which keeps a bar, and a large one. */
const SIDEWAYS = [
  { width: 640, height: 300 },
  { width: 844, height: 361 },
];

/** Every button but the words of a line, and the picture itself, which stops and plays. */
const CONTROLS = "main button:not([data-i], .tap-layer)";

for (const size of SIDEWAYS)
  test(`Rush sideways at ${size.width} by ${size.height}: a tall picture, with the lines at its foot`, async ({
    page,
  }) => {
    await page.clock.install();
    await page.setViewportSize(size);
    await page.goto("./");
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("radio", { name: "Rush", exact: true }).check({ force: true });
    await page.getByRole("radio", { name: "Easy", exact: true }).check({ force: true });
    await startOwn(page, "Rush");
    const picture = page.locator('[data-part="media"]');
    const upper = page.locator(".slot").first();
    const next = page.locator('[data-part="next-line"] button');
    const feet = new Set<number>();
    for (let k = 0; k < 6; k++) {
      await playUntil(page, next);
      await expectFitsSideways(page, picture, page.locator(CONTROLS));
      const frame = (await picture.boundingBox())!;
      expect(frame.height).toBeGreaterThan(size.height * 0.85);
      // The upper half of the picture stays clear, even with a line that takes two rows.
      for (const line of await lines(page).all()) {
        const box = (await line.boundingBox())!;
        expect(box.y).toBeGreaterThan(frame.y + frame.height / 2);
        expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
      }
      const slot = (await upper.boundingBox())!;
      feet.add(Math.round(slot.y + slot.height));
      await next.click();
    }
    // Whatever the lower line holds, the upper one stays where it is.
    expect(feet.size).toBe(1);
  });

test("Clips and Hunt sideways: the controls stand beside the picture", async ({ page }) => {
  for (const size of SIDEWAYS) {
    await page.setViewportSize(size);
    await startOwn(page, "Clips");
    const picture = page.locator('[data-part="media"]');
    await expect(picture).toBeVisible();
    await expectFitsSideways(page, picture, page.locator(CONTROLS));
    await startOwn(page, "Hunt");
    await expect(lines(page)).toHaveCount(7);
    await expectFitsSideways(page, lines(page).first(), page.locator(CONTROLS));
  }
});

test("a line's plate hides text in the picture, even as the line leaves", async ({ page }) => {
  await page.clock.install();
  await startOwn(page, "Rush");
  const leaving = page.locator(".line.leaving").first();
  await playUntil(page, leaving);
  const look = await leaving.evaluate((line) => {
    // Lines fade in by the real clock, which the test's own clock may outrun.
    for (const entrance of line.getAnimations()) entrance.finish();
    return {
      plate: getComputedStyle(line).backgroundColor,
      line: getComputedStyle(line).opacity,
      words: Number(getComputedStyle(line.firstElementChild!).opacity),
    };
  });
  // A color with any see-through part would read as rgba.
  expect(look.plate).toMatch(/^rgb\(/);
  expect(look.line).toBe("1");
  expect(look.words).toBeLessThan(1);
});

test("Hunt: fix a line in place; a wrong edit is struck out", async ({ page }) => {
  await startOwn(page, "Hunt");
  await expect(lines(page)).toHaveCount(7);
  let typo: { line: Locator; at: number; original: string } | null = null;
  let clean: Locator | null = null;
  for (const line of await lines(page).all()) {
    const found = typoAt(await textOf(line));
    if (found && !typo) typo = { line, ...found };
    if (!found && !clean) clean = line;
  }
  expect(typo && clean).toBeTruthy();

  // A click just above a line's words opens it, like a click on a word.
  const editor = page.getByRole("textbox", { name: "Edit this line" });
  await typo!.line.click({ position: { x: 12, y: 2 } });
  await expect(editor).toBeFocused();

  // A click inside the open line moves the caret and keeps the line open.
  await editor.click({ position: { x: 30, y: 10 } });
  await expect(editor).toBeFocused();
  const caret = await editor.evaluate((area: HTMLTextAreaElement) => area.selectionStart);
  expect(caret).toBeGreaterThan(0);
  await editor.fill(typo!.original);
  await page.keyboard.press("Enter");
  await expect(said(page).last()).toHaveText(/^(Fixed|Rare find)!$/);

  await clean!.locator('[data-i="1"]').click();
  await editor.press("End");
  await editor.pressSequentially("zz");
  await editor.press("Enter");
  await expect(said(page).last()).toHaveText("Not a typo there.");
  await expect(page.locator('[data-effect="strike"]')).not.toHaveCount(0);

  await expectAccessible(page);
  await endGame(page, "hunt");
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.locator(".stat").filter({ hasText: "Fixed" }).locator("dd")).toHaveText("1");
  await expect(page.locator("img.share-image")).toHaveAttribute("alt", /1 wrong edit/);
});

test("every game leads home, and waits while the menu is open", async ({ page }) => {
  await page.clock.install();
  const menu = page.getByRole("dialog");
  const play = page.getByRole("button", { name: "Play", exact: true });
  const home = page.getByRole("button", { name: "Home" });

  // Hunt runs against a clock, which stops.
  await startOwn(page, "Hunt");
  const clock = page.getByRole("timer");
  const start = await clock.getAttribute("aria-label");
  await page.clock.runFor(3000);
  await expect(clock).not.toHaveAttribute("aria-label", start!);
  await home.click();
  await expect(menu).toBeVisible();
  const time = await clock.getAttribute("aria-label");
  await page.clock.runFor(10_000);
  await expect(clock).toHaveAttribute("aria-label", time!);
  // Esc plays on.
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.clock.runFor(3000);
  await expect(clock).not.toHaveAttribute("aria-label", time!);
  await home.click();
  await menu.getByRole("button", { name: "Home" }).click();
  await expect(play).toBeVisible();

  // Clips: the line on screen is still there after the menu.
  await startOwn(page, "Clips");
  const line = page.locator('[data-part="subtitle"]');
  await playUntil(page, line.filter({ hasText: /\w/ }));
  await home.click();
  await expect(menu).toBeVisible();
  const text = await line.innerText();
  await page.clock.runFor(20_000);
  await expect(line).toHaveText(text);
  await menu.getByRole("button", { name: "Resume" }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled();
  await page.clock.runFor(20_000);
  await expect(line).not.toHaveText(text);

  // The results lead home from the top of the page too.
  await endGame(page, "game");
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await home.click();
  await expect(play).toBeVisible();

  await startOwn(page, "Rush");
  await playUntil(page, lines(page).first());
  await home.click();
  await menu.getByRole("button", { name: "Home" }).click();
  await expect(play).toBeVisible();
});

test("the daily climb starts from the title, and a second play is practice", async ({ page }) => {
  await page.goto("./");
  const daily = page.getByRole("button", { name: /^Daily climb #\d+$/ });
  await daily.click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  await expect(tap.or(lines(page).first())).toBeVisible({ timeout: 20_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(lines(page).first()).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "End the run" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.locator("img.share-image")).toHaveAttribute(
    "alt",
    /^Typo Hero · Daily climb #\d+\n/,
  );

  await page.getByRole("button", { name: "Home" }).first().click();
  await expect(page.getByText(/^Today: \d+ of \d+ caught\.$/)).toBeVisible();
  await daily.click();
  await expect(page.getByText(/Daily climb #\d+ · practice/).first()).toBeAttached({
    timeout: 20_000,
  });
});
