<!--
  The lives left, as a row of fruit on a plate of their own. When one is lost the fruit
  shakes loose and falls away, a "−1" floats up and the plate shakes; when one comes back it
  pops in with a glow and a "+1". The count is also announced to screen readers.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { m } from "../../paraglide/messages.js";
  import Fruit from "./Fruit.svelte";

  interface Props {
    /** Lives left, and the most there can be. */
    count: number;
    total: number;
  }
  let { count, total }: Props = $props();

  /** The lives that just changed, from the first to the one before `to`. Cleared once shown. */
  let change = $state<{ lost: boolean; from: number; to: number; key: number } | null>(null);
  let said = $state("");
  let before = untrack(() => count);
  let key = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const now = count;
    if (now === before) return;
    change = {
      lost: now < before,
      from: Math.min(now, before),
      to: Math.max(now, before),
      key: ++key,
    };
    said = m.rush_lives({ count: now, total });
    before = now;
    clearTimeout(timer);
    timer = setTimeout(() => (change = null), 1100);
  });
  onDestroy(() => clearTimeout(timer));

  const moving = (i: number) => (change && i >= change.from && i < change.to ? change : null);
</script>

<span
  class="lives"
  class:lost={change?.lost}
  class:gained={change && !change.lost}
  class:last={count === 1}
  data-part="lives"
  role="img"
  aria-label={m.rush_lives({ count, total })}
>
  {#each { length: total } as _, i (i)}
    {@const now = moving(i)}
    <span class="life" class:gone={i >= count} class:out={now?.lost} class:in={now && !now.lost}>
      <Fruit level={1} size={36} />
    </span>
  {/each}
  {#if change}
    {#key change.key}
      <b class="delta" class:lost={change.lost} aria-hidden="true">
        {change.lost ? "−" : "+"}{change.to - change.from}
      </b>
    {/key}
  {/if}
</span>
<span class="sr-only" aria-live="polite">{said}</span>

<style>
  .lives {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.3rem 0.7rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: 999px;
    background: var(--th-raised);
    box-shadow: 0 var(--th-depth) 0 var(--th-line);
  }
  /* Down to the last life: the plate says so before it is too late. */
  .lives.last {
    border-color: var(--th-bad);
    box-shadow: 0 var(--th-depth) 0 var(--th-bad);
  }
  .lives.last .life:not(.gone) {
    animation: worry 1.4s ease-in-out infinite;
  }
  .lives.lost {
    animation: knock 420ms var(--th-ease);
  }
  .lives.gained {
    animation: glow 900ms ease-out;
  }

  .life {
    display: inline-flex;
    transition:
      transform 300ms var(--th-ease),
      filter 300ms,
      opacity 300ms;
  }
  .life.gone {
    opacity: 0.3;
    filter: grayscale(1);
    transform: scale(0.7);
  }
  /* A lost life jolts, then drops to its empty place. */
  .life.out {
    animation: drop 700ms ease-in;
  }
  /* A life coming back pops in over its empty place. */
  .life.in {
    animation: pop-in 700ms var(--th-ease);
  }

  .delta {
    position: absolute;
    inset: -0.2rem 0 auto auto;
    color: var(--level);
    font: 800 1.5rem / 1 var(--th-font-heading);
    text-shadow: 0 2px 0 rgb(0 0 0 / 0.35);
    pointer-events: none;
    animation: float 1000ms ease-out forwards;
  }
  .delta.lost {
    color: var(--th-bad);
  }

  @keyframes knock {
    0%,
    100% {
      transform: translateX(0);
    }
    20% {
      transform: translateX(-6px) rotate(-2deg);
    }
    45% {
      transform: translateX(5px) rotate(2deg);
    }
    70% {
      transform: translateX(-3px);
    }
  }
  @keyframes drop {
    0% {
      opacity: 1;
      filter: none;
      transform: scale(1.5) rotate(0);
    }
    30% {
      opacity: 1;
      filter: grayscale(0.6);
      transform: scale(1.3) rotate(-18deg);
    }
    100% {
      opacity: 0.3;
      filter: grayscale(1);
      transform: translateY(14px) scale(0.7) rotate(-40deg);
    }
  }
  @keyframes pop-in {
    0% {
      opacity: 0;
      transform: scale(0.2) rotate(40deg);
    }
    55% {
      opacity: 1;
      transform: scale(1.5) rotate(-10deg);
    }
    100% {
      transform: scale(1) rotate(0);
    }
  }
  @keyframes glow {
    0% {
      box-shadow:
        0 var(--th-depth) 0 var(--th-line),
        0 0 0 0 color-mix(in oklab, var(--level) 70%, transparent);
    }
    40% {
      box-shadow:
        0 var(--th-depth) 0 var(--th-line),
        0 0 0 10px color-mix(in oklab, var(--level) 45%, transparent);
    }
    100% {
      box-shadow:
        0 var(--th-depth) 0 var(--th-line),
        0 0 0 22px transparent;
    }
  }
  @keyframes float {
    0% {
      opacity: 0;
      transform: translateY(0) scale(0.6);
    }
    20% {
      opacity: 1;
      transform: translateY(-0.4rem) scale(1.2);
    }
    100% {
      opacity: 0;
      transform: translateY(-2rem) scale(1);
    }
  }
  @keyframes worry {
    50% {
      transform: scale(1.12);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lives.lost,
    .lives.gained,
    .lives.last .life:not(.gone),
    .life.out,
    .life.in {
      animation: none;
    }
    .delta {
      animation-duration: 1ms;
      animation-delay: 900ms;
    }
  }
</style>
