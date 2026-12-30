import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { endGame, expectAccessible, expectFitsSideways, settle, skipWalk } from "./helpers";

/**
 * Last Word, on a Cantonese sample: naming the particles that end each line. YouTube's script is
 * swapped for the player's stand-in. The answers come from the sample's own subtitles.
 */
const packages = new URL("../../../packages/", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, packages), "utf8");
const fakeYouTube = read("player-youtube/test/fake-youtube.js");
const chart = JSON.parse(read("pack-cantonese/data/particles.json")) as {
  particles: { text: string; syllable: string; tone: string }[];
  alikeAtEnd: string[][];
};
const media = new URL("library-cantocaptions-samples/media/", packages);
const said = readdirSync(media)
  .filter((f) => f.endsWith(".srt"))
  .flatMap((f) => readFileSync(new URL(f, media), "utf8").split(/\r?\n\r?\n/))
  .map((block) => block.split(/\r?\n/).slice(2).join("\n").trim())
  .filter(Boolean);

test.beforeEach(async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
  );
});

/** A line of a subtitle file in the CantoCaptions repository. */
const GITHUB_LINE =
  /^https:\/\/github\.com\/notHulK11\/CantoCaptions\/blob\/main\/Subtitles\/\S+\.srt#L\d+-L\d+$/;

const line = (page: Page) => page.locator('[data-part="subtitle"][data-line]');
const field = (page: Page) => page.getByLabel("What do you hear?");
/** A touch screen has keys of its own in place of the text box. */
const pad = (page: Page) => page.getByRole("group", { name: "Keys" });
const isTouch = (page: Page) => page.evaluate(() => matchMedia("(pointer: coarse)").matches);
const choices = (page: Page) => page.locator(".choice .sign");

/** Type a reading, on the keys or in the box. */
async function type(page: Page, text: string) {
  if (!(await isTouch(page))) return field(page).fill(text);
  for (const key of text) {
    const name = /\d/.test(key) ? `Tone ${key}` : key;
    await pad(page).getByRole("button", { name, exact: true }).click();
  }
}

/** Take back everything typed. */
async function untype(page: Page, text: string) {
  if (!(await isTouch(page))) return field(page).fill("");
  for (const _ of text) await pad(page).getByRole("button", { name: "Erase" }).click();
}
const heardAloud = (page: Page) => page.locator("[aria-live]");

async function openSetup(page: Page) {
  await page.goto("./");
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
}

async function start(page: Page, seed = "7") {
  await openSetup(page);
  await page.getByRole("radio", { name: "Last Word" }).check({ force: true });
  await page.getByText("More options").click();
  await page.getByLabel("Seed").fill(seed);
  await page.getByRole("button", { name: "Start" }).click();
  await skipWalk(page);
  await expect(line(page)).toBeVisible({ timeout: 20_000 });
  const tap = page.getByRole("button", { name: "Tap to start" });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(tap.or(stop)).toBeVisible({ timeout: 15_000 });
  if (await tap.isVisible()) await tap.click();
}

/** What each blank of the line on screen should hold: the line in the file that fits around them. */
async function answers(page: Page): Promise<string[]> {
  const parts = await line(page).evaluate((element) => {
    const out = [""];
    for (const node of element.childNodes)
      if (node instanceof HTMLElement && node.dataset.blank !== undefined) out.push("");
      else if (node instanceof Text) out.push(out.pop()! + node.data);
    return out;
  });
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const particle = `((?:${chart.particles.map((p) => p.text).join("|")})+)`;
  const fits = new RegExp(`^${parts.map(escape).join(particle)}$`, "u");
  const found = said.map((text) => fits.exec(text)).find(Boolean);
  expect(found, parts.join("＿")).toBeTruthy();
  return found!.slice(1);
}

const typedFor = (particles: string) =>
  Array.from(particles)
    .map((text) => chart.particles.find((p) => p.text === text)!)
    .map((p) => p.syllable + p.tone)
    .join("");

/** Type the endings, one after the other, and check them. */
async function answer(page: Page, endings: string[]) {
  const touch = await isTouch(page);
  for (const [i, ending] of endings.entries()) {
    if (touch) await line(page).locator(".blank").nth(i).click();
    await type(page, typedFor(ending));
    // The likeliest choice is the ending itself, so Enter picks it.
    await expect(choices(page).first()).toHaveText(ending);
    if (touch) {
      await page.locator(".choice").first().click();
      continue;
    }
    await field(page).press("Enter");
    // Enter again goes to the next blank, or checks the line after the last.
    await field(page).press("Enter");
  }
  if (touch) await page.getByRole("button", { name: "Check" }).click();
}

test("a round: type what you hear, then see the chart and the mix-ups", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await start(page);
  await expect(page.locator("iframe[data-fake-youtube]")).toBeVisible();
  const first = await answers(page);
  // Nothing is wider than the screen, now or once signs hang along the top.
  const fits = () =>
    page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth <= clientWidth;
    });
  expect(await fits()).toBe(true);
  // It is night here, whatever the device's scheme, and a dark sign gives nothing away.
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-scene", "last-word");
  const scheme = await html.evaluate((e) => getComputedStyle(e).colorScheme);
  expect(scheme).toBe("dark");
  await expect(html).not.toHaveAttribute("data-tone");
  for (const blank of await line(page).locator(".blank").all()) {
    await expect(blank).not.toHaveAttribute("data-tone");
    await expect(blank).toHaveText("");
  }
  await expectAccessible(page);

  // Report the line where it is. Its blanks stay blank, and the lines around it can be reported.
  await page.getByRole("button", { name: "Report this line" }).click();
  const dialog = page.getByRole("dialog", { name: "Report the subtitles" });
  const own = dialog
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { checked: true }) });
  await expect(own).toHaveCount(1);
  await expect(own).toContainText("○");
  expect(await dialog.getByRole("listitem").count()).toBeGreaterThan(1);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Copy the report" }).click();
  // The file is a link away, though it gives the answer.
  await expect(dialog.getByText(/^Copied\. Paste it/)).toBeVisible();
  const early = page.getByRole("link", {
    name: "Open the file on github.com (it shows the answer)",
  });
  await expect(early).toHaveAttribute("href", GITHUB_LINE);
  const reported = await page.evaluate(() => navigator.clipboard.readText());
  expect(said).toContain(/^Line: ([\s\S]+)$/m.exec(reported)![1]!.trim());
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);

  // A wrong guess leaves a clue; the right one fills the blank.
  const wrong = first.map((ending) => (ending === "啊" ? "啦" : "啊"));
  await answer(page, wrong);
  await expect(page.getByText("2 guesses left")).toBeVisible();
  await expect(page.locator(".clues li").first()).toContainText(wrong[0]!);
  await expect(page.getByRole("button", { name: "Check" })).toBeInViewport({ ratio: 1 });
  await expect(heardAloud(page)).toContainText("Not quite.");
  await answer(page, first);
  await expect(heardAloud(page)).toContainText("Right!");
  await expect(line(page).locator(".blank").first()).toHaveText(first[0]!);
  await expectAccessible(page);

  // The rest: one shown, the others named at once. A closing 喇 and 嘞, and the like, can be given for each
  // other, and the line then shows the one that was said.
  const twin = (ending: string) => {
    for (const [a, b] of chart.alikeAtEnd as [string, string][]) {
      if (ending.endsWith(a)) return ending.slice(0, -a.length) + b;
      if (ending.endsWith(b)) return ending.slice(0, -b.length) + a;
    }
    return ending;
  };
  let swapped = 0;
  for (let n = 1; n < 10; n++) {
    await page.getByRole("button", { name: "Next line" }).click();
    await expect(line(page)).toHaveAttribute("data-line", String(n));
    if (n === 1) await page.getByRole("button", { name: "Show me" }).click();
    else {
      const endings = await answers(page);
      await answer(page, endings.map(twin));
      await expect(heardAloud(page)).toContainText("Right!");
      await expect(line(page).locator(".blank")).toHaveText(endings);
      swapped += endings.filter((ending) => twin(ending) !== ending).length;
    }
  }
  expect(swapped).toBeGreaterThan(0);
  expect(await fits()).toBe(true);
  await page.getByRole("button", { name: "See results" }).click();
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.getByRole("heading", { name: "Mix-ups" })).toBeVisible();
  await expect(page.getByText(/^\d+ of 52 particles named$/).first()).toBeVisible();
  await expectAccessible(page);

  // Report a line: once confirmed, what is needed to find it is copied, for the player to paste.
  await page
    .getByRole("button", { name: /^Report this line/ })
    .first()
    .click();
  // It is picked already, and it and those around it can be heard first, in a player here.
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(1);
  await dialog
    .getByRole("button", { name: /^Hear this line/ })
    .last()
    .click();
  await expect(dialog.locator("iframe[data-fake-youtube]")).toBeVisible();
  await expect(dialog.locator(".hearing")).toHaveCount(1);
  await expect(dialog.locator(".hearing")).toHaveCount(0, { timeout: 15_000 });
  await settle(page);
  await expectAccessible(page);
  const copy = dialog.getByRole("button", { name: "Copy the report" });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await copy.click();
  await expect(dialog.getByText(/^Copied\. Paste it/)).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report).toMatch(/^Link: https:\/\/youtu\.be\/\S+\?t=\d+$/m);
  expect(/^File: (.+)$/m.exec(report)![1]).toMatch(GITHUB_LINE);
  expect(report).toMatch(/^ID: doraemon-\d+$/m);
  expect(report).toMatch(/^Time: 00:\d\d:\d\d,\d{3} --> 00:\d\d:\d\d,\d{3}$/m);
  expect(said).toContain(/^Line: ([\s\S]+)$/m.exec(report)![1]!.trim());
  await expect(
    dialog.getByRole("link", { name: "Open the file on github.com", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  // A line can be heard again here.
  await page
    .getByRole("button", { name: /^Hear this line/ })
    .first()
    .click();
  await expect(page.locator("iframe[data-fake-youtube]")).toBeVisible();

  await expect(html).toHaveAttribute("data-scene", "last-word");

  // The chart is remembered: setup counts fewer particles as new.
  await page.getByRole("button", { name: "New game" }).click();
  await expect(html).not.toHaveAttribute("data-scene");
  await expect(html).not.toHaveAttribute("data-tone");
  await expect(page.getByRole("radio", { name: "Last Word" })).toBeChecked();
  await expect(page.getByText(/particles? new to you/).first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a line just played shows again with its ending lit, but does not play again", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await start(page, "8");
  const lit = page.locator(".context b");
  await expect(line(page)).toHaveAttribute("data-line", "0");
  await expect(lit).toHaveCount(0);
  let before = "";
  for (let n = 1; n < 4 && !(await lit.count()); n++) {
    before = (await answers(page)).at(-1)!;
    await answer(page, await answers(page));
    // Every line heard from here on, by its text.
    await page.evaluate(() => {
      const heard: string[] = ((window as { heard?: string[] }).heard = []);
      new MutationObserver(() => {
        const now = document.querySelector(".context .speaking")?.textContent;
        if (now) heard.push(now);
      }).observe(document.body, { subtree: true, attributes: true, childList: true });
    });
    await page.getByRole("button", { name: "Next line" }).click();
    await expect(line(page)).toHaveAttribute("data-line", String(n));
  }
  await expect(lit.last()).toHaveText(before);
  await expect(lit.last()).toHaveAttribute("data-tone", /^[1-6]$/);
  await expect(line(page)).toHaveClass(/speaking/, { timeout: 15_000 });
  const played = await page.locator(".context li", { has: lit }).allInnerTexts();
  const heard = await page.evaluate(() => (window as { heard?: string[] }).heard!);
  for (const text of played) expect(heard).not.toContain(text);
  await expectAccessible(page);
});

test("the final particle daily is the same for everyone, and a second play is practice", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  const button = (on: Page) => on.getByRole("button", { name: /^Final particle daily #\d+$/ });
  const begin = async (on: Page) => {
    await button(on).click();
    await skipWalk(on);
    await expect(line(on)).toBeVisible({ timeout: 20_000 });
    const tap = on.getByRole("button", { name: "Tap to start" });
    await expect(tap.or(on.getByRole("button", { name: "Stop", exact: true }))).toBeVisible({
      timeout: 15_000,
    });
    if (await tap.isVisible()) await tap.click();
    return line(on).innerText();
  };
  // English has no particle chart, so no such daily.
  await page.goto("./");
  await expect(page.getByRole("button", { name: /^Daily climb/ })).toBeVisible();
  await expect(button(page)).toHaveCount(0);
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  await expect(button(page)).toBeInViewport({ ratio: 1 });
  // The title keeps clear of the buttons in the corner.
  const title = (await page.locator(".wordmark").boundingBox())!;
  const corner = (await page.getByRole("button", { name: "Settings" }).boundingBox())!;
  expect(
    title.y >= corner.y + corner.height || title.x + title.width <= corner.x,
    "the title is clear of the corner",
  ).toBe(true);
  await expectAccessible(page);
  const first = await begin(page);

  // Someone new, with no difficulty and other particles named: straight to the same line.
  const known = Object.fromEntries(
    chart.particles.slice(0, 40).map((p) => [p.text, { named: 9, missed: false }]),
  );
  const origin = new URL(page.url()).origin;
  const value = JSON.stringify({ version: 1, standards: { cantocaptions: known } });
  const other = await browser.newContext({
    baseURL: page.url(),
    storageState: {
      cookies: [],
      origins: [{ origin, localStorage: [{ name: "typo-hero:particles", value }] }],
    },
  });
  const someone = await other.newPage();
  await someone.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
  );
  await someone.goto("./");
  await someone.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  expect(await begin(someone)).toBe(first);
  await other.close();

  // One line named, and the round ended: every ending of the day counts.
  await answer(page, await answers(page));
  await expect(heardAloud(page)).toContainText("Right!");
  await endGame(page, "round");
  await expect(page.locator("img.share-image")).toHaveAttribute(
    "alt",
    /^Typo Hero · Final particle daily #\d+\n/,
  );
  await expect(page.getByRole("button", { name: "Practice this round" })).toBeVisible();
  const named = page.getByText(/^\d+ of 52 particles named$/).first();
  const chartBefore = await named.innerText();
  await page.getByRole("button", { name: "Home" }).first().click();
  const today = page.getByText(/^Today: [1-9] of \d{2} on the first guess\.$/);
  await expect(today).toBeVisible();
  const kept = await today.innerText();

  // The same round again is practice: it changes neither the day's result nor the chart.
  expect(await begin(page)).toBe(first);
  await page.getByRole("button", { name: "Show me" }).click();
  await endGame(page, "round");
  await expect(page.getByText(/^Final particle daily #\d+ · practice$/).first()).toBeVisible();
  await expect(named).toHaveText(chartBefore);
  await page.getByRole("button", { name: "Home" }).first().click();
  await expect(page.getByText(kept)).toBeVisible();
});

test("pressing a line plays from it, and pressing it again stops", async ({ page }) => {
  await start(page);
  const replay = page.getByRole("button", { name: "Replay" });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  const before = page.locator(".context li button");
  await expect(replay).toBeVisible({ timeout: 20_000 });
  for (let n = 0; n < 9 && !(await before.count()); n++) {
    await page.getByRole("button", { name: "Show me" }).click();
    await page.getByRole("button", { name: "Next line" }).click();
    await expect(replay).toBeVisible({ timeout: 20_000 });
  }
  const last = before.last();
  await expect(last).toHaveAttribute("title", "Play from here");
  await last.click();
  await expect(page.locator(".context li.speaking")).toHaveCount(1);
  await expect(last).toHaveAttribute("title", "Stop");
  await last.click();
  await expect(replay).toBeVisible();
  await expect(page.locator(".context li.speaking")).toHaveCount(0);
  // Someone at a computer can go straight on typing.
  if (!(await isTouch(page))) await expect(field(page)).toBeFocused();
  // The line itself plays when pressed beside its blanks, and stops the same way.
  await line(page).click({ position: { x: 4, y: 4 } });
  await expect(stop).toBeVisible();
  await line(page).click({ position: { x: 4, y: 4 } });
  await expect(replay).toBeVisible();
  // It is big enough to press.
  expect((await last.boundingBox())!.height).toBeGreaterThanOrEqual(24);
});

test("a whole scene, a clue and Check fit on a laptop's screen", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone scrolls");
  await start(page);
  for (let n = 0; n < 9 && (await page.locator(".context li").count()) < 3; n++) {
    await page.getByRole("button", { name: "Show me" }).click();
    await page.getByRole("button", { name: "Next line" }).click();
  }
  await expect(page.locator(".context li")).toHaveCount(3);
  const ending = (await answers(page))[0]!;
  await answer(page, [ending === "啊" ? "啦" : "啊"]);
  await expect(page.locator(".clues li").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Check" })).toBeInViewport({ ratio: 1 });
});

test("several particles can be typed at once, with no tones or some", async ({ page }) => {
  await start(page);
  const shown = choices(page);
  await type(page, "gaalaa");
  // The commonest first.
  await expect(shown.nth(0)).toHaveText("㗎喇");
  await expect(shown.nth(1)).toHaveText("㗎啦");
  await expect(shown.nth(2)).toHaveText("㗎嗱");
  await untype(page, "gaalaa");
  await type(page, "aaho2");
  await expect(shown.first()).toHaveText("啊嗬");
  for (const text of await shown.allTextContents()) expect(text).toMatch(/^.嗬$/u);
  await untype(page, "aaho2");
  await type(page, "gaalaa1");
  await expect(shown).toHaveCount(6);
  await page.locator(".choice").first().click();
  const blank = line(page).locator(".blank").first();
  await expect(blank).toHaveText("㗎啦");
  // Each sign takes the color of the tone the player typed: 㗎 the third, 啦 the first.
  await expect(blank.locator(".glyph").nth(0)).toHaveAttribute("data-tone", "3");
  await expect(blank.locator(".glyph").nth(1)).toHaveAttribute("data-tone", "1");
  await expect(blank.locator("svg")).toHaveCount(2);
});

test("on a phone the line, the choices and the keys share the screen, with no other keyboard", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a computer has a keyboard");
  // A small phone, with the browser's own bars taken off.
  await page.setViewportSize({ width: 360, height: 675 });
  await start(page);
  // Nothing here brings up the device's keyboard.
  await expect(page.locator("input, textarea")).toHaveCount(0);
  const still = () => page.evaluate(() => [scrollX, scrollY]);
  const plain = page.getByRole("button", { name: "Tone 3", exact: true });
  await type(page, "gaalaa");
  await expect(line(page).locator(".blank").first()).toContainText("gaalaa");
  for (const part of [line(page), page.locator(".choice").first(), plain])
    await expect(part).toBeInViewport({ ratio: 1 });
  // Keys that lead nowhere are off.
  await expect(pad(page).getByRole("button", { name: "w", exact: true })).toBeEnabled();
  await expect(pad(page).getByRole("button", { name: "i", exact: true })).toBeDisabled();
  await page.locator(".choice").first().click();
  await expect(page.getByRole("button", { name: "Check" })).toBeInViewport({ ratio: 1 });
  await expect(line(page)).toBeInViewport({ ratio: 1 });
  expect(await still()).toEqual([0, 0]);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(675);

  // A sign at the top holds one character, inside its frame.
  await page.getByRole("button", { name: "Show me" }).click();
  const sign = page.locator(".step.missed");
  await expect(sign).toHaveText(/^.$/u);
  const { box, text } = await sign.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const edges = (r: DOMRect) => [r.left, r.right, r.top, r.bottom] as const;
    return {
      box: edges(element.getBoundingClientRect()),
      text: edges(range.getBoundingClientRect()),
    };
  });
  expect(text[0]).toBeGreaterThanOrEqual(box[0]);
  expect(text[1]).toBeLessThanOrEqual(box[1]);
  expect(text[2]).toBeGreaterThanOrEqual(box[2] - 1);
  expect(text[3]).toBeLessThanOrEqual(box[3] + 1);
  await expectAccessible(page);
});

for (const size of [
  { width: 640, height: 300 },
  { width: 844, height: 361 },
])
  test(`held sideways at ${size.width} by ${size.height}, the picture and lines stand beside the keys`, async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, "a computer has a keyboard");
    await page.setViewportSize(size);
    await start(page);
    // The lines before scroll in a list of their own, so some are out of sight.
    const controls = page.locator(
      'main button:not(.blank, .choice, .context button, [aria-label="Report this line"])',
    );
    await expectFitsSideways(page, line(page), controls);
    // With choices, and then with a clue: the two tallest screens of a round.
    await type(page, "gaalaa");
    await expect(page.locator(".choice").first()).toBeInViewport({ ratio: 1 });
    await expectFitsSideways(page, line(page), controls);
    const blanks = await line(page).locator(".blank").all();
    for (const [k, blank] of blanks.entries()) {
      if (k) {
        await blank.click();
        await type(page, "gaalaa");
      }
      await page.locator(".choice").first().click();
    }
    await page.getByRole("button", { name: "Check" }).click();
    await expect(page.locator(".clues")).toBeInViewport({ ratio: 1 });
    await expectFitsSideways(page, line(page), controls);
  });

test("on a very short phone screen, the way home stays in view as well as the line", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a computer has a keyboard");
  // As when another app frames the game and keeps a bar of its own.
  await page.setViewportSize({ width: 360, height: 520 });
  await start(page);
  const home = page.getByRole("button", { name: "Home" });
  // All of it, but for the part of a pixel that scrolling to it may leave out.
  const whole = { ratio: 0.98 };
  for (const part of [home, line(page)]) await expect(part).toBeInViewport(whole);
  // However far the rest is scrolled.
  await page.getByRole("button", { name: "Replay" }).hover();
  await page.mouse.wheel(0, 500);
  await expect(home).toBeInViewport(whole);
});

test("the button to the street lights up under the pointer, and leaving goes back to day", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "a phone has no pointer to hover with");
  await page.goto("./");
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  const gate = page.getByRole("button", { name: /^Final particle daily/ });
  const dusk = () =>
    page
      .locator("main")
      .evaluate((element) => Number(getComputedStyle(element, "::after").opacity));
  await expect(gate).toBeVisible();
  expect(await dusk()).toBe(0);
  await gate.hover();
  await expect.poll(dusk).toBeGreaterThan(0.5);
  await page.mouse.move(2, 2);
  await expect.poll(dusk).toBe(0);
  // The daily climb is no gate.
  await page.getByRole("button", { name: /^Daily climb/ }).hover();
  expect(await dusk()).toBe(0);

  // The walk ends by itself.
  await gate.click();
  const night = page.locator('[data-trip="night"]');
  await expect(night.locator('[data-trip="name"]')).toHaveText(/^Final particle daily #\d+$/);
  await expect(night).toHaveCount(0, { timeout: 8_000 });
  await expect(page.locator("html")).toHaveAttribute("data-scene", "last-word");
  // Nothing has been played yet, so Home leads straight back.
  await page.getByRole("button", { name: "Home" }).click();
  await expect(gate).toBeVisible();
  await expect(night).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-scene");
});

test("keys and buttons make a sound, a picked particle only its hum, and none with sound off", async ({
  page,
}) => {
  // Every sound of a control has some noise in it, and the hum of a tone has none.
  await page.addInitScript(() => {
    const made = { tones: 0, noises: 0 };
    Object.assign(window, { made });
    const { createOscillator, createBufferSource } = BaseAudioContext.prototype;
    BaseAudioContext.prototype.createOscillator = function () {
      made.tones++;
      return createOscillator.call(this);
    };
    BaseAudioContext.prototype.createBufferSource = function () {
      made.noises++;
      return createBufferSource.call(this);
    };
  });
  /** What was heard since the last time it was asked. */
  const heard = () =>
    page.evaluate(() => {
      const { made } = window as unknown as { made: { tones: number; noises: number } };
      const now = { ...made };
      made.tones = made.noises = 0;
      return now;
    });
  await start(page);
  // The way there: choices and buttons.
  expect((await heard()).noises).toBeGreaterThan(0);

  if (await isTouch(page)) {
    await type(page, "laa");
    expect((await heard()).noises).toBe(3);
  } else await type(page, "laa");
  await page.locator(".choice").first().click();
  await expect(line(page).locator(".blank").first()).toHaveText(/\S/);
  expect(await heard()).toEqual({ tones: 1, noises: 0 });

  await page.evaluate(() => (document.documentElement.dataset.sound = "off"));
  await page.getByRole("button", { name: /^Erase/ }).click();
  expect(await heard()).toEqual({ tones: 0, noises: 0 });
});

test("the chart picks particles by tapping, and Erase takes one back", async ({ page }) => {
  await start(page);
  const show = page.getByRole("button", { name: "Show the chart" });
  if (await show.isVisible()) await show.click();
  const chartBox = page.getByRole("region", { name: "Particle chart" });
  const blank = line(page).locator(".blank").first();
  await chartBox.getByRole("button", { name: "㗎 gaa3" }).click();
  await chartBox.getByRole("button", { name: "喇 laa3" }).click();
  await expect(blank).toHaveText("㗎喇");
  await page.getByRole("button", { name: "Erase the last particle" }).click();
  await expect(blank).toHaveText("㗎");
  await expectAccessible(page);
});

test("Last Word shows only under a house style with a particle chart", async ({ page }) => {
  await openSetup(page);
  const mode = page.getByRole("radio", { name: "Last Word" });
  await mode.check({ force: true });
  // It has no difficulty or reading speed to set.
  await expect(page.getByRole("radio", { name: "Normal" })).toHaveCount(0);
  await expectAccessible(page);
  await page.getByRole("radio", { name: "Any", exact: true }).check({ force: true });
  await expect(mode).toHaveCount(0);
  await expect(page.getByRole("radio", { name: "Proof", exact: true })).toBeChecked();
  await page.getByRole("radio", { name: "CantoCaptions" }).check({ force: true });
  await expect(mode).toBeChecked();

  // English has no chart, so the saved mode gives way to Proof there.
  await page.getByRole("button", { name: "Start" }).waitFor();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("radio", { name: "English" }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Proof", exact: true })).toBeChecked();
  await expect(mode).toHaveCount(0);
});

test("an ad before the story can be skipped", async ({ page }) => {
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `${fakeYouTube}\nwindow.fakeYouTube.ads = 1;`,
    }),
  );
  await openSetup(page);
  await page.getByRole("radio", { name: "Last Word" }).check({ force: true });
  await page.getByRole("button", { name: "Start" }).click();
  await skipWalk(page);
  // Playwright's click checks that nothing lies over the button.
  await page
    .frameLocator("iframe[data-fake-youtube]")
    .getByText("Skip ad")
    .click({ timeout: 20_000 });
  await expect(page.locator("[data-front]")).toHaveCount(0);
  const tap = page.getByRole("button", { name: "Tap to start" });
  const stop = page.getByRole("button", { name: "Stop", exact: true });
  await expect(tap.or(stop)).toBeVisible({ timeout: 15_000 });
});
