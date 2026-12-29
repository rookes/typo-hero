<!--
  How likely each kind is at each level, and how many typos there are. Levels are columns, and
  every bar is one color: some fruit colors are too close to tell apart as fills.
-->
<script lang="ts" module>
  import type { Level } from "@typo-hero/core";

  /** A cell of the table that was chosen; no kind means every kind. */
  export interface Only {
    kind: string;
    level: Level;
  }
</script>

<script lang="ts">
  import { Fruit, LEVELS, levelName } from "@typo-hero/ui";
  import { percent } from "../lib/numbers";
  import type { Statistics, Tally } from "../lib/statistics";

  let { statistics, only = $bindable() }: { statistics: Statistics; only: Only | null } = $props();

  const id = $props.id();
  const most = $derived(
    Math.max(0.01, ...statistics.kinds.flatMap((k) => k.levels.map((cell) => cell.chance))),
  );
</script>

{#snippet tallyRow(tally: Tally)}
  <tr>
    <th scope="row">
      {tally.label}
      {#if tally.id}<div><code class="muted">{tally.id}</code></div>{/if}
    </th>
    {#each LEVELS as level (level)}
      {@const { possible, chance } = tally.levels[level - 1]!}
      <td class="cell">
        {#if possible}
          <button
            class="pick"
            aria-pressed={only?.kind === tally.id && only.level === level}
            title="{tally.label}, {levelName(level)}: {possible} possible, {percent(
              chance,
            )} of typos planted"
            onclick={() => (only = { kind: tally.id, level })}
          >
            <span>{percent(chance)}</span>
            <span class="muted small">{possible}</span>
            {#if tally.id}
              <span class="bar" style:width="{(chance / most) * 100}%" aria-hidden="true"></span>
            {/if}
          </button>
        {:else}
          <span class="none muted" aria-label="none">·</span>
        {/if}
      </td>
    {/each}
    <td class="num">
      <strong>{percent(tally.all.chance)}</strong>
      <div class="muted small">{tally.all.possible}</div>
    </td>
  </tr>
{/snippet}

<p class="muted small" id="{id}-about">
  The chance that a planted typo is of this kind and level, and beside it how many are possible.
  Choose a cell to list its typos.
</p>
<div class="card scroll">
  <table aria-describedby="{id}-about">
    <thead>
      <tr>
        <th>Kind</th>
        {#each LEVELS as level (level)}
          <th scope="col">
            <span class="fruit"><Fruit {level} size={28} /> {levelName(level)}</span>
          </th>
        {/each}
        <th class="num" scope="col">All</th>
      </tr>
    </thead>
    <tbody>
      {#each statistics.kinds as kind (kind.id)}{@render tallyRow(kind)}{/each}
    </tbody>
    <tfoot>{@render tallyRow(statistics.total)}</tfoot>
  </table>
</div>

<style>
  .fruit {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
  }
  .cell {
    width: 14%;
    min-width: 5.25rem;
    padding: 0.2rem;
  }
  .none {
    display: block;
    padding: 0.35rem;
  }
  .pick {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.2rem 0.4rem;
    align-items: baseline;
    width: 100%;
    padding: 0.3rem 0.4rem;
    border: 1px solid transparent;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    font-variant-numeric: tabular-nums;
    text-align: left;
    cursor: pointer;
  }
  .pick[aria-pressed="true"] {
    border-color: var(--th-accent);
  }
  @media (hover: hover) {
    .pick:hover {
      background: color-mix(in oklab, var(--th-text) 8%, transparent);
    }
  }
  .bar {
    grid-column: 1 / -1;
    height: 8px;
    border-radius: 0 4px 4px 0;
    background: var(--th-accent);
  }
  tfoot th,
  tfoot td {
    border-top: 2px solid var(--th-line);
    border-bottom: 0;
  }
</style>
