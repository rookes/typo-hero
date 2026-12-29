<!--
  A line of a Proof: its text, one `data-i` span per character, with the marks drawn behind it.
  It measures its own characters, so a mark fits what it covers in any font, script or size, and
  finds the character or gap nearest a point. Once judged, its text is put right in place, and the
  marks follow the characters as they move.
-->
<script lang="ts">
  import { chars, isSpace, type Range, type Spot, type WordFinder } from "@typo-hero/core";
  import { onMount, tick, untrack } from "svelte";
  import {
    boxesRight,
    charAt,
    gapPlaces,
    piecesOf,
    rowsOf,
    sharing,
    spotAt,
    type Box,
    type CharBox,
  } from "../play/marking";
  import { blob, gapBox, juice, plate, scribble, stroke, wedge } from "../play/shapes";
  import type { Swap } from "../play/swaps";
  import CorrectedText from "./CorrectedText.svelte";
  import LineText from "./LineText.svelte";

  /**
   * What a mark says: made by the player; under the pointer; under the keyboard's cursor; or once
   * judged, right, right in part, beside a typo and so forgiven, wrong, or a typo they missed. A
   * word being looked up has one too.
   */
  export type Look =
    "mark" | "ghost" | "cursor" | "looked" | "caught" | "found" | "near" | "wrong" | "missed";
  /** What a mark of the player's can turn into. */
  const JUDGED: readonly Look[] = ["caught", "found", "near", "wrong"];
  export interface LineMark extends Range {
    look: Look;
    /** It is on a name, where marks count for nothing, so it is drawn as an empty outline. */
    free?: boolean;
    /** Where it comes in the reveal, in milliseconds. */
    delay?: number;
  }

  /** A last row less than this share of the widest has next to nothing on it. */
  const STRAY = 0.3;

  interface Props {
    text: string;
    number: number;
    lang: string;
    words: WordFinder;
    marks: LineMark[];
    /** Where its names are. Nothing in them is ever wrong, which a light tint behind them says. */
    names: readonly Range[];
    /** What changes, once it is judged: null until then. */
    swaps: Swap[] | null;
    /** The line has been said, or is being said now. */
    shown: boolean;
    speaking: boolean;
    /** Show where the gaps are, for a moment. */
    hint: boolean;
  }
  let { text, number, lang, words, marks, names, swaps, shown, speaking, hint }: Props = $props();

  let line: HTMLElement;
  let boxes = $state.raw<CharBox[]>([]);
  /** Where each swap is now. */
  let swapped = $state.raw<Box[]>([]);
  /** Where the characters of the text as it reads now are: once judged, the right ones. */
  let reads = $state.raw<CharBox[]>([]);
  const letters = $derived(chars(text));

  /** Find where the characters are now. */
  export function measure() {
    if (!line) return;
    const own = line.getBoundingClientRect();
    if (!own.width) return;
    // Letter spacing follows each character, so it is part of the gap and not of the character.
    const spacing = parseFloat(getComputedStyle(line).letterSpacing) || 0;
    const place = (box: DOMRect): Box => ({
      left: box.left - own.left,
      right: Math.max(box.left, box.right - spacing) - own.left,
      top: box.top - own.top,
      bottom: box.bottom - own.top,
    });
    const found: CharBox[] = Array(letters.length);
    /** How tall a character is, which a swap, as tall as its row, does not tell. */
    let tall = 0;
    for (const span of line.querySelectorAll<HTMLElement>("[data-i]:not([data-swap])")) {
      const box = span.getBoundingClientRect();
      const i = Number(span.dataset.i);
      tall ||= box.height;
      found[i] = { ...place(box), space: isSpace(letters[i]) };
    }
    swapped = (swaps ?? []).map(({ number: k, from, to }) => {
      const box = place(line.querySelector(`[data-swap="${k}"]`)!.getBoundingClientRect());
      const middle = (box.top + box.bottom) / 2;
      const half = (tall || (box.bottom - box.top) * 0.68) / 2;
      Object.assign(box, { top: middle - half, bottom: middle + half });
      // The characters that gave way share the place between them.
      sharing(box, letters.slice(from, to)).forEach((each, i) => (found[from + i] = each));
      return box;
    });
    boxes = found;
    reads = swaps ? boxesRight(found, swaps, swapped) : found;
  }
  onMount(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(line);
    // A font that arrives late may move characters and leave the line its size.
    document.fonts?.addEventListener("loadingdone", measure);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", measure);
    };
  });
  $effect(() => {
    void text;
    void tick().then(measure);
  });

  // The marks follow the text while it is put right, and as a theme moves its words.
  $effect(() => {
    if (!swaps) return;
    let frame = 0;
    const follow = () => {
      measure();
      const moving = line
        .getAnimations({ subtree: true })
        .some((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity);
      if (moving) frame = requestAnimationFrame(follow);
    };
    untrack(follow);
    return () => cancelAnimationFrame(frame);
  });

  const inside = (event: { clientX: number; clientY: number }): [number, number] => {
    const own = line.getBoundingClientRect();
    return [event.clientX - own.left, event.clientY - own.top];
  };
  /** The spot nearest a point on the page, or null when it is not near this line's text. */
  export const spotNear = (event: { clientX: number; clientY: number }): Spot | null =>
    spotAt(reads, ...inside(event));
  /**
   * How many rows it takes, whether it wraps where it was not written to, and whether that leaves
   * next to nothing on the last row.
   */
  export function rows(): { count: number; wraps: boolean; stray: boolean } {
    measure();
    const widths = rowsOf(boxes).map(({ left, right }) => right - left);
    const wraps = widths.length > text.trim().split("\n").length;
    return {
      count: widths.length,
      wraps,
      stray: wraps && widths.at(-1)! < STRAY * Math.max(...widths),
    };
  }
  /** The character nearest a point on the page, in the text as it reads now. */
  export const charNear = (event: { clientX: number; clientY: number }): number | null =>
    charAt(reads, ...inside(event));

  /** Where some characters of the text as it reads now are on the page: the first row of them. */
  export function placeOf(range: Range): Box | null {
    const [box] = piecesOf(reads, range);
    if (!box) return null;
    const own = line.getBoundingClientRect();
    return {
      ...{ left: box.left + own.left, right: box.right + own.left },
      ...{ top: box.top + own.top, bottom: box.bottom + own.top },
    };
  }

  /** A mark's shapes: a gap may show in two places, and a stretch on several rows. */
  function drawn({ from, to, look, free }: LineMark): string[] {
    // Only a word looked up goes by the text put right. The rest tell how the old one was marked.
    if (look === "looked") return piecesOf(reads, { from, to }).map(plate);
    const isEmpty = !letters.slice(from, to).some((ch) => !isSpace(ch));
    const seed = from * 31 + number;
    if (isEmpty) {
      if (swaps && (look === "caught" || look === "missed")) {
        // Text that goes back into a gap takes its mark over. The gap between two lines is on
        // both, and only one of them gets the text.
        const back = swaps.find((s) => from <= s.from && s.to <= to);
        const box = back && swapped[back.number];
        return box ? [look === "caught" ? juice(box, seed) : blob(box, seed)] : [];
      }
      return gapPlaces(boxes, { from, to }).map((p) => wedge(p));
    }
    return piecesOf(boxes, { from, to }).map((box, i) => {
      if (free) return plate(box);
      if (look === "caught") return juice(box, seed + i);
      return to - from === 1 ? blob(box, seed) : stroke(box);
    });
  }
  const scribbles = ({ from, to }: Range) => {
    const pieces = piecesOf(boxes, { from, to });
    return (pieces.length ? pieces : gapPlaces(boxes, { from, to }).map(gapBox)).map(scribble);
  };

  /** Where to tint the names, on each row one is on. */
  const tints = $derived(boxes.length ? names.flatMap((name) => piecesOf(boxes, name)) : []);

  /** A key for a mark that lasts as long as it starts in one place, so it grows instead of jumping. */
  const keyOf = (mark: LineMark) =>
    `${mark.look}-${mark.free ? "free-" : ""}${mark.from}-${mark.to === mark.from ? "gap" : mark.to - mark.from > 1}`;

  const gapsAt = $derived(
    hint && boxes.length
      ? letters.flatMap((_, i) =>
          (i && boxes[i - 1]!.space) || names.some(({ from, to }) => from < i && i < to)
            ? []
            : gapPlaces(boxes, gapAt(i)),
        )
      : [],
  );
  function gapAt(i: number): Range {
    let to = i;
    while (boxes[to]?.space) to++;
    return { from: i, to };
  }
  /** Characters beside a marked gap stand aside, so the line opens there. */
  const open = $derived(marks.filter((mark) => mark.look === "mark" && isEmptyAt(mark)));
  const isEmptyAt = ({ from, to }: Range) => from === to;
  $effect(() => {
    if (!line) return;
    const spans = line.querySelectorAll<HTMLElement>("[data-i]");
    const moved = open.flatMap(({ from }) =>
      [
        [spans[from - 1], "before"],
        [spans[from], "after"],
      ].filter((pair): pair is [HTMLElement, string] => !!pair[0]),
    );
    for (const [span, side] of moved) span.dataset.aside = side;
    return () => {
      for (const [span] of moved) delete span.dataset.aside;
    };
  });
</script>

<p
  bind:this={line}
  class="line"
  class:unsaid={!shown}
  class:speaking
  data-part="subtitle"
  data-line={number}
  {lang}
  aria-hidden={!shown || undefined}
>
  <span class="text">
    {#if swaps}<CorrectedText {text} {swaps} {words} />{:else}<LineText {text} {words} />{/if}
  </span>
  <svg class="marks" aria-hidden="true">
    {#each tints as box, i (i)}
      <path class="name" d={plate(box)} />
    {/each}
    {#each gapsAt as place, i (i)}
      <circle
        class="pip"
        cx={place.x}
        cy={place.bottom}
        r="2.2"
        style:animation-delay="{i * 14}ms"
      />
    {/each}
    {#each marks as mark (keyOf(mark))}
      {#if JUDGED.includes(mark.look)}
        <!-- The player's mark stays until its turn to be judged. -->
        <g class="shape held" style:--at="{mark.delay ?? 0}ms">
          {#each drawn({ ...mark, look: "mark" }) as d, i (i)}
            <path {d} />
          {/each}
        </g>
      {/if}
      <g
        class={["shape", mark.look, mark.free && "free"]}
        data-mark={mark.free ? `${mark.look}-free` : mark.look}
        style:--at="{mark.delay ?? 0}ms"
      >
        {#each drawn(mark) as d, i (i)}
          <path {d} />
        {/each}
        {#if mark.look === "wrong"}
          {#each scribbles(mark) as d, i (i)}
            <path class="scribble" {d} pathLength="1" />
          {/each}
        {/if}
      </g>
    {/each}
  </svg>
</p>

<style>
  .line {
    /* The rows leave room above each for the characters that gave way. */
    position: relative;
    max-width: 100%;
    margin: 0;
    padding: 0.42em 0.6em 0.22em;
    letter-spacing: 0.055em;
    line-height: 1.92;
    text-align: center;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    transition:
      opacity 160ms,
      background-color 160ms;
  }
  .text {
    white-space: pre-wrap;
  }
  /* A line's place is there before it is said, so nothing moves when it is. */
  .unsaid {
    opacity: 0.28;
  }
  .unsaid > :global(*) {
    visibility: hidden;
  }
  /* The line being said is lit in the fruit's color, with an arrow beside it. */
  .speaking {
    background: color-mix(in oklab, var(--level) 26%, #0c0a12);
  }
  .line::before {
    content: "";
    position: absolute;
    top: calc(50% + 0.1em - 0.28em);
    left: 0.14em;
    width: 0.3em;
    height: 0.56em;
    background: var(--level);
    clip-path: polygon(0 0, 100% 50%, 0 100%);
    opacity: 0;
    transform: translateX(-0.4em);
    transition:
      opacity 160ms,
      transform 200ms var(--th-ease);
  }
  .speaking::before {
    opacity: 1;
    transform: none;
  }
  .line :global([data-i]) {
    position: relative;
    left: 0;
    transition: left 130ms var(--th-ease);
  }
  .line :global([data-aside="before"]) {
    left: -0.06em;
  }
  .line :global([data-aside="after"]) {
    left: 0.06em;
  }

  .marks {
    position: absolute;
    inset: 0;
    z-index: -1;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  .shape {
    fill: color-mix(in oklab, var(--level) 78%, #0c0a12);
    transform-box: fill-box;
    transform-origin: 50% 60%;
  }
  .mark {
    stroke: var(--level);
    stroke-width: 1.5;
    animation: press 150ms var(--th-ease);
  }
  @keyframes press {
    from {
      transform: scale(0.72);
      opacity: 0.4;
    }
  }
  .held {
    stroke: var(--level);
    stroke-width: 1.5;
    opacity: 0;
    animation: held 1ms var(--at) step-end backwards;
  }
  @keyframes held {
    from {
      opacity: 1;
    }
  }
  .ghost {
    fill: color-mix(in oklab, var(--level) 34%, transparent);
  }
  .name {
    fill: color-mix(in oklab, var(--level) 21%, transparent);
  }
  /* A mark on a name is hollow and has no color, since it is not checked. */
  .free {
    fill: none;
    stroke: rgb(255 255 255 / 0.6);
  }
  .ghost.free {
    stroke: rgb(255 255 255 / 0.3);
    stroke-width: 1.5;
  }
  .cursor {
    fill: color-mix(in oklab, var(--level) 22%, transparent);
    stroke: #ffffff;
    stroke-width: 2;
  }

  .looked {
    fill: none;
    stroke: white;
    stroke-width: 2;
  }

  /* Judged: right marks burst into juice, and what was missed is left dry. */
  .caught,
  .found,
  .near,
  .wrong,
  .missed {
    animation: burst 320ms var(--at) var(--th-ease) backwards;
  }
  .caught {
    fill: var(--level);
  }
  .found {
    fill: color-mix(in oklab, var(--level) 55%, #0c0a12);
  }
  .missed {
    fill: color-mix(in oklab, var(--level) 14%, transparent);
    stroke: var(--level);
    stroke-width: 2;
    stroke-dasharray: 5 4;
  }
  /* Near enough: it fades to a trace of the fruit's color. */
  .near {
    fill: color-mix(in oklab, var(--level) 26%, #0c0a12);
    animation-name: fade;
  }
  .wrong {
    fill: #39445c;
    animation-name: sink;
  }
  .scribble {
    fill: none;
    stroke: #9fb2d8;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 1;
    animation: scribble 200ms var(--at) ease-out backwards;
  }
  @keyframes burst {
    from {
      transform: scale(0.45);
      opacity: 0;
    }
  }
  @keyframes fade {
    from {
      fill: color-mix(in oklab, var(--level) 78%, #0c0a12);
      opacity: 0;
    }
  }
  @keyframes sink {
    from {
      transform: translateY(-4px);
      opacity: 0;
    }
  }
  @keyframes scribble {
    from {
      stroke-dashoffset: 1;
    }
  }

  .pip {
    fill: var(--level);
    opacity: 0;
    animation: pip 620ms ease-out;
  }
  @keyframes pip {
    30% {
      opacity: 0.95;
      transform: translateY(-3px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line :global([data-i]),
    .line::before {
      transition: none;
    }
    .shape,
    .scribble,
    .pip {
      animation: none;
    }
  }
</style>
