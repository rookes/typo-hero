<!--
  The fruit for a level, drawn in the theme's color for it. Which fruit that is depends on the pack
  being played (see ../fruits), and ../fruit-art holds the drawings. `size` is the room
  the largest takes, and the others take less of it. Decorative: the fruit's name is always written beside it.
-->
<script lang="ts" module>
  import type { Level } from "@typo-hero/core";

  /**
   * How large each level's fruit is drawn, as a share of the largest. The first three are about the
   * same, and the two hardest stand out.
   */
  const SCALE: Record<Level, number> = { 1: 0.7, 2: 0.72, 3: 0.74, 4: 0.86, 5: 1 };
</script>

<script lang="ts">
  import { fruitArt, type Paint } from "../fruit-art";
  import { fruitAt } from "../fruits";

  interface Props {
    level: Level;
    /** In pixels, or "fill" for all the width there is. */
    size?: number | "fill";
  }
  let { level, size = 48 }: Props = $props();
  const id = $props.id();
  /** The paints that change across the fruit. */
  const GRADED: readonly Paint[] = ["skin", "blush"];
  const fruit = $derived(fruitAt(level));
  const art = $derived(fruitArt(fruit));
  const skin = $derived(
    art
      .filter(({ paint, on }) => paint === "skin" && !on)
      .map(({ d }) => d)
      .join(""),
  );
  const width = $derived(size === "fill" ? `${SCALE[level] * 100}%` : size * SCALE[level]);
</script>

<svg
  class={["fruit", fruit]}
  viewBox="0 0 48 48"
  {width}
  height={size === "fill" ? undefined : width}
  aria-hidden="true"
  style:--fruit="var(--th-level-{level})"
>
  <defs>
    <radialGradient id="{id}-skin" cx="0.36" cy="0.3" r="0.78">
      <stop class="near" offset="0" />
      <stop class="mid" offset="0.45" />
      <stop class="far" offset="1" />
    </radialGradient>
    <radialGradient id="{id}-blush" cx="0.98" cy="0.22" r="0.62">
      <stop class="red" offset="0" />
      <stop class="red clear" offset="1" />
    </radialGradient>
    <clipPath id="{id}-edge"><path d={skin} /></clipPath>
  </defs>
  {#each art as { paint, d, on, line }, i (i)}
    <path
      class={paint}
      {d}
      fill={GRADED.includes(paint) ? `url(#${id}-${paint})` : undefined}
      clip-path={on && `url(#${id}-edge)`}
      stroke-width={line?.width}
      transform={line && `translate(${line.x} ${line.y})`}
    />
  {/each}
</svg>

<style>
  /* Each fruit darkens toward a color of its own, as real ones do, rather than toward gray. */
  .fruit {
    --skin: var(--fruit);
    --near: color-mix(in oklab, var(--skin) 66%, #fff6dc);
    --far: color-mix(in oklab, var(--skin) 38%, var(--dark));
    --ink: oklch(0.27 0.07 var(--hue));
    --leaf: var(--th-leaf);
    --leaf-ink: oklch(0.27 0.05 155);
    display: block;
    overflow: visible;
  }
  .cherry {
    --hue: 12;
    --dark: #8c0030;
  }
  .plum {
    --hue: 295;
    --dark: #45188c;
  }
  .lemon {
    --hue: 70;
    --dark: #cf7d00;
  }
  .orange,
  .kumquat {
    --hue: 38;
    --dark: #c93a00;
  }
  .watermelon {
    --hue: 160;
    --dark: #06512f;
  }
  .lychee {
    --hue: 2;
    --dark: #94083f;
  }
  .mango {
    --hue: 50;
    --dark: #dc6200;
  }
  .durian {
    --hue: 112;
    --dark: #4c5306;
  }
  /* Its skin is far darker than its color on the page, which has to carry dark text. */
  .mangosteen {
    --ink: oklch(0.17 0.05 330);
    --dark: #240724;
    --skin: color-mix(in oklab, var(--fruit) 24%, #571440);
    --near: color-mix(in oklab, var(--skin) 62%, var(--fruit));
  }
  .near {
    stop-color: var(--near);
  }
  .mid {
    stop-color: var(--skin);
  }
  .far {
    stop-color: var(--far);
  }
  .red {
    stop-color: #ff4a2e;
    stop-opacity: 0.7;
  }
  .clear {
    stop-opacity: 0;
  }
  .ink {
    fill: var(--ink);
    stroke: var(--ink);
    stroke-linejoin: round;
  }
  /* All of a shape but what the light reaches. */
  .shadow {
    fill: var(--dark);
    fill-rule: evenodd;
    opacity: 0.42;
  }
  .shade {
    fill: var(--dark);
    opacity: 0.32;
  }
  .deep {
    fill: color-mix(in oklab, var(--dark) 86%, black);
    opacity: 0.82;
  }
  .glow {
    fill: var(--near);
    opacity: 0.6;
  }
  .shine {
    fill: white;
    opacity: 0.82;
  }
  .leaf-ink {
    fill: var(--leaf-ink);
    stroke: var(--leaf-ink);
    stroke-linejoin: round;
  }
  .leaf {
    fill: var(--leaf);
  }
  .leaf-shade {
    fill: var(--leaf-ink);
    opacity: 0.36;
  }
  .vein {
    fill: color-mix(in oklab, var(--leaf) 55%, #f4ffd0);
  }
  .bark {
    fill: color-mix(in oklab, var(--leaf) 55%, #7a5230);
  }
</style>
