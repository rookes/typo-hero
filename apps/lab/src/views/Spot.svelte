<!-- The spot test: find typos against a clock, to compare the times with the ratings. -->
<script lang="ts">
  import { createRandom, newSeed } from "@typo-hero/core";
  import { LineText, loadFonts } from "@typo-hero/ui";
  import type { Tuning } from "../lib/bench";
  import type { Lab } from "../lib/lab.svelte";
  import { finds, type Answer, type Opinion, PER_LEVEL, pickSpots } from "../lib/spot";
  import { count, type ReadLine } from "../lib/statistics";
  import type { Story } from "../lib/story";
  import Rated from "./Rated.svelte";
  import SpotResults from "./SpotResults.svelte";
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

  let answers = $state<Answer[]>([]);
  /** The line being shown; past the last, the results are. */
  let at = $state(0);
  /** Whether this line's typo has been shown, found or not. */
  let shown = $state(false);
  let since = 0;
  let busy = $state(false);
  const answer = $derived(answers[at]);

  // A new story or style has other typos.
  $effect(() => {
    void story;
    answers = [];
  });

  async function start(lines: readonly ReadLine[]) {
    busy = true;
    const found = count(story.bench, tuning, lines, { at: "even", as: "rush" });
    const spots = pickSpots(lines, found, createRandom(newSeed()));
    // A character in a stand-in font would give its typo away.
    await loadFonts(spots.map((s) => s.shown).join("\n"));
    answers = spots.map((spot) => ({ spot, seconds: null, wrong: 0, opinion: null }));
    busy = false;
    show(0);
  }

  function show(line: number) {
    at = line;
    shown = false;
    since = performance.now();
  }

  function end(found: boolean) {
    if (!answer || shown) return;
    if (found) answer.seconds = (performance.now() - since) / 1000;
    shown = true;
  }

  function tap(event: MouseEvent) {
    const place = (event.target as Element).closest<HTMLElement>("[data-i]");
    if (!answer || !place || shown) return;
    if (finds(answer.spot, Number(place.dataset.i), story.setup.words)) end(true);
    else answer.wrong++;
  }

  const OPINIONS: [Opinion, string][] = [
    ["easier", "Easier than its rating"],
    ["harder", "Harder than its rating"],
  ];
</script>

<h2>Spot test</h2>
<WholeStory {lab}>
  {#snippet children(lines)}
    {#if answer}
      <section class="card stack" aria-label="Line {at + 1} of {answers.length}">
        <p class="muted small">
          Line {at + 1} of {answers.length}.{shown ? "" : " Choose the typo."}
        </p>
        <!-- The buttons below do the same for a keyboard. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="line" lang={lab.pack.language.code} onclick={tap}>
          <LineText text={answer.spot.shown} words={story.setup.words} />
        </div>
        {#if shown}
          <div class="line right" lang={lab.pack.language.code}>{answer.spot.original}</div>
          <p class="row" role="status">
            <span>
              {answer.seconds === null ? "Not found." : `Found in ${answer.seconds.toFixed(1)} s.`}
            </span>
            <Rated rating={answer.spot.edit.difficulty} />
            <code>{answer.spot.edit.kind}</code>
            <code class="muted">{answer.spot.edit.rule}</code>
            <span class="muted">{answer.spot.edit.note}</span>
          </p>
          <div class="row">
            {#each OPINIONS as [opinion, label] (opinion)}
              <button
                class="btn"
                aria-pressed={answer.opinion === opinion}
                onclick={() => (answer.opinion = answer.opinion === opinion ? null : opinion)}
              >
                {label}
              </button>
            {/each}
            <button class="btn next" onclick={() => show(at + 1)}>
              {at + 1 < answers.length ? "Next line" : "See the results"}
            </button>
          </div>
        {:else}
          <div class="row">
            <button class="btn" onclick={() => end(true)}>I see it</button>
            <button class="btn" onclick={() => end(false)}>Give up</button>
            {#if answer.wrong}
              <span class="muted small" role="status">{answer.wrong} wrong</span>
            {/if}
          </div>
        {/if}
      </section>
    {:else}
      {#if answers.length}
        <SpotResults {answers} code={lab.pack.language.code} {onopen} />
      {:else}
        <p>
          Up to {PER_LEVEL} typos of each fruit, in any order, one line at a time. Your times then show
          whether those rated harder really take longer to find.
        </p>
      {/if}
      <div>
        <button class="btn" disabled={busy} onclick={() => start(lines)}>
          {answers.length ? "Take another" : "Start"}
        </button>
      </div>
    {/if}
  {/snippet}
</WholeStory>

<style>
  .line {
    font: 1.75rem/1.5 var(--th-font-subtitle);
    white-space: pre-line;
    cursor: pointer;
    user-select: none;
  }
  .right {
    color: var(--th-muted);
    cursor: default;
  }
  .next {
    margin-left: auto;
  }
</style>
