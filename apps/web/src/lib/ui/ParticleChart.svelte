<!--
  The chart of particles: a row for each syllable, a column for each tone. In play its cells
  are keys that pick a particle (`onpick`). On the results it is the player's collection: the
  particles they have named are filled in, and those new this round are marked.
-->
<script lang="ts">
  import type { ParticleChart, ParticleHistory } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { isNamed } from "../particles";

  interface Props {
    chart: ParticleChart;
    /** The subtitles' language. */
    lang: string;
    onpick?: (particle: string) => void;
    history?: ParticleHistory;
    fresh?: readonly string[];
  }
  let { chart, lang, onpick, history, fresh = [] }: Props = $props();

  const tones = $derived([...new Set(chart.particles.map((p) => p.tone))].sort());
  const rows = $derived(
    [...new Set(chart.particles.map((p) => p.syllable))].map((syllable) => ({
      syllable,
      cells: tones.map((tone) =>
        chart.particles.find((p) => p.syllable === syllable && p.tone === tone),
      ),
    })),
  );
</script>

<!-- The box scrolls, so it takes the focus for the arrow keys. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="box" role="region" aria-label={m.last_word_chart()} tabindex="0">
  <table>
    <thead>
      <tr>
        <th scope="col"><span class="sr-only">{m.last_word_syllable()}</span></th>
        {#each tones as tone (tone)}
          <th scope="col">
            <span aria-hidden="true">{tone}</span><span class="sr-only">
              {m.last_word_tone({ tone })}
            </span>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as { syllable, cells } (syllable)}
        <tr>
          <th scope="row">{syllable}</th>
          {#each cells as p, i (i)}
            <td>
              {#if p && onpick}
                <button
                  type="button"
                  aria-label={`${p.text} ${p.syllable}${p.tone}`}
                  onclick={() => onpick(p.text)}
                >
                  <span {lang}>{p.text}</span>
                </button>
              {:else if p}
                {@const named = !!history && isNamed(history, p.text)}
                <span
                  class="cell"
                  class:named
                  class:fresh={fresh.includes(p.text)}
                  title={`${p.syllable}${p.tone}`}
                >
                  <span {lang}>{p.text}</span>
                  {#if named}
                    <span class="sr-only">
                      {fresh.includes(p.text) ? m.last_word_fresh() : m.last_word_named()}
                    </span>
                  {/if}
                </span>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .box {
    max-height: min(24rem, 46dvh);
    overflow-y: auto;
    overscroll-behavior: contain;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-surface);
  }
  table {
    width: 100%;
    border-spacing: 3px;
    table-layout: fixed;
  }
  thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--th-surface);
  }
  th {
    padding: 0.3rem 0.2rem;
    color: var(--th-muted);
    font: 700 0.9375rem var(--th-font-heading);
    text-align: center;
  }
  td {
    padding: 0;
    text-align: center;
  }
  button,
  .cell {
    display: grid;
    place-content: center;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 2px solid transparent;
    border-radius: calc(var(--th-radius) * 0.5);
    font: 700 1.375rem/1 var(--th-font-subtitle);
  }
  button {
    border-color: var(--th-line);
    background: var(--th-raised);
    color: var(--th-text);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--th-motion) var(--th-ease),
      background-color var(--th-motion) ease-out;
  }
  @media (hover: hover) {
    button:hover {
      background: color-mix(in oklab, var(--level) 22%, var(--th-raised));
      transform: translateY(calc(-1 * var(--th-lift) / 2));
    }
  }
  button:active {
    transform: scale(0.92);
  }
  /* Not named yet: an empty place in the collection. */
  .cell {
    min-height: 40px;
    border: 2px dashed var(--th-line);
    color: var(--th-muted);
  }
  .cell.named {
    border: 2px solid color-mix(in oklab, var(--th-accent) 58%, black);
    background: var(--th-accent);
    color: var(--th-on-accent);
  }
  .cell.fresh {
    animation: pop 480ms 300ms var(--th-ease) backwards;
    box-shadow:
      0 0 0 2px var(--th-surface),
      0 0 0 5px var(--th-focus);
  }
  @keyframes pop {
    from {
      transform: scale(0.3);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .cell.fresh {
      animation: none;
    }
  }
</style>
