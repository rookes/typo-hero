<!-- The statistics: every typo some lines can get, and how likely each kind and level is. -->
<script lang="ts">
  import { applyEdit, type Level, levelOf } from "@typo-hero/core";
  import { Fruit, LEVELS, levelName } from "@typo-hero/ui";
  import type { Lab } from "../lib/lab.svelte";
  import type { Tuning } from "../lib/bench";
  import { percent, plain } from "../lib/numbers";
  import { type Aim, count, cuesOf, readLines, type Tally } from "../lib/statistics";
  import { toText, toTyped, type Story } from "../lib/story";
  import Rated from "./Rated.svelte";

  let {
    lab,
    story,
    tuning,
    onopen,
  }: {
    lab: Lab;
    story: Story;
    tuning: Tuning;
    /** Show a typo in the sandbox. */
    onopen: (right: string, typo: string) => void;
  } = $props();

  /** More lines than this would make typing slow; the rest are left out, and the page says so. */
  const MOST_LINES = 100;

  let at = $state<Aim["at"]>("even");
  let as = $state<Aim["as"]>("rush");
  /** Which typos the list shows: a kind and a level, or all. */
  let only = $state<{ kind: string; level: Level | null } | null>(null);

  const texts = $derived(
    lab.lines
      .split("\n")
      .map(toText)
      .filter((text) => text),
  );
  // Finding typos takes the longest, so it is done again only when the lines change.
  const read = $derived(readLines(story, cuesOf(story, texts.slice(0, MOST_LINES))));
  const found = $derived(count(story.bench, tuning, read, { at, as }));
  const most = $derived(
    Math.max(0.01, ...found.kinds.flatMap((k) => k.levels.map((cell) => cell.chance))),
  );
  const code = $derived(lab.pack.language.code);

  const listed = $derived(
    read.map(({ cue }, line) => ({
      line,
      text: cue.text,
      typos: found.typos
        .filter(
          (t) =>
            t.line === line &&
            (!only ||
              ((!only.kind || t.edit.kind === only.kind) &&
                (!only.level || levelOf(t.edit.difficulty) === only.level))),
        )
        .sort((a, b) => b.chance - a.chance || b.edit.difficulty - a.edit.difficulty),
    })),
  );
  const onlyName = $derived(
    only &&
      [
        only.level ? levelName(only.level) : "",
        lab.pack.kinds.find((k) => k.id === only!.kind)?.label ?? "every kind",
      ]
        .filter(Boolean)
        .join(", "),
  );
</script>

{#snippet cell(tally: Tally, i: number)}
  {@const { possible, chance } = tally.levels[i]!}
  <td class="cell">
    {#if possible}
      <button
        class="pick"
        aria-pressed={only?.kind === tally.id && only.level === LEVELS[i]}
        title="{tally.label}, {levelName(LEVELS[i]!)}: {possible} possible, {percent(
          chance,
        )} of typos planted"
        onclick={() => (only = { kind: tally.id, level: LEVELS[i]! })}
      >
        <span class="chance">{percent(chance)}</span>
        <span class="muted small">{possible}</span>
        {#if tally.id}
          <span class="bar" style:width="{(chance / most) * 100}%" aria-hidden="true"></span>
        {/if}
      </button>
    {:else}
      <span class="none muted" aria-label="none">·</span>
    {/if}
  </td>
{/snippet}

{#snippet tallyRow(tally: Tally)}
  <th scope="row">
    {tally.label}
    {#if tally.id}<div><code class="muted">{tally.id}</code></div>{/if}
  </th>
  <!-- eslint-disable-next-line svelte/require-each-key -->
  {#each LEVELS as _, i}{@render cell(tally, i)}{/each}
  <td class="num">
    <strong>{percent(tally.all.chance)}</strong>
    <div class="muted small">{tally.all.possible}</div>
  </td>
{/snippet}

<h2>Every typo these lines can get</h2>
<div class="card stack">
  <label for="lines">Lines, one subtitle each</label>
  <textarea id="lines" rows="6" lang={code} spellcheck="false" bind:value={lab.lines}></textarea>
  <div class="row">
    {#each [1, 12, 40] as many (many)}
      <button class="btn" onclick={() => lab.takeLines(many)}>
        {many === 1 ? "A line" : `${many} lines`} from the story
      </button>
    {/each}
    <span class="muted small">Write | for a line break inside a subtitle.</span>
  </div>
</div>

<div class="row">
  <label class="row small" for="aim">
    Typos aimed at
    <select id="aim" bind:value={at}>
      <option value="even">all five fruits, evenly</option>
      {#each LEVELS as level (level)}<option value={level}>
          {levelName(level)} ({level})
        </option>{/each}
      <option value="none">no rating</option>
    </select>
  </label>
  <label class="row small" for="as">
    Picked as in
    <select id="as" bind:value={as}>
      <option value="rush">Rush</option>
      <option value="proof">Proof</option>
    </select>
  </label>
</div>

{#if !texts.length}
  <p class="muted">Type some lines, or take them from the story.</p>
{:else}
  <div class="row figures">
    <div class="card"><strong>{found.total.all.possible}</strong> possible typos</div>
    <div class="card">
      <strong>{found.mean === null ? "–" : plain(found.mean)}</strong> mean rating when planted
    </div>
    <div class="card">
      <strong>{read.length}</strong>
      {read.length === 1 ? "line" : "lines"}{#if found.bare}, {found.bare} with no typo in play{/if}
    </div>
  </div>
  {#if texts.length > MOST_LINES}
    <p class="note">Only the first {MOST_LINES} lines are counted.</p>
  {/if}

  <p class="muted small" id="spread-about">
    The chance that a planted typo is of this kind and level, and beside it how many are possible.
    Choose a cell to list its typos.
  </p>
  <div class="card scroll">
    <table class="spread" aria-describedby="spread-about">
      <thead>
        <tr>
          <th>Kind</th>
          {#each LEVELS as level (level)}
            <th scope="col">
              <span class="fruit"><Fruit {level} size={20} /> {levelName(level)}</span>
            </th>
          {/each}
          <th class="num" scope="col">All</th>
        </tr>
      </thead>
      <tbody>
        {#each found.kinds as kind (kind.id)}<tr>{@render tallyRow(kind)}</tr>{/each}
      </tbody>
      <tfoot>
        <tr>{@render tallyRow(found.total)}</tr>
      </tfoot>
    </table>
  </div>
  <p class="muted small">
    Ratings are the typos' own, before any reading is added. A line is drawn by its length{as ===
    "proof"
      ? " and how many typos it has room for"
      : ""}, then a kind by the pack's <code>levelMix</code>, then a typo by its weight and how near
    it is to the rating aimed at. A real game also avoids repeating itself, which is left out here.
  </p>

  <h2>The typos, line by line</h2>
  {#if only}
    <div class="row">
      <span>Only: <strong>{onlyName}</strong></span>
      <button class="btn small" onclick={() => (only = null)}>Show all</button>
    </div>
  {/if}
  <div class="stack lines">
    {#each listed as { line, text, typos } (line)}
      {#if typos.length || !only}
        <details class="card" open={read.length === 1}>
          <summary>
            <span lang={code}>{toTyped(text)}</span>
            <span class="muted small">{typos.length} {typos.length === 1 ? "typo" : "typos"}</span>
          </summary>
          <div class="scroll">
            <table>
              <thead>
                <tr>
                  <th>With the typo</th><th>Rating</th><th class="num">Chance</th><th>
                    Kind, rule
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each typos as { edit, chance }, i (i)}
                  {@const shown = toTyped(applyEdit(text, edit))}
                  <tr>
                    <td>
                      <button
                        class="link"
                        lang={code}
                        title="Open in Typo"
                        onclick={() => onopen(toTyped(text), shown)}
                      >
                        {shown}
                      </button>
                      <div class="muted small">{edit.note}</div>
                    </td>
                    <td><Rated rating={edit.difficulty} /></td>
                    <td class="num">{percent(chance)}</td>
                    <td><code>{edit.kind}</code><br /><code class="muted">{edit.rule}</code></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        </details>
      {/if}
    {/each}
  </div>
{/if}

<style>
  #lines {
    font: 1.0625rem/1.5 var(--th-font-subtitle);
  }
  .figures .card {
    padding: 0.5rem 0.9rem;
  }
  .figures strong {
    font-size: 1.375rem;
  }
  .note {
    padding-left: 0.75rem;
    border-left: 3px solid var(--th-line);
  }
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
  .lines .card {
    padding: 0.5rem 1rem;
  }
  .lines {
    gap: 0.5rem;
  }
  .link {
    padding: 0.1rem 0;
    border: 0;
    background: none;
    color: var(--th-accent);
    font: 1.0625rem var(--th-font-subtitle);
    text-align: left;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
