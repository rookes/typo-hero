<!--
  The part of the results worth telling a friend: the moments that stood out, each on a card
  of its own, and how each kind of typo went, as bars. A moment's card opens its typo below.
-->
<script lang="ts">
  import { m } from "../../paraglide/messages.js";
  import { levelName } from "../levels";
  import type { Highlight, KindScore } from "../highlights";
  import Fruit from "./Fruit.svelte";
  import Sentence from "./Sentence.svelte";

  interface Props {
    highlights: Highlight[];
    kinds: KindScore[];
    /** The subtitles' language. */
    lang: string;
    /** Show a highlight's typo in the list. */
    onchoose: (highlight: Highlight) => void;
  }
  let { highlights, kinds, lang, onchoose }: Props = $props();

  const NOTES = { sharpest: m.kind_sharpest, "blind-spot": m.kind_blind_spot };
</script>

{#if highlights.length}
  <section>
    <h2>{m.results_highlights()}</h2>
    <div class="moments">
      {#each highlights as moment, i (moment.id)}
        <button
          type="button"
          class={["moment", moment.id]}
          style:--juice={`var(--th-level-${moment.card.level})`}
          style:--sq={`var(--th-level-${moment.card.level})`}
          style:--i={i}
          onclick={() => onchoose(moment)}
        >
          <span class="label">{moment.label}</span>
          <span class="big">
            {#if moment.value}
              {moment.value}
            {:else}
              <Fruit level={moment.card.level} size={42} />
              {levelName(moment.card.level)}
            {/if}
          </span>
          <Sentence pieces={moment.card.pieces} {lang} />
        </button>
      {/each}
    </div>
  </section>
{/if}

{#if kinds.length > 1}
  <section>
    <h2>{m.results_kinds()}</h2>
    <dl class="kinds">
      {#each kinds as kind, i (kind.kind)}
        <div style:--i={i}>
          <dt>
            {kind.kind}
            {#if kind.note}<em class={kind.note}>{NOTES[kind.note]()}</em>{/if}
          </dt>
          <dd>
            <span class="bar" aria-hidden="true">
              <i style:width={`${(kind.caught / kind.total) * 100}%`}></i>
            </span>
            <span class="count">
              {m.results_kind_score({ caught: kind.caught, total: kind.total })}
            </span>
          </dd>
        </div>
      {/each}
    </dl>
  </section>
{/if}

<style>
  h2 {
    margin: 2.5rem 0 0.75rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }
  .moments {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.75rem;
  }
  .moment {
    display: grid;
    align-content: start;
    gap: 0.3rem;
    padding: 0.9rem 1rem;
    border: var(--th-border) solid color-mix(in oklab, var(--juice) 58%, black);
    border-radius: var(--th-radius);
    background: color-mix(in oklab, var(--juice) 30%, var(--th-raised));
    color: var(--th-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    animation: land 420ms var(--th-ease) backwards;
    animation-delay: calc(260ms + var(--i) * 110ms);
    transition: transform var(--th-motion) var(--th-ease);
  }
  .moment.away {
    border-style: dashed;
    border-color: var(--th-line);
    background: var(--th-surface);
  }
  @media (hover: hover) {
    .moment:hover {
      transform: translateY(calc(-1 * var(--th-lift))) rotate(-1deg);
    }
  }
  .moment:active {
    transform: scale(0.98);
  }
  .label {
    font-size: 0.9375rem;
  }
  .big {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.25rem;
    font: 800 1.625rem/1.1 var(--th-font-heading);
  }

  .kinds {
    display: grid;
    gap: 0.7rem;
    margin: 0;
  }
  .kinds div {
    display: grid;
    gap: 0.25rem;
  }
  dt {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font: 700 1rem var(--th-font-heading);
  }
  em {
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    font-size: 0.8125rem;
    font-style: normal;
    line-height: 1;
  }
  em.sharpest {
    background: var(--level);
    color: var(--on-level);
  }
  em.blind-spot {
    border: 2px dashed var(--th-line);
  }
  dd {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin: 0;
  }
  .bar {
    flex: 1;
    height: 0.75rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--th-line) 22%, transparent);
    overflow: hidden;
  }
  .bar i {
    display: block;
    height: 100%;
    border-radius: 999px;
    background: var(--level);
    animation: grow 600ms ease-out backwards;
    animation-delay: calc(300ms + var(--i) * 70ms);
  }
  .count {
    min-width: 4rem;
    color: var(--th-muted);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
  @keyframes land {
    from {
      opacity: 0;
      transform: translateY(14px) scale(0.94);
    }
  }
  @keyframes grow {
    from {
      width: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .moment,
    .bar i {
      animation: none;
    }
  }
</style>
