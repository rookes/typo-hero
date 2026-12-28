import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll } from "../../web/e2e/helpers";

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
  await panel.getByText("Written Chinese", { exact: true }).click();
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
