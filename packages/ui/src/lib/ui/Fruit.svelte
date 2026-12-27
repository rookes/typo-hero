<!--
  The fruit for a level, Mango (1) to Plum (5), drawn in the theme's colors for that level.
  Decorative: the fruit's name is always written beside it.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";

  let { level, size = 48 }: { level: Level; size?: number } = $props();
</script>

<svg
  class="fruit"
  viewBox="0 0 48 48"
  width={size}
  height={size}
  aria-hidden="true"
  style:--fruit="var(--th-level-{level})"
>
  {#if level === 1}
    <!-- Mango: a leaning kidney shape with one long leaf. -->
    <path class="body" d="M11 31c-4-10 4-21 15-22 10-1 15 7 13 15-2 11-12 18-20 17-4-1-7-5-8-10z" />
    <path class="leaf" d="M25 10c3-6 9-8 15-6-2 6-8 8-15 6z" />
    <ellipse class="shine" cx="19" cy="20" rx="4" ry="2.6" transform="rotate(-35 19 20)" />
  {:else if level === 2}
    <!-- Persimmon: round and a little flat, with a four-leaf cap. -->
    <ellipse class="body" cx="24" cy="28" rx="18" ry="15" />
    <path
      class="leaf"
      d="M24 15c-3-4-9-4-12-2 3 3 8 4 12 2zm0 0c3-4 9-4 12-2-3 3-8 4-12 2zm0 0c-2 2-3 6-1 8 2-2 2-6 1-8z"
    />
    <path class="stem" d="M24 15v-5" />
    <ellipse class="shine" cx="15" cy="24" rx="4" ry="2.6" transform="rotate(-30 15 24)" />
  {:else if level === 3}
    <!-- Lychee: round, with a bumpy skin and a short stem. -->
    <circle class="body" cx="24" cy="27" r="16" />
    <g class="bumps">
      <circle cx="17" cy="22" r="2" /><circle cx="25" cy="19" r="2" /><circle
        cx="32"
        cy="24"
        r="2"
      />
      <circle cx="20" cy="30" r="2" /><circle cx="28" cy="29" r="2" /><circle
        cx="34"
        cy="32"
        r="2"
      />
      <circle cx="16" cy="36" r="2" /><circle cx="24" cy="37" r="2" /><circle
        cx="31"
        cy="38"
        r="2"
      />
    </g>
    <path class="stem" d="M24 11c0-3 1-5 3-7" />
    <path class="leaf" d="M27 6c4-3 9-2 11 1-4 2-8 2-11-1z" />
  {:else if level === 4}
    <!-- Cherry: a pair on joined stems, with a leaf. -->
    <path class="stem" d="M15 30C17 20 22 11 29 6M33 28C32 19 31 11 29 6" />
    <path class="leaf" d="M29 6c4-4 11-3 13 1-5 3-10 3-13-1z" />
    <circle class="body" cx="14" cy="34" r="9" />
    <circle class="body" cx="33" cy="32" r="9" />
    <ellipse class="shine" cx="10.5" cy="31" rx="2.6" ry="1.8" transform="rotate(-35 10.5 31)" />
    <ellipse class="shine" cx="29.5" cy="29" rx="2.6" ry="1.8" transform="rotate(-35 29.5 29)" />
  {:else}
    <!-- Plum: a tall oval with a crease down one side. -->
    <ellipse class="body" cx="24" cy="27" rx="15" ry="17" />
    <path class="crease" d="M27 11c-5 8-6 20-1 32" />
    <path class="stem" d="M26 11c0-3 1-5 2-7" />
    <path class="leaf" d="M27 8c-4-4-10-3-12 0 4 3 9 3 12 0z" />
    <ellipse class="shine" cx="16" cy="21" rx="3" ry="4.5" transform="rotate(20 16 21)" />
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
  }
  .leaf {
    fill: var(--th-leaf);
    stroke: color-mix(in oklab, var(--th-leaf) 60%, black);
    stroke-width: 1.5;
    stroke-linejoin: round;
  }
  .stem,
  .crease {
    fill: none;
    stroke-width: 2.4;
    stroke-linecap: round;
  }
  .stem {
    stroke: color-mix(in oklab, var(--th-leaf) 50%, black);
  }
  .crease {
    stroke: color-mix(in oklab, var(--fruit) 70%, black);
    stroke-width: 1.8;
    opacity: 0.6;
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
