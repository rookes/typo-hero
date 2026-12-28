import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, playUntil } from "./helpers";

/**
 * The first visit: Play starts on Proof, which has no difficulty. For a mode that has one, a
 * trial or a choice sets it, and it is remembered.
 */
test.use({ storageState: { cookies: [], origins: [] } });

const fakeYouTube = readFileSync(
  new URL("../../../packages/player-youtube/test/fake-youtube.js", import.meta.url),
  "utf8",
);

const play = (page: Page) => page.getByRole("button", { name: "Play", exact: true });
const heading = (page: Page) => page.getByRole("heading", { name: "Find your difficulty" });

/** From the title to the trial, by choosing a mode that needs a difficulty. */
async function toTrial(page: Page) {
  await play(page).click();
  await expect(page.getByRole("radio", { name: "Proof", exact: true })).toBeChecked();
  await expect(page.getByRole("button", { name: "Start" })).toBeEnabled();
  await page.getByRole("radio", { name: "Rush", exact: true }).check({ force: true });
  await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();
  await page.getByRole("button", { name: "Find my difficulty" }).click();
}

test("a first visit offers the trial, or a choice that later visits remember", async ({ page }) => {
  await page.goto("./");
  await toTrial(page);
  await expect(heading(page)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: /^Hard/ }).click();
  await expect(page.getByRole("heading", { name: "New game" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Hard", exact: true })).toBeChecked();

  await page.reload();
  await play(page).click();
  await expect(page.getByRole("heading", { name: "New game" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Hard", exact: true })).toBeChecked();
  // The trial is still there for the asking.
  await page.getByRole("button", { name: "Find my difficulty" }).click();
  await expect(heading(page)).toBeVisible();
});

test("the trial suggests a difficulty, then goes on to setup", async ({ page }) => {
  // In Cantonese, whose samples play from YouTube's stand-in: its time can run on quickly.
  await page.clock.install();
  await page.route("https://www.youtube.com/iframe_api", (route) =>
    route.fulfill({ contentType: "text/javascript", body: fakeYouTube }),
  );
  await page.goto("./");
  await page.getByRole("radio", { name: "Cantonese" }).check({ force: true });
  await toTrial(page);
  await page.getByRole("button", { name: "Start the trial" }).click();
  const tap = page.getByRole("button", { name: "Tap to start" });
  const lines = page.locator('[data-part="subtitle"][data-line]');
  await expect(tap.or(lines.first())).toBeVisible({ timeout: 20_000 });
  if (await tap.isVisible()) await tap.click();

  // Miss everything for a few lines, going on from each, then stop: Easy it is.
  const next = page.locator('[data-part="next-line"] button');
  for (let line = 0; line < 4; line++) {
    await playUntil(page, next);
    await next.click();
    await expect(next).toHaveCount(0);
  }
  await playUntil(page, page.locator('[data-line="4"]'));
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "End the run" }).click();
  await expect(page.getByRole("heading", { name: "Easy suits you" })).toBeVisible();
  await expectAccessible(page);

  // The player has the last word.
  await page.getByRole("radio", { name: "Normal", exact: true }).check({ force: true });
  await expect(page.getByRole("heading", { name: "Easy suits you" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "New game" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Normal", exact: true })).toBeChecked();
});

test("Normal's reading speed can be set by hand, until a difficulty is chosen", async ({
  page,
}) => {
  await page.goto("./");
  await toTrial(page);
  await page.getByRole("button", { name: /^Normal/ }).click();
  const speed = page.getByRole("slider", { name: "Reading speed" });
  await expect(speed).toHaveAttribute("aria-valuetext", "2.5 words a second");
  // What it does is a press away, and takes no room until then.
  const note = page.getByRole("tooltip", { includeHidden: true });
  await expect(note).toBeHidden();
  await page.getByRole("button", { name: "About Reading speed" }).click();
  await expect(note).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await expect(note).toBeHidden();
  await speed.press("ArrowLeft");
  await expect(speed).toHaveAttribute("aria-valuetext", "2 words a second");
  await expect(page.getByRole("radio", { name: "Normal", exact: true })).toBeChecked();
  await expectAccessible(page);

  await page.reload();
  await play(page).click();
  await expect(speed).toHaveAttribute("aria-valuetext", "2 words a second");
  // Easy waits for the player and Hard never pauses, so neither has a speed to set.
  await page.getByRole("radio", { name: "Hard", exact: true }).check({ force: true });
  await expect(speed).toHaveCount(0);
  await page.getByRole("radio", { name: "Easy", exact: true }).check({ force: true });
  await expect(speed).toHaveCount(0);
  await page.getByRole("radio", { name: "Normal", exact: true }).check({ force: true });
  await expect(speed).toHaveAttribute("aria-valuetext", "2.5 words a second");
  // Hunt has a clock of its own, so the speed is not offered there.
  await page.getByRole("radio", { name: "Hunt", exact: true }).check({ force: true });
  await expect(speed).toHaveCount(0);
});

test(
  "setup rates each clip, and the player's own file, by its subtitles",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    await play(page).click();
    const word = /^(Gentle|Easygoing|Moderate|Busy|Intense) to read$/;
    await expect(page.locator(".card").getByText(word)).toHaveCount(2);
    await page.getByRole("radio", { name: /Your own files/ }).check({ force: true });
    await page
      .getByLabel(/^Subtitles/)
      .setInputFiles(fileURLToPath(new URL("./fixtures/story.srt", import.meta.url)));
    await expect(page.locator(".files").getByText(word)).toHaveCount(1);
  },
);
