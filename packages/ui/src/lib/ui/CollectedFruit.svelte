<!--
  A fruit the player has collected: it sways, on a glowing disc of its own color. It fills the width
  it is given. Decorative: whatever holds it says what it means.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";
  import Fruit from "./Fruit.svelte";

  /** `i` is its place among others, so they do not all sway together. */
  let { level, i = 0 }: { level: Level; i?: number } = $props();
</script>

<span class="collected" data-level={level} style:--i={i}>
  <span class="sway"><Fruit {level} size="fill" /></span>
</span>

<style>
  .collected {
    position: relative;
    display: grid;
    width: 100%;
    aspect-ratio: 1;
  }
  .collected::before {
    content: "";
    position: absolute;
    inset: -8%;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      color-mix(in oklab, var(--level) 62%, transparent) 30%,
      color-mix(in oklab, var(--level) 34%, transparent) 62%,
      transparent 71%
    );
    animation: glow 1900ms calc(var(--i) * -430ms) ease-in-out infinite alternate;
  }
  .sway {
    position: relative;
    display: grid;
    place-items: center;
    animation: sway 2600ms calc(var(--i) * -610ms) ease-in-out infinite alternate;
  }
  @keyframes glow {
    from {
      opacity: 0.65;
      transform: scale(0.94);
    }
    to {
      transform: scale(1.14);
    }
  }
  @keyframes sway {
    from {
      transform: rotate(-9deg);
    }
    50% {
      transform: translateY(-6%) scale(1.05);
    }
    to {
      transform: rotate(9deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .collected::before,
    .sway {
      animation: none;
    }
  }
</style>
