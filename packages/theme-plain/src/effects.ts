/**
 * The Plain theme's feedback, drawn on the stage when game events happen.
 *
 * Good moments are juicy and use the level's fruit color: a catch drops a bead of juice on
 * the typo and splats it behind the whole line; a rare find splats several fruits and
 * glints; a correct fix pops a check mark over the fixed letters. Mistakes are cold and dry,
 * in slate and never in fruit colors: a scribbled strike, a head-shake, a grey sag.
 *
 * Movement ends within 400 ms and stains fade within 900 ms. Nothing takes the pointer, so
 * feedback never gets in the way. With reduced motion nothing moves; only colors show.
 */
import {
  chars,
  hitZone,
  type GameEventMap,
  type GameEvents,
  type PlayLine,
  type Range,
} from "@typo-hero/core";
import { createEmbers, type Embers } from "./embers";
import { colors } from "./tokens";

/** Movement ends by this many milliseconds. */
export const MOTION = 400;
/** Stains and color changes fade by this many milliseconds. */
export const LINGER = 900;

/** Subtitles sit on a dark plate in both schemes, so mistakes on them use the dark slate. */
const SLATE = colors["--th-bad"].dark;

const SVG = "http://www.w3.org/2000/svg";

type Point = [number, number];
type Handlers = { [K in keyof GameEventMap]?: (event: GameEventMap[K]) => void };

const random = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

/** A smooth closed path through points (a Catmull-Rom curve). */
function smoothPath(points: Point[]): string {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n]!;
  const f = (p: Point) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  let d = `M${f(at(0))}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1)} ${f(c2)} ${f(p2)}`;
  }
  return `${d}Z`;
}

/** How a blob is shaped. */
interface BlobShape {
  /** Where the juice landed: the blob is fattest there and thins away from it. */
  landing: Point;
  /** 0.5 is boxy enough to cover a line's corners; 1 is an ellipse. */
  roundness: number;
  /** How ragged the edge is, as a share of the height. */
  ragged: number;
}

/**
 * A splat: a blob with a ragged edge, fattest where the juice landed, with a few splash
 * arms reaching out on that side.
 */
function blobPath(cx: number, cy: number, rx: number, ry: number, shape: BlobShape): string {
  const count = 40;
  const [lx, ly] = shape.landing;
  const toward = Math.atan2(ly - cy, lx - cx);
  const arms = [toward + random(-0.5, 0.5), toward + random(-1.2, 1.2), random(0, 2 * Math.PI)];
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 2 * Math.PI;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    let x = Math.sign(cos) * Math.abs(cos) ** shape.roundness * rx;
    // Thick where it landed, thinning toward the far end, like juice dragged along.
    const taper = 1.18 - 0.42 * Math.min(1, Math.abs(cx + x - lx) / (2 * rx));
    let y = Math.sign(sin) * Math.abs(sin) ** shape.roundness * ry * taper;
    const length = Math.hypot(x, y) || 1;
    let push = random(-1, 1) * shape.ragged * ry;
    for (const arm of arms) {
      const gap = Math.abs(Math.atan2(Math.sin(a - arm), Math.cos(a - arm)));
      if (gap < 0.14) push += ry * random(0.5, 1) * (1 - gap / 0.14);
    }
    x += (x / length) * push;
    y += (y / length) * push;
    points.push([cx + x, cy + y]);
  }
  return smoothPath(points);
}

/** Draw feedback for game events on a stage. Returns a function that stops it. */
export function attachEffects(events: GameEvents, host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const still = () =>
    doc.defaultView?.matchMedia("(prefers-reduced-motion: reduce)").matches ?? false;
  const part = (name: string) => host.querySelector<HTMLElement>(`[data-part="${name}"]`);
  /** A numbered line, in the modes that show several. */
  const lineNumber = (n: number) =>
    host.querySelector<HTMLElement>(`[data-part="subtitle"][data-line="${n}"]`);
  let embers: Embers | null = null;

  const running = new Set<Animation>();
  const layers = new Set<Element>();
  let level: number | null = null;

  // ---- Drawing helpers -------------------------------------------------------------------

  function play(element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation = element.animate(keyframes, { easing: "ease-out", ...options });
    running.add(animation);
    const done = () => running.delete(animation);
    animation.finished.then(done, done);
    return animation;
  }

  function svg<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string | number> = {},
    style: Partial<CSSStyleDeclaration> = {},
  ): SVGElementTagNameMap[K] {
    const element = doc.createElementNS(SVG, tag);
    for (const [name, value] of Object.entries(attributes))
      element.setAttribute(name, String(value));
    Object.assign(element.style, style);
    return element;
  }

  /**
   * A drawing layer over (or behind) a subtitle line, in the line's own coordinates,
   * reaching `pad` pixels past each edge. It removes itself once it has faded.
   */
  function layerOver(line: HTMLElement, pad: number, behind: boolean) {
    const box = line.getBoundingClientRect();
    const width = box.width + pad * 2;
    const height = box.height + pad * 2;
    const layer = svg(
      "svg",
      { width, height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" },
      {
        position: "absolute",
        left: `${-pad}px`,
        top: `${-pad}px`,
        overflow: "visible",
        pointerEvents: "none",
        zIndex: behind ? "-1" : "1",
      },
    );
    line.append(layer);
    layers.add(layer);
    const fade = play(layer, [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }], {
      duration: LINGER,
      fill: "forwards",
    });
    const remove = () => {
      layer.remove();
      layers.delete(layer);
    };
    fade.finished.then(remove, remove);
    /** Turn a point on the page into the layer's coordinates. */
    const local = (x: number, y: number): Point => [x - box.left + pad, y - box.top + pad];
    return { layer, box, width, height, local };
  }

  /** The character spans of a line from `from` up to `to`. */
  function spans(line: HTMLElement, range: Range): HTMLElement[] {
    const found: HTMLElement[] = [];
    for (let i = range.from; i < range.to; i++) {
      const span = line.querySelector<HTMLElement>(`[data-i="${i}"]`);
      if (span) found.push(span);
    }
    return found;
  }

  /** The box around some spans, or around the whole line when there are none. */
  function around(line: HTMLElement, found: HTMLElement[]): DOMRect {
    if (!found.length) return line.getBoundingClientRect();
    const boxes = found.map((s) => s.getBoundingClientRect());
    const left = Math.min(...boxes.map((b) => b.left));
    const top = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.right));
    const bottom = Math.max(...boxes.map((b) => b.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
  }

  /** Where a line's typo is shown: its hit zone. */
  function typoSpans(
    line: HTMLElement,
    event: { line: PlayLine; edit: { start: number; end: number; replacement: string } },
  ) {
    const shown = event.line.shown ?? "";
    return spans(line, hitZone(event.edit, chars(shown).length));
  }

  /** Letters hop, one after another. */
  function hop(letters: HTMLElement[], height: string) {
    if (still()) return;
    letters.forEach((letter, i) =>
      play(letter, [{ top: "0" }, { top: height, offset: 0.4 }, { top: "0" }], {
        delay: 110 + Math.min(i, 3) * 20,
        duration: 220,
      }),
    );
  }

  /** Letters shiver sideways. */
  function shiver(letters: HTMLElement[]) {
    if (still()) return;
    for (const letter of letters)
      play(
        letter,
        [0, -4, 4, -3, 2, 0].map((x) => ({ left: `${x}px` })),
        { duration: 280 },
      );
  }

  /** Text takes a color for a moment, then returns to its own. */
  const tint = (element: HTMLElement, color: string, delay = 0, duration = 650) =>
    play(element, [{ color }, { color, offset: 0.8 }], { delay, duration });

  const juice = (lv: number | null) => (lv ? `var(--th-level-${lv})` : "var(--th-accent)");
  const onJuice = (lv: number | null) => (lv ? `var(--th-on-level-${lv})` : "var(--th-on-accent)");
  const currentLevel = () => level ?? (Number(doc.documentElement.dataset.level) || null);

  // ---- Good: juice -----------------------------------------------------------------------

  /** A bead of juice falls on the typo and splats behind the whole line. */
  function splat(line: HTMLElement, target: DOMRect, fruits: number[], rare: boolean) {
    const pad = Math.max(12, line.offsetHeight * 0.45);
    const { layer, box, width, height, local } = layerOver(line, pad, true);
    layer.dataset.effect = "splat";
    const [ix, iy] = local(target.left + target.width / 2, target.top + target.height / 2);
    const cx = width / 2;
    const cy = height / 2;
    const rx = box.width / 2 + pad * 0.5;
    const ry = box.height / 2 + pad * 0.45;
    const toward = Math.atan2(iy - cy, ix - cx);
    const main = juice(fruits[0]!);
    const landing: Point = [ix, iy];

    // The juice spreads out from where it landed.
    const spread = svg("g", {}, { transformBox: "view-box", transformOrigin: `${ix}px ${iy}px` });
    spread.append(
      svg(
        "path",
        { d: blobPath(cx, cy, rx, ry, { landing, roundness: 0.5, ragged: 0.16 }) },
        { fill: main },
      ),
    );
    // A rare find mixes in other fruits: rounder splashes, landing along the line.
    fruits.slice(1).forEach((other, k) => {
      const ox = pad + ((k + 0.5 + random(-0.25, 0.25)) / (fruits.length - 1)) * box.width;
      const oy = cy + random(-0.25, 0.25) * ry;
      const size = Math.min(box.width * 0.22, ry * 2.2);
      const shape = { landing: [ox, oy] as Point, roundness: 0.9, ragged: 0.28 };
      spread.append(
        svg("path", { d: blobPath(ox, oy, size, ry * 0.95, shape) }, { fill: juice(other) }),
      );
    });
    // A streak of light along the top, so the juice looks wet.
    spread.append(
      svg(
        "ellipse",
        { cx: (cx + ix) / 2, cy: cy - ry * 0.62, rx: rx * 0.45, ry: Math.max(1.5, ry * 0.09) },
        { fill: "#ffffff", opacity: "0.28" },
      ),
    );
    layer.append(spread);

    // Drips run down from the bottom edge.
    const drips: SVGElement[] = [];
    for (let i = 0; i < (rare ? 4 : 3); i++) {
      const x = cx + random(-0.8, 0.8) * rx;
      const top = cy + ry * 0.72;
      const drip = svg(
        "path",
        { d: `M${x.toFixed(1)} ${top.toFixed(1)}v${(ry * random(0.5, 1.1)).toFixed(1)}` },
        {
          stroke: main,
          strokeWidth: `${Math.max(4, ry * 0.2)}px`,
          strokeLinecap: "round",
          transformBox: "fill-box",
          transformOrigin: "top",
        },
      );
      layer.append(drip);
      drips.push(drip);
    }

    // Droplets fly out from the landing point and settle beyond the edge.
    const droplets: [SVGElement, number, number][] = [];
    for (let i = 0; i < (rare ? 12 : 7); i++) {
      const a = toward + random(-1.6, 1.6);
      const reach = random(1.1, 1.45);
      const x = cx + Math.cos(a) * rx * reach;
      const y = cy + Math.sin(a) * ry * reach;
      const drop = svg(
        "circle",
        { cx: x.toFixed(1), cy: y.toFixed(1), r: random(1.5, Math.max(2.5, ry * 0.16)).toFixed(1) },
        {
          fill: juice(fruits[i % fruits.length]!),
          transformBox: "fill-box",
          transformOrigin: "center",
        },
      );
      layer.append(drop);
      droplets.push([drop, ix - x, iy - y]);
    }

    // The words take the color that reads on the juice while it lasts.
    tint(line, onJuice(fruits[0]!), still() ? 0 : 110, 650);

    if (still()) return;

    // The bead falls onto the typo.
    const bead = svg("circle", { cx: ix, cy: iy, r: Math.max(5, ry * 0.3) }, { fill: main });
    layer.append(bead);
    play(
      bead,
      [
        { transform: `translateY(${-(iy + 36)}px)`, opacity: 1 },
        { transform: "none", opacity: 1, offset: 0.9 },
        { transform: "scale(1.6, 0.4)", opacity: 0 },
      ],
      { duration: 120, easing: "ease-in", fill: "forwards" },
    );
    play(
      spread,
      [
        { transform: "scale(0.12, 0.3)", opacity: 0 },
        { transform: "scale(0.3, 0.5)", opacity: 1, offset: 0.15 },
        { transform: "scale(1.05, 1.1)", offset: 0.7 },
        { transform: "none" },
      ],
      { delay: 110, duration: 260, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)", fill: "backwards" },
    );
    for (const drip of drips)
      play(drip, [{ transform: "scaleY(0)" }, { transform: "none" }], {
        delay: 200 + random(0, 40),
        duration: 150,
        easing: "ease-in",
        fill: "backwards",
      });
    for (const [drop, dx, dy] of droplets)
      play(
        drop,
        [
          { transform: `translate(${dx}px, ${dy}px) scale(0.3)`, opacity: 0 },
          {
            transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) scale(0.5)`,
            opacity: 1,
            offset: 0.15,
          },
          { transform: "none" },
        ],
        { delay: 110, duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", fill: "backwards" },
      );
  }

  /** Four-pointed glints that twinkle along the line's top and bottom edges. */
  function glints(line: HTMLElement) {
    const pad = 48;
    const { layer, box } = layerOver(line, pad, false);
    layer.dataset.effect = "glints";
    // Just past the juice, which reaches about half a line's height beyond each edge.
    const beyond = Math.max(12, line.offsetHeight * 0.45) + 8;
    const count = 6;
    for (let i = 0; i < count; i++) {
      const x = pad + ((i + 0.5) / count) * box.width + random(-10, 10);
      const out = beyond + random(0, 8);
      const y = i % 2 ? pad - out : pad + box.height + out;
      const s = random(8, 13);
      const k = s * 0.28;
      const star = svg(
        "path",
        {
          d: `M${x} ${y - s}L${x + k} ${y - k}L${x + s} ${y}L${x + k} ${y + k}L${x} ${y + s}L${x - k} ${y + k}L${x - s} ${y}L${x - k} ${y - k}Z`,
        },
        { fill: "#ffffff", transformBox: "fill-box", transformOrigin: "center" },
      );
      layer.append(star);
      if (!still())
        play(
          star,
          [
            { transform: "scale(0) rotate(0deg)" },
            { transform: "scale(1.2) rotate(45deg)", offset: 0.5 },
            { transform: "scale(0) rotate(90deg)" },
          ],
          { delay: 110 + i * 15, duration: 200, fill: "both" },
        );
    }
  }

  /** A check mark pops up over the end of the fixed letters. */
  function check(line: HTMLElement, target: DOMRect) {
    const { layer, local } = layerOver(line, 24, false);
    layer.dataset.effect = "check";
    const [x, y] = local(target.right, target.top);
    const lv = currentLevel();
    const badge = svg("g", {}, { transformBox: "fill-box", transformOrigin: "center" });
    badge.append(
      svg(
        "circle",
        { cx: x, cy: y, r: 14 },
        { fill: "#ffffff", stroke: juice(lv), strokeWidth: "3px" },
      ),
      svg(
        "path",
        { d: `M${x - 6} ${y}l4 4 7.5 -8` },
        {
          fill: "none",
          stroke: `color-mix(in oklab, ${juice(lv)} 50%, black)`,
          strokeWidth: "3px",
          strokeLinecap: "round",
          strokeLinejoin: "round",
        },
      ),
    );
    layer.append(badge);
    if (!still())
      play(
        badge,
        [
          { transform: "scale(0) rotate(-30deg)" },
          { transform: "scale(1.3) rotate(8deg)", offset: 0.6 },
          { transform: "none" },
        ],
        {
          delay: 150,
          duration: 240,
          easing: "cubic-bezier(0.34, 1.56, 0.64, 1)",
          fill: "backwards",
        },
      );
  }

  // ---- Bad: slate ------------------------------------------------------------------------

  /** A hasty scribble through some letters. */
  function strike(line: HTMLElement, target: DOMRect) {
    const { layer, local } = layerOver(line, 12, false);
    layer.dataset.effect = "strike";
    const [x0, y0] = local(target.left - 3, target.top + target.height * 0.55);
    const x1 = x0 + target.width + 6;
    const steps = Math.max(2, Math.round(target.width / 9));
    let d = `M${x0.toFixed(1)} ${y0.toFixed(1)}`;
    for (let i = 1; i <= steps; i++)
      d += `L${(x0 + ((x1 - x0) * i) / steps).toFixed(1)} ${(y0 + (i % 2 ? -3 : 3)).toFixed(1)}`;
    const path = svg(
      "path",
      { d, pathLength: 1 },
      {
        fill: "none",
        stroke: SLATE,
        strokeWidth: "3px",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeDasharray: "1",
      },
    );
    layer.append(path);
    if (!still())
      play(path, [{ strokeDashoffset: "1" }, { strokeDashoffset: "0" }], {
        duration: 160,
        fill: "backwards",
      });
  }

  // ---- Events ----------------------------------------------------------------------------

  const handlers: Handlers = {
    "session-start"({ session }) {
      level = session.level;
    },

    catch(event) {
      level = event.level;
      const line = part("subtitle");
      if (!line) return;
      const letters = typoSpans(line, event);
      const fruits = event.rare
        ? [event.level, ...[1, 2, 3, 4, 5].filter((l) => l !== event.level).slice(0, 2)]
        : [event.level];
      splat(line, around(line, letters), fruits, event.rare);
      if (event.rare) glints(line);
      hop(letters, event.rare ? "-0.4em" : "-0.28em");
    },

    fix({ edit, correct }) {
      const line = part("subtitle");
      if (!line || !correct) return;
      // The fixed letters, as the original line has them; for dropped text, its neighbors.
      const range =
        edit.end > edit.start
          ? { from: edit.start, to: edit.end }
          : { from: Math.max(0, edit.start - 1), to: edit.start + 1 };
      check(line, around(line, spans(line, range)));
    },

    "wrong-spot"({ range }) {
      const line = part("subtitle");
      if (!line) return;
      const letters = spans(line, range);
      strike(line, around(line, letters));
      for (const letter of letters) tint(letter, SLATE);
      shiver(letters);
    },

    "false-alarm"() {
      const line = part("subtitle");
      if (!line) return;
      tint(line, SLATE);
      if (!still())
        play(
          line,
          [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          {
            duration: 340,
          },
        );
    },

    "too-late"(event) {
      const line = part("subtitle");
      if (!line) return;
      // Show where the typo was, crossed out, as the line greys and sags.
      strike(line, around(line, typoSpans(line, event)));
      play(
        line,
        [
          { filter: "grayscale(1) brightness(0.7)" },
          { filter: "grayscale(1) brightness(0.7)", offset: 0.7 },
        ],
        { duration: 800 },
      );
      if (!still())
        play(
          line,
          [
            { transform: "none" },
            { transform: "translateY(5px) scale(0.98)" },
            { transform: "none" },
          ],
          {
            duration: 380,
          },
        );
    },

    "nothing-chosen"() {
      const line = part("subtitle");
      if (!line || still()) return;
      play(
        line,
        [0, -5, 0, -2, 0].map((y) => ({ transform: `translateY(${y}px)` })),
        {
          duration: 300,
        },
      );
    },

    miss() {
      const media = part("media");
      if (!media) return;
      play(
        media,
        [
          { boxShadow: "inset 0 0 0 0 transparent" },
          { boxShadow: `inset 0 0 48px 6px ${SLATE}`, offset: 0.3 },
          { boxShadow: "inset 0 0 0 0 transparent" },
        ],
        { duration: MOTION },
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

    // ---- Rush, the daily climb and Hunt: several numbered lines ----

    hit(event) {
      const line = lineNumber(event.line);
      if (!line) return;
      const letters = spans(line, event.range);
      const others = [1, 2, 3, 4, 5].filter((l) => l !== event.level).slice(0, 2);
      splat(
        line,
        around(line, letters),
        event.rare ? [event.level, ...others] : [event.level],
        event.rare,
      );
      if (event.rare) glints(line);
      hop(letters, event.rare ? "-0.4em" : "-0.28em");
    },

    "wrong-tap"({ line: n, range }) {
      const line = lineNumber(n);
      if (!line) return;
      const letters = spans(line, range);
      strike(line, around(line, letters));
      for (const letter of letters) tint(letter, SLATE);
      shiver(letters);
    },

    "line-missed"({ line: n, ranges }) {
      const line = lineNumber(n);
      if (!line) return;
      for (const range of ranges) strike(line, around(line, spans(line, range)));
      play(line, [{ filter: "grayscale(1) brightness(0.7)" }, { filter: "none" }], {
        duration: LINGER,
      });
    },

    "level-up"({ level: to, spike, hot }) {
      level = to;
      // The theme is usually attached to the stage itself.
      const stage = host.matches('[data-part="stage"]') ? host : part("stage");
      if (!stage) return;
      if (!still()) {
        // Over the picture's own background, under the lines.
        embers ??= createEmbers(part("media") ?? stage);
        embers.color(
          getComputedStyle(stage).getPropertyValue(`--th-level-${to}`).trim() || "#ff4d5e",
        );
        if (spike) embers.burst(140);
        embers.steady(hot ? 24 : 0);
      }
      if (spike && !still())
        play(
          stage,
          [0, -10, 9, -7, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
          { duration: MOTION - 20 },
        );
    },

    "run-end"() {
      embers?.steady(0);
    },

    "clip-end"({ clip }) {
      const dot = host.querySelector(`[data-part="progress"] [data-clip="${clip}"]`);
      if (!dot || still()) return;
      play(
        dot,
        [
          { transform: "scale(1)" },
          { transform: "scale(1.6)", offset: 0.35 },
          { transform: "scale(1)" },
        ],
        {
          duration: 300,
        },
      );
    },
  };

  type AnyHandler = (event: GameEventMap[keyof GameEventMap]) => void;
  const entries = Object.entries(handlers) as [keyof GameEventMap, AnyHandler][];
  for (const [name, handler] of entries) events.on(name, handler);

  return () => {
    for (const [name, handler] of entries) events.off(name, handler);
    for (const animation of running) animation.cancel();
    for (const layer of layers) layer.remove();
    embers?.destroy();
    running.clear();
    layers.clear();
  };
}
