import { expect, test } from "@playwright/test";

/**
 * The speed budget (DESIGN.md, Session builder): a ten-clip game must be ready within two
 * seconds on a phone-class CPU. Chrome slows the CPU four times to stand in for a phone.
 * It runs on its own, after the other tests, so they do not compete for the CPU.
 */
test("a ten-clip game is ready within two seconds on a slow phone", async ({ page }, info) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await page.getByRole("radio", { name: "10", exact: true }).check({ force: true });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("progressbar", { name: "Progress" })).toBeVisible({
    timeout: 20_000,
  });
  const [ms] = await page.evaluate(() =>
    performance.getEntriesByName("prepare").map((e) => e.duration),
  );
  info.annotations.push({ type: "build time", description: `${Math.round(ms!)} ms` });
  expect(ms).toBeLessThan(2000);
});
