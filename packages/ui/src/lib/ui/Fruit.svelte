<!--
  The fruit for a level, drawn in the theme's color for it. Which fruit that is depends on the pack
  being played (see ../fruits). The harder the level, the larger the fruit, and this is what tells
  levels apart first: `size` is the room the largest takes, and the others take less of it.
  Decorative: the fruit's name is always written beside it.
-->
<script lang="ts" module>
  import type { Level } from "@typo-hero/core";

  /** How large each level's fruit is drawn, as a share of the largest. */
  const SCALE: Record<Level, number> = { 1: 0.56, 2: 0.67, 3: 0.78, 4: 0.89, 5: 1 };

  /** A durian's outline: spikes all around an oval. */
  const SPIKES = 17;
  const spiky = Array.from({ length: SPIKES * 2 }, (_, i) => {
    const angle = (i / (SPIKES * 2)) * 2 * Math.PI - Math.PI / 2;
    const reach = i % 2 ? 0.8 : 1;
    const x = 24 + Math.cos(angle) * 22.5 * reach;
    const y = 26.5 + Math.sin(angle) * 20 * reach;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
</script>

<script lang="ts">
  import { fruitAt } from "../fruits";

  interface Props {
    level: Level;
    /** In pixels, or "fill" for all the width there is. */
    size?: number | "fill";
  }
  let { level, size = 48 }: Props = $props();
  const fruit = $derived(fruitAt(level));
  const width = $derived(size === "fill" ? `${SCALE[level] * 100}%` : size * SCALE[level]);
</script>

<svg
  class="fruit"
  viewBox="0 0 48 48"
  {width}
  height={size === "fill" ? undefined : width}
  aria-hidden="true"
  style:--fruit="var(--th-level-{level})"
>
  {#if fruit === "cherry"}
    <!-- A pair on joined stems, with a leaf. -->
    <path class="stem" d="M13 28C15 19 21 10 29 5M34 27C33 18 32 11 29 5" />
    <path class="leaf" d="M29 5c4-4 12-3 15 1-6 4-12 3-15-1z" />
    <circle class="body" cx="13" cy="34.5" r="11" />
    <circle class="body" cx="35" cy="33.5" r="11" />
    <ellipse class="shine" cx="9" cy="31" rx="3" ry="2" transform="rotate(-35 9 31)" />
    <ellipse class="shine" cx="31" cy="30" rx="3" ry="2" transform="rotate(-35 31 30)" />
  {:else if fruit === "plum"}
    <!-- Round, with a crease down one side. -->
    <ellipse class="body" cx="24" cy="28" rx="18" ry="18" />
    <path class="crease" d="M27 10c-6 9-7 24-1 36" />
    <path class="stem" d="M26 11c0-3 1-6 3-8" />
    <path class="leaf" d="M27 8C23 3 15 4 12 8c5 4 11 4 15 0z" />
    <ellipse class="shine" cx="14" cy="22" rx="3" ry="4.8" transform="rotate(24 14 22)" />
  {:else if fruit === "lemon"}
    <!-- Leaning, with a point at each end. -->
    <g transform="rotate(-24 24 26)">
      <path
        class="body"
        d="M1.5 26c4-1 5-4 8-8 7-9 22-9 29 0 3 4 4 7 8 8-4 1-5 4-8 8-7 9-22 9-29 0-3-4-4-7-8-8z"
      />
      <ellipse class="shine" cx="16" cy="20" rx="5" ry="2.6" transform="rotate(-24 16 20)" />
    </g>
    <path class="leaf" d="M39 14c-2-6 1-11 6-12 3 5 0 11-6 12z" />
  {:else if fruit === "orange"}
    <!-- Round, with pores in its skin and a leaf. -->
    <circle class="body" cx="24" cy="27" r="19.5" />
    <g class="bumps">
      <circle cx="31" cy="21" r="1.2" /><circle cx="36" cy="28" r="1.2" />
      <circle cx="27" cy="32" r="1.2" /><circle cx="33" cy="37" r="1.2" />
      <circle cx="18" cy="37" r="1.2" /><circle cx="13" cy="30" r="1.2" />
      <circle cx="24" cy="24" r="1.2" /><circle cx="25" cy="41" r="1.2" />
    </g>
    <path class="stem" d="M24 9.5V5" />
    <path class="leaf" d="M25 9c2-7 10-9 16-6-2 6-9 9-16 6z" />
    <ellipse class="shine" cx="13.5" cy="19" rx="5" ry="3" transform="rotate(-40 13.5 19)" />
  {:else if fruit === "watermelon"}
    <!-- Whole, with dark stripes from end to end. -->
    <ellipse class="body" cx="24" cy="27" rx="23" ry="19" />
    <g class="stripes">
      <path d="M24 9c-3 4 2 7-1 12s3 7 0 12 2 7 1 12" />
      <path d="M12.5 11.5c-5 4-1 6-4 11s1 7 0 11 2 5 3 8" />
      <path d="M35.5 11.5c5 4 1 6 4 11s-1 7 0 11-2 5-3 8" />
    </g>
    <path class="stem" d="M24 8c0-4 3-6 7-5" />
    <ellipse class="shine" cx="16" cy="16" rx="4.5" ry="2.4" transform="rotate(-28 16 16)" />
  {:else if fruit === "kumquat"}
    <!-- A small oblong orange, with two leaves as long as itself. -->
    <path class="leaf" d="M25 12C15 13 7 9 4 2c9-1 18 2 21 10z" />
    <path class="leaf" d="M25 12c1-7 8-11 18-10-1 8-9 12-18 10z" />
    <ellipse class="body" cx="25" cy="29.5" rx="14.5" ry="17.5" />
    <ellipse class="shine" cx="18.5" cy="22" rx="2.8" ry="5" transform="rotate(22 18.5 22)" />
  {:else if fruit === "lychee"}
    <!-- Round, with a bumpy skin and a short stem. -->
    <circle class="body" cx="24" cy="28" r="18" />
    <g class="bumps">
      <circle cx="16" cy="21" r="2.3" /><circle cx="25" cy="18" r="2.3" />
      <circle cx="33" cy="23" r="2.3" /><circle cx="20" cy="29" r="2.3" />
      <circle cx="29" cy="31" r="2.3" /><circle cx="37" cy="32" r="2.3" />
      <circle cx="12" cy="32" r="2.3" /><circle cx="17" cy="38" r="2.3" />
      <circle cx="26" cy="40" r="2.3" /><circle cx="34" cy="39" r="2.3" />
    </g>
    <path class="stem" d="M24 10c0-3 1-5 3-7" />
    <path class="leaf" d="M27 5c5-4 11-3 14 1-5 3-10 3-14-1z" />
  {:else if fruit === "mangosteen"}
    <!-- Round and dark, under a cap of four thick leaves. -->
    <circle class="body" cx="24" cy="28" r="18.5" />
    <path class="stem thick" d="M24 11V3.5" />
    <g class="leaf">
      <path d="M24 13C17 8 9 10 6 16c6 5 14 4 18-3z" />
      <path d="M24 13c7-5 15-3 18 3-6 5-14 4-18-3z" />
      <path d="M24 12c-6 3-7 9-4 13 6 0 9-6 4-13z" />
    </g>
    <ellipse class="shine" cx="13" cy="28" rx="2.6" ry="5" transform="rotate(12 13 28)" />
  {:else if fruit === "mango"}
    <!-- A leaning kidney shape with one long leaf. -->
    <path class="body" d="M7 33C1 20 12 6 27 6c13 0 20 9 18 19-3 15-17 23-28 21-5-1-8-7-10-13z" />
    <path class="leaf" d="M27 8c2-6 10-9 17-5-2 7-10 9-17 5z" />
    <ellipse class="shine" cx="16" cy="20" rx="5.5" ry="3.2" transform="rotate(-42 16 20)" />
  {:else}
    <!-- Durian: an oval of spikes, on a thick stem. -->
    <path class="stem thick" d="M24 9V2.5" />
    <polygon class="body" points={spiky} />
    <g class="thorns">
      <path d="M12 23l3-5 3 5M21 18l3-5 3 5M30 23l3-5 3 5M20.5 28l3.5-6 3.5 6" />
      <path d="M11 33l3-5 3 5M31 33l3-5 3 5M20.5 38l3.5-6 3.5 6" />
    </g>
  {/if}
</svg>

<style>
  .fruit {
    display: block;
    overflow: visible;
  }
  .body {
    fill: var(--fruit);
    stroke: color-mix(in oklab, var(--fruit) 55%, black);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .leaf {
    fill: var(--th-leaf);
    stroke: color-mix(in oklab, var(--th-leaf) 60%, black);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }
  .stem,
  .crease,
  .stripes,
  .thorns {
    fill: none;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .stem {
    stroke: color-mix(in oklab, var(--th-leaf) 50%, black);
  }
  .stem.thick {
    stroke-width: 5;
  }
  .crease {
    stroke: color-mix(in oklab, var(--fruit) 70%, black);
    stroke-width: 1.8;
    opacity: 0.6;
  }
  .stripes {
    stroke: color-mix(in oklab, var(--fruit) 52%, black);
    stroke-width: 4;
  }
  .thorns {
    stroke: color-mix(in oklab, var(--fruit) 55%, black);
    stroke-width: 1.8;
  }
  .bumps {
    fill: color-mix(in oklab, var(--fruit) 72%, black);
    opacity: 0.55;
  }
  .shine {
    fill: white;
    opacity: 0.45;
  }
</style>
