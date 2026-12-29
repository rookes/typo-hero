import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  endGame,
  expectAccessible,
  expectFitsSideways,
  expectNoSidewaysScroll,
  playUntil,
  settle,
} from "./helpers";

/**
 * Proof, and the daily climb, which is one. Proof plays the story file with no media, so the
 * timer player runs it and every line is known: what differs from the file is what to mark.
 */
const story = new URL("./fixtures/story.srt", import.meta.url);
const episode = new URL(
  "../../../packages/library-cantocaptions-samples/media/doraemon-004.srt",
  import.meta.url,
);
const originals = readFileSync(story, "utf8")
  .split(/\r?\n\r?\n/)
  .map((block) => block.split(/\r?\n/).slice(2).join(" ").trim())
  .filter(Boolean);

const lines = (page: Page) => page.locator('[data-part="subtitle"][data-line]');
const marks = (page: Page, look = "mark") => page.locator(`[data-mark="${look}"]`);
const heard = (page: Page) => page.locator(".lock:enabled");
const said = (page: Page) => page.locator("main [aria-live]");

const textOf = (line: Locator) =>
  line.evaluate((element) =>
    [...element.querySelectorAll("[data-i]")].map((span) => span.textContent).join(""),
  );

/** A line as it reads once locked in: its characters, and the ones put in place of wrong ones. */
const rightTextOf = (line: Locator) =>
  line.evaluate((element) =>
    [...element.querySelectorAll("[data-i]:not([data-swap]), .now")]
      .map((span) => span.textContent)
      .join("")
      .replaceAll("\u200b", ""),
  );

/** The part of a shown line that differs from the file: from, to, and what should be there. */
function wrongPart(shown: string) {
  let best = { from: 0, to: 0, same: -1 };
  for (const text of originals) {
    if (text === shown) return null;
    const most = Math.min(text.length, shown.length);
    let start = 0;
    while (start < most && text[start] === shown[start]) start++;
    let end = 0;
    while (end < most - start && text.at(-1 - end) === shown.at(-1 - end)) end++;
    if (start + end > best.same) best = { from: start, to: shown.length - end, same: start + end };
  }
  return best;
}

/** The button that plays a line again, by the line's place. */
const replay = (page: Page, i: number) =>
  page.getByRole("button", { name: /^Play this line again/ }).nth(i);

/** Press a character, in its middle, or the gap before it. */
async function press(page: Page, line: Locator, i: number, where: "middle" | "gap" = "middle") {
  const box = (await line.locator(`[data-i="${i}"]`).boundingBox())!;
  const x = where === "gap" ? box.x + 0.5 : box.x + box.width * 0.45;
  await page.mouse.click(x, box.y + box.height / 2);
}

/** Mark all that differs from the file, which is every typo where each line has just one. */
async function markWhatDiffers(page: Page) {
  for (const line of await lines(page).all()) {
    const text = await textOf(line);
    const part = wrongPart(text);
    if (!part) continue;
    if (part.from === part.to) {
      if (part.from < text.length) await press(page, line, part.from, "gap");
    } else
      for (let i = part.from; i < part.to; i++) if (text[i] !== " ") await press(page, line, i);
  }
}

/** Play until a segment comes out perfect, and stay on it. Says its number, from 0. */
async function playToPerfect(page: Page): Promise<number> {
  const lock = page.locator(".lock");
  await playUntil(page, heard(page));
  const segments = await page.locator(".tray .place").count();
  for (let segment = 0; segment < segments; segment++) {
    await playUntil(page, heard(page));
    await markWhatDiffers(page);
    await lock.click();
    if (await page.locator(`[data-place="${segment}"] .kept`).count()) return segment;
    await page.clock.runFor(1000);
    await lock.click();
  }
  throw new Error("No segment came out perfect.");
}

/** The English story, or a Cantonese one, whose language has a dictionary for players. */
async function startProof(page: Page, language?: "Cantonese") {
  await page.clock.install();
  await page.goto("./");
  if (language) await page.getByRole("radio", { name: language }).check({ force: true });
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "Proof", exact: true }).check({ force: true });
  // It is the same for everyone.
  await expect(page.getByRole("radio", { name: "Hard", exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  const file = language ? episode : story;
  await page.getByLabel(/^Subtitles/).setInputFiles(fileURLToPath(file));
  await page.getByText("More options").click();
  await page.getByLabel("Seed").fill("7");
  await page.getByRole("button", { name: "Start" }).click();
}

test("a tap marks a character or a gap, a drag marks a stretch, and either clears", async ({
  page,
}) => {
  await startProof(page);
  const lock = page.locator(".lock");
  await expect(lock).toBeDisabled();
  await playUntil(page, heard(page));
  await settle(page);
  const line = lines(page).first();

  await press(page, line, 1);
  await expect(marks(page)).toHaveCount(1);
  const single = await marks(page).locator("path").getAttribute("d");
  await press(page, line, 6, "gap");
  await expect(marks(page)).toHaveCount(2);
  await press(page, line, 6, "gap");
  await press(page, line, 1);
  await expect(marks(page)).toHaveCount(0);

  // Dragging marks what it passes, as one long shape, and gives up what it goes back over.
  const at = async (i: number) => {
    const box = (await line.locator(`[data-i="${i}"]`).boundingBox())!;
    return [box.x + box.width * 0.45, box.y + box.height / 2] as const;
  };
  await page.mouse.move(...(await at(0)));
  await page.mouse.down();
  await page.mouse.move(...(await at(2)), { steps: 4 });
  await page.mouse.up();
  await expect(marks(page)).toHaveCount(1);
  expect(await marks(page).locator("path").getAttribute("d")).not.toBe(single);
  await page.mouse.move(...(await at(0)));
  await page.mouse.down();
  await page.mouse.move(...(await at(2)), { steps: 4 });
  await page.mouse.up();
  await expect(marks(page)).toHaveCount(0);

  // That goes for the marks on gaps in between, too.
  for (const i of [0, 2]) await press(page, line, i);
  await press(page, line, 2, "gap");
  await expect(marks(page)).toHaveCount(3);
  await page.mouse.move(...(await at(0)));
  await page.mouse.down();
  await page.mouse.move(...(await at(3)), { steps: 6 });
  await page.mouse.up();
  await expect(marks(page)).toHaveCount(0);

  // A press lights up only what it marks: the browser neither flashes the rest nor selects it.
  const sheet = page.locator(".sheet");
  await expect(sheet).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
  await expect(sheet).toHaveCSS("user-select", "none");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test("a press that never ends does not keep the next one from marking", async ({ page }) => {
  await startProof(page);
  await playUntil(page, heard(page));
  await settle(page);
  const line = lines(page).first();
  // Turning a phone or leaving the app can lose the end of a touch.
  await line.locator('[data-i="1"]').evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const at = { clientX: x + width * 0.45, clientY: y + height / 2 };
    const touch = { pointerId: 77, pointerType: "touch", isPrimary: true, bubbles: true };
    element.dispatchEvent(new PointerEvent("pointerdown", { ...at, ...touch }));
  });
  await expect(marks(page)).toHaveCount(1);
  await expect(page.locator(".loupe")).toHaveCount(0);
  await press(page, line, 1);
  await expect(marks(page)).toHaveCount(0);

  // A click with no press before it is one that only the click told of.
  await page.clock.runFor(1000);
  await line.locator('[data-i="1"]').evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    const at = { clientX: x + width * 0.45, clientY: y + height / 2 };
    element.dispatchEvent(new MouseEvent("click", { ...at, detail: 1, bubbles: true }));
  });
  await expect(marks(page)).toHaveCount(1);
  await press(page, line, 1);
  await expect(marks(page)).toHaveCount(0);

  // Turned in the middle of a press, the text is let go, and can be marked where it is now.
  const box = (await line.locator('[data-i="1"]').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height / 2);
  await page.mouse.down();
  await page.setViewportSize({ width: 740, height: 360 });
  await settle(page);
  await page.mouse.up();
  await expect(marks(page)).toHaveCount(1);
  await press(page, line, 1);
  await expect(marks(page)).toHaveCount(0);
});

test("the line being said is marked, and only while it is", { tag: "@once" }, async ({ page }) => {
  await startProof(page);
  const speaking = page.locator(".line.speaking");
  await playUntil(page, speaking);
  await expect(speaking).toHaveCount(1);
  await expect(speaking).toHaveAttribute("data-line", "0");
  await playUntil(page, heard(page));
  await expect(speaking).toHaveCount(0);
});

test("the whole game can be played with the keyboard", { tag: "@once" }, async ({ page }) => {
  await startProof(page);
  await playUntil(page, heard(page));
  // Each step names where it is. The first is the line's first character, with a gap before it.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  await expect(said(page)).toHaveText(/^before /);
  await page.keyboard.press("ArrowRight");
  await expect(said(page)).toHaveText(/^\S$/);
  await page.keyboard.press("Space");
  await expect(said(page)).toHaveText(/, marked$/);
  await expect(marks(page)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(said(page)).toContainText("caught");
  await expect(marks(page, "wrong").or(marks(page, "caught")).first()).toBeAttached();
  await page.clock.runFor(1000);
  await page.keyboard.press("Enter");
  await expect(heard(page)).toHaveCount(0);
  await expect(said(page)).toHaveText(/^Part 2 of \d+/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a whole game: mark, lock in, and see each segment as a fruit", async ({ page, context }) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await startProof(page);
  const lock = page.locator(".lock");
  await playUntil(page, heard(page));
  const segments = await page.locator(".tray .place").count();
  for (let segment = 0; segment < segments; segment++) {
    await playUntil(page, heard(page));
    if (segment === 0) {
      // Played again, it is the same lines, and the marks stay.
      await press(page, lines(page).first(), 0);
      // The ear on the button is a bonus for hearing them once, which this gives up.
      await expect(page.locator(".bonus.ready:not(.lost)")).toHaveCount(1);
      await page.getByRole("button", { name: "Play it again" }).click();
      await expect(page.locator(".bonus.lost")).toHaveCount(1);
      await page.clock.runFor(12_000);
      await expect(marks(page)).toHaveCount(1);
      await press(page, lines(page).first(), 0);
    }
    await markWhatDiffers(page);
    await lock.click();
    await expect(marks(page)).toHaveCount(0);
    await page.clock.runFor(1000);
    // The lines now read as the file has them, right or wrong as the marks were.
    for (const line of await lines(page).all())
      expect(originals).toContain(await rightTextOf(line));
    await expectNoSidewaysScroll(page);
    if (segment === 1) await expectAccessible(page);
    await lock.click();
  }
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.locator(".card")).toHaveCount(segments);
  // Most typos are alone in their line, where the difference from the file is just the typo.
  expect(await page.locator(".card.caught").count()).toBeGreaterThan(2);
  await expect(page.getByText("points", { exact: true })).toBeVisible();
  await expect(page.locator("img.share-image")).toHaveAttribute("alt", /^Typo Hero · Proof\n/);

  // A chosen card opens to the whole text put right, with what was there above it.
  await page.locator("button.spot").first().click();
  const chosen = page.locator(".card.chosen");
  // It has a row for each line.
  expect(await chosen.locator(".sentence").count()).toBeGreaterThan(1);
  expect(await chosen.locator(".sentence mark, .sentence del").count()).toBeGreaterThan(0);
  // The first segment was played again, and the others were heard just once.
  await expect(chosen.getByRole("img", { name: "Heard just once" })).toHaveCount(0);
  await page.locator("button.spot").nth(1).click();
  await expect(chosen.getByRole("img", { name: "Heard just once" })).toHaveCount(1);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // Many lines scroll in the card, and what it earned stays in view.
  const box = chosen.getByRole("group", { name: "The lines, put right" });
  await page.setViewportSize({ width: 360, height: 300 });
  const { shown, all } = await box.evaluate((e) => ({
    shown: e.clientHeight,
    all: e.scrollHeight,
  }));
  expect(shown).toBeLessThanOrEqual(0.32 * 300 + 1);
  expect(all).toBeGreaterThan(shown);
  const earned = (await chosen.locator(".earned").boundingBox())!;
  const text = (await box.boundingBox())!;
  expect(earned.y).toBeGreaterThanOrEqual(text.y + text.height - 1);

  // Any of its lines can be reported, or just the wrong words, once the player has confirmed.
  await page.setViewportSize({ width: 360, height: 675 });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const flag = page.getByRole("button", { name: /^Report this line/ }).nth(1);
  await flag.click();
  // At a button's edge, the mouse would make it rise and sink for as long as it stays.
  await page.mouse.move(0, 0);
  const dialog = page.getByRole("dialog", { name: "Report the subtitles" });
  const ticks = dialog.getByRole("checkbox");
  expect(await ticks.count()).toBeGreaterThan(1);
  await expect(dialog.getByText(/^This copies the lines you picked/)).toBeVisible();
  const copy = dialog.getByRole("button", { name: "Copy the report" });
  await expect(copy).toBeDisabled();
  await expectAccessible(page);
  await dialog.locator("[data-report='0'] span").nth(1).click();
  await expect(ticks.first()).toBeChecked();
  await ticks.nth(1).check();
  await settle(page);
  await expectAccessible(page);
  await page.setViewportSize({ width: 740, height: 360 });
  for (const button of await dialog.getByRole("button").all())
    await expect(button).toBeInViewport({ ratio: 1 });
  await copy.click();
  await expect(dialog.getByText(/^Copied\. Paste it/)).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report.match(/^Line: /gm)).toHaveLength(2);
  expect(report.match(/^Wrong part: \S+$/gm)).toHaveLength(1);
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(dialog).toHaveCount(0);

  // Leaving it sends nothing.
  await flag.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a perfect segment's fruit gathers from its typos, and is kept", async ({ page }) => {
  await startProof(page);
  const segment = await playToPerfect(page);
  const kept = page.locator(`[data-place="${segment}"] .kept`);
  // It forms in the middle of the screen, over everything, and its place waits for it.
  await expect(page.locator(".flight .fruit")).toBeAttached();
  await expect(page.locator(".flight")).toHaveCSS("pointer-events", "none");
  await expect(kept).toBeHidden();
  // Each bonus shows what it multiplies by: the ear, and a perfect segment. English has no
  // dictionary, so there is no eye.
  await expect(page.locator('.again [data-part="multiplier"]')).toHaveText("×1.2");
  await expect(page.locator('.perfect [data-part="multiplier"]')).toHaveText(/^Perfect\s*×1\.4$/);
  await expect(page.locator('.look [data-part="multiplier"]')).toHaveCount(0);
  await expect(said(page)).toHaveText(/^Perfect! \d+ points\. Fruit collected: \w+\.$/);
  await expect(kept).toBeVisible();
  await expect(page.locator(".flight")).toHaveCount(0);
  await expectNoSidewaysScroll(page);
  const level = (await kept.locator(".collected").getAttribute("data-level"))!;

  // The results say which fruit is new, and the title screen how many there are.
  await endGame(page, "game");
  const harvest = page.locator(".harvest");
  await expect(harvest.locator(".more")).toHaveText("+1");
  await expect(harvest.locator(`li[data-level="${level}"] b`)).toHaveText("1");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Home" }).first().click();
  const fruit = page.locator(`.basket button[data-level="${level}"]`);
  await expect(fruit).toHaveAccessibleName(/^\w+: 1$/);
  await expect(fruit.locator("b")).toHaveCSS("opacity", "0");
  await fruit.click();
  await expect(fruit.locator("b")).toHaveCSS("opacity", "1");
  await expect(fruit.locator("b")).toHaveText("1");
  await page.reload();
  await expect(fruit).toHaveAccessibleName(/^\w+: 1$/);
});

test(
  "with reduced motion, a perfect segment's fruit is just there",
  { tag: "@once" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await startProof(page);
    const segment = await playToPerfect(page);
    await expect(page.locator(`[data-place="${segment}"] .kept`)).toBeVisible();
    await expect(page.locator(".flight")).toHaveCount(0);
    await expect(page.locator(".kept .sway")).toHaveCSS("animation-name", "none");
  },
);

test("a line can be played again by itself, for the same bonus as all of them", async ({
  page,
}) => {
  await startProof(page);
  // The buttons are there once the lines were heard, and lie clear of the text.
  await playUntil(page, lines(page).first());
  await expect(replay(page, 0)).toHaveCount(0);
  await playUntil(page, heard(page));
  await settle(page);
  const count = await lines(page).count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i++) {
    const button = (await replay(page, i).boundingBox())!;
    const text = (await lines(page).nth(i).boundingBox())!;
    expect(button.x + button.width).toBeLessThan(text.x);
    expect(button.width).toBeGreaterThanOrEqual(36);
    expect(button.height).toBeGreaterThanOrEqual(36);
  }
  const speaking = page.locator(".line.speaking");
  await expect(page.locator(".bonus.ready:not(.lost)")).toHaveCount(1);
  await replay(page, 1).click();
  // Pressing it marks nothing.
  await expect(marks(page)).toHaveCount(0);
  await playUntil(page, speaking);
  await expect(speaking).toHaveAttribute("data-line", "1");
  await expect(page.locator(".bonus.lost")).toHaveCount(1);
  await page.clock.runFor(12_000);
  await expect(speaking).toHaveCount(0);
  await expectAccessible(page);

  // Locked in, a line plays again for free. The points come without the bonus given up.
  const multiplier = page.locator('.again [data-part="multiplier"]');
  await markWhatDiffers(page);
  await page.locator(".lock").click();
  await expect(page.locator(".points b")).not.toHaveText("0");
  await expect(multiplier).toHaveCount(0);
  await page.clock.runFor(1000);
  await page.locator(".lock").click();
  await playUntil(page, heard(page));
  await page.locator(".lock").click();
  await replay(page, 0).click();
  await expect(page.locator(".bonus.won")).toHaveCount(1);
  // With nothing found, there is nothing for it to multiply.
  await expect(multiplier).toHaveCount(0);
});

test("a word can be looked up, which gives up a bonus once it shows", async ({
  page,
  isMobile,
}) => {
  await startProof(page, "Cantonese");
  await playUntil(page, heard(page));
  await settle(page);
  const look = page.getByRole("button", { name: "Look up a word" });
  const lost = page.locator(".look .bonus.lost");
  const word = page.locator('[data-part="word"]');
  await expect(page.locator(".bonus.ready:not(.lost)")).toHaveCount(2);
  await look.click();
  await expect(look).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(isMobile ? "Tap a word" : "Point at a word")).toBeVisible();
  // Opening it costs nothing.
  await expect(lost).toHaveCount(0);

  const at = async (i: number) => {
    const box = (await lines(page).first().locator(`[data-i="${i}"]`).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  if (isMobile) await page.touchscreen.tap(...(await at(0)));
  else await page.mouse.move(...(await at(0)));
  await expect(word).toBeVisible();
  // How it is read, what it means, and whose dictionary says so.
  await expect(word.locator(".reading")).toHaveText(/^[a-z]+[1-6]( [a-z]+[1-6])*$/);
  await expect(word.locator("li").first()).toHaveText(/[a-z]{2}/);
  await expect(word).toContainText("words.hk");
  await expect(lost).toHaveCount(1);
  // A tap on it again closes it, but a click does not, since the mouse is still on it.
  if (isMobile) {
    await page.touchscreen.tap(...(await at(0)));
    await expect(word).toHaveCount(0);
  }
  await page.mouse.move(0, 0);
  await page.mouse.click(...(await at(0)));
  await expect(word).toBeVisible();
  // The text takes no marks meanwhile, and the card stays on the screen.
  await expect(marks(page)).toHaveCount(0);
  const box = (await word.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // Pressed again, the button puts it away, and the text can be marked.
  await look.click();
  await expect(word).toHaveCount(0);
  await press(page, lines(page).first(), 0);
  await expect(marks(page)).toHaveCount(1);
  await expect(page.locator(".again .bonus.lost")).toHaveCount(0);
});

/** Play until a segment is locked in that puts some text right, and wait for that. */
async function playToSwap(page: Page): Promise<Locator> {
  const right = page.locator(".swap .now:not([data-empty])");
  for (let i = 0; i < 8; i++) {
    await playUntil(page, heard(page));
    await page.locator(".lock").click();
    await page.clock.runFor(1500);
    if (await right.count()) return right.first();
    await page.locator(".lock").click();
  }
  throw new Error("No segment was put right.");
}

test("words of the text put right can be looked up, for nothing, until the next lines", async ({
  page,
  isMobile,
}) => {
  await startProof(page, "Cantonese");
  const look = page.getByRole("button", { name: "Look up a word" });
  const word = page.locator('[data-part="word"]');
  const right = await playToSwap(page);
  await settle(page);
  const points = await page.locator(".points b").textContent();
  await expect(look).toHaveAttribute("aria-pressed", "false");
  await look.click();
  await expect(look).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(isMobile ? "Tap a word" : "Point at a word")).toBeVisible();
  // While it is in use its edge is gold, and it sparkles.
  await expect(look).toHaveCSS("border-top-color", "rgb(255, 213, 46)");
  await expect(page.locator(".sparkles i")).toHaveCount(3);

  // The word is the right one, not the typo that was there.
  const box = (await right.boundingBox())!;
  const middle = [box.x + box.width / 2, box.y + box.height / 2] as const;
  if (isMobile) await page.touchscreen.tap(...middle);
  else await page.mouse.move(...middle);
  await expect(word).toBeVisible();
  const now = (await right.textContent())!.trim();
  const shown = (await word.locator("b").first().textContent())!;
  expect([...now].some((ch) => shown.includes(ch))).toBe(true);
  await expect(marks(page, "looked")).toHaveCount(1);
  await expect(page.locator(".look .bonus.lost")).toHaveCount(0);
  await expect(page.locator(".points b")).toHaveText(points!);
  await expectAccessible(page);

  // It is off again for the next lines, where a word costs a bonus.
  await page.locator(".lock").click();
  await expect(look).toHaveAttribute("aria-pressed", "false");
  await expect(word).toHaveCount(0);
  await expect(look).not.toHaveCSS("border-top-color", "rgb(255, 213, 46)");
  await expect(page.locator(".sparkles")).toHaveCount(0);
});

test("a segment's lines can be reported once it is put right, down to a character", async ({
  page,
  context,
  isMobile,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await startProof(page, "Cantonese");
  const flag = page.getByRole("button", { name: "Report these lines" });
  await playUntil(page, heard(page));
  await expect(flag).toHaveCount(0);
  const again = page.getByRole("button", { name: "Play it again", exact: true });
  const before = await again.boundingBox();
  await page.locator(".lock").click();
  await page.clock.runFor(1500);
  await expect(flag).toBeVisible();
  // It is at the right, past the main button and the magnifying glass.
  const leftOf = async (part: Locator) => (await part.boundingBox())!.x;
  const look = page.getByRole("button", { name: "Look up a word" });
  expect(await leftOf(flag)).toBeGreaterThan(await leftOf(look));
  expect(await leftOf(look)).toBeGreaterThan(await leftOf(page.locator(".lock")));
  // Nothing moved to make room for it.
  expect(await again.boundingBox()).toEqual(before);
  await expectNoSidewaysScroll(page);
  await settle(page);
  await expectAccessible(page);

  await flag.click();
  await page.mouse.move(0, 0);
  const dialog = page.getByRole("dialog", { name: "Report the subtitles" });
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(dialog.getByText("Select each line that is wrong.")).toBeVisible();
  const letters = dialog.locator("[data-report='0'] span");
  const copy = dialog.getByRole("button", { name: "Copy the report" });
  // A tap is about one character, though it is part of a word.
  await settle(page);
  const { x, y, width, height } = (await letters.nth(1).boundingBox())!;
  if (isMobile) await page.touchscreen.tap(x + width / 2, y + height / 2);
  else await page.mouse.click(x + width / 2, y + height / 2);
  await expect(dialog.locator("[data-report='0'] .on")).toHaveCount(1);
  const picked = await letters.nth(1).textContent();
  await copy.click();
  await expect(dialog.getByText(/^Copied\. Paste it/)).toBeVisible();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  expect(report.match(/^Wrong part: .*$/gm)).toEqual([`Wrong part: ${picked}`]);

  // The game goes on where it was, with no menu in the way.
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".lock").click();
  await expect(flag).toHaveCount(0);
  await playUntil(page, heard(page));
});

test("words can be looked up with the keyboard", { tag: "@once" }, async ({ page }) => {
  await startProof(page, "Cantonese");
  await playUntil(page, heard(page));
  await page.getByRole("button", { name: "Look up a word" }).click();
  await expect(page.getByText("Point at a word")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-part="word"]')).toBeVisible();
  await expect(said(page)).toHaveText(/^\S+, [a-z]+[1-6]/);
  // Escape puts it away, and does not open the menu.
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-part="word"]')).toHaveCount(0);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // Once locked in, the arrow keys go from word to word of the text put right.
  await page.getByRole("button", { name: "Look up a word" }).click();
  await page.locator(".lock").click();
  await expect(said(page)).not.toHaveText(/^\S+, [a-z]+[1-6]/);
  const word = page.locator('[data-part="word"] .head b');
  await page.keyboard.press("ArrowRight");
  const first = await word.textContent();
  await expect(said(page)).toHaveText(new RegExp(`^${first}, `));
  await page.keyboard.press("ArrowRight");
  await expect(word).not.toHaveText(first!);
  await page.keyboard.press("ArrowLeft");
  await expect(word).toHaveText(first!);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-line="1"] [data-mark="looked"]')).toHaveCount(1);
});

test.describe("with no connection to the dictionary", () => {
  // The offline worker would fetch it by itself, past the block made here.
  test.use({ serviceWorkers: "block" });

  test(
    "a dictionary that does not load says so, and costs nothing",
    { tag: "@once" },
    async ({ page }) => {
      await page.route(/\/glossary-[^/]*\.js$/, (route) => route.abort());
      await startProof(page, "Cantonese");
      await playUntil(page, heard(page));
      const look = page.getByRole("button", { name: "Look up a word" });
      await look.click();
      await expect(page.getByText(/^The dictionary did not load/)).toBeVisible();
      await expect(look).toHaveAttribute("aria-pressed", "false");
      await expect(page.locator(".bonus.lost")).toHaveCount(0);
    },
  );
});

test("an English game has no dictionary to offer", { tag: "@once" }, async ({ page }) => {
  await startProof(page);
  await playUntil(page, heard(page));
  await expect(page.getByRole("button", { name: "Look up a word" })).toHaveCount(0);
});

test("Proof fits a phone held sideways", { tag: "@once" }, async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await startProof(page);
  await playUntil(page, heard(page));
  await expectFitsSideways(page, page.locator(".media"), page.locator("main button"));
  // The lines are beside the picture, and all of them show. The buttons are under it, so the
  // lines have more than half of the width.
  const media = (await page.locator(".media").boundingBox())!;
  const lock = (await page.locator(".lock").boundingBox())!;
  expect(lock.y).toBeGreaterThanOrEqual(media.y + media.height);
  expect(lock.x + lock.width).toBeLessThanOrEqual(media.x + media.width);
  expect((await page.locator(".sheet").boundingBox())!.width).toBeGreaterThan(370);
  for (const line of await lines(page).all()) {
    const box = (await line.boundingBox())!;
    expect(box.x).toBeGreaterThan(media.x + media.width);
    expect(box.y + box.height).toBeLessThanOrEqual(360);
  }

  // With the flag, the buttons still fit under the picture, on the smallest phones too.
  await page.locator(".lock").click();
  await page.clock.runFor(1500);
  for (const size of [
    { width: 740, height: 360 },
    { width: 568, height: 300 },
  ]) {
    await page.setViewportSize(size);
    await settle(page);
    await expectFitsSideways(page, page.locator(".media"), page.locator("main button"));
    const [first, last] = [
      (await page.locator(".flag button").boundingBox())!,
      (await page.locator(".controls button").last().boundingBox())!,
    ];
    expect(first.x).toBeGreaterThanOrEqual(0);
    expect(last.x + last.width).toBeLessThanOrEqual(
      (await page.locator(".sheet").boundingBox())!.x,
    );
  }
});

test("a finger on the text sees what it marks, above it", async ({ page, isMobile }) => {
  test.skip(!isMobile, "for touch screens");
  await startProof(page);
  await playUntil(page, heard(page));
  await settle(page);
  const box = (await lines(page).first().locator('[data-i="0"]').boundingBox())!;
  const [x, y] = [box.x + box.width * 0.45, box.y + box.height / 2];
  const touch = await page.context().newCDPSession(page);
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  const loupe = page.locator(".loupe");
  await expect(loupe.locator("b.on")).toHaveText(/\S/);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(loupe).toHaveCount(0);
  await expect(marks(page)).toHaveCount(1);
});

test("text can be marked when the browser has stopped telling of touches", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "for touch screens");
  await startProof(page);
  await playUntil(page, heard(page));
  await settle(page);
  const browser = page.context();
  // The browser takes a touch for a scroll, and never hears that the finger was lifted, as when
  // the app is left just then. From then on it sends no pointer events for any touch.
  await page.addStyleTag({ content: ".proof { touch-action: auto !important; }" });
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
    for (const type of ["pointerdown", "pointercancel"])
      addEventListener(type, () => seen.push(type), { capture: true });
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  const lost = await browser.newCDPSession(page);
  const picture = (await page.locator(".media").boundingBox())!;
  const x = picture.x + 40;
  for (let k = 0; k < 8; k++) {
    const touchPoints = [{ x, y: picture.y + picture.height - 10 - k * 10, id: 9 }];
    await lost.send("Input.dispatchTouchEvent", {
      type: k ? "touchMove" : "touchStart",
      touchPoints,
    });
  }
  await expect.poll(seen).toEqual(["pointerdown", "pointercancel"]);

  const line = lines(page).first();
  const at = async (i: number) => {
    const box = (await line.locator(`[data-i="${i}"]`).boundingBox())!;
    return { x: box.x + box.width * 0.45, y: box.y + box.height / 2 };
  };
  const tap = async (i: number) => {
    const session = await browser.newCDPSession(page);
    const point = { ...(await at(i)), id: 1 };
    await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await tap(1);
  await expect(marks(page)).toHaveCount(1);
  await tap(1);
  await expect(marks(page)).toHaveCount(0);

  // So does a drag.
  const drag = await browser.newCDPSession(page);
  for (const i of [0, 1, 2, 3])
    await drag.send("Input.dispatchTouchEvent", {
      type: i ? "touchMove" : "touchStart",
      touchPoints: [{ ...(await at(i)), id: 1 }],
    });
  await drag.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(marks(page)).toHaveCount(1);
  await expect(page.locator(".loupe")).toHaveCount(0);
  expect(await seen()).toEqual(["pointerdown", "pointercancel"]);
});

test("the daily climb starts from the title, and a second play is practice", async ({ page }) => {
  await page.goto("./");
  const daily = page.getByRole("button", { name: /^Daily climb #\d+$/ });
  await daily.click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  // A line's place is there before it is said, so wait for a line that shows.
  const line = page.locator('[data-part="subtitle"][data-line]:not([aria-hidden])').first();
  await expect(tap.or(line).first()).toBeVisible({ timeout: 20_000 });
  if (await tap.isVisible()) await tap.click();
  await expect(line).toBeVisible({ timeout: 15_000 });
  await endGame(page, "game");
  await expect(page.getByRole("heading", { name: "Results" })).toBeAttached();
  await expect(page.locator("img.share-image")).toHaveAttribute(
    "alt",
    /^Typo Hero · Daily climb #\d+\n/,
  );

  await page.getByRole("button", { name: "Home" }).first().click();
  await expect(page.getByText(/^Today: 0 points\.$/)).toBeVisible();
  await daily.click();
  await expect(page.getByText(/Daily climb #\d+ · practice/).first()).toBeAttached({
    timeout: 20_000,
  });
});
