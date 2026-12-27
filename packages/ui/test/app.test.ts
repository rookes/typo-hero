import { describe, expect, it } from "vitest";
import { app, setUpApp, type AppSetup } from "../src/lib/app";
import { theme } from "../src/lib/theme";

const empty: AppSetup = { packs: [], standards: [], libraries: [], players: [], themes: [] };
const plain = { id: "plain" } as AppSetup["themes"][number];

// These run in order: nothing is set up when the first starts.
describe("setting up the app", () => {
  it("says what is missing when a screen is drawn too early", () => {
    expect(() => app()).toThrow(/setUpApp/);
  });

  it("needs a theme", () => {
    expect(() => setUpApp(empty)).toThrow(/theme/);
    expect(() => app()).toThrow(/setUpApp/);
  });

  it("gives the screens what the app listed", () => {
    const setup = { ...empty, themes: [plain], site: "example.org" };
    setUpApp(setup);
    expect(app()).toBe(setup);
    expect(theme()).toBe(plain);
  });
});
