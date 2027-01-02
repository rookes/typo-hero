import { fileURLToPath } from "node:url";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { endGame, expectAccessible, expectNoSidewaysScroll } from "../../web/e2e/helpers";

/**
 * The lab: a workbench for people building packs, published in the game's folder. These name no
 * kind, rule or rating of a pack, so that tuning one, or adding to it, breaks nothing here. What
 * the numbers should be is checked in the unit tests, on a made-up pack.
 */
const story = fileURLToPath(new URL("../../web/e2e/fixtures/story.srt", import.meta.url));

const ratings = (page: Page) => page.getByRole("region", { name: "Ratings by kind" });

async function open(page: Page, pack?: string) {
  await page.goto("./lab/");
  if (pack) await page.getByLabel("Pack").selectOption({ label: pack });
  await expect(ratings(page)).toBeVisible({ timeout: 20_000 });
}

/** On a phone the settings are a view of their own; elsewhere they are always there. */
async function settings(page: Page) {
  const tab = page.getByRole("button", { name: "Settings", exact: true });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("region", { name: "Settings", exact: true });
}

const view = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Views" }).getByRole("button", { name, exact: true });

/** Unfold a group of settings. */
const unfold = (panel: Locator, name: string) =>
  panel.locator("summary").filter({ hasText: name }).first().click();

test("a typo is rated by every kind, and settings change it", async ({ page }) => {
  await open(page, "Cantonese");
  // It may open on a word dropped or added, which leaves the measures nothing to compare.
  const compared = page.getByRole("cell", { name: / → / }).first();
  await expect(async () => {
    if (!(await compared.isVisible()))
      await page.getByRole("button", { name: "Plant one from the story" }).click();
    await expect(compared).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
  // The engine planted it, so a rule makes it.
  const first = ratings(page).locator("details").first();
  await expect(first).toContainText("planted as this");
  const kinds = await ratings(page).locator("details").count();
  expect(kinds).toBeGreaterThan(2);
  const total = first.locator("tfoot td").first();
  const before = await total.innerText();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // Rate every typo as low as it goes, then as high, and give them all a measure to go by.
  let panel = await settings(page);
  await unfold(panel, "Added to all");
  const start = panel.getByLabel("adjust of Added to all, as a number");
  const back = () => view(page, "Typo").click();
  for (const [added, rating] of [
    ["-9", "1.0"],
    ["9", "5.0"],
  ] as const) {
    await settings(page);
    await start.fill(added);
    await back();
    await expect(total).toContainText(rating);
  }
  panel = await settings(page);
  const add = panel.getByRole("combobox", { name: "Add a factor" }).locator("visible=true");
  const measured = add.locator('optgroup[label="From a measure"] option').first();
  const factor = await measured.innerText();
  await add.selectOption(factor);
  await expect(panel.getByRole("region", { name: `${factor}, Added to all` })).toBeVisible();
  await panel.getByText("Code for the pack").click();
  const code = panel.getByRole("region", { name: "Code for the pack" });
  await expect(code).toContainText(`const ${factor} = likeness({`);
  await expect(code).toContainText("const adjust: DifficultyPart[] = [");
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // The lab remembers, and the game's own settings are untouched.
  const game = () => page.evaluate(() => localStorage.getItem("typo-hero:settings"));
  const saved = await game();
  await page.reload();
  await expect(ratings(page)).toBeVisible({ timeout: 20_000 });
  await expect(total).toContainText("5.0");
  expect(await game()).toBe(saved);
  panel = await settings(page);
  await panel.getByRole("button", { name: "Undo all changes" }).click();
  await back();
  await expect(total).toHaveText(before);
  await expect(ratings(page).locator("details")).toHaveCount(kinds);
});

test("lines show how many typos there are and how likely each is", async ({ page }) => {
  await open(page);
  await view(page, "Lines").click();
  // Two lines, since the typos of a single one are listed at once.
  await page
    .getByLabel("Lines, one subtitle each")
    .fill("They left their coats behind\nIt was a long walk home");
  const spread = page.getByRole("table").first();
  const all = spread.getByRole("row", { name: /^Every kind/ });
  await expect(all).toContainText("100%");
  await expect(spread.getByRole("columnheader")).toHaveText([
    "Kind",
    /Cherry/,
    /Plum/,
    /Lemon/,
    /Orange/,
    /Watermelon/,
    "All",
  ]);
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);

  // A cell lists its own typos, and a typo opens in the sandbox.
  await all.getByRole("button").first().click();
  await expect(page.getByText("Show all")).toBeVisible();
  await page
    .locator("details summary")
    .filter({ hasText: /\d typos?$/ })
    .first()
    .click();
  const typo = page.getByTitle("Open in Typo").locator("visible=true").first();
  const text = await typo.innerText();
  await typo.click();
  await expect(page.getByLabel("With a typo")).toHaveValue(text);
  await expect(ratings(page).locator("details").first()).toContainText("planted as this");
});

for (const pack of ["English", "Bulgarian", "Cantonese"])
  test(`a whole ${pack} story shows its spread, and settings move it`, async ({ page }) => {
    await open(page, pack);
    await view(page, "Story").click();
    const spread = page.getByRole("region", { name: "Spread of ratings" });
    await expect(spread.getByRole("button")).toHaveCount(21, { timeout: 60_000 });
    await expect(page.getByText("The pack's own", { exact: true })).toBeHidden();
    // Any bar with typos in it lists some of them.
    await spread
      .getByRole("button", { name: /[1-9]\d* possible/ })
      .first()
      .click();
    const samples = page.getByRole("region", { name: "Samples" });
    await expect(samples.getByTitle("Open in Typo").first()).toBeVisible();
    await expect(page.getByText(/^As a clip, with no typos, it is rated/)).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);

    const panel = await settings(page);
    await unfold(panel, "Added to all");
    await panel.getByLabel("adjust of Added to all, as a number").fill("1");
    await unfold(panel, "Kind mix");
    await unfold(panel, "Typo density");
    // A pack without a mix can be given one.
    const add = panel.getByRole("button", { name: "Add a kind mix" });
    if (await add.isVisible()) await add.click();
    await expect(
      panel.getByLabel(pack === "Cantonese" ? / at Durian$/ : / at Watermelon$/).first(),
    ).toBeAttached();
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
  await panel.getByLabel("easy of reading, as a number").fill("99");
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
