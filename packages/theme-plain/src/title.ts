/**
 * The title screen's toys: the backdrop's dots drift slowly along a looping path, and tapping a
 * fruit makes them faster and tints them, and the page, in that fruit's color, then they settle
 * again. Each tap also plays a soft note.
 *
 * The dots move by the variables `--th-plain-dx` and `--th-plain-dy` and the tint comes from
 * `--th-plain-fruit` and `--th-plain-heat`; the style sheet draws them (see style.ts).
 * `--th-plain-speed` says how fast they go, as a multiple of their resting speed.
 */
import { soundsFor } from "./sounds";

/** How far the dots wander from where they sit, in pixels. */
const REACH = 24;
/** Radians a second at rest: a full loop takes about twenty seconds. */
const DRIFT = 0.3;
/** The fastest the dots go, as a multiple of their resting speed. */
const MOST = 9;
/** What one tap adds to the speed. */
const BOOST = 2.5;
/** Seconds for a burst of speed to fade by two thirds. */
const SETTLE = 3;
/** Milliseconds after the last tap before the tint fades. */
const TINT = 3500;

/** Decorate the title screen. Returns a function that stops it and clears what it set. */
export function attachTitle(host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  const sounds = soundsFor(doc);
  const still = () => view?.matchMedia("(prefers-reduced-motion: reduce)").matches ?? false;

  let speed = 1;
  let phase = 0;
  let last = 0;
  let frame = 0;
  let tint: ReturnType<typeof setTimeout> | undefined;

  function set(dx: number, dy: number) {
    host.style.setProperty("--th-plain-dx", `${dx.toFixed(2)}px`);
    host.style.setProperty("--th-plain-dy", `${dy.toFixed(2)}px`);
    host.style.setProperty("--th-plain-speed", speed.toFixed(2));
  }

  function step(now: number) {
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    speed = 1 + (speed - 1) * Math.exp(-seconds / SETTLE);
    phase += DRIFT * speed * seconds;
    // A slow loop that is not a circle, so the dots seem to wander rather than spin.
    set(REACH * Math.sin(phase), REACH * Math.sin(phase * 0.7 + 1));
    frame = requestAnimationFrame(step);
  }

  function start() {
    if (frame || still()) return;
    last = performance.now();
    frame = requestAnimationFrame(step);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function tap(event: PointerEvent) {
    const fruit = (event.target as Element | null)?.closest<HTMLElement>(
      '[data-part="title-fruit"]',
    );
    if (!fruit || !host.contains(fruit)) return;
    const level = Number(fruit.dataset.level) || 1;
    speed = Math.min(MOST, speed + BOOST);
    host.style.setProperty("--th-plain-fruit", `var(--th-level-${level})`);
    host.style.setProperty("--th-plain-heat", "1");
    clearTimeout(tint);
    tint = setTimeout(() => host.style.setProperty("--th-plain-heat", "0"), TINT);
    sounds.play("bloop", level - 1);
    if (!still())
      fruit.animate(
        [
          { transform: "scale(1)" },
          { transform: "translateY(-14px) scale(1.25) rotate(-10deg)", offset: 0.35 },
          { transform: "scale(1)" },
        ],
        { duration: 380, easing: "cubic-bezier(0.3, 1.4, 0.5, 1)" },
      );
  }

  // Following the player's motion setting as it changes.
  const motion = view?.matchMedia("(prefers-reduced-motion: reduce)");
  const follow = () => {
    if (still()) {
      stop();
      set(0, 0);
    } else start();
  };
  motion?.addEventListener("change", follow);
  host.addEventListener("pointerdown", tap);
  start();

  return () => {
    stop();
    clearTimeout(tint);
    motion?.removeEventListener("change", follow);
    host.removeEventListener("pointerdown", tap);
    for (const name of ["dx", "dy", "speed", "fruit", "heat"])
      host.style.removeProperty(`--th-plain-${name}`);
  };
}
