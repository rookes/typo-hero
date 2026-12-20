// These tests run in Chromium (Vitest browser mode), because they move real pixels.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachTitle } from "../src/title";
import { decorations } from "../src/style";
import { tokenCss } from "../src/tokens";

let host: HTMLElement;
let detach: () => void;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const get = (name: string) => host.style.getPropertyValue(`--th-plain-${name}`);
const tap = (level: number) =>
  host
    .querySelector(`[data-part="title-fruit"][data-level="${level}"]`)!
    .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));

beforeEach(() => {
  const sheet = document.createElement("style");
  sheet.textContent = `${tokenCss()}\n${decorations}`;
  sheet.id = "test-sheet";
  document.head.append(sheet);
  host = document.createElement("main");
  host.dataset.part = "screen";
  host.innerHTML = [1, 2, 3, 4, 5]
    .map((n) => `<span data-part="title-fruit" data-level="${n}">fruit</span>`)
    .join("");
  document.body.append(host);
});

afterEach(() => {
  detach?.();
  host.remove();
  document.getElementById("test-sheet")?.remove();
});

describe("the title screen's dots", () => {
  it("drift slowly along a path, and stop where they are when removed", async () => {
    detach = attachTitle(host);
    await pause(250);
    const first = get("dx");
    await pause(250);
    expect(first).not.toBe("");
    expect(get("dx")).not.toBe(first);
    // Slowly: a quarter of a second moves them by a couple of pixels.
    expect(Math.abs(parseFloat(get("dx")) - parseFloat(first))).toBeLessThan(3);
    detach();
    expect(get("dx")).toBe("");
    expect(get("heat")).toBe("");
  });

  it("speed up and take a fruit's color when it is tapped, then settle", async () => {
    detach = attachTitle(host);
    await pause(100);
    expect(parseFloat(get("speed"))).toBe(1);
    tap(4);
    expect(get("fruit")).toBe("var(--th-level-4)");
    expect(get("heat")).toBe("1");
    await pause(100);
    const fast = parseFloat(get("speed"));
    expect(fast).toBeGreaterThan(3);
    // Taps add up, up to a limit.
    for (let i = 0; i < 10; i++) tap(2);
    await pause(60);
    expect(parseFloat(get("speed"))).toBeGreaterThan(fast);
    expect(parseFloat(get("speed"))).toBeLessThanOrEqual(9);
    // And the speed fades back towards where it began.
    await pause(1500);
    expect(parseFloat(get("speed"))).toBeLessThan(7);
    // The page keeps drawing its dots, now tinted.
    expect(getComputedStyle(host).backgroundImage).toContain("radial-gradient");
  });

  it("ignore taps elsewhere", () => {
    detach = attachTitle(host);
    host.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    expect(get("heat")).toBe("");
  });
});
