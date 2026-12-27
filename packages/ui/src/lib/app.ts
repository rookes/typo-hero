/**
 * What the app gives the shared screens: the plug-in lists they play with, and the few things
 * one app may do another way. The app sets it up once, before it draws its first screen.
 */
import type { ContentLibrary, GamePack, PlayerPlugin, Standard, Theme } from "@typo-hero/core";
import type { LineTimes } from "./cards";

/** Web addresses for a line, where there are any: the moment it plays, and its file. */
export interface LineLinks {
  moment?: string | null;
  file?: string | null;
}

/** A report of a line, for an app that sends it somewhere. */
export interface LineReport {
  /** The track's id. */
  id: string;
  /** What was playing: the scene's own name, on a track cut from several shows. */
  title: string;
  byline?: string;
  line: { text: string; at: LineTimes };
  links: LineLinks;
  /** All of it in words, as the player would paste it. */
  text: string;
}

/** A game's results, ready to share: the picture, and the same in words. */
export interface SharedResults {
  image: Blob;
  text: string;
}

export interface AppSetup {
  /** Language packs. The first is the one a new player starts on. */
  packs: readonly GamePack[];
  /** House styles, offered for the language each is made for. */
  standards: readonly Standard[];
  libraries: readonly ContentLibrary[];
  /** Players, asked in this order whether they can play a track's media. */
  players: readonly PlayerPlugin<HTMLElement>[];
  /** Themes. The screens use the first. */
  themes: readonly Theme<HTMLElement>[];
  /**
   * Send a report of a line somewhere. Left out, or if it fails, the report is copied for the
   * player to paste.
   */
  report?: (report: LineReport) => Promise<void>;
  /**
   * Share a game's results. Left out, or if it fails, the picture goes to the device's share
   * sheet, or else is copied or saved.
   */
  share?: (results: SharedResults) => Promise<void>;
  /** The app's address, shown on shared pictures. Left out, it is the page's own. */
  site?: string;
}

let current: AppSetup | null = null;

/** Give the shared screens what they play with. */
export function setUpApp(setup: AppSetup): void {
  if (!setup.themes.length) throw new Error("The app needs at least one theme.");
  current = setup;
}

/** What the app set up. */
export function app(): AppSetup {
  if (!current) throw new Error("Call setUpApp before drawing any of the shared screens.");
  return current;
}
