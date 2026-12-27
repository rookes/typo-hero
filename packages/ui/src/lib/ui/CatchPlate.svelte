<!--
  The score during a run: typos caught, on a splotch in the color of the last one, which
  jumps at every catch, and the streak beside it once there is one. It only ever grows, so
  there is nothing to lose; a mistake just ends the streak.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import Splotch from "./Splotch.svelte";

  interface Props {
    caught: number;
    streak: number;
    /** The fruit of the last catch. */
    level: Level | null;
  }
  let { caught, streak, level }: Props = $props();

  /** A streak is worth showing from this many. */
  const SHOWN_FROM = 3;
</script>

<div
  class="plate"
  role="img"
  aria-label={streak >= SHOWN_FROM
    ? `${m.rush_caught({ count: caught })}, ${m.rush_streak({ count: streak })}`
    : m.rush_caught({ count: caught })}
  style:--ink={level ? `var(--th-on-level-${level})` : "var(--th-on-accent)"}
>
  {#key caught}
    <span class={["badge", caught > 0 && "jump"]}>
      <Splotch seed={caught} {level} mark={caught ? "caught" : "missed"} />
      <b class:none={!caught}>{caught}</b>
    </span>
  {/key}
  {#if streak >= SHOWN_FROM}
    {#key streak}<span class="streak">{m.rush_streak({ count: streak })}</span>{/key}
  {/if}
</div>

<style>
  .plate {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 3.75rem;
  }
  .badge {
    position: relative;
    display: grid;
    place-items: center;
    width: 3.75rem;
    height: 3.75rem;
  }
  .badge :global(svg) {
    position: absolute;
    inset: 0;
  }
  b {
    position: relative;
    color: var(--ink);
    font: 800 1.5rem / 1 var(--th-font-heading);
    font-variant-numeric: tabular-nums;
  }
  b.none {
    color: var(--th-muted);
  }
  .streak {
    padding: 0.4rem 0.8rem;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1rem / 1 var(--th-font-heading);
    white-space: nowrap;
  }
  /* A phone's bar has room for little else. */
  @media (max-width: 35rem) {
    .plate {
      gap: 0.3rem;
    }
    .badge {
      width: 3.25rem;
      height: 3.25rem;
    }
    .streak {
      padding: 0.35rem 0.6rem;
      font-size: 0.875rem;
    }
  }
  .jump {
    animation: jump 320ms var(--th-ease);
  }
  .streak {
    animation: jump 260ms var(--th-ease);
  }
  @keyframes jump {
    0% {
      transform: scale(0.8);
    }
    45% {
      transform: scale(1.22) rotate(-7deg);
    }
    100% {
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .jump,
    .streak {
      animation: none;
    }
  }
</style>
