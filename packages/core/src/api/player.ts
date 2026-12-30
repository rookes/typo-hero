/**
 * The player interface: plays one kind of media for the game.
 *
 * The core has no browser types, so the element a player draws into is a type parameter,
 * `Host`. In the web app it is an HTMLElement.
 */
import type { MediaRef } from "./library";

/** A running player, attached to one host element. */
export interface Player {
  /**
   * Load media and move to `start` seconds. Resolves when it is ready to play at once, or as
   * near to that as the player can get, since the app offers to start it then.
   */
  load(media: MediaRef, start: number): Promise<void>;
  /** Resolves once the media plays; rejects when it will not, or the browser wants a tap. */
  play(): Promise<void>;
  pause(): void;
  /** Move to a time in seconds. Resolves once the new time is showing. */
  seek(seconds: number): Promise<void>;
  /** The current time in seconds. */
  time(): number;
  playing(): boolean;
  /**
   * Optional: true while the media is meant to play but has stopped to load more, or for an ad.
   * It goes on by itself, so the game waits. When `playing` and this are both false, the media ended, or
   * something outside the game stopped it. A player without it never waits.
   */
  waiting?(): boolean;
  /**
   * Optional: play at `rate` times normal speed, keeping the pitch, until told otherwise.
   * A player without it always plays at normal speed.
   */
  setRate?(rate: number): void;
  /** Remove everything the player added to its host. */
  destroy(): void;
}

/** A kind of player. The app asks each one in turn whether it can play a track's media. */
export interface PlayerPlugin<Host = unknown> {
  apiVersion: 3;
  id: string;
  canPlay(media: MediaRef): boolean;
  create(host: Host): Player;
  /**
   * Optional: a web address that opens the media at a time in seconds, for pointing someone to
   * a line. Leave it out when others cannot open the media, such as a player's own file.
   */
  link?(media: MediaRef, seconds: number): string | null;
}
