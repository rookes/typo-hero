<!-- The sandbox: one typo, rated by every kind in the pack, with each step shown. -->
<script lang="ts">
  import { ruleById } from "@typo-hero/core";
  import type { Lab } from "../lib/lab.svelte";
  import type { Tuning } from "../lib/bench";
  import { plain, signed } from "../lib/numbers";
  import { loadOf, look, rowsOf, type Compared, type Row } from "../lib/sandbox";
  import { toText, type Story } from "../lib/story";
  import Rated from "./Rated.svelte";
  import SumTable from "./SumTable.svelte";
  import Wide from "./Wide.svelte";

  let { lab, story, tuning }: { lab: Lab; story: Story; tuning: Tuning } = $props();

  let seconds = $state(2);
  const found = $derived(look(story, toText(lab.right), toText(lab.typo), seconds));
  const rows = $derived(found ? rowsOf(story, tuning, found) : []);
  const load = $derived(found && loadOf(story, tuning, found));
  const idOf = (row: Row) => (row.rule ? `rule:${row.rule}` : row.kind);
  /** The parts that count, in short: "start 2.6, looksAlike +0.5". */
  const brief = ({ worked: { own, adjust } }: Row) =>
    [
      `start ${plain(own.start)}`,
      ...(adjust.start ? [`adjust ${signed(adjust.start)}`] : []),
      ...[...own.factors, ...adjust.factors]
        .filter((f) => f.amount)
        .map((f) => `${f.id} ${signed(f.amount)}`),
    ].join("  ·  ");
  /** The first row starts open, since it is the typo the game would plant. */
  const first = $derived(rows[0] && idOf(rows[0]));
  const code = $derived(lab.pack.language.code);
</script>

{#snippet compared(c: Compared | null)}
  {#if c}
    <td class="num"><strong>{plain(c.distance)}</strong></td>
    <td>
      <span lang={code}>{c.was} → {c.now}</span>
      <div class="muted small">
        {c.forms[0]} → {c.forms[1]}{#if c.stoodIn}. Unknown here, so spelling stood in{/if}
      </div>
    </td>
  {:else}
    <td class="num muted">–</td>
    <td class="muted">nothing to compare</td>
  {/if}
{/snippet}

<h2>One typo, rated by every kind</h2>
<div class="card stack">
  <div class="lines">
    <label for="right">The line</label>
    <input id="right" type="text" lang={code} bind:value={lab.right} spellcheck="false" />
    <label for="typo">With a typo</label>
    <input id="typo" type="text" lang={code} bind:value={lab.typo} spellcheck="false" />
  </div>
  <div class="row">
    <button class="btn" onclick={() => lab.plant()}>Plant one from the story</button>
    <label class="row small" for="seconds">
      Seconds on screen
      <input id="seconds" type="number" min="0.5" max="15" step="0.5" bind:value={seconds} />
    </label>
    <span class="muted small">Write | for a line break inside a subtitle.</span>
  </div>
</div>

{#if !found}
  <p class="muted">Type a line, then the same line with a typo in it.</p>
{:else}
  {#each found.notes as note (note)}<p class="note">{note}</p>{/each}

  {#if rows.length}
    <section class="stack" aria-label="Ratings by kind">
      {#each rows as row (idOf(row))}
        <details class="card" open={idOf(row) === first}>
          <summary>
            <Rated rating={row.worked.difficulty} />
            <span class="name">
              <strong>{row.label}</strong>
              <code class="muted">{row.rule ? `rule ${row.rule}` : row.kind}</code>
              {#if row.makers.some((m) => m.rule === found.planted)}
                <span class="tag">planted as this</span>
              {:else if !row.makers.length}
                <span class="muted small">no rule makes this</span>
              {/if}
            </span>
            {#if row.inPlay !== null}
              <span class="play small muted">
                in Rush and Clips <Rated rating={row.inPlay} size={16} />
              </span>
            {/if}
            <span class="brief small muted">{brief(row)}</span>
          </summary>
          <div class="stack open">
            {#if row.makers.length}
              <ul>
                {#each row.makers as maker, i (i)}
                  <li>
                    <code>{maker.rule}</code>, weight {plain(maker.weight)}: {maker.note}.
                    <span class="muted">{ruleById(story.bench.pack, maker.rule)?.about}</span>
                  </li>
                {/each}
              </ul>
            {/if}
            <SumTable
              bench={story.bench}
              worked={row.worked}
              name={row.rule ? `rule ${row.rule}` : `kind ${row.kind}`}
            />
          </div>
        </details>
      {/each}
    </section>

    {#if load}
      <p class="muted small">
        In Rush and Clips, a typo's own rating counts for less, and the reading is added: {signed(
          load.speed,
        )} for a line this long in {plain(seconds)} seconds, and {signed(load.level)} for the story's
        words. Proof and Hunt use the typo's own rating.
      </p>
    {/if}

    <h2>What each measure says</h2>
    <div class="card">
      <Wide label="Measures">
        <table>
          <thead>
            <tr>
              <th>Measure</th>
              <th class="num">Word</th>
              <th>The whole word</th>
              <th class="num">Change</th>
              <th>Only what changed</th>
            </tr>
          </thead>
          <tbody>
            {#each found.measures as measure (measure.id)}
              <tr>
                <td>
                  <code title={measure.about}>{measure.id}</code>
                  <div class="muted small">{measure.role}</div>
                </td>
                {@render compared(measure.word)}
                {@render compared(measure.change)}
              </tr>
            {/each}
          </tbody>
        </table>
      </Wide>
    </div>
    <p class="muted small">
      Distances run from 0, the same, to 1, nothing alike. For rarity, it is the gap between how
      rare the two are. Any measure can be used in a rating: add its factor in the settings.
    </p>
  {/if}
{/if}

<style>
  .lines {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 0.5rem 0.75rem;
    align-items: center;
  }
  .lines input {
    width: 100%;
    font: 1.25rem var(--th-font-subtitle);
  }
  #seconds {
    width: 5rem;
  }
  .note {
    padding-left: 0.75rem;
    border-left: 3px solid var(--th-line);
  }
  .card {
    padding: 0.75rem 1rem;
  }
  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
  }
  .name {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
  }
  .play {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    margin-left: auto;
  }
  .brief {
    width: 100%;
  }
  .tag {
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--th-accent);
    color: var(--th-on-accent);
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .open {
    margin-top: 0.75rem;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  @media (max-width: 600px) {
    .lines {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.25rem;
    }
    .play {
      margin-left: 0;
    }
  }
</style>
