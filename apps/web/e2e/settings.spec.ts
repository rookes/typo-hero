import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { expectAccessible } from "./helpers";

/** The settings screen: what lasts from game to game, open from the title and from setup. */
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const radio = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });

test("the difficulty can be changed from the title screen, and is kept", async ({ page }) => {
  await page.goto("./");
  await expect(button(page, "Settings")).toBeInViewport({ ratio: 1 });
  await button(page, "Settings").click();
  await expect(heading(page, "Settings")).toBeVisible();
  await expect(radio(page, "Normal")).toBeChecked();
  await expect(page.getByRole("slider", { name: "Reading speed" })).toHaveAttribute(
    "aria-valuetext",
    "1.5 words a second",
  );
  await expectAccessible(page);
  await radio(page, "Hard").check({ force: true });
  await button(page, "Back").click();
  await expect(heading(page, "Typo Hero")).toBeVisible();

  await page.reload();
  await button(page, "Play").click();
  await radio(page, "Rush").check({ force: true });
  await expect(radio(page, "Hard")).toBeChecked();
});

test(
  "the trial can be taken again from the settings, and comes back to them",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    await button(page, "Settings").click();
    await button(page, "Find my difficulty").click();
    await expect(heading(page, "Find your difficulty")).toBeVisible();
    await expect(button(page, "Start the trial")).toBeVisible();
    await button(page, "Back").click();
    await expect(heading(page, "Settings")).toBeVisible();

    await button(page, "Find my difficulty").click();
    await page.getByRole("button", { name: /^Hard/ }).click();
    await expect(heading(page, "Settings")).toBeVisible();
    await expect(radio(page, "Hard")).toBeChecked();
  },
);

test(
  "the settings open from setup in Last Word, and leave its choices alone",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    await radio(page, "Cantonese").check({ force: true });
    await button(page, "Play").click();
    await radio(page, "Last Word").check({ force: true });
    const story = page.locator(".card").nth(2).getByRole("radio");
    await story.check({ force: true });
    // Last Word itself has no difficulty to show.
    await expect(radio(page, "Normal")).toHaveCount(0);

    await button(page, "Settings").click();
    await expect(heading(page, "New game")).toHaveCount(0);
    await expect(radio(page, "Normal")).toBeChecked();
    await expect(button(page, "Find my difficulty")).toBeVisible();
    await radio(page, "Hard").check({ force: true });
    await button(page, "Back").click();

    await expect(heading(page, "New game")).toBeVisible();
    await expect(radio(page, "Last Word")).toBeChecked();
    await expect(story).toBeChecked();
    await radio(page, "Rush").check({ force: true });
    await expect(radio(page, "Hard")).toBeChecked();
  },
);

test(
  "each language keeps its own settings, and sound can be turned off",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    await button(page, "Settings").click();
    await radio(page, "Hard").check({ force: true });
    await radio(page, "British spelling").check({ force: true });
    await radio(page, "Cantonese").check({ force: true });
    await expect(radio(page, "Normal")).toBeChecked();
    await expect(radio(page, "CantoCaptions")).toBeChecked();
    await radio(page, "English").check({ force: true });
    await expect(radio(page, "Hard")).toBeChecked();
    await expect(radio(page, "British spelling")).toBeChecked();

    await radio(page, "Off").check({ force: true });
    await expect(page.locator("html")).toHaveAttribute("data-sound", "off");
    await button(page, "Back").click();
    await expect(button(page, "Turn sound on")).toBeVisible();
  },
);

test(
  "changing the language from setup shows that language's stories",
  { tag: "@once" },
  async ({ page }) => {
    await page.goto("./");
    await button(page, "Play").click();
    await expect(page.locator(".card")).toHaveCount(3);
    await button(page, "Settings").click();
    await radio(page, "Cantonese").check({ force: true });
    await button(page, "Back").click();
    await expect(page.getByText("Needs a connection")).toBeVisible();
  },
);

test(
  "the settings show the app's version, and the site says it too",
  { tag: "@once" },
  async ({ page, request }) => {
    const { version } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    await page.goto("./");
    await button(page, "Settings").click();
    await expect(page.getByRole("link", { name: `Version ${version}`, exact: true })).toBeVisible();

    const live = (await (await request.get("./version.json")).json()) as Record<string, unknown>;
    expect(live.version).toBe(version);
    expect(live.commit).toMatch(/^[0-9a-f]{40}$/);
  },
);
