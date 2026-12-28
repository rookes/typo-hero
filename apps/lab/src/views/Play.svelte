<!-- Starts a real game on the settings being tried. -->
<script lang="ts">
  import { DIFFICULTIES } from "@typo-hero/core";
  import { hasDifficulty, type Mode, prepare, type Prepared } from "@typo-hero/ui";
  import { problemOf, type Tuning } from "../lib/bench";
  import type { Story } from "../lib/story";

  let {
    story,
    tuning,
    onplay,
  }: { story: Story; tuning: Tuning; onplay: (game: Prepared) => void } = $props();

  /** Last Word is left out: it has no typos. */
  const MODES: [Mode, string][] = [
    ["proof", "Proof"],
    ["rush", "Rush"],
    ["hunt", "Hunt"],
    ["clips", "Clips"],
  ];
  const CLIPS = 3;
  let mode = $state<Mode>("proof");
  let difficulty = $state(DIFFICULTIES[1].id);
  let busy = $state(false);
  let problem = $state("");

  async function start() {
    busy = true;
    problem = problemOf(story.bench, tuning);
    try {
      if (!problem)
        onplay(
          await prepare(
            { ...story.source, pack: story.bench.tuned(tuning) },
            {
              mode,
              difficulty: DIFFICULTIES.find((d) => d.id === difficulty)!,
              clips: CLIPS,
              standard: story.standard?.id ?? null,
            },
          ),
        );
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    busy = false;
  }
</script>

<h2>Play on your settings</h2>
<div class="card stack">
  <p>
    The game itself, on “{story.source.title}” with the settings as they are now. Leaving it, or its
    results, brings you back here. Nothing is saved to the game's own settings or dailies.
  </p>
  <div class="row">
    <label class="row small">
      Mode
      <select bind:value={mode}>
        {#each MODES as [id, name] (id)}<option value={id}>{name}</option>{/each}
      </select>
    </label>
    {#if hasDifficulty(mode)}
      <label class="row small">
        Difficulty
        <select bind:value={difficulty}>
          {#each DIFFICULTIES as { id } (id)}<option value={id}>{id}</option>{/each}
        </select>
      </label>
    {/if}
    <button class="btn" disabled={busy} onclick={start}>{busy ? "Building…" : "Play"}</button>
  </div>
  {#if problem}<p role="alert">{problem}</p>{/if}
</div>
