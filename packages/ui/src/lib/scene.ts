/**
 * Going to a scene and back: a part of the app with a look of its own, such as Last Word's
 * street at night. The theme draws the way there; the app only says when to change the screen.
 */
import type { ParticleChart, SceneTrip, Theme } from "@typo-hero/core";
import { toneNumber } from "./tones";

/** Last Word and its results, as the page's `data-scene` names them. */
export const LAST_WORD_SCENE = "last-word";

/** How many particles to pass on the way. */
const SIGHTS = 12;

/** Particles from a chart, in a random order. They say nothing of the round to come. */
export function sightsOf(chart: ParticleChart, random: () => number = Math.random) {
  const left = [...chart.particles];
  const out: SceneTrip["sights"][number][] = [];
  while (left.length && out.length < SIGHTS) {
    const [p] = left.splice(Math.floor(random() * left.length), 1);
    out.push({ text: p!.text, tone: toneNumber(chart, p!.tone) });
  }
  return out;
}

/** Run a trip, making sure the screen changes exactly once, whatever the theme does. */
async function travel(
  trip: ((change: () => void) => Promise<void>) | undefined,
  change: () => void,
) {
  let changed = false;
  const once = () => {
    if (changed) return;
    changed = true;
    change();
  };
  try {
    await trip?.(once);
  } catch (problem) {
    // The way there is only for show: the player still arrives.
    console.error(problem);
  }
  once();
}

export const enterScene = (
  theme: Theme<HTMLElement>,
  trip: SceneTrip,
  change: () => void,
): Promise<void> =>
  travel(theme.enterScene && ((c) => theme.enterScene!(document.body, trip, c)), change);

export const leaveScene = (
  theme: Theme<HTMLElement>,
  scene: string,
  change: () => void,
): Promise<void> =>
  travel(theme.leaveScene && ((c) => theme.leaveScene!(document.body, scene, c)), change);
