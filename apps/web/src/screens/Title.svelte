<!--
  The title screen: the first thing the player sees. The title, one line on what the game
  is, the language to play in (when there is more than one), and the choices: Play, today's
  dailies, or How to play; and the settings. When a new version has downloaded, it offers to switch to it
  here, where no game can be cut short.
-->
<script lang="ts">
  import CircleHelp from "@lucide/svelte/icons/circle-question-mark";
  import Ear from "@lucide/svelte/icons/ear";
  import Mountain from "@lucide/svelte/icons/mountain";
  import Play from "@lucide/svelte/icons/play";
  import Gear from "@lucide/svelte/icons/settings";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import { onMount } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { dayOf, dayTitle, loadDays, type Daily } from "../lib/daily";
  import { LEVELS } from "../lib/levels";
  import { chosenPack, hasParticleDaily, languagePacks } from "../lib/prepare";
  import { offline, takeUpdate } from "../lib/offline.svelte";
  import { LAST_WORD_SCENE } from "../lib/scene";
  import { theme } from "../lib/theme";
  import Button from "../lib/ui/Button.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import HowToPlay from "../lib/ui/HowToPlay.svelte";
  import Segmented from "../lib/ui/Segmented.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";
  import Wordmark from "../lib/ui/Wordmark.svelte";

  interface Props {
    /** The chosen language's id. */
    language: string;
    onplay: () => void;
    /** Start one of today's dailies. */
    ondaily: (daily: Daily) => Promise<void>;
    onsettings: () => void;
    /** Why a daily could not start, if it could not. */
    problem?: string | null;
  }
  let { language = $bindable(), onplay, ondaily, onsettings, problem = null }: Props = $props();
  let how: HowToPlay;
  let screen: HTMLElement;

  // The theme may animate the backdrop and let the fruits be played with.
  onMount(() => theme.attachTitle?.(screen));
  let busy = $state(false);
  /** The daily that was pressed, on its way to starting. */
  let going = $state<Daily | null>(null);

  const languages = languagePacks();

  // The final particle daily is for languages whose own house style has a particle chart.
  let particles = $state(false);
  $effect(() => {
    const pack = chosenPack(language);
    let left = false;
    particles = false;
    if (pack)
      hasParticleDaily(pack)
        .then((has) => {
          if (!left) particles = has;
        })
        // Its data could not be loaded, so there is no daily to offer.
        .catch(() => undefined);
    return () => (left = true);
  });
  const dailies = $derived(
    (particles ? (["climb", "particles"] as const) : (["climb"] as const)).map((daily) => {
      // The title says nothing of practice: a day already played shows its result instead.
      const day = { ...dayOf(daily, language), practice: false };
      return { daily, title: dayTitle(day), result: loadDays(daily, language)[day.key] };
    }),
  );
  const ICONS = { climb: Mountain, particles: Ear };
  /** The final particle daily is in Last Word's own scene, so its button is a gate to it. */
  const GATES = {
    climb: {},
    particles: { "data-part": "gate", "data-to": LAST_WORD_SCENE },
  };
  const DONE = { climb: m.title_daily_done, particles: m.title_particle_daily_done };

  async function start(daily: Daily) {
    busy = true;
    going = daily;
    try {
      await ondaily(daily);
    } finally {
      busy = false;
      going = null;
    }
  }
</script>

<main class="title-screen" data-part="screen" bind:this={screen}>
  <!-- In the corner, so it is in view on the shortest window. -->
  <div class="corner">
    <Button variant="secondary" icon={Gear} onclick={onsettings}>{m.settings_title()}</Button>
    <SoundToggle />
  </div>
  <div class="center">
    <h1 data-part="title" aria-label={m.app_name()}><Wordmark /></h1>
    <p class="tagline">{m.title_tagline()}</p>
    {#if languages.length > 1}
      <Segmented
        label={m.title_language()}
        name="language"
        quiet
        bind:value={language}
        options={languages.map((p) => ({ value: p.language.id, label: p.language.name }))}
      />
    {/if}
    <div class="fruits" aria-hidden="true">
      {#each LEVELS as level, i (level)}
        <span class="fruit" data-part="title-fruit" data-level={level} style:--i={i}>
          <Fruit {level} size={40} />
        </span>
      {/each}
    </div>
    <div class="actions">
      <Button size="xl" icon={Play} data-press="start" onclick={onplay}>{m.title_play()}</Button>
      <div class="dailies">
        {#each dailies as { daily, title, result } (daily)}
          <div class="daily">
            <Button
              variant="secondary"
              size="lg"
              icon={ICONS[daily]}
              data-press="start"
              {...GATES[daily]}
              data-going={going === daily || undefined}
              onclick={() => start(daily)}
              disabled={busy}
            >
              {title}
            </Button>
            {#if result}
              <p class="today">{DONE[daily]({ caught: result.caught, total: result.typos })}</p>
            {/if}
          </div>
        {/each}
      </div>
      {#if problem}<p class="problem" role="alert">{problem}</p>{/if}
      <Button variant="quiet" size="lg" icon={CircleHelp} onclick={() => how.open()}>
        {m.title_how()}
      </Button>
    </div>
  </div>
  <footer>
    {#if offline.updateReady}
      <p class="update">
        <span>{m.title_update_ready()}</span>
        <Button variant="secondary" icon={RefreshCw} onclick={takeUpdate}>
          {m.title_update()}
        </Button>
      </p>
    {/if}
    <a href="https://github.com/rookes/typo-hero">{m.title_source()}</a>
  </footer>
  <HowToPlay bind:this={how} {language} />
</main>

<style>
  .title-screen {
    position: relative;
    display: grid;
    grid-template-rows: 1fr auto;
    min-height: 100dvh;
    padding: 1.5rem 1rem 1rem;
    overflow: hidden;
  }
  .corner {
    position: absolute;
    top: 1rem;
    right: 1rem;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .center {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.25rem;
    text-align: center;
  }
  h1 {
    margin: 0 0 0.25rem;
  }
  /* On a narrow screen the title sits under the corner's buttons, so it keeps clear of them. */
  @media (max-width: 52rem) {
    .center {
      gap: 1rem;
      padding-top: 3.25rem;
    }
  }
  .tagline {
    max-width: 22rem;
    margin: 0;
    color: var(--th-muted);
    font-size: clamp(1.125rem, 4vw, 1.375rem);
    line-height: 1.35;
  }
  .fruits {
    display: flex;
    gap: 0.6rem;
    margin: 0.25rem 0 0.75rem;
  }
  /* The fruits arrive one after another, then hop when the pointer finds them. */
  .fruit {
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    animation: drop 520ms var(--th-ease) backwards;
    animation-delay: calc(1.4s + var(--i) * 90ms);
    transition: transform var(--th-motion) var(--th-ease);
  }
  @media (hover: hover) {
    .fruit:hover {
      transform: translateY(-10px) rotate(-12deg) scale(1.15);
    }
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-24px) scale(0.6);
    }
  }
  .actions {
    display: grid;
    justify-items: center;
    gap: 0.75rem;
  }
  /* Side by side where there is room, so both are in view on a short window. */
  .dailies {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: center;
    gap: 0.75rem;
  }
  .daily {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
  }
  .today,
  .problem {
    margin: 0;
    color: var(--th-muted);
  }
  .problem {
    color: var(--th-bad);
  }
  footer {
    display: grid;
    justify-items: center;
    gap: 0.75rem;
    font-size: 0.9375rem;
  }
  .update {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.5rem 0.875rem;
    margin: 0;
    padding: 0.5rem 0.5rem 0.5rem 1.125rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: 999px;
    background: var(--th-surface);
    animation: drop 520ms var(--th-ease) backwards;
  }
  footer a {
    color: var(--th-muted);
    text-underline-offset: 0.2em;
  }
  footer a:hover {
    color: var(--th-text);
  }
  @media (prefers-reduced-motion: reduce) {
    .fruit,
    .update {
      animation: none;
    }
  }
</style>
