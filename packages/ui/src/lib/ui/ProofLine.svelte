<!--
  A line of a Proof: its text, one `data-i` span per character, with the marks drawn behind it.
  It measures its own characters, so a mark fits what it covers in any font, script or size, and
  finds the character or gap nearest a point.
-->
<script lang="ts">
  import { chars, isSpace, type Range, type Spot, type WordFinder } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { charAt, gapPlaces, piecesOf, spotAt, type CharBox } from "../play/marking";
  import { blob, gapBox, juice, scribble, stroke, wedge } from "../play/shapes";
  import LineText from "./LineText.svelte";

  /**
   * What a mark says: made by the player; under the pointer; under the keyboard's cursor; or once
   * judged, right, right in part, beside a typo and so forgiven, wrong, or a typo they missed.
   */
  export type Look = "mark" | "ghost" | "cursor" | "caught" | "found" | "near" | "wrong" | "missed";
  /** What a mark of the player's can turn into. */
  const JUDGED: readonly Look[] = ["caught", "found", "near", "wrong"];
  export interface LineMark extends Range {
    look: Look;
    /** Where it comes in the reveal, in milliseconds. */
    delay?: number;
    /** What the text should say there, shown above it. */
    fix?: string;
    /** Only its correction is drawn. */
    bare?: boolean;
  }

  interface Props {
    text: string;
    number: number;
    lang: string;
    words: WordFinder;
    marks: LineMark[];
    /** The line has been said, or is being said now. */
    shown: boolean;
    speaking: boolean;
    /** Show where the gaps are, for a moment. */
    hint: boolean;
  }
  let { text, number, lang, words, marks, shown, speaking, hint }: Props = $props();

  let line: HTMLElement;
  let boxes = $state.raw<CharBox[]>([]);
  let width = $state(0);
  const letters = $derived(chars(text));

  function measure() {
    if (!line) return;
    const own = line.getBoundingClientRect();
    if (!own.width) return;
    // Letter spacing follows each character, so it is part of the gap and not of the character.
    const spacing = parseFloat(getComputedStyle(line).letterSpacing) || 0;
    boxes = [...line.querySelectorAll<HTMLElement>("[data-i]")].map((span, i) => {
      const box = span.getBoundingClientRect();
      return {
        left: box.left - own.left,
        right: box.right - own.left - spacing,
        top: box.top - own.top,
        bottom: box.bottom - own.top,
        space: isSpace(letters[i]),
      };
    });
    width = own.width;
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

  const inside = (event: { clientX: number; clientY: number }): [number, number] => {
    const own = line.getBoundingClientRect();
    return [event.clientX - own.left, event.clientY - own.top];
  };
  /** The spot nearest a point on the page, or null when it is not near this line's text. */
  export const spotNear = (event: { clientX: number; clientY: number }): Spot | null =>
    spotAt(boxes, ...inside(event));
  /** The character nearest a point on the page. */
  export const charNear = (event: { clientX: number; clientY: number }): number | null =>
    charAt(boxes, ...inside(event));

  /** A mark's shapes: a gap may show in two places, and a stretch on several rows. */
  function drawn({ from, to, look }: LineMark): string[] {
    const isEmpty = !letters.slice(from, to).some((ch) => !isSpace(ch));
    if (isEmpty) {
      const places = gapPlaces(boxes, { from, to });
      if (look === "caught") return places.map((p) => juice(gapBox(p)) + wedge(p));
      return places.map((p) => wedge(p));
    }
    return piecesOf(boxes, { from, to }).map((box) => {
      if (look === "caught") return juice(box);
      return to - from === 1 ? blob(box) : stroke(box);
    });
  }
  const scribbles = ({ from, to }: Range) => {
    const pieces = piecesOf(boxes, { from, to });
    return (pieces.length ? pieces : gapPlaces(boxes, { from, to }).map(gapBox)).map(scribble);
  };

  /** A key for a mark that lasts as long as it starts in one place, so it grows instead of jumping. */
  const keyOf = (mark: LineMark) =>
    `${mark.look}-${mark.from}-${mark.to === mark.from ? "gap" : mark.to - mark.from > 1}`;

  /** The corrections, each above its typo, moved aside where two would meet. */
  const fixes = $derived.by(() => {
    const placed: { text: string; x: number; y: number; delay: number; look: Look }[] = [];
    const em = parseFloat(line ? getComputedStyle(line).fontSize : "16") * 0.62;
    const wide = (t: string) => chars(t).reduce((w, ch) => w + (ch > "\u2e80" ? em : em * 0.6), 0);
    for (const mark of marks) {
      if (!mark.fix || !boxes.length) continue;
      const piece = piecesOf(boxes, mark)[0] ?? gapPlaces(boxes, mark)[0];
      if (!piece) continue;
      const half = wide(mark.fix) / 2 + em * 0.3;
      let x = "x" in piece ? piece.x : (piece.left + piece.right) / 2;
      const before = placed.at(-1);
      if (before && Math.abs(before.y - piece.top) < 4)
        x = Math.max(x, before.x + wide(before.text) / 2 + em * 0.3 + half);
      x = Math.min(Math.max(x, half), Math.max(half, width - half));
      placed.push({ text: mark.fix, x, y: piece.top, delay: mark.delay ?? 0, look: mark.look });
    }
    return placed;
  });
  const gapsAt = $derived(
    hint && boxes.length
      ? letters.flatMap((_, i) => (i && boxes[i - 1]!.space ? [] : gapPlaces(boxes, gapAt(i))))
      : [],
  );
  function gapAt(i: number): Range {
    let to = i;
    while (boxes[to]?.space) to++;
    return { from: i, to };
  }
  /** Characters beside a marked gap stand aside, so the line opens there. */
  const open = $derived(
    marks.filter((mark) => mark.look !== "ghost" && mark.look !== "cursor" && isEmptyAt(mark)),
  );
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
  <span class="text"><LineText {text} {words} /></span>
  <svg class="marks" aria-hidden="true">
    {#each gapsAt as place, i (i)}
      <circle
        class="pip"
        cx={place.x}
        cy={place.bottom}
        r="2.2"
        style:animation-delay="{i * 14}ms"
      />
    {/each}
    {#each marks.filter((mark) => !mark.bare) as mark (keyOf(mark))}
      {#if JUDGED.includes(mark.look)}
        <!-- The player's mark stays until its turn to be judged. -->
        <g class="shape held" style:--at="{mark.delay ?? 0}ms">
          {#each drawn({ ...mark, look: "mark" }) as d, i (i)}
            <path {d} />
          {/each}
        </g>
      {/if}
      <g class={["shape", mark.look]} data-mark={mark.look} style:--at="{mark.delay ?? 0}ms">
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
  {#each fixes as fix, i (i)}
    <span
      class={["fix", fix.look]}
      style:left="{fix.x}px"
      style:top="{fix.y}px"
      style:--at="{fix.delay}ms"
    >
      {fix.text}
    </span>
  {/each}
</p>

<style>
  .line {
    /* The rows leave room above each for a correction. */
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
      box-shadow 160ms;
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
  .speaking {
    box-shadow: inset 0 0 0 2px color-mix(in oklab, var(--level) 75%, transparent);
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
  .cursor {
    fill: color-mix(in oklab, var(--level) 22%, transparent);
    stroke: #ffffff;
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

  .fix {
    position: absolute;
    padding: 0 0.25em;
    border-radius: 0.35em;
    transform: translate(-50%, -78%);
    background: #0c0a12;
    color: color-mix(in oklab, var(--level) 62%, white);
    font-size: 0.62em;
    letter-spacing: 0;
    line-height: 1.25;
    white-space: pre;
    pointer-events: none;
    animation: rise 260ms calc(var(--at) + 90ms) ease-out backwards;
  }
  @keyframes rise {
    from {
      transform: translate(-50%, -20%);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line :global([data-i]) {
      transition: none;
    }
    .shape,
    .scribble,
    .pip,
    .fix {
      animation: none;
    }
  }
</style>
