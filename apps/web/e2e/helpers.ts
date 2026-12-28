import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Bring every animation that ends to its end, so checks see the settled page without waiting
 * for it. It polls, because the end of one animation may start another.
 */
export async function settle(page: Page) {
  await page.waitForFunction(() => {
    const moving = document
      .getAnimations()
      .filter(
        (a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity,
      );
    for (const animation of moving) animation.finish();
    return moving.length === 0;
  });
}

/**
 * Let the game's time run on quickly until something shows. The page's timers and frames all
 * happen, in order, but nobody waits for them. Call `page.clock.install()` before opening the
 * page. Audio and video files keep real time, so this suits games with no media, or with
 * YouTube's stand-in.
 */
export async function playUntil(page: Page, shown: Locator) {
  await expect
    .poll(
      async () => {
        await page.clock.runFor(500);
        return shown.count();
      },
      { timeout: 60_000, intervals: [0] },
    )
    .toBeGreaterThan(0);
}

/** Open the menu with the Home button, and end the game from it. */
export async function endGame(page: Page, words: "game" | "hunt" | "round") {
  await page.getByRole("button", { name: "Home" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: `End the ${words}` })
    .click();
}

/** Nothing is wider than the screen, so the page cannot slip sideways. */
export async function expectNoSidewaysScroll(page: Page) {
  const over = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
  expect(await page.evaluate(over)).toBeLessThanOrEqual(0);
}

/**
 * A phone held sideways: the whole screen fits without scrolling, and none of the controls
 * lies over the picture or outside the screen.
 */
export async function expectFitsSideways(page: Page, picture: Locator, controls: Locator) {
  await settle(page);
  await expectNoSidewaysScroll(page);
  const over = () => document.documentElement.scrollHeight - innerHeight;
  expect(await page.evaluate(over)).toBeLessThanOrEqual(0);
  const frame = (await picture.boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(await controls.count()).toBeGreaterThan(0);
  for (const control of await controls.all()) {
    const box = (await control.boundingBox())!;
    const name = (await control.getAttribute("aria-label")) ?? (await control.innerText());
    expect(box.x, name).toBeGreaterThanOrEqual(0);
    expect(box.y, name).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, name).toBeLessThanOrEqual(width);
    expect(box.y + box.height, name).toBeLessThanOrEqual(height);
    const beside = box.x + box.width <= frame.x + 1 || box.x >= frame.x + frame.width - 1;
    const above = box.y + box.height <= frame.y + 1;
    const below = box.y >= frame.y + frame.height - 1;
    expect(beside || above || below, `${name} is clear of the picture`).toBe(true);
  }
}

/** Skip the walk to Last Word's street at night, as a key press does. */
export async function skipWalk(page: Page) {
  const night = page.locator('[data-trip="night"]');
  await expect(night).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(night).toHaveCount(0);
}

/** The rules whose answer depends on the color scheme. */
const COLOR_RULES = ["color-contrast", "link-in-text-block"];

/**
 * Run the accessibility check: every rule in the light scheme, then the rules about color
 * again in the dark one.
 */
export async function expectAccessible(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await settle(page);
    // This mode skips frames from other sites, which these tests never have, and so needs no
    // second page to put the results together.
    const axe = new AxeBuilder({ page }).setLegacyMode();
    if (colorScheme === "dark") axe.withRules(COLOR_RULES);
    const { violations } = await axe.analyze();
    expect(violations, `${colorScheme} scheme`).toEqual([]);
  }
}
