/**
 * The Plain theme's feedback, drawn and heard on the stage when game events happen.
 *
 * Good moments are juicy and use the typo's fruit color: a catch splats juice on the typo's
 * words with a pop, the words hop and the stage's glow flares; a rare find splats several
 * fruits and glints; a correct fix pops a check mark over the fixed letters. Mistakes are
 * cold and dry, in slate and never in fruit colors: a scribble, a head-shake, a grey sag.
 * In Last Word nothing splats: a named particle's sign lights character by character, in its
 * tone's color, and a wrong one dims for a moment as if its power were cut.
 * A found word keeps its splotch through the style sheet (`data-mark`), so the splash here
 * fades once the app has marked it.
 *
 * Movement ends within 400 ms and splashes fade within 900 ms. Nothing takes the pointer,
 * so feedback never gets in the way. With reduced motion nothing moves; only colors show.
 */
import {
  chars,
  hitZone,
  revealStep,
  type GameEventMap,
  type GameEvents,
  type Level,
  type PlayLine,
  type Range,
} from "@typo-hero/core";
import { createEmbers, type Embers } from "./embers";
import { soundsFor } from "./sounds";
import { colors } from "./tokens";

/** Movement ends by this many milliseconds. */
export const MOTION = 400;
/** Splashes and color changes fade by this many milliseconds. */
export const LINGER = 900;
/** A splat stays this long before fading, by when the app has marked the word it found. */
const SPLAT = 650;
/** The bouncy ease the theme's tokens use, for animations that cannot read a token. */
const BOUNCE = "cubic-bezier(0.34, 1.56, 0.64, 1)";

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

/**
 * A juice blob around a box: a rounded, slightly boxy shape with a ragged edge and a few
 * bulges, so it covers the words' corners and never looks drawn with a ruler.
 */
export function blobPath(cx: number, cy: number, rx: number, ry: number): string {
  const count = 22;
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 2 * Math.PI;
    const k = 1 + random(-0.14, 0.14) + (i % 6 === 0 ? random(0, 0.4) : 0);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    points.push([
      cx + Math.sign(cos) * Math.abs(cos) ** 0.7 * rx * k,
      cy + Math.sign(sin) * Math.abs(sin) ** 0.7 * ry * k,
    ]);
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
  /** One of a line's blanks, in Last Word. */
  const blankOf = (line: number, blank: number) =>
    lineNumber(line)?.querySelector<HTMLElement>(`[data-blank="${blank}"]`);
  let embers: Embers | null = null;
  const sounds = soundsFor(doc);
  /** Catches in a row, which raise the pitch of the next. */
  let streak = 0;

  const running = new Set<Animation>();
  const layers = new Set<Element>();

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
  function layerOver(line: HTMLElement, pad: number, behind: boolean, linger = LINGER) {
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
      duration: linger,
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

  /**
   * The words some characters belong to, so they can move as one. Spaces alone (a typo
   * that dropped a word) reach the words either side.
   */
  function wordsOf(line: HTMLElement, letters: HTMLElement[]): HTMLElement[] {
    const words = new Set<HTMLElement>();
    for (const letter of letters) {
      const word = letter.closest<HTMLElement>("[data-word]");
      if (word && line.contains(word)) words.add(word);
    }
    if (!words.size)
      for (const letter of letters)
        for (const near of [letter.previousElementSibling, letter.nextElementSibling])
          if (near instanceof HTMLElement && near.matches("[data-word]")) words.add(near);
    return words.size ? [...words] : letters;
  }

  /** Where a line's typo is shown: its hit zone. */
  function typoSpans(
    line: HTMLElement,
    event: { line: PlayLine; edit: { start: number; end: number; replacement: string } },
  ) {
    const shown = event.line.shown ?? "";
    return spans(line, hitZone(event.edit, chars(shown).length));
  }

  /** Words hop up and swell, and land with a little bounce. */
  function hop(words: HTMLElement[], rare: boolean) {
    if (still()) return;
    const up = rare ? "-0.45em" : "-0.32em";
    for (const word of words)
      play(
        word,
        [
          { transform: "none" },
          { transform: `translateY(${up}) scale(${rare ? 1.18 : 1.12})`, offset: 0.4 },
          { transform: "none" },
        ],
        { duration: 380, easing: BOUNCE },
      );
  }

  /** Words shake their head. */
  function shake(words: HTMLElement[]) {
    if (still()) return;
    for (const word of words)
      play(
        word,
        [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 360, easing: "ease-in-out" },
      );
  }

  /** The stage's glow flares for a moment. */
  function flare() {
    const media = part("media");
    if (!media) return;
    play(media, [{ filter: "brightness(1.9) saturate(1.2)" }, { filter: "none" }], {
      duration: 700,
      pseudoElement: "::before",
    });
  }

  /** Text takes a color for a moment, then returns to its own. */
  const tint = (element: HTMLElement, color: string, delay = 0, duration = 650) =>
    play(element, [{ color }, { color, offset: 0.8 }], { delay, duration });

  const juice = (lv: number | null) => (lv ? `var(--th-level-${lv})` : "var(--th-accent)");
  const onJuice = (lv: number | null) => (lv ? `var(--th-on-level-${lv})` : "var(--th-on-accent)");
  /** The page's fruit: the last one caught (the app keeps it on the page). */
  const currentLevel = () => Number(doc.documentElement.dataset.level) || null;

  // ---- Good: juice -----------------------------------------------------------------------

  /**
   * Juice splats on the typo's words: a blob just bigger than them, with droplets around
   * it, that bursts out from the middle. A rare find splats bigger, and its droplets mix in
   * other fruits.
   */
  function splat(line: HTMLElement, words: HTMLElement[], fruits: number[], rare: boolean) {
    const pad = 40;
    const { layer, local } = layerOver(line, pad, true, SPLAT + 250);
    layer.dataset.effect = "splat";
    const target = around(line, words);
    const [cx, cy] = local(target.left + target.width / 2, target.top + target.height / 2);
    const big = rare || fruits[0]! >= 3;
    const rx = target.width / 2 + (big ? 16 : 9);
    const ry = target.height / 2 + (big ? 8 : 4);
    const main = juice(fruits[0]!);

    const spread = svg("g", {}, { transformBox: "view-box", transformOrigin: `${cx}px ${cy}px` });
    spread.append(svg("path", { d: blobPath(cx, cy, rx, ry) }, { fill: main }));
    // A rare find mixes in other fruits: smaller blobs at either end of the first.
    fruits.slice(1).forEach((other, k) => {
      const side = k % 2 ? -1 : 1;
      const ox = cx + side * rx * random(0.55, 0.8);
      const oy = cy + random(-0.3, 0.3) * ry;
      spread.append(
        svg("path", { d: blobPath(ox, oy, ry * 1.1, ry * 0.9) }, { fill: juice(other) }),
      );
    });
    for (let i = 0; i < (rare ? 9 : big ? 7 : 4); i++) {
      const a = random(0, 2 * Math.PI);
      const reach = random(1.15, 1.75);
      spread.append(
        svg(
          "circle",
          {
            cx: (cx + Math.cos(a) * rx * reach).toFixed(1),
            cy: (cy + Math.sin(a) * ry * reach * 1.3).toFixed(1),
            r: random(2, big ? 6 : 4).toFixed(1),
          },
          { fill: juice(fruits[i % fruits.length]!) },
        ),
      );
    }
    // A glint of light along the top, so the juice looks wet.
    spread.append(
      svg(
        "ellipse",
        { cx: cx - rx * 0.2, cy: cy - ry * 0.55, rx: rx * 0.4, ry: Math.max(1.5, ry * 0.12) },
        { fill: "#ffffff", opacity: "0.3" },
      ),
    );
    layer.append(spread);

    // The words take the color that reads on the juice while it lasts.
    for (const word of words) tint(word, onJuice(fruits[0]!), 0, SPLAT);

    if (!still())
      play(
        spread,
        [
          { transform: "scale(0.2)", opacity: 0.4 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 340, easing: BOUNCE, fill: "backwards" },
      );
  }

  /** Light spreads from behind a sign as it comes on, and sinks back. */
  function shine(line: HTMLElement, sign: HTMLElement, color: string) {
    const { layer, local } = layerOver(line, 60, true, LINGER);
    layer.dataset.effect = "shine";
    const box = sign.getBoundingClientRect();
    const [cx, cy] = local(box.left + box.width / 2, box.top + box.height / 2);
    const halo = svg(
      "ellipse",
      { cx, cy, rx: box.width / 2 + 26, ry: box.height / 2 + 14 },
      {
        fill: color,
        filter: "blur(18px)",
        opacity: "0.7",
        transformBox: "fill-box",
        transformOrigin: "center",
      },
    );
    layer.append(halo);
    if (!still())
      play(
        halo,
        [
          { transform: "scale(0.5)", opacity: 0 },
          { transform: "none", opacity: 0.7 },
        ],
        {
          duration: 380,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        },
      );
  }

  /** A sign lights one character after another, each catching with a single soft dip. */
  function light(sign: HTMLElement) {
    if (still()) return;
    const glyphs = [...sign.querySelectorAll<HTMLElement>("[data-tone]")];
    const parts = glyphs.length ? glyphs : [sign];
    const each = 260;
    const gap = Math.min(110, (MOTION - each) / Math.max(1, parts.length - 1));
    parts.forEach((part, i) =>
      play(
        part,
        [
          { opacity: 0.15 },
          { opacity: 0.85, offset: 0.4 },
          { opacity: 0.5, offset: 0.6 },
          { opacity: 1 },
        ],
        { delay: i * gap, duration: each, easing: "ease-in-out", fill: "backwards" },
      ),
    );
  }

  /** What was just picked settles into its blank. */
  function settle(sign: HTMLElement, count: number) {
    if (still()) return;
    const glyphs = [...sign.querySelectorAll<HTMLElement>("[data-tone]")];
    for (const glyph of glyphs.slice(-count))
      play(
        glyph,
        [
          { opacity: 0, transform: "translateY(0.25em)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 200, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
      );
  }

  /** The power dips: a sign goes dark and comes back, with the smallest sway. */
  function dip(sign: HTMLElement) {
    play(
      sign,
      still()
        ? [{ opacity: 0.35 }, { opacity: 1 }]
        : [
            { opacity: 1, transform: "none" },
            { opacity: 0.3, transform: "translateX(-3px)", offset: 0.25 },
            { opacity: 0.45, transform: "translateX(2px)", offset: 0.55 },
            { opacity: 1, transform: "none" },
          ],
      { duration: 380, easing: "ease-in-out" },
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

  /** A typo caught on a line: juice on its words, which hop, and the stage flares. */
  function caught(line: HTMLElement, letters: HTMLElement[], lv: number, rare: boolean) {
    const words = wordsOf(line, letters);
    const others = [1, 2, 3, 4, 5].filter((l) => l !== lv).slice(0, 2);
    splat(line, words, rare ? [lv, ...others] : [lv], rare);
    if (rare) glints(line);
    hop(words, rare);
    flare();
  }

  /** A wrong spot or tap: a scribble through those words, which shake. */
  function wrong(line: HTMLElement, range: Range) {
    mistake("wrong");
    const words = wordsOf(line, spans(line, range));
    strike(line, around(line, words));
    for (const word of words) tint(word, SLATE);
    shake(words);
  }

  /** A mistake ends the streak, with its sound. */
  function mistake(sound: "wrong" | "miss") {
    streak = 0;
    sounds.play(sound);
  }

  // ---- Proof: a segment's marks, once they are locked in ----------------------------------

  /** The box of a range of a line's text. An empty one is the place between two characters. */
  function boxOf(line: HTMLElement, { from, to }: Range): DOMRect {
    if (to > from) return around(line, spans(line, { from, to }));
    const [before] = spans(line, { from: from - 1, to: from });
    const [after] = spans(line, { from, to: from + 1 });
    const box = (after ?? before ?? line).getBoundingClientRect();
    const x = after ? box.left : box.right;
    return new DOMRect(x - 2, box.top, 4, box.height);
  }

  /** Drops fly out from a right mark. The screen draws the juice itself, which stays. */
  function spray(line: HTMLElement, target: DOMRect, count: number, level: Level) {
    const { layer, local } = layerOver(line, 40, false, 620);
    layer.dataset.effect = "spray";
    const [cx, cy] = local(target.left + target.width / 2, target.top + target.height / 2);
    for (let i = 0; i < count; i++) {
      const a = ((i + random(0.2, 0.8)) / count) * 2 * Math.PI;
      const x = cx + Math.cos(a) * (target.width / 2 + 5);
      const y = cy + Math.sin(a) * target.height * 0.42;
      const far = random(12, 26);
      const drop = svg(
        "circle",
        { cx: x.toFixed(1), cy: y.toFixed(1), r: random(1.8, 4.2).toFixed(1) },
        { fill: juice(level) },
      );
      layer.append(drop);
      if (!still())
        play(
          drop,
          [
            { transform: "none" },
            {
              transform: `translate(${(Math.cos(a) * far).toFixed(1)}px, ${(Math.sin(a) * far + 4).toFixed(1)}px)`,
            },
          ],
          { duration: 300, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)", fill: "both" },
        );
    }
  }

  /** A perfect segment: a wave runs through its words, and light and juice go up with it. */
  function perfect(lines: HTMLElement[], level: Level) {
    sounds.play("perfect");
    flare();
    const words = lines.flatMap((line) => [...line.querySelectorAll<HTMLElement>("[data-word]")]);
    for (const line of lines) glints(line);
    for (const line of lines) {
      const { layer, width, height } = layerOver(line, 0, true, LINGER);
      layer.dataset.effect = "wave";
      const wash = svg("rect", { width, height, rx: 14 }, { fill: juice(level) });
      wash.style.opacity = "0.55";
      wash.style.transformOrigin = "left";
      layer.append(wash);
      if (!still())
        play(wash, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 320 });
    }
    if (still()) return;
    const gap = Math.min(28, 220 / Math.max(1, words.length));
    words.forEach((word, i) =>
      play(
        word,
        [
          { transform: "none" },
          { transform: "translateY(-0.28em)", offset: 0.4 },
          { transform: "none" },
        ],
        { delay: i * gap, duration: 180 },
      ),
    );
  }

  /** What is still to be shown of an answer, for stopping it when the player goes on. */
  const waiting = new Set<ReturnType<typeof setTimeout>>();
  function later(act: () => void, ms: number) {
    const timer = setTimeout(() => {
      waiting.delete(timer);
      act();
    }, ms);
    waiting.add(timer);
  }

  // ---- Events ----------------------------------------------------------------------------

  const handlers: Handlers = {
    catch(event) {
      sounds.play("catch", streak++);
      const line = part("subtitle");
      if (!line) return;
      caught(line, typoSpans(line, event), event.level, event.rare);
    },

    fix({ edit, correct }) {
      const line = part("subtitle");
      if (!correct) return;
      sounds.play("stamp", streak);
      if (!line) return;
      // The fixed letters, as the original line has them; for dropped text, its neighbors.
      const range =
        edit.end > edit.start
          ? { from: edit.start, to: edit.end }
          : { from: Math.max(0, edit.start - 1), to: edit.start + 1 };
      check(line, around(line, spans(line, range)));
    },

    "wrong-spot"({ range }) {
      const line = part("subtitle");
      if (line) wrong(line, range);
      else mistake("wrong");
    },

    "false-alarm"() {
      mistake("wrong");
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
      mistake("miss");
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
      mistake("miss");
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

    // ---- Rush, the daily climb, the trial and Hunt: several numbered lines ----

    hit(event) {
      sounds.play("catch", streak++);
      const line = lineNumber(event.line);
      if (line) caught(line, spans(line, event.range), event.level, event.rare);
    },

    "wrong-tap"({ line: n, range }) {
      const line = lineNumber(n);
      if (line) wrong(line, range);
      else mistake("wrong");
    },

    "line-missed"({ line: n, ranges }) {
      mistake("miss");
      const line = lineNumber(n);
      if (!line) return;
      for (const range of ranges) strike(line, around(line, spans(line, range)));
      play(line, [{ filter: "grayscale(1) brightness(0.7)" }, { filter: "none" }], {
        duration: LINGER,
      });
    },

    stage({ spike, hot }) {
      sounds.play(spike ? "spike" : "up");
      flare();
      // The theme is usually attached to the stage itself.
      const stage = host.matches('[data-part="stage"]') ? host : part("stage");
      if (!stage) return;
      if (!still()) {
        // Over the picture's own background, under the lines.
        embers ??= createEmbers(part("media") ?? stage);
        embers.color(getComputedStyle(stage).getPropertyValue("--th-plain-juice") || "#ff4d5e");
        if (spike) embers.burst(140);
        embers.steady(hot ? 24 : 0);
      }
      // Only the backdrop shakes: the lines never move under the player's finger.
      const media = part("media");
      if (spike && media && !still())
        play(
          media,
          [0, -14, 14, -10, 7, -3, 0].map((x, i) => ({
            transform: `translate(${x}px, ${i % 2 ? 3 : -2}px)`,
          })),
          { duration: MOTION - 20, pseudoElement: "::before" },
        );
    },

    // ---- Last Word: the blanks at the ends of a line ----

    picked({ line: n, blank, contours }) {
      sounds.night.pick(contours);
      const slot = blankOf(n, blank);
      if (slot) settle(slot, contours.length);
    },

    named({ line: n, blank, first }) {
      if (first) sounds.night.lit();
      else sounds.night.glow();
      const line = lineNumber(n);
      const slot = blankOf(n, blank);
      if (!line || !slot) return;
      light(slot);
      if (!first) return;
      // The sign's color is its tone's: a particle has no fruit.
      const tone = slot.dataset.tone;
      shine(line, slot, tone ? `var(--th-tone-${tone})` : "var(--th-accent)");
      flare();
    },

    misheard({ line: n, blank }) {
      sounds.night.knock();
      const slot = blankOf(n, blank);
      if (!slot) return;
      tint(slot, SLATE);
      dip(slot);
    },

    // ---- Proof: a few lines, marked together ----

    mark({ on }) {
      sounds.play(on ? "mark" : "unmark");
    },

    answer({ level, typos, wrong: marks, perfect: whole }) {
      const step = revealStep(typos.length + marks.length);
      let caughtSoFar = 0;
      typos.forEach(({ line: n, range, outcome }, i) =>
        later(() => {
          const line = lineNumber(n);
          if (!line) return;
          if (outcome === "missed") return sounds.play("miss");
          sounds.play("catch", caughtSoFar++);
          spray(line, boxOf(line, range), outcome === "caught" ? 9 : 4, level);
          hop(wordsOf(line, spans(line, range)), false);
        }, i * step),
      );
      marks.forEach(({ line: n, range }, i) =>
        later(
          () => {
            // One buzz is enough for them all.
            if (!i) sounds.play("wrong");
            const line = lineNumber(n);
            if (line) shake(wordsOf(line, spans(line, range)));
          },
          (typos.length + i) * step,
        ),
      );
      if (whole)
        later(
          () => perfect([...host.querySelectorAll<HTMLElement>('[data-part="subtitle"]')], level),
          typos.length * step + 140,
        );
    },

    fruit({ level }) {
      sounds.play("bloop", level - 1);
    },

    "page-clear"() {
      sounds.play("clear");
      if (!still())
        play(
          host,
          [
            { transform: "none" },
            { transform: "scale(1.02) rotate(-0.6deg)", offset: 0.5 },
            { transform: "none" },
          ],
          { duration: 380, easing: BOUNCE },
        );
    },

    "run-end"() {
      embers?.steady(0);
      if (doc.documentElement.dataset.scene === "last-word") sounds.night.close();
      else sounds.play("end");
    },

    "session-end"() {
      sounds.play("end");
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
    for (const timer of waiting) clearTimeout(timer);
    for (const animation of running) animation.cancel();
    for (const layer of layers) layer.remove();
    embers?.destroy();
    running.clear();
    layers.clear();
  };
}
