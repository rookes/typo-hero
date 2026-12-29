import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, expectNoSidewaysScroll } from "./helpers";

/**
 * Bulgarian: the language choice on the title screen, and the samples, most of which play from
 * YouTube. YouTube's script is swapped for the player's stand-in, with a clock in place of a
 * video, so these tests need no connection.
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

async function chooseBulgarian(page: Page) {
  await page.goto("./");
  await page.getByRole("radio", { name: "Bulgarian" }).check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-language", "bulgarian");
}

test("setup offers the Bulgarian samples and house style, and reads own files as Bulgarian", async ({
  page,
}) => {
  await chooseBulgarian(page);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Short titles" })).toBeAttached();
  await expect(page.getByRole("radio", { name: /The Open Window/ })).toHaveCount(0);
  await expect(page.getByText("Needs a connection").first()).toBeVisible();
  // Open licences ask for credit where the film is offered.
  await page.getByRole("radio", { name: /Elephants Dream/ }).check({ force: true });
  await expect(page.getByRole("link", { name: /Blender Foundation/ })).toHaveAttribute(
    "href",
    "https://youtu.be/ePVe9FzuFfQ",
  );
  await expect(page.getByText("CC BY 2.5")).toBeVisible();
  await page.getByRole("radio", { name: /Извинявайте/ }).check({ force: true });
  await expect(page.getByRole("link", { name: /NO BLINK/ }).first()).toHaveAttribute(
    "href",
    "https://youtu.be/gb0AgngusXM",
  );
  await expectAccessible(page);
  // It has no chart of sentence endings, which Last Word needs.
  await expect(page.getByRole("radio", { name: "Last Word", exact: true })).toHaveCount(0);
  await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
  await expect(page.getByText("Read as Bulgarian")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await expectAccessible(page);
});

for (const [title, player] of [
  ["Извинявайте", "iframe[data-fake-youtube]"],
  ["Elephants Dream", "iframe[data-fake-youtube]"],
  ["Уики обича Земята", "video"],
] as const)
  test(`${title} plays, with its subtitles in Sofia Sans`, async ({ page }) => {
    await chooseBulgarian(page);
    await page.getByRole("button", { name: "Play", exact: true }).click();
    await page.getByRole("radio", { name: "Clips", exact: true }).check({ force: true });
    await page.getByRole("radio", { name: new RegExp(title) }).check({ force: true });
    await page.getByRole("button", { name: "Start" }).click();
    const tap = page.getByRole("button", { name: "Tap to start" });
    const shown = page.locator('[data-part="subtitle"] [data-i]').first();
    await expect(tap.or(shown).first()).toBeAttached({ timeout: 20_000 });
    if (await tap.isVisible()) await tap.click();
    await expect(shown).toBeAttached({ timeout: 15_000 });

    const subtitle = page.locator('[data-part="subtitle"]').first();
    await expect(subtitle).toHaveAttribute("lang", "bg");
    await expect(subtitle).toContainText(/\p{Script=Cyrillic}/u);
    await expect(page.locator(player)).toBeVisible();
    // The Cyrillic font was ready before the first line showed.
    expect(await page.evaluate(() => document.fonts.check('bold 1em "Sofia Sans"', "Жълт"))).toBe(
      true,
    );
  });
