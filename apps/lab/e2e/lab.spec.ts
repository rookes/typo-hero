import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { endGame, expectAccessible, expectNoSidewaysScroll } from "../../web/e2e/helpers";

/** The lab: a workbench for people building packs, published in the game's folder. */
const story = fileURLToPath(new URL("../../web/e2e/fixtures/story.srt", import.meta.url));

const ratings = (page: Page) => page.getByRole("region", { name: "Ratings by kind" });

async function open(page: Page, pack?: string) {
  await page.goto("./lab/");
  if (pack) await page.getByLabel("Pack").selectOption({ label: pack });
  await expect(ratings(page)).toBeVisible({ timeout: 20_000 });
}

async function type(page: Page, right: string, typo: string) {
  await page.getByLabel("The line", { exact: true }).fill(right);
  await page.getByLabel("With a typo").fill(typo);
}

/** On a phone the settings are a view of their own; elsewhere they are always there. */
async function settings(page: Page) {
  const tab = page.getByRole("button", { name: "Settings", exact: true });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("region", { name: "Settings", exact: true });
}

/** Unfold a group of settings. */
const unfold = (panel: Locator, name: string) =>
  panel.locator("summary").filter({ hasText: name }).first().click();

test("a typo is rated by every kind, and settings change it", async ({ page }) => {
  await open(page, "Cantonese");
  await type(page, "我哋一齊去公園", "我哋一起去公園");
  const first = ratings(page).locator("details").first();
  await expect(first).toContainText("Written Chinese");
  await expect(first).toContainText("planted as this");
  await expect(first).toContainText("written-word");
  await expect(first.getByRole("table")).toContainText("maxAmount * clamp(");
  await expect(ratings(page).locator("details")).toHaveCount(10);
  await expect(
    page.getByRole("cell", { name: /一齊 → 一起.*jat1 cai4 → jat1 hei2/ }),
  ).toBeVisible();
  const total = first.locator("tfoot td").first();
  await expect(total).toContainText("1.5");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // Start the kind 1 higher, and give it a measure it does not use.
  let panel = await settings(page);
  await unfold(panel, "Written Chinese");
  await panel.getByLabel("start of Written Chinese, as a number").fill("3.5");
  await panel
    .getByRole("combobox", { name: "Add a factor" })
    .locator("visible=true")
    .selectOption("jyutpingWord");
  await expect(
    panel.getByLabel("neutralDistance of jyutpingWord, Written Chinese", { exact: true }),
  ).toBeVisible();
  await panel.getByText("Code for the pack").click();
  const code = panel.getByRole("region", { name: "Code for the pack" });
  await expect(code).toContainText("const writtenDifficulty: DifficultyPart[] = [");
  await expect(code).toContainText('measure: "jyutping"');
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // The lab remembers, and the game's own settings are untouched.
  const game = () => page.evaluate(() => localStorage.getItem("typo-hero:settings"));
  const before = await game();
  await page.reload();
  await expect(ratings(page)).toBeVisible({ timeout: 20_000 });
  await expect(ratings(page).locator("details").first()).toContainText("start 3.5");
  await expect(ratings(page).locator("details").first()).toContainText("jyutpingWord");
  expect(await game()).toBe(before);
  panel = await settings(page);
  await panel.getByRole("button", { name: "Undo all changes" }).click();
  const typo = page.getByRole("button", { name: "Typo", exact: true });
  await typo.click();
  await expect(total).toContainText("1.5");
});

test("lines show how many typos there are and how likely each is", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Lines", exact: true }).click();
  await page.getByLabel("Lines, one subtitle each").fill("They left their coats behind");
  const spread = page.getByRole("table").first();
  await expect(spread.getByRole("row", { name: /^Every kind/ })).toContainText("100%");
  await expect(spread.getByRole("columnheader")).toHaveText([
    "Kind",
    /Mango/,
    /Persimmon/,
    /Lychee/,
    /Cherry/,
    /Plum/,
    "All",
  ]);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // A cell lists its own typos, and a typo opens in the sandbox.
  await spread
    .getByRole("row", { name: /^Sound-alikes/ })
    .getByRole("button")
    .first()
    .click();
  await expect(page.getByText("Show all")).toBeVisible();
  await page.getByRole("button", { name: "They left there coats behind" }).click();
  await expect(page.getByLabel("With a typo")).toHaveValue("They left there coats behind");
  await expect(ratings(page).locator("details").first()).toContainText("Sound-alikes");
});

const view = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Views" }).getByRole("button", { name, exact: true });

for (const pack of ["English", "Cantonese"])
  test(`a whole ${pack} story shows its spread, and settings move it`, async ({ page }) => {
    await open(page, pack);
    await view(page, "Story").click();
    const spread = page.getByRole("region", { name: "Spread of ratings" });
    await expect(spread.getByRole("button")).toHaveCount(21, { timeout: 60_000 });
    await expect(page.getByText("The pack's own", { exact: true })).toBeHidden();
    // The easiest typos of all, some of them listed.
    await spread.getByRole("button", { name: /^Rated 1.0:/ }).click();
    const samples = page.getByRole("region", { name: "Samples" });
    await expect(samples.getByRole("row").nth(1)).toContainText("1.0");
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);

    const panel = await settings(page);
    await unfold(panel, "Added to all");
    await panel.getByLabel("adjust of Added to all, as a number").fill("1");
    await unfold(panel, "Kind mix");
    await unfold(panel, "Typo density");
    // A pack without a mix can be given one.
    if (pack === "English") await panel.getByRole("button", { name: "Add a kind mix" }).click();
    await expect(panel.getByLabel(/ at Plum$/).first()).toBeAttached();
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    await view(page, "Story").click();
    await expect(page.getByText("The pack's own", { exact: true })).toBeVisible({
      timeout: 30_000,
    });

    await page.getByRole("button", { name: "Plan 8 games" }).click();
    await expect(page.getByRole("columnheader", { name: "Segment 1" })).toBeVisible({
      timeout: 30_000,
    });
  });

test("settings the core would refuse are explained", { tag: "@once" }, async ({ page }) => {
  await open(page);
  const panel = await settings(page);
  await unfold(panel, "Reading");
  await panel.getByLabel("easy of reading, as a number").fill("15");
  await expect(panel.getByRole("alert")).toContainText('with "hard" the faster');
  await view(page, "Play").click();
  await page.getByRole("main").getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Home" })).toBeHidden();
});

test("a game played from the lab comes back to it", async ({ page }) => {
  await open(page);
  await view(page, "Play").click();
  await page.getByLabel("Mode").selectOption("clips");
  await page.getByRole("main").getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Home" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Typo Hero lab" })).toBeHidden();
  // Until the first clip starts, Home leaves at once, as there is no game to end.
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toBeEnabled({
    timeout: 30_000,
  });
  await endGame(page, "game");
  await expect(page.getByRole("heading", { name: "The typos" })).toBeVisible();
  await page.getByRole("button", { name: "Home" }).click();
  await expect(page.getByRole("heading", { name: "Play on your settings" })).toBeVisible();
});

test("the spot test times a person on typos of every level", async ({ page }) => {
  await open(page, "Cantonese");
  await view(page, "Spot test").click();
  await page.getByRole("button", { name: "Start" }).click({ timeout: 60_000 });
  await expect(page.getByRole("region", { name: /^Line 1 of/ })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "I see it" }).click();
  await expect(page.getByText(/^Found in/)).toBeVisible();
  await page.getByRole("button", { name: "Harder than its rating" }).click();
  await page.getByRole("button", { name: "Next line" }).click();

  // Tapping every character in turn finds the typo sooner or later.
  const letters = page.getByRole("region", { name: /^Line 2 of/ }).locator("[data-i]");
  const found = page.getByText(/^Found in/);
  for (let i = 0; i < (await letters.count()) && !(await found.isVisible()); i++)
    await letters.nth(i).click();
  await expect(found).toBeVisible();

  const done = page.getByRole("button", { name: "See the results" });
  while (!(await done.isVisible())) {
    await page.getByRole("button", { name: "Next line" }).click();
    await page.getByRole("button", { name: "Give up" }).click();
  }
  await done.click();
  await expect(page.getByRole("img", { name: /^Seconds taken/ })).toBeVisible();
  await expect(page.getByRole("cell", { name: "harder" })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

test("a person's own subtitles can be the story", { tag: "@once" }, async ({ page }) => {
  await open(page);
  await page.getByLabel("Open a subtitle file").setInputFiles(story);
  await expect(page.getByLabel("Story").locator("option:checked")).toHaveText("story");
  await page.getByRole("button", { name: "Lines", exact: true }).click();
  await page.getByRole("button", { name: "A line from the story" }).click();
  await expect(page.getByLabel("Lines, one subtitle each")).not.toHaveValue("");
});

test("the lab opens beside an installed game", { tag: "@once" }, async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await open(page);
  await expect(page.getByRole("heading", { name: "Typo Hero lab" })).toBeVisible();
});
