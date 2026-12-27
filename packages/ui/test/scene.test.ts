import type { SceneTrip, Theme } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enterScene, leaveScene, sightsOf } from "../src/lib/scene";

const trip: SceneTrip = { scene: "last-word", name: "Last Word", sights: [] };
const themed = (part: Partial<Theme<HTMLElement>>) => part as Theme<HTMLElement>;

beforeEach(() => vi.stubGlobal("document", { body: {} }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("going to a scene", () => {
  it("changes the screen when the theme says it is covered, and only once", async () => {
    const change = vi.fn();
    await enterScene(
      themed({
        enterScene: async (_host, _trip, covered) => {
          expect(change).not.toHaveBeenCalled();
          covered();
          covered();
        },
      }),
      trip,
      change,
    );
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("just changes the screen when the theme has no way there, or fails", async () => {
    const change = vi.fn();
    await enterScene(themed({}), trip, change);
    await leaveScene(themed({}), "last-word", change);
    expect(change).toHaveBeenCalledTimes(2);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await enterScene(
      themed({ enterScene: () => Promise.reject(new Error("no lights")) }),
      trip,
      change,
    );
    expect(change).toHaveBeenCalledTimes(3);
  });
});

it("passes different particles on the way, each in its tone's color", () => {
  const chart = {
    particles: [
      { text: "啦", syllable: "laa", tone: "1" },
      { text: "喇", syllable: "laa", tone: "3" },
    ],
  };
  const sights = sightsOf(chart, () => 0);
  expect(sights).toEqual([
    { text: "啦", tone: 1 },
    { text: "喇", tone: 2 },
  ]);
});
