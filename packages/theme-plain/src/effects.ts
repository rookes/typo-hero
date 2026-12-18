/**
 * The Plain theme's feedback: short bursts, rings and shakes drawn on the stage when game
 * events happen. Every effect lasts at most 400 ms and ignores the pointer, so it never
 * gets in the way. With reduced motion, nothing moves; only colors change.
 */
import type { GameEventMap, GameEvents, Level } from "@typo-hero/core";

/** The longest any effect lasts, in milliseconds. */
export const LONGEST = 400;

const levelColor = (level: Level | number) => `var(--th-level-${level})`;
const ALL_LEVELS = [1, 2, 3, 4, 5].map(levelColor);

type Handlers = { [K in keyof GameEventMap]?: (event: GameEventMap[K]) => void };

/** Draw feedback for game events on a stage. Returns a function that stops it. */
export function attachEffects(events: GameEvents, host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const still = () =>
    doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches ?? false;
  const part = (name: string) => host.querySelector<HTMLElement>(`[data-part="${name}"]`);

  const running = new Set<Animation>();
  const layers = new Set<HTMLElement>();

  function play(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = element.animate(keyframes, { easing: "ease-out", ...options });
    running.add(animation);
    const done = () => running.delete(animation);
    animation.finished.then(done, done);
    return animation;
  }

  /** A ring that spreads out from an element and fades. */
  const ring = (element: Element, color: string) =>
    play(element, [{ boxShadow: `0 0 0 0 ${color}` }, { boxShadow: "0 0 0 16px transparent" }], {
      duration: 380,
    });

  /** A quick swell, for a catch. */
  const pop = (element: Element, scale: number) =>
    play(
      element,
      [
        { transform: "scale(1)" },
        { transform: `scale(${scale})`, offset: 0.35 },
        { transform: "scale(1)" },
      ],
      { duration: 300 },
    );

  /** Bits of color flying out from an element's middle. */
  function burst(element: Element, palette: string[], count: number) {
    const box = element.getBoundingClientRect();
    const layer = doc.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.dataset.effect = "burst";
    Object.assign(layer.style, {
      position: "fixed",
      left: `${box.left + box.width / 2}px`,
      top: `${box.top + box.height / 2}px`,
      width: "0",
      height: "0",
      pointerEvents: "none",
      zIndex: "10",
    });
    host.append(layer);
    layers.add(layer);

    const flights: Promise<unknown>[] = [];
    for (let i = 0; i < count; i++) {
      const bit = doc.createElement("span");
      const size = 6 + (i % 3) * 3;
      Object.assign(bit.style, {
        position: "absolute",
        width: `${size}px`,
        height: `${size}px`,
        margin: `${-size / 2}px 0 0 ${-size / 2}px`,
        borderRadius: i % 2 ? "50%" : "2px",
        background: palette[i % palette.length]!,
      });
      layer.append(bit);
      // Spread evenly round an ellipse as wide as the line, with a little variety.
      const angle = (i / count) * 2 * Math.PI + (i % 2) * 0.3;
      const reach = Math.min(box.width / 2, 180) + 24 + (i % 4) * 12;
      const x = Math.cos(angle) * reach;
      const y = Math.sin(angle) * reach * 0.55;
      const turn = (i % 2 ? 1 : -1) * 140;
      const flight = play(
        bit,
        [
          { transform: "translate(0, 0) scale(1)", opacity: 1 },
          { transform: `translate(${x}px, ${y}px) scale(0.3) rotate(${turn}deg)`, opacity: 0 },
        ],
        { duration: 340 + (i % 3) * 20, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" },
      );
      flights.push(flight.finished.catch(() => {}));
    }
    void Promise.all(flights).then(() => {
      layer.remove();
      layers.delete(layer);
    });
  }

  /** A shake and a cold ring, for a mistake. */
  function mistake() {
    const line = part("subtitle");
    if (!line) return;
    ring(line, "var(--th-bad)");
    if (still()) return;
    const steps = [0, -7, 6, -4, 2, 0];
    play(
      line,
      steps.map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 320 },
    );
  }

  const handlers: Handlers = {
    catch({ level, rare }) {
      const line = part("subtitle");
      if (!line) return;
      ring(line, levelColor(level));
      if (still()) return;
      pop(line, rare ? 1.09 : 1.05);
      burst(line, rare ? ALL_LEVELS : [levelColor(level)], rare ? 24 : 12);
    },
    fix({ correct }) {
      const line = part("subtitle");
      if (!line || !correct) return;
      play(
        line,
        [
          { outline: "3px solid var(--th-good)", outlineOffset: "2px" },
          { outline: "3px solid transparent", outlineOffset: "10px" },
        ],
        { duration: 360 },
      );
    },
    "wrong-spot": mistake,
    "false-alarm": mistake,
    "too-late": mistake,
    "nothing-chosen"() {
      const line = part("subtitle");
      if (!line || still()) return;
      const steps = [0, -4, 0, -2, 0];
      play(
        line,
        steps.map((y) => ({ transform: `translateY(${y}px)` })),
        { duration: 280 },
      );
    },
    miss() {
      const media = part("media");
      if (!media) return;
      play(
        media,
        [
          { boxShadow: "inset 0 0 0 5px var(--th-bad)" },
          { boxShadow: "inset 0 0 0 0 transparent" },
        ],
        { duration: LONGEST },
      );
    },
    stop() {
      // A shutter flash: the moment freezes.
      const media = part("media");
      if (media)
        play(media, [{ filter: "brightness(1.45)" }, { filter: "brightness(1)" }], {
          duration: 180,
        });
    },
    "clip-end"({ clip }) {
      const dot = host.querySelector(`[data-part="progress"] [data-clip="${clip}"]`);
      if (!dot || still()) return;
      pop(dot, 1.6);
    },
  };

  type AnyHandler = (event: GameEventMap[keyof GameEventMap]) => void;
  const entries = Object.entries(handlers) as [keyof GameEventMap, AnyHandler][];
  for (const [name, handler] of entries) events.on(name, handler);

  return () => {
    for (const [name, handler] of entries) events.off(name, handler);
    for (const animation of running) animation.cancel();
    for (const layer of layers) layer.remove();
    running.clear();
    layers.clear();
  };
}
