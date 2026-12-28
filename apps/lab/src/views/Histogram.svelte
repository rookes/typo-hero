<!--
  How ratings spread from 1 to 5. Each column is a button, as tall as the chart, that chooses the
  ratings behind it. The pack's own spread is a dashed line when settings have changed.
-->
<script lang="ts">
  import { levelOf } from "@typo-hero/core";
  import { Fruit, LEVELS, levelName } from "@typo-hero/ui";
  import { percent } from "../lib/numbers";
  import type { Bar } from "../lib/pool";
  import Wide from "./Wide.svelte";

  let {
    bars,
    own,
    show,
    chosen = $bindable(),
  }: {
    bars: Bar[];
    /** The pack's own, or null while nothing has changed. */
    own: Bar[] | null;
    show: "chance" | "possible";
    /** The bar chosen, by number. */
    chosen: number | null;
  } = $props();

  const most = $derived(Math.max(1e-9, ...[...bars, ...(own ?? [])].map((bar) => bar[show])));
  const height = (bar: Bar) => `${(bar[show] / most) * 100}%`;
  const text = (bar: Bar) =>
    show === "chance" ? percent(bar.chance) : bar.possible.toLocaleString("en");
  const range = ({ from, to }: Bar) =>
    from === to ? from.toFixed(1) : `${from.toFixed(1)} to ${to.toFixed(1)}`;
  const about = (bar: Bar, i: number) =>
    `Rated ${range(bar)}: ${percent(bar.chance)} of typos planted, ${bar.possible.toLocaleString("en")} possible` +
    (own ? `. The pack's own: ${percent(own[i]!.chance)}, ${own[i]!.possible} possible` : "");
  /** The tallest bar carries its number, which gives the chart its scale. */
  const tallest = $derived(bars.findIndex((bar) => bar[show] === most));
</script>

{#if own}
  <p class="row small key">
    <span><i class="now"></i> Your settings</span>
    <span><i class="was"></i> The pack's own</span>
  </p>
{/if}
<Wide label="Spread of ratings">
  <div class="chart">
    <div class="bars">
      {#each bars as bar, i (bar.from)}
        <button
          class:first={i > 0 && levelOf(bar.from) !== levelOf(bars[i - 1]!.from)}
          aria-pressed={chosen === i}
          aria-label={about(bar, i)}
          title={about(bar, i)}
          onclick={() => (chosen = chosen === i ? null : i)}
        >
          <span class="bar" style:height={height(bar)}>
            {#if i === tallest}<span class="most small">{text(bar)}</span>{/if}
          </span>
          {#if own}<span class="own" style:height={height(own[i]!)}></span>{/if}
        </button>
      {/each}
    </div>
    <div class="levels small" aria-hidden="true">
      {#each LEVELS as level (level)}
        <span
          style:grid-column="span {bars.filter((bar) => levelOf(bar.from) === level).length}"
          title={levelName(level)}
        >
          <Fruit {level} size={20} />
          <span>{level}</span>
        </span>
      {/each}
    </div>
  </div>
</Wide>

<style>
  .chart {
    min-width: 34rem;
    padding-top: 1.5rem;
  }
  .bars,
  .levels {
    display: grid;
    grid-template-columns: repeat(21, minmax(0, 1fr));
  }
  .bars {
    height: 13rem;
    border-bottom: 1px solid var(--th-line);
  }
  button {
    position: relative;
    display: block;
    height: 100%;
    padding: 0;
    border: 0;
    border-left: 1px solid transparent;
    background: none;
    cursor: pointer;
  }
  .first {
    border-left-color: color-mix(in oklab, var(--th-line) 35%, transparent);
  }
  .bar,
  .own {
    position: absolute;
    bottom: 0;
    left: 2px;
    right: 2px;
  }
  .bar {
    border-radius: 4px 4px 0 0;
    background: var(--th-accent);
  }
  .own {
    border: 2px dashed var(--th-text);
    border-width: 2px 0 0;
  }
  button[aria-pressed="true"] {
    background: color-mix(in oklab, var(--th-text) 14%, transparent);
  }
  @media (hover: hover) {
    button:hover {
      background: color-mix(in oklab, var(--th-text) 8%, transparent);
    }
  }
  .most {
    position: absolute;
    bottom: 100%;
    left: 50%;
    translate: -50% 0;
    color: var(--th-text);
    font-family: var(--th-font-body);
    white-space: nowrap;
  }
  .levels {
    padding-top: 0.35rem;
  }
  .levels > span {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.3em;
  }
  .key {
    gap: 0.25rem 1rem;
  }
  .key i {
    display: inline-block;
    width: 1.1rem;
    margin-right: 0.35rem;
    vertical-align: middle;
  }
  .now {
    height: 0.7rem;
    border-radius: 3px;
    background: var(--th-accent);
  }
  .was {
    border-top: 2px dashed var(--th-text);
  }
</style>
