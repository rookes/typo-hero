<!--
  Finding the player's difficulty. Before the trial, it offers one, or to choose straight
  away. After it, it shows the difficulty suggested and how each part went, and the player
  may still pick another. The trial itself is played on the Rush screen.
-->
<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import Play from "@lucide/svelte/icons/play";
  import { suggestDifficulty, type SectionScore } from "@typo-hero/core";
  import { m } from "../paraglide/messages.js";
  import { DIFFICULTIES, difficultyName, difficultyNote } from "../lib/difficulty";
  import Button from "../lib/ui/Button.svelte";
  import DifficultyPicker from "../lib/ui/DifficultyPicker.svelte";

  interface Props {
    /** The difficulty's id. Choosing one saves it. */
    difficulty: string;
    /** How each part of a trial just played went; null before one. */
    scores: readonly SectionScore[] | null;
    onstart: () => Promise<void>;
    /** Go on to what the player came for. */
    oncontinue: () => void;
    onback: () => void;
    problem?: string | null;
  }
  let {
    difficulty = $bindable(),
    scores,
    onstart,
    oncontinue,
    onback,
    problem = null,
  }: Props = $props();
  let busy = $state(false);

  /** What the trial suggests, which stays put when the player picks another. */
  const suggested = $derived(scores && suggestDifficulty(scores, DIFFICULTIES).id);

  async function start() {
    busy = true;
    try {
      await onstart();
    } finally {
      busy = false;
    }
  }

  function choose(id: string) {
    difficulty = id;
    oncontinue();
  }
</script>

<main class="trial" data-part="screen">
  <header>
    <Button variant="quiet" icon={ArrowLeft} label={m.settings_back()} onclick={onback} />
  </header>
  <div class="center">
    {#if scores && suggested}
      <h1>{m.trial_done_title({ difficulty: difficultyName(suggested) })}</h1>
      <p class="body">{m.trial_done_body()}</p>
      <ol class="parts">
        {#each DIFFICULTIES as d, i (d.id)}
          {@const score = scores[i]}
          {#if score?.typos}
            <li class:suits={d.id === suggested}>
              <span class="name">{difficultyName(d.id)}</span>
              <span
                class="dots"
                role="img"
                aria-label={m.trial_section({
                  difficulty: difficultyName(d.id),
                  caught: score.caught,
                  total: score.typos,
                })}
              >
                {#each { length: score.typos } as _, k (k)}<i class:on={k < score.caught}
                  ></i>{/each}
              </span>
            </li>
          {/if}
        {/each}
      </ol>
      <DifficultyPicker bind:value={difficulty} />
      <Button size="xl" icon={Play} data-press="start" onclick={oncontinue}>
        {m.trial_continue()}
      </Button>
    {:else}
      <h1>{m.trial_title()}</h1>
      <p class="body">{m.trial_body()}</p>
      <Button size="xl" icon={Play} data-press="start" onclick={start} disabled={busy}>
        {busy ? m.setup_starting() : m.trial_start()}
      </Button>
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
      <p class="or">{m.trial_or()}</p>
      <ul class="choices">
        {#each DIFFICULTIES as { id } (id)}
          <li>
            <button type="button" onclick={() => choose(id)}>
              <b>{difficultyName(id)}</b>
              <span>{difficultyNote(id)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</main>

<style>
  .trial {
    display: grid;
    grid-template-rows: auto 1fr;
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 4vw, 3rem) 3rem;
  }
  .center {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 1.25rem;
    width: 100%;
    max-width: 44rem;
    margin-inline: auto;
    text-align: center;
  }
  h1 {
    margin: 0;
    font: 800 clamp(2.25rem, 8vw, 3.25rem) / 1 var(--th-font-heading);
    letter-spacing: -0.02em;
  }
  .body,
  .or {
    max-width: 30rem;
    margin: 0;
    color: var(--th-muted);
  }
  .body {
    font-size: 1.125rem;
  }
  .or {
    margin-top: 1rem;
  }
  .problem {
    margin: 0;
    color: var(--th-bad);
  }
  ul,
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 0.75rem;
    width: 100%;
  }
  .choices button {
    display: grid;
    align-content: start;
    gap: 0.2rem;
    width: 100%;
    height: calc(100% - var(--th-depth));
    padding: 0.9rem 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    box-shadow: 0 var(--th-depth) 0 var(--th-line);
    color: var(--th-text);
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease);
  }
  @media (hover: hover) {
    .choices button:hover {
      transform: translateY(calc(-1 * var(--th-lift)));
      box-shadow: 0 calc(var(--th-depth) + var(--th-lift)) 0 var(--th-line);
    }
  }
  .choices button:active {
    transform: translateY(var(--th-depth));
    box-shadow: 0 0 0 var(--th-line);
  }
  .choices b {
    font: 800 1.25rem/1.15 var(--th-font-heading);
  }
  .choices span {
    color: var(--th-muted);
    font-size: 0.9375rem;
    line-height: 1.35;
  }

  /* How each part went: a dot for each typo, filled when caught. */
  .parts {
    display: grid;
    gap: 0.5rem;
  }
  .parts li {
    display: grid;
    grid-template-columns: 5rem auto;
    align-items: center;
    gap: 1rem;
    padding: 0.4rem 1rem;
    border-radius: 999px;
    text-align: start;
  }
  .parts li.suits {
    background: var(--level);
    color: var(--on-level);
  }
  .name {
    font: 700 1.0625rem var(--th-font-heading);
  }
  .dots {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .dots i {
    width: 0.8rem;
    height: 0.8rem;
    border: 2px solid currentColor;
    border-radius: 50%;
  }
  .dots i.on {
    background: currentColor;
  }
</style>
