import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/**
 * Wait until every animation that ends has ended, so checks see the settled page. It polls,
 * because a transition replaced part-way through may never settle its promise.
 */
export async function settle(page: Page) {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity,
      ),
  );
}

/** Run the accessibility check in both color schemes. */
export async function expectAccessible(page: Page) {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await settle(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations, `${colorScheme} scheme`).toEqual([]);
  }
}
