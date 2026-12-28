<!-- The statistics: every typo some lines can get, and how likely each kind and level is. -->
<script lang="ts">
  import { levelOf } from "@typo-hero/core";
  import { levelName } from "@typo-hero/ui";
  import type { Lab } from "../lib/lab.svelte";
  import type { Tuning } from "../lib/bench";
  import { plain } from "../lib/numbers";
  import { type Aim, count, cuesOf, readLines } from "../lib/statistics";
  import { toText, toTyped, type Story } from "../lib/story";
  import Aims from "./Aims.svelte";
  import HowPicked from "./HowPicked.svelte";
  import Spread, { type Only } from "./Spread.svelte";
  import TypoTable from "./TypoTable.svelte";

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

  let aim = $state<Aim>({ at: "even", as: "rush" });
  /** Which typos the list shows: a kind and a level, or all. */
  let only = $state<Only | null>(null);

  const texts = $derived(
    lab.lines
      .split("\n")
      .map(toText)
      .filter((text) => text),
  );
  // Finding typos takes the longest, so it is done again only when the lines change.
  const read = $derived(readLines(story, cuesOf(story, texts.slice(0, MOST_LINES))));
  const found = $derived(count(story.bench, tuning, read, aim));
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
                levelOf(t.edit.difficulty) === only.level)),
        )
        .sort((a, b) => b.chance - a.chance || b.edit.difficulty - a.edit.difficulty),
    })),
  );
  const onlyName = $derived(
    only &&
      `${levelName(only.level)}, ${lab.pack.kinds.find((k) => k.id === only!.kind)?.label ?? "every kind"}`,
  );
</script>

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

<Aims bind:aim />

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

  <Spread statistics={found} bind:only />
  <HowPicked as={aim.as} />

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
          <TypoTable {code} typos={typos.map((t) => ({ ...t, text }))} {onopen} />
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
  .lines .card {
    padding: 0.5rem 1rem;
  }
  .lines {
    gap: 0.5rem;
  }
</style>
