/**
 * The way to Last Word's street at night, and back. Dusk falls, the player walks between neon
 * signs to one with the name of the place, and the light of it opens on the game. A tap or a
 * key goes straight there. With reduced motion there is only a fade and the sign.
 *
 * Only transforms and opacity move, so it stays smooth while the game loads underneath. The
 * style sheet draws the parts (`data-trip`, see style.ts).
 */
import type { SceneTrip } from "@typo-hero/core";
import { soundsFor } from "./sounds";

/** When each part starts, in milliseconds. */
const TIME = { covered: 460, walk: 250, walked: 2000, lights: 1700, open: 2380, gone: 2850 };
/** With reduced motion: fade in, look at the sign, fade out. */
const STILL = { covered: 220, open: 800, gone: 1050 };
/** How long the rest takes once the player asks to skip it. */
const SKIP = 180;

/** Strolling off, then slowing down at the end. */
const WALK = "cubic-bezier(0.4, 0.1, 0.4, 1)";
/** How far apart the signs are, and how far the walk goes, in pixels of depth. */
const GAP = 190;
/** How far below eye level the wet ground is, in pixels. */
const GROUND = 170;

const still = (doc: Document) =>
  doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches ?? false;

/** A cover over the whole page, which takes the taps and keys meant for what is under it. */
function cover(host: HTMLElement) {
  const doc = host.ownerDocument;
  const layer = doc.createElement("div");
  layer.dataset.effect = "trip";
  layer.dataset.trip = "night";
  layer.setAttribute("aria-hidden", "true");
  host.append(layer);

  const hurried = new Set<() => void>();
  let hurry = false;
  const skip = (event: Event) => {
    if (event instanceof KeyboardEvent) {
      // A key still held from pressing the button is not a wish to skip.
      if (event.repeat || ["Shift", "Control", "Alt", "Meta"].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    }
    hurry = true;
    for (const go of hurried) go();
  };
  layer.addEventListener("pointerdown", skip);
  doc.addEventListener("keydown", skip, true);

  return {
    layer,
    get hurried() {
      return hurry;
    },
    /** Wait, unless the player is in a hurry. */
    wait: (ms: number) =>
      new Promise<void>((resolve) => {
        if (hurry) return resolve();
        const done = () => {
          clearTimeout(timer);
          hurried.delete(done);
          resolve();
        };
        const timer = setTimeout(done, ms);
        hurried.add(done);
      }),
    async fade(from: number, to: number, duration: number) {
      const animation = layer.animate([{ opacity: from }, { opacity: to }], {
        duration,
        easing: "ease-in-out",
        fill: "both",
      });
      // A slow device may be behind, and a page in the background may never finish it, so it is
      // brought to its end: the page under it must not change while it still shows.
      await Promise.race([
        animation.finished.catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, duration + 120)),
      ]);
      animation.finish();
    },
    remove() {
      doc.removeEventListener("keydown", skip, true);
      layer.remove();
    },
  };
}

export async function enterScene(host: HTMLElement, trip: SceneTrip, change: () => void) {
  const doc = host.ownerDocument;
  const quick = still(doc);
  const time = quick ? { ...TIME, ...STILL } : TIME;
  const night = cover(host);
  const { layer } = night;

  const name = doc.createElement("div");
  name.dataset.trip = "name";
  const text = doc.createElement("span");
  text.textContent = trip.name;
  name.append(text);

  const passing: { at: number; side: number }[] = [];
  if (!quick) {
    const street = doc.createElement("div");
    street.dataset.trip = "street";
    const world = doc.createElement("div");
    world.dataset.trip = "world";
    if (trip.lang) world.lang = trip.lang;
    street.append(world);
    const width = Math.min(layer.clientWidth || 400, 1200);
    // It ends short of the last few signs, which stay lit around the name.
    const length = Math.max(GAP, (trip.sights.length - 2) * GAP);
    trip.sights.forEach(({ text, tone }, i) => {
      const side = i % 2 ? 1 : -1;
      const depth = 200 + i * GAP;
      const sign = doc.createElement("div");
      sign.dataset.trip = "sign";
      sign.dataset.part = "sign";
      sign.dataset.lit = "on";
      const glyph = doc.createElement("span");
      if (tone) sign.dataset.tone = glyph.dataset.tone = String(tone);
      glyph.textContent = text;
      sign.append(glyph);
      // Along both sides, above the eye, no two at quite the same height.
      const x = side * (30 + width * (0.16 + 0.06 * (i % 3)));
      const y = -65 - ((i * 53) % 130);
      // Its reflection in the wet street.
      glyph.dataset.text = text;
      glyph.style.setProperty("--drop", `${2 * (GROUND - y)}px`);
      sign.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(0)}px, ${y}px, ${-depth}px)`;
      world.append(sign);
      // The far ones come out of the dark later.
      sign.animate([{ opacity: 0 }, { opacity: 1 }], {
        delay: 120 + i * 55,
        duration: 380,
        easing: "ease-out",
        fill: "both",
      });
      passing.push({ at: (time.walk + (depth / length) * (time.walked - time.walk)) / 1000, side });
    });
    layer.append(street);
    world.animate([{ transform: "translateZ(0)" }, { transform: `translateZ(${length}px)` }], {
      delay: time.walk,
      duration: time.walked - time.walk,
      easing: WALK,
      fill: "both",
    });
    // The name is dark until the player is there, then lights in two soft steps.
    name.animate([{ transform: "scale(0.14)" }, { transform: "none" }], {
      delay: time.walk,
      duration: time.walked - time.walk,
      easing: WALK,
      fill: "both",
    });
    text.animate(
      [
        { opacity: 0.12 },
        { opacity: 0.75, offset: 0.3 },
        { opacity: 0.4, offset: 0.5 },
        { opacity: 1 },
      ],
      { delay: time.lights, duration: 380, easing: "ease-in-out", fill: "both" },
    );
  }
  layer.append(name);

  const sounds = soundsFor(doc);
  if (!quick) sounds.night.arrive(passing, time.lights / 1000);

  try {
    await night.fade(0, 1, time.covered);
    change();
    await night.wait(time.open - time.covered);
    const last = night.hurried ? SKIP : time.gone - time.open;
    if (!quick)
      name.animate([{ transform: "none" }, { transform: "scale(1.5)" }], {
        duration: last,
        easing: "ease-in",
        fill: "forwards",
        composite: "replace",
      });
    await night.fade(1, 0, last);
  } finally {
    night.remove();
  }
}

export async function leaveScene(host: HTMLElement, _scene: string, change: () => void) {
  const night = cover(host);
  soundsFor(host.ownerDocument).night.leave();
  try {
    await night.fade(0, 1, 160);
    change();
    await night.fade(1, 0, 360);
  } finally {
    night.remove();
  }
}
