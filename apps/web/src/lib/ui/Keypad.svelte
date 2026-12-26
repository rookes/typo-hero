<!--
  Last Word's own keyboard, for touch screens, so the device's never covers the line. It has
  only the chart's tones, in their colors, and its letters. Keys that lead nowhere are off.
-->
<script lang="ts">
  import Delete from "@lucide/svelte/icons/delete";
  import Grid from "@lucide/svelte/icons/grid-3x3";
  import type { ParticleChart } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { keypadOf, liveKeys } from "../keypad";
  import { CONTOUR, contourPath, toneNumber } from "../tones";

  interface Props {
    chart: ParticleChart;
    typed: string;
    /** There is something to erase. */
    erasable: boolean;
    onkey: (key: string) => void;
    onerase: () => void;
    onchart: () => void;
  }
  let { chart, typed, erasable, onkey, onerase, onchart }: Props = $props();

  const pad = $derived(keypadOf(chart));
  const live = $derived(liveKeys(pad, typed, chart));
</script>

<div class="pad" role="group" aria-label={m.last_word_pad()}>
  <div class="row">
    {#each pad.tones as tone (tone)}
      {@const pitch = chart.contours?.[tone]}
      <button
        type="button"
        class="key tone"
        data-press="key"
        data-tone={toneNumber(chart, tone)}
        aria-label={m.last_word_tone({ tone })}
        disabled={!live.has(tone)}
        onclick={() => onkey(tone)}
      >
        {tone}
        {#if pitch}
          <svg viewBox="0 0 {CONTOUR.width} {CONTOUR.height}" aria-hidden="true">
            <path d={contourPath(pitch)} />
          </svg>
        {/if}
      </button>
    {/each}
    <button
      type="button"
      class="key plain"
      aria-label={m.last_word_pad_erase()}
      data-press="erase"
      disabled={!erasable}
      onclick={onerase}
    >
      <Delete size={22} aria-hidden="true" />
    </button>
  </div>
  {#each pad.letters as row, i (i)}
    <div class="row">
      {#each row as letter (letter)}
        <button
          type="button"
          class="key"
          data-press="key"
          disabled={!live.has(letter)}
          onclick={() => onkey(letter)}
        >
          {letter}
        </button>
      {/each}
      {#if i === 0}
        <button
          type="button"
          class="key plain"
          aria-label={m.last_word_chart_show()}
          onclick={onchart}
        >
          <Grid size={20} aria-hidden="true" />
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .pad {
    display: grid;
    gap: 0.4rem;
    touch-action: manipulation;
    user-select: none;
  }
  .row {
    display: flex;
    gap: 0.35rem;
  }
  .key {
    display: grid;
    flex: 1 1 0;
    place-content: center;
    justify-items: center;
    min-width: 0;
    height: 2.625rem;
    padding: 0;
    border: 0;
    border-radius: 0.6rem;
    background: var(--th-raised);
    color: var(--th-text);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--th-line) 55%, transparent);
    font: 600 1.375rem/1 var(--th-font);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform 90ms ease-out,
      background-color 160ms ease-out,
      opacity 160ms ease-out;
  }
  .tone {
    color: var(--level);
    font: 700 1.0625rem/1 var(--th-font-heading);
  }
  .plain {
    background: none;
  }
  svg:not(:global(.lucide)) {
    width: 1.3rem;
    height: 0.6rem;
    margin-top: 0.2rem;
  }
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
  }
  .key:active:not(:disabled) {
    transform: scale(0.94);
    background: color-mix(in oklab, var(--level) 32%, var(--th-raised));
    transition-duration: 0ms;
  }
  .key:disabled {
    opacity: 0.32;
    cursor: default;
  }
</style>
