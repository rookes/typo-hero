import { readFileSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

/**
 * A new version is offered on the title screen. The test publishes one by changing the
 * built service worker, which every other test shares, so it runs on its own, after them.
 */
const worker = new URL("../dist/sw.js", import.meta.url);

test("a new version is offered on the title screen, and taken with Update", async ({ page }) => {
  // A returning player: the app was opened before, so the service worker is in charge.
  await page.goto("./");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  const update = page.getByRole("button", { name: "Update" });
  await expect(update).toHaveCount(0);

  const published = readFileSync(worker, "utf8");
  try {
    writeFileSync(worker, `${published}\n// The next version.\n`);
    await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await expect(page.getByText("A new version is ready.")).toBeVisible();
    // The new version takes over and the page reloads into it.
    const reloaded = page.waitForEvent("load");
    await update.click();
    await reloaded;
  } finally {
    writeFileSync(worker, published);
  }
  await expect(page.getByRole("heading", { name: "Typo Hero" })).toBeVisible();
  await expect(update).toHaveCount(0);
});
