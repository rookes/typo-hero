// Each plug-in interface, met by the smallest possible fake. These show the least a plug-in
// author must write, and check that the definers accept good plug-ins and explain bad ones.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  createGameEvents,
  defineLibrary,
  definePlayer,
  defineTheme,
  THEME_TOKENS,
  type ContentLibrary,
  type MediaRef,
  type Player,
  type Theme,
} from "../src/index";

const library: ContentLibrary = {
  apiVersion: API_VERSION,
  id: "tiny",
  name: "Tiny library",
  language: "en",
  credits: [{ role: "Written by", name: "The tests", licence: "Public domain" }],
  tracks: async () => [
    {
      id: "one",
      title: "One line",
      media: { kind: "none" },
      subtitles: async () => "1\n00:00:01,000 --> 00:00:02,000\nHello.\n",
    },
  ],
};

/** A player that only keeps time, as a timer-only player would. */
function fakePlayer(): Player {
  let t = 0;
  let on = false;
  return {
    load: async (_media, start) => void (t = start),
    play: async () => void (on = true),
    pause: () => void (on = false),
    seek: async (s) => void (t = s),
    time: () => t,
    playing: () => on,
    destroy: () => {},
  };
}

describe("plug-in interfaces", () => {
  it("a library lists tracks whose subtitles load on demand", async () => {
    const tracks = await defineLibrary(library).tracks();
    expect(await tracks[0]!.subtitles()).toContain("Hello.");
  });

  it("a player plugs in with canPlay and create", async () => {
    const plugin = definePlayer<null>({
      apiVersion: API_VERSION,
      id: "fake",
      canPlay: (m: MediaRef) => m.kind === "none",
      create: () => fakePlayer(),
    });
    const player = plugin.create(null);
    await player.load({ kind: "none" }, 5);
    await player.play();
    expect(player.time()).toBe(5);
    expect(player.playing()).toBe(true);
  });

  it("a theme sets every token and listens to events", () => {
    const css = `:root { ${THEME_TOKENS.map((t) => `${t}: 0;`).join(" ")} }`;
    const seen: string[] = [];
    const theme: Theme<null> = defineTheme({
      apiVersion: API_VERSION,
      id: "quiet",
      name: "Quiet",
      css,
      attach(events) {
        const onCatch = () => seen.push("catch");
        events.on("catch", onCatch);
        return () => events.off("catch", onCatch);
      },
    });
    const events = createGameEvents();
    const detach = theme.attach(events, null);
    events.emit("catch", {} as never);
    detach();
    events.emit("catch", {} as never);
    expect(seen).toEqual(["catch"]);
  });

  it("definers explain what is wrong", () => {
    expect(() => defineLibrary({ ...library, apiVersion: 9 as 2 })).toThrow(/interface version 9/);
    expect(() => defineLibrary({ ...library, language: "" })).toThrow(/needs a "language"/);
    expect(() =>
      definePlayer({ apiVersion: API_VERSION, id: "p", canPlay: () => true } as never),
    ).toThrow(/needs a "create" function/);
    expect(() =>
      defineTheme({
        apiVersion: API_VERSION,
        id: "t",
        name: "T",
        css: ":root{--th-bg: red;}",
        attach: () => () => {},
      }),
    ).toThrow(/must set these design tokens: --th-surface/);
    for (const key of ["attachTitle", "attachControls", "enterScene", "leaveScene"])
      expect(() =>
        defineTheme({
          apiVersion: API_VERSION,
          id: "t",
          name: "T",
          css: "",
          attach: () => () => {},
          [key]: "a street",
        } as never),
      ).toThrow(new RegExp(`"${key}" must be a function`));
  });
});
