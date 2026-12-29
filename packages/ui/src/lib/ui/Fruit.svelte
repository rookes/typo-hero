<!--
  The fruit for a level, drawn in the theme's color for it. Which fruit that is depends on the pack
  being played (see ../fruits), and ../fruit-art holds the drawings. The harder the level, the
  larger the fruit, and this is what tells levels apart first: `size` is the room the largest takes,
  and the others take less of it. Decorative: the fruit's name is always written beside it.
-->
<script lang="ts" module>
  import type { Level } from "@typo-hero/core";

  /** How large each level's fruit is drawn, as a share of the largest. */
  const SCALE: Record<Level, number> = { 1: 0.56, 2: 0.67, 3: 0.78, 4: 0.89, 5: 1 };
</script>

<script lang="ts">
  import { FRUIT_ART, type Paint } from "../fruit-art";
  import { fruitAt } from "../fruits";

  interface Props {
    level: Level;
    /** In pixels, or "fill" for all the width there is. */
    size?: number | "fill";
  }
  let { level, size = 48 }: Props = $props();
  const id = $props.id();
  /** The paints that change across the fruit. */
  const GRADED: readonly Paint[] = ["skin", "blush", "dusk"];
  const fruit = $derived(fruitAt(level));
  const art = $derived(FRUIT_ART[fruit]);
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
    <radialGradient id="{id}-dusk" cx="0.36" cy="0.3" r="0.72">
      <stop class="night clear" offset="0.35" />
      <stop class="night" offset="1" />
    </radialGradient>
    <clipPath id="{id}-edge"><path d={skin} /></clipPath>
  </defs>
  {#each art as { paint, d, on }, i (i)}
    <path
      class={paint}
      {d}
      fill={GRADED.includes(paint) ? `url(#${id}-${paint})` : undefined}
      clip-path={on && `url(#${id}-edge)`}
    />
  {/each}
</svg>

<style>
  /* Each fruit darkens toward a color of its own, as real ones do, rather than toward gray. */
  .fruit {
    --skin: var(--fruit);
    --near: color-mix(in oklab, var(--skin) 66%, #fff6dc);
    --far: color-mix(in oklab, var(--skin) 38%, var(--dark));
    --ink: color-mix(in oklab, var(--dark) 52%, #160c14);
    --leaf: var(--th-leaf);
    --leaf-ink: color-mix(in oklab, var(--leaf) 34%, #0b1a12);
    display: block;
    overflow: visible;
  }
  .cherry {
    --dark: #8c0030;
  }
  .plum {
    --dark: #45188c;
  }
  .lemon {
    --dark: #cf7d00;
  }
  .orange,
  .kumquat {
    --dark: #c93a00;
  }
  .watermelon {
    --dark: #06512f;
  }
  .lychee {
    --dark: #94083f;
  }
  .mango {
    --dark: #dc6200;
  }
  .durian {
    --dark: #4c5306;
  }
  /* Its skin is far darker than its color on the page, which has to carry dark text. */
  .mangosteen {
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
  .night {
    stop-color: var(--dark);
    stop-opacity: 0.6;
  }
  .clear {
    stop-opacity: 0;
  }
  .ink {
    fill: var(--ink);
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
