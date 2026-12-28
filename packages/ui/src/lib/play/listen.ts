/**
 * Hearing lines again outside a game, as on the results screen. The media loads when a line is
 * first asked for.
 */
import type { MediaRef } from "@typo-hero/core";
import { app } from "../app";
import type { LineTimes } from "../cards";
import { createStretcher, type Stretcher } from "./stretch";

export type Listener = ReturnType<typeof createListener>;

/** `onMove` is called as a line starts, plays and ends. */
export function createListener(media: MediaRef, onMove: () => void = () => undefined) {
  let ear: { ready: Promise<Stretcher>; destroy: () => void } | null = null;
  let playing: Stretcher | null = null;
  let closed = false;

  function ready(host: HTMLElement): Promise<Stretcher> {
    if (ear) return ear.ready;
    const player = app()
      .players.find((p) => p.canPlay(media))!
      .create(host);
    ear = {
      ready: player.load(media, 0).then(() => (playing = createStretcher(player, onMove))),
      destroy: () => player.destroy(),
    };
    return ear.ready;
  }

  return {
    /** A line is playing now. */
    get playing() {
      return !!playing?.playing;
    },
    /** Play a line, in a player drawn in `host`. False when it would not play. */
    async hear(host: HTMLElement, { start, end }: LineTimes): Promise<boolean> {
      try {
        const stretcher = await ready(host);
        if (!closed) await stretcher.play({ from: start, to: end });
        return true;
      } catch {
        // The browser or the site would not play it, so the next try starts over.
        if (!playing) {
          ear?.destroy();
          ear = null;
        }
        return false;
      }
    },
    stop: () => playing?.stop(),
    destroy() {
      closed = true;
      playing?.stop();
      ear?.destroy();
    },
  };
}
