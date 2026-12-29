// The sounds of the app's own controls: which one plays, and how loud each is.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachControls } from "../src/controls";
import { createSounds, soundsFor, type SoundName } from "../src/sounds";

const RATE = 22_050;

/** The loudest moment of a sound, and of what is left after `after` seconds. */
async function measure(name: SoundName, after: number) {
  const c = new OfflineAudioContext(1, RATE, RATE);
  const out = c.createGain();
  out.gain.value = 0.5;
  out.connect(c.destination);
  createSounds(() => ({ c, out })).play(name);
  const data = (await c.startRendering()).getChannelData(0);
  const peak = (from: number) =>
    data.slice(Math.floor(from * RATE)).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  return { loudest: peak(0), left: peak(after) };
}

describe("how the controls sound", () => {
  it("short, with nothing booming on, and louder the more a press does", async () => {
    const key = await measure("key", 0.06);
    const choose = await measure("choose", 0.06);
    const press = await measure("press", 0.1);
    const start = await measure("start", 0.16);
    for (const { left } of [key, choose, press, start]) expect(left).toBeLessThan(0.002);
    // The keypad is barely there, but there.
    expect(key.loudest).toBeGreaterThan(0.01);
    expect(key.loudest).toBeLessThan(0.05);
    expect(choose.loudest).toBeLessThan(press.loudest);
    expect(key.loudest).toBeLessThan(press.loudest);
    expect(press.loudest).toBeLessThan(start.loudest);
    expect(start.loudest).toBeLessThan(0.35);
  });
});

describe("how Proof sounds", () => {
  it("marks and unmarks with a touch as soft as a key, then rewards a perfect segment", async () => {
    const mark = await measure("mark", 0.08);
    const unmark = await measure("unmark", 0.08);
    const perfect = await measure("perfect", 0.99);
    for (const { loudest, left } of [mark, unmark]) {
      expect(loudest).toBeGreaterThan(0.008);
      expect(loudest).toBeLessThan(0.05);
      expect(left).toBeLessThan(0.002);
    }
    expect(perfect.loudest).toBeGreaterThan(mark.loudest * 2);
    expect(perfect.loudest).toBeLessThan(0.4);
  });
});

describe("which control sounds", () => {
  const sounds = soundsFor(document);
  let played: string[] = [];
  let page: HTMLElement;
  let detach: () => void;

  beforeEach(() => {
    played = [];
    vi.spyOn(sounds, "play").mockImplementation((name) => void played.push(name));
    page = document.createElement("main");
    page.innerHTML = `
      <button id="plain"><span>Next</span></button>
      <button id="start" data-press="start">Play</button>
      <button id="key" data-press="key">a</button>
      <button id="erase" data-press="erase">Erase</button>
      <button id="fruit" data-press="none">Kumquat</button>
      <button id="off" disabled>Off</button>
      <label><input type="radio" id="radio" name="r" />One</label>
      <input type="text" id="text" />
      <p id="words">Words</p>`;
    document.body.append(page);
    detach = attachControls(document.body);
  });
  afterEach(() => {
    detach();
    page.remove();
    vi.restoreAllMocks();
  });
  const click = (id: string) => page.querySelector<HTMLElement>(`#${id}`)!.click();

  it("a button taps, and one marked with what it does has its own sound", () => {
    page.querySelector("span")!.click();
    for (const id of ["start", "key", "erase"]) click(id);
    expect(played).toEqual(["press", "start", "key", "erase"]);
  });

  it("a button that says so is silent, as a fruit has a note of its own", () => {
    click("fruit");
    expect(played).toEqual([]);
  });

  it("a choice ticks once, and words, text boxes and switched-off buttons are silent", () => {
    click("radio");
    expect(played).toEqual(["choose"]);
    for (const id of ["words", "text", "off"]) click(id);
    page.querySelector("#text")!.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(played).toEqual(["choose"]);
  });

  it("a button that leaves the page as it is pressed still taps", () => {
    page.querySelector<HTMLElement>("#plain")!.onclick = () => page.replaceChildren();
    click("plain");
    expect(played).toEqual(["press"]);
  });

  it("a start is heard before its work begins", () => {
    page.querySelector<HTMLElement>("#start")!.onclick = () => played.push("work");
    click("start");
    expect(played).toEqual(["start", "work"]);
  });

  it("adds no tap to an action that makes a sound", () => {
    page.querySelector<HTMLElement>("#plain")!.onclick = () => sounds.night.knock();
    click("plain");
    expect(played).toEqual([]);
  });

  it("stops when asked", () => {
    detach();
    click("plain");
    click("radio");
    expect(played).toEqual([]);
  });
});
