import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Wait for every animation that ends to end, so checks see the settled page. */
export async function settle(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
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
