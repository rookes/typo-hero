import { expect, test } from "@playwright/test";
import { expectAccessible, settle } from "./helpers";

test("the app opens on the title screen", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1, name: "Typo Hero" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "How to play" })).toBeVisible();
  await expectAccessible(page);
});

test("the title plays its typo, then settles on the right spelling", async ({ page }) => {
  await page.goto("./");
  const title = page.getByRole("heading", { level: 1 });
  // While the letters hop, some are still moving.
  await expect
    .poll(() => title.evaluate((h) => h.getAnimations({ subtree: true }).length))
    .toBeGreaterThan(0);
  await settle(page);
  // Exactly "Typo": a stray space between the letters would show.
  expect(await title.locator(".letters").textContent()).toBe("Typo");
});

test("reduced motion shows the finished title at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const title = page.getByRole("heading", { level: 1 });
  await expect(title.locator(".wordmark")).toHaveCSS("opacity", "1");
  expect(await title.evaluate((h) => h.getAnimations({ subtree: true }).length)).toBe(0);
});

test("How to play opens and closes", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "How to play" }).click();
  const dialog = page.getByRole("dialog", { name: "How to play" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(3);
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Got it" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "How to play" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("buttons rise under the pointer and sink when pressed", async ({ page, isMobile }) => {
  test.skip(isMobile, "Phones have no pointer to hover with.");
  await page.goto("./");
  await settle(page);
  const play = page.getByRole("button", { name: "Play", exact: true });
  const top = async () => (await play.evaluate((b) => b.getBoundingClientRect().top)) as number;
  const resting = await top();

  await play.hover();
  await expect.poll(top).toBeLessThan(resting);

  await page.mouse.down();
  await expect.poll(top).toBeGreaterThan(resting);
  await page.mouse.up();
});
