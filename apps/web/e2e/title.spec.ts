import { expect, test } from "@playwright/test";
import { expectAccessible, settle } from "./helpers";

test("the app opens on the title screen", async ({ page }) => {
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1, name: "Typo Hero" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "How to play" })).toBeVisible();
  await expectAccessible(page);
});

test(
  "the title plays its typo, then settles on the right spelling",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    const title = page.getByRole("heading", { level: 1 });
    // While the letters hop, some are still moving.
    await expect
      .poll(() => title.evaluate((h) => h.getAnimations({ subtree: true }).length))
      .toBeGreaterThan(0);
    // It is left to end by itself.
    await expect
      .poll(() =>
        title.evaluate(
          (h) =>
            h
              .getAnimations({ subtree: true })
              .filter(
                (a) =>
                  a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity,
              ).length,
        ),
      )
      .toBe(0);
    // Exactly "Typo": a stray space between the letters would show.
    expect(await title.locator(".letters").textContent()).toBe("Typo");
  },
);

test("reduced motion shows the finished title at once", { tag: "@once" }, async ({ page }) => {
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
  await expect(dialog.getByRole("listitem")).toHaveCount(2);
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

test("the title's dots drift, and tapping a fruit tints the page and speeds them up", async ({
  page,
}) => {
  await page.goto("./");
  const screen = page.locator('[data-part="screen"]');
  const style = (name: string) =>
    screen.evaluate((e, n) => e.style.getPropertyValue(`--th-plain-${n}`), name);
  // The dots drift: their place changes, at their resting speed.
  await expect.poll(() => style("dx")).not.toBe("");
  const before = await style("dx");
  await expect.poll(() => style("dx")).not.toBe(before);
  expect(await style("speed")).toBe("1.00");

  await page.locator('[data-part="title-fruit"][data-level="3"]').click();
  await expect(screen).toHaveCSS("--th-plain-heat", "1");
  expect(await style("fruit")).toBe("var(--th-level-3)");
  await expect.poll(async () => parseFloat(await style("speed"))).toBeGreaterThan(2);
  // The page's dots are still drawn, now in the fruit's color.
  await expect(screen).toHaveCSS("background-image", /radial-gradient/);
});

test(
  "reduced motion keeps the dots still, but a fruit still tints the page",
  { tag: "@once" },
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("./");
    const screen = page.locator('[data-part="screen"]');
    await page.locator('[data-part="title-fruit"][data-level="5"]').click();
    await expect(screen).toHaveCSS("--th-plain-heat", "1");
    await page.waitForTimeout(300);
    expect(await screen.evaluate((e) => e.style.getPropertyValue("--th-plain-dx"))).toBe("");
  },
);
