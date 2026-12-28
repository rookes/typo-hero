<!-- The whole story: how its typos' ratings spread, and what games of it would hold. -->
<script lang="ts">
  import { createRandom, levelOf, rateMaterial, weightedPick } from "@typo-hero/core";
  import { levelName } from "@typo-hero/ui";
  import type { Tuning } from "../lib/bench";
  import type { Lab } from "../lib/lab.svelte";
  import { plain, signed } from "../lib/numbers";
  import { barOf, spreadOf } from "../lib/pool";
  import { changesOf } from "../lib/saved";
  import { type Aim, type Chance, count, type ReadLine } from "../lib/statistics";
  import type { Story } from "../lib/story";
  import Aims from "./Aims.svelte";
  import Games from "./Games.svelte";
  import Histogram from "./Histogram.svelte";
  import HowPicked from "./HowPicked.svelte";
  import Spread, { type Only } from "./Spread.svelte";
  import TypoTable from "./TypoTable.svelte";
  import WholeStory from "./WholeStory.svelte";

  let {
    lab,
    story,
    tuning,
    onopen,
  }: {
    lab: Lab;
    story: Story;
    tuning: Tuning;
    onopen: (right: string, typo: string) => void;
  } = $props();

  /** Tens of thousands of typos are counted once a slider rests, so it still moves freely. */
  const REST = 120;
  // svelte-ignore state_referenced_locally
  let settled = $state.raw(tuning);
  $effect(() => {
    const next = tuning;
    const timer = setTimeout(() => (settled = next), REST);
    return () => clearTimeout(timer);
  });

  let aim = $state<Aim>({ at: "even", as: "rush" });
  let show = $state<"chance" | "possible">("chance");
  /** What the samples are from: a bar of the chart, or a cell of the table. */
  let bar = $state<number | null>(null);
  let only = $state<Only | null>(null);
  let seed = $state(1);

  const changed = $derived(Object.keys(changesOf(story.bench, settled)).length > 0);

  /** How hard the story is to read, with no typo in it. */
  const clip = $derived(
    rateMaterial({ ...story.setup, pack: story.bench.tuned(settled) }, story.cues),
  );

  const SAMPLES = 12;
  /** Some of the typos chosen, the likeliest most often, easiest first. */
  function samplesOf(typos: readonly Chance[], lines: readonly ReadLine[]) {
    let open = typos.filter(({ edit }) =>
      bar !== null
        ? barOf(edit.difficulty) === bar
        : (!only!.kind || edit.kind === only!.kind) && levelOf(edit.difficulty) === only!.level,
    );
    const rng = createRandom(seed);
    const picked: Chance[] = [];
    while (picked.length < SAMPLES && open.length) {
      const next =
        weightedPick(open, (t) => t.chance, rng) ?? open[Math.floor(rng() * open.length)]!;
      picked.push(next);
      open = open.filter((t) => t !== next);
    }
    return picked
      .sort((a, b) => a.edit.difficulty - b.edit.difficulty)
      .map((t) => ({ ...t, text: lines[t.line]!.cue.text }));
  }
  const kindName = (id: string) =>
    id ? (lab.pack.kinds.find((k) => k.id === id)?.label ?? id) : "every kind";
</script>

<h2>The story itself</h2>
<p>
  As a clip, with no typos, it is rated <strong>{clip.rating.toFixed(1)}</strong>:
  {clip.parts
    .map(({ why, amount }, i) => `${i ? signed(amount) : plain(amount)} ${why}`)
    .join(", ")}.
</p>

<h2>How its typos' ratings spread</h2>
<WholeStory {lab}>
  {#snippet children(lines)}
    {@const found = count(story.bench, settled, lines, aim)}
    {@const bars = spreadOf(found.typos)}
    {@const own = changed ? spreadOf(count(story.bench, story.bench.own, lines, aim).typos) : null}
    <div class="row">
      <Aims bind:aim />
      <label class="row small">
        Show
        <select bind:value={show}>
          <option value="chance">how likely each rating is</option>
          <option value="possible">how many typos are possible</option>
        </select>
      </label>
    </div>
    <p>
      <strong>{found.total.all.possible.toLocaleString("en")}</strong> typos are possible in
      {lines.length} lines. One planted is rated
      <strong>{found.mean === null ? "–" : plain(found.mean)}</strong> on average.
    </p>
    <div class="card">
      <Histogram
        {bars}
        {own}
        {show}
        bind:chosen={() => bar, (next) => ((bar = next), (only = null))}
      />
    </div>
    {#if bar !== null || only}
      {@const samples = samplesOf(found.typos, lines)}
      <section class="card stack" aria-label="Samples">
        <div class="row">
          <h3>
            {#if bar !== null}
              Rated {bars[bar]!.from.toFixed(1)} to {bars[bar]!.to.toFixed(1)}
            {:else}
              {levelName(only!.level)}, {kindName(only!.kind)}
            {/if}
          </h3>
          <button class="btn small" onclick={() => seed++}>Others</button>
          <button class="btn small" onclick={() => ((bar = null), (only = null))}>Close</button>
        </div>
        {#if samples.length}
          <TypoTable code={lab.pack.language.code} typos={samples} {onopen} />
        {:else}
          <p class="muted">No typo in the story has this rating.</p>
        {/if}
      </section>
    {:else}
      <p class="muted small">Choose a bar, or a cell below, to see some of its typos.</p>
    {/if}
    <Spread statistics={found} bind:only={() => only, (next) => ((only = next), (bar = null))} />
    <HowPicked as={aim.as} />
  {/snippet}
</WholeStory>

<h2>Sample games</h2>
<Games {story} tuning={settled} />
