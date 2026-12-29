import { expect, test } from "@playwright/test";
import { expectAccessible, settle } from "./helpers";

test("the gallery shows every control, and passes the accessibility check", async ({ page }) => {
  await page.goto("./#/gallery");
  await expect(page.getByRole("heading", { level: 1, name: "Gallery" })).toBeVisible();
  await expectAccessible(page);
});

test("choosing a fruit recolors the main buttons", { tag: "@once" }, async ({ page }) => {
  await page.goto("./#/gallery");
  const play = page.getByRole("button", { name: "Play", exact: true });
  const face = () => play.evaluate((b) => getComputedStyle(b).backgroundColor);
  await page.getByRole("radio", { name: "Cherry" }).check({ force: true });
  await settle(page);
  const mango = await face();
  await page.getByRole("radio", { name: "Watermelon" }).check({ force: true });
  await settle(page);
  expect(await face()).not.toBe(mango);
  await expect(page.locator("html")).toHaveAttribute("data-level", "5");
});

test("each effect plays on the stage, then clears away", { tag: "@once" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("./#/gallery");
  const effects = page.locator(".effects");
  const stage = page.locator('[data-part="stage"]');

  // A rare find splats juice behind the line, with glints, and both fade away.
  await effects.getByRole("button", { name: "Rare find" }).click();
  await expect(stage.locator('[data-part="subtitle"] [data-effect="splat"]')).toHaveCount(1);
  await expect(stage.locator('[data-effect="glints"]')).toHaveCount(1);
  await expect(stage.locator("[data-effect]")).toHaveCount(0);

  for (const button of await effects.getByRole("button").all()) await button.click();
  await settle(page);
  expect(errors).toEqual([]);
});

test("the back button returns to the title", { tag: "@once" }, async ({ page }) => {
  await page.goto("./#/gallery");
  await page.getByRole("button", { name: "Back to the title" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Typo Hero" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute("data-level");
});
