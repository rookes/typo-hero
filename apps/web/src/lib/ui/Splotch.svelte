<!--
  One typo's juice splotch, in its fruit's color: full when caught, half full when found but
  not fixed, and a dry outline when missed. The same shape is drawn in the share image.
  Decorative: whatever holds it says what it means.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";
  import type { Mark } from "../cards";
  import { splotch } from "../splotch";

  let { seed, level, mark }: { seed: number; level: Level | null; mark: Mark } = $props();
  const id = $props.id();
  const shape = $derived(splotch(seed));
</script>

<svg
  class={["splotch", mark]}
  viewBox="0 0 32 32"
  aria-hidden="true"
  style:--juice={level ? `var(--th-level-${level})` : "var(--th-accent)"}
>
  {#if mark === "found"}
    <clipPath id="half-{id}"><rect width="16" height="32" /></clipPath>
    <path class="pale" d={shape.path} />
    <path class="fill" d={shape.path} clip-path="url(#half-{id})" />
    <path class="edge" d={shape.body} />
  {:else if mark === "caught"}
    <path class="fill" d={shape.path} />
    <path class="edge" d={shape.body} />
    <ellipse
      class="shine"
      cx={shape.shine.x}
      cy={shape.shine.y}
      rx={shape.shine.r * 1.3}
      ry={shape.shine.r * 0.8}
      transform="rotate(-34 {shape.shine.x} {shape.shine.y})"
    />
  {:else}
    <!-- A dry splotch has no drops. -->
    <path class="dry" d={shape.body} />
  {/if}
</svg>

<style>
  .splotch {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .fill {
    fill: var(--juice);
  }
  .edge {
    fill: none;
    stroke: color-mix(in oklab, var(--juice) 55%, black);
    stroke-width: 1.5;
  }
  .pale {
    fill: color-mix(in oklab, var(--juice) 28%, var(--th-surface));
  }
  .dry {
    fill: var(--th-surface);
    stroke: var(--th-line);
    stroke-width: 1.5;
    stroke-dasharray: 3 2.4;
  }
  .shine {
    fill: rgb(255 255 255 / 0.55);
  }
</style>
