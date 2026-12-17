import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the app opens and passes the accessibility check", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Typo Hero" })).toBeVisible();

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});
