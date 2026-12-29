<!--
  The five fruits on the title screen. Pointing at one, or tapping it, shows how many the player has
  collected. The theme makes them hop and color the page (`title-fruit`).
-->
<script lang="ts">
  import type { FruitCounts, Level } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { LEVELS, levelName } from "../levels";
  import Fruit from "./Fruit.svelte";

  /** `size` is the room the largest fruit takes, in pixels. */
  let { counts, size = 50 }: { counts: FruitCounts; size?: number } = $props();

  /** How long a tapped fruit's number stays, in milliseconds. */
  const STAY = 2600;
  let tapped = $state<Level | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  function tap(level: Level) {
    clearTimeout(timer);
    tapped = level;
    timer = setTimeout(() => (tapped = null), STAY);
  }
  $effect(() => () => clearTimeout(timer));
</script>

<div class="basket" role="group" aria-label={m.fruit_heading()}>
  {#each LEVELS as level, i (level)}
    {@const count = counts[level - 1]!}
    <button
      type="button"
      class:tapped={tapped === level}
      data-level={level}
      data-press="none"
      style:--i={i}
      aria-label={m.fruit_count({ name: levelName(level), count })}
      onclick={() => tap(level)}
    >
      <!-- This moves, and the button stays under the finger. -->
      <span class="fruit" data-part="title-fruit" data-level={level}>
        <Fruit {level} {size} />
        <b aria-hidden="true">{count.toLocaleString()}</b>
      </span>
    </button>
  {/each}
</div>

<style>
  .basket {
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }
  /* They arrive one after another, then hop when the pointer finds them. */
  button {
    display: grid;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .fruit {
    position: relative;
    display: grid;
    place-items: end center;
    min-width: 44px;
    min-height: 44px;
    padding: 0 0.3rem;
    animation: drop 520ms var(--th-ease) backwards;
    animation-delay: calc(var(--basket-wait, 0s) + var(--i) * 90ms);
    transition: transform var(--th-motion) var(--th-ease);
  }
  b {
    position: absolute;
    top: calc(100% + 0.1rem);
    left: 50%;
    z-index: 2;
    min-width: 1.7em;
    padding: 0.1em 0.45em;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1rem / 1.4 var(--th-font-heading);
    font-variant-numeric: tabular-nums;
    opacity: 0;
    pointer-events: none;
    transform: translate(-50%, -0.5rem) scale(0.6);
    transition:
      opacity 140ms,
      transform var(--th-motion) var(--th-ease);
  }
  .tapped b,
  button:focus-visible b {
    opacity: 1;
    transform: translate(-50%, 0);
  }
  @media (hover: hover) {
    button:hover .fruit {
      transform: translateY(-6px) rotate(-6deg) scale(1.1);
    }
    button:hover b {
      opacity: 1;
      transform: translate(-50%, 0) rotate(6deg);
    }
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-24px) scale(0.6);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .fruit {
      animation: none;
    }
    button:hover .fruit,
    button:hover b {
      transform: none;
    }
    b,
    .tapped b,
    button:focus-visible b,
    button:hover b {
      transform: translate(-50%, 0);
      transition: none;
    }
  }
</style>
