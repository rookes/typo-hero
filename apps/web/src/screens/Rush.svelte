<!--
  The Rush screen, also used for the daily climb: lives, the level and how far to the next,
  then the story's card with two fixed line slots. Lines take turns in the slots, so a line
  never moves under the pointer. A tap on a word or a gap goes to the run; the theme draws
  the feedback, and a strip says what a mistake was.
-->
<script lang="ts">
  import Pause from "@lucide/svelte/icons/pause";
  import PlayIcon from "@lucide/svelte/icons/play";
  import { EXTRA_TYPOS, type GameEventMap, type RushResult } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { levelName } from "../lib/levels";
  import { createRushPlay, type RushPlay, type RushState } from "../lib/play/rush";
  import type { Prepared } from "../lib/prepare";
  import { changeText } from "../lib/results";
  import { theme } from "../lib/theme";
  import { players } from "../plugins";
  import Button from "../lib/ui/Button.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import LineText from "../lib/ui/LineText.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";

  interface Props {
    prepared: Extract<Prepared, { mode: "rush" }>;
    ondone: (result: RushResult) => void;
    onback: () => void;
  }
  let { prepared, ondone, onback }: Props = $props();

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let play: RushPlay | undefined;
  let view = $state<RushState>({
    loading: true,
    needsTap: false,
    paused: false,
    error: null,
    lives: 3,
    maxLives: 3,
    level: 1,
    rate: 1,
    progress: 0,
    levelLines: 0,
    levelDone: 0,
    top: 5,
    slots: [null, null],
  });
  let banner = $state<{ title: string; sub: string; spike: boolean; key: number } | null>(null);
  let strip = $state<{ text: string; key: number } | null>(null);
  let hot = $state(false);
  let said = $state("");

  const source = $derived(prepared.source);
  const video = $derived(source.media.kind === "url" && source.media.type === "video");
  const label = $derived(
    prepared.daily
      ? prepared.daily.practice
        ? m.daily_practice_title({ number: prepared.daily.number })
        : m.daily_title({ number: prepared.daily.number })
      : m.mode_rush(),
  );
  const lang = $derived(prepared.pack.language.code);

  // The page takes the color of the level being played.
  $effect(() => {
    document.documentElement.dataset.level = String(view.level);
  });

  let keys = 0;
  /** Whether the last tap was on a space between words, to word the strip. */
  let tappedGap = false;
  let stripTimer: ReturnType<typeof setTimeout> | undefined;
  function say(text: string, show = false) {
    said = "";
    void tick().then(() => (said = text));
    if (!show) return;
    strip = { text, key: ++keys };
    clearTimeout(stripTimer);
    stripTimer = setTimeout(() => (strip = null), 2400);
  }

  function listen(events: PlayEvents) {
    const lines = prepared.rush.lines;
    const handlers: { [K in keyof GameEventMap]?: (e: GameEventMap[K]) => void } = {
      hit: (e) => say(e.rare ? m.say_rare() : m.say_catch()),
      "wrong-tap": () => say(tappedGap ? m.rush_not_missing() : m.rush_not_typo(), true),
      "line-missed": (e) => {
        const line = lines[e.line];
        const typo = line?.marks.find((mk) => mk.on);
        if (!line || !typo) return;
        const more = line.marks.filter((mk) => mk.on).length - 1;
        const change = changeText(line.original, typo.edit);
        say(more ? m.rush_missed_more({ change, more }) : m.rush_missed({ change }), true);
      },
      "level-up": (e) => {
        hot = e.hot;
        const fruit = levelName(e.level);
        let sub = e.spike
          ? e.faster
            ? m.rush_spike_faster()
            : m.rush_spike()
          : e.faster
            ? m.rush_harder_faster()
            : m.rush_harder();
        if (e.lifeBack) sub = m.rush_life_back({ news: sub });
        banner = { title: fruit, sub, spike: e.spike, key: ++keys };
        say(`${fruit}. ${sub}`);
      },
    };
    for (const [name, handler] of Object.entries(handlers))
      events.on(name as keyof GameEventMap, handler as never);
    return () => {
      for (const [name, handler] of Object.entries(handlers))
        events.off(name as keyof GameEventMap, handler as never);
    };
  }
  type PlayEvents = RushPlay["rush"]["events"];

  onMount(() => {
    const controller = createRushPlay({
      prepared,
      players,
      mediaHost,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    hot = (EXTRA_TYPOS[prepared.rush.level - 1] ?? 0) > 0;
    const detachTheme = theme.attach(controller.rush.events, stage);
    const quiet = listen(controller.rush.events);
    void controller.start();
    return () => {
      clearTimeout(stripTimer);
      quiet();
      detachTheme();
      controller.destroy();
    };
  });

  /** A tap on a line: the character under the pointer, or the nearest space for a gap. */
  function tapLine(event: PointerEvent, number: number) {
    if (!play) return;
    const letter = (event.target as HTMLElement).closest<HTMLElement>("[data-i]");
    if (!letter) return;
    event.preventDefault();
    tappedGap = !letter.textContent?.trim();
    play.tap(number, Number(letter.dataset.i));
  }

  function onkeydown(event: KeyboardEvent) {
    if (!play || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === " " || event.key === "Escape") {
      if ((event.target as HTMLElement)?.closest?.("button, a")) return;
      event.preventDefault();
      if (view.needsTap) void play.tapToStart();
      else play.toggle();
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="rush" data-part="screen">
  <h1 class="sr-only">{label}</h1>
  <header class="hud">
    <span
      class="lives"
      role="img"
      aria-label={m.rush_lives({ count: view.lives, total: view.maxLives })}
    >
      {#each { length: view.maxLives } as _, i (i)}
        <span class="life" class:gone={i >= view.lives}><Fruit level={1} size={28} /></span>
      {/each}
    </span>
    <span class="tier">{levelName(view.level)}</span>
    {#if view.rate > 1}
      <span class="speed" title={m.rush_speed_label()}>
        {view.rate.toFixed(2).replace(/0$/, "")}×
      </span>
    {/if}
    <span class="pips" aria-hidden="true">
      {#each { length: view.levelLines } as _, i (i)}
        <i class:on={i < view.levelDone}></i>
      {/each}
      <span class="pips-label">
        {view.level < view.top ? m.rush_next_level() : m.rush_last_level()}
      </span>
    </span>
    <span class="grow"></span>
    <SoundToggle />
    <Button
      variant="secondary"
      icon={view.paused ? PlayIcon : Pause}
      label={view.paused ? m.rush_resume() : m.rush_pause()}
      disabled={view.loading}
      onclick={() => play?.toggle()}
    />
  </header>
  <div class="track" aria-hidden="true"><i style:width={`${view.progress * 100}%`}></i></div>

  <div class="stage" class:hot data-part="stage" bind:this={stage}>
    <div class="media" class:video data-part="media">
      <div class="host" bind:this={mediaHost}></div>
      {#if !video}
        <div class="card" aria-hidden="true">
          <p class="story">{source.title}</p>
          {#if source.byline}<p class="byline">{source.byline}</p>{/if}
          <p class="mode">{label}</p>
        </div>
      {/if}

      <div class="slots">
        {#each view.slots as slot, k (k)}
          <div class="slot">
            {#if slot}
              {#key slot.number}
                <p
                  class="line"
                  class:leaving={slot.leaving}
                  class:done={slot.done}
                  data-part="subtitle"
                  data-line={slot.number}
                  data-level={slot.level === view.level ? undefined : slot.level}
                  {lang}
                  onpointerdown={(e) => tapLine(e, slot.number)}
                >
                  <LineText text={slot.text} marks={slot.marks} words={prepared.words} />
                </p>
              {/key}
            {/if}
          </div>
        {/each}
      </div>

      {#if banner}
        {#key banner.key}
          <div class="banner" class:spike={banner.spike} aria-hidden="true">
            {#if banner.spike}<em>{m.rush_spike_tag()}</em>{/if}
            <b>{banner.title}</b>
            <span>{banner.sub}</span>
          </div>
        {/key}
      {/if}
      {#if strip}
        {#key strip.key}<p class="strip" aria-hidden="true">{strip.text}</p>{/key}
      {/if}

      {#if view.error}
        <div class="overlay" role="alert">
          <p class="message">{view.error}</p>
          <Button onclick={onback}>{m.play_error_back()}</Button>
        </div>
      {:else if view.needsTap}
        <div class="overlay">
          <Button size="xl" icon={PlayIcon} onclick={() => play?.tapToStart()}>
            {m.play_tap()}
          </Button>
        </div>
      {:else if view.loading}
        <div class="overlay quiet" role="status" aria-label={m.play_loading()}>
          <span class="spinner" aria-hidden="true"></span>
        </div>
      {:else if view.paused}
        <div class="overlay">
          <p class="message big">{m.rush_paused()}</p>
          <div class="row">
            <Button size="lg" icon={PlayIcon} onclick={() => play?.resume()}>
              {m.rush_resume()}
            </Button>
            <Button variant="secondary" size="lg" onclick={() => play?.quit()}>
              {m.rush_end()}
            </Button>
          </div>
        </div>
      {/if}
    </div>
  </div>

  <p class="hint">
    {m.rush_hint()} <span class="keys"><kbd>Space</kbd> {m.rush_hint_pauses()}</span>
  </p>
  <p class="sr-only" aria-live="assertive" aria-atomic="true">{said}</p>
</main>

<style>
  .rush {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    min-height: 100dvh;
    padding: 1rem clamp(0.5rem, 3vw, 2rem) 1rem;
  }
  .rush > * {
    width: 100%;
    max-width: 54rem;
    margin-inline: auto;
  }

  .hud {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .lives {
    display: inline-flex;
    gap: 0.25rem;
  }
  .life {
    display: inline-flex;
    transition:
      transform 300ms var(--th-ease),
      filter 300ms,
      opacity 300ms;
  }
  .life.gone {
    opacity: 0.35;
    filter: grayscale(1);
    transform: scale(0.75) rotate(-20deg);
  }
  .tier {
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1.0625rem / 1 var(--th-font-heading);
    transition: background 600ms;
  }
  .speed {
    padding: 0.4rem 0.6rem;
    border: 2px solid var(--level);
    border-radius: 999px;
    font: 800 0.875rem / 1 var(--th-font-heading);
  }
  .pips {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
  .pips i {
    width: 0.65rem;
    height: 0.65rem;
    border: 2px solid var(--th-line);
    border-radius: 50%;
    transition:
      background 200ms,
      border-color 200ms;
  }
  .pips i.on {
    border-color: var(--level);
    background: var(--level);
  }
  .pips-label {
    margin-left: 0.25rem;
    color: var(--th-muted);
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .grow {
    flex: 1;
  }
  .track {
    height: 6px;
    border-radius: 4px;
    background: color-mix(in oklab, var(--th-line) 25%, transparent);
    overflow: hidden;
  }
  .track i {
    display: block;
    height: 100%;
    border-radius: 4px;
    background: var(--level);
    transition: width 300ms;
  }

  .stage {
    position: relative;
    border-radius: var(--th-radius);
  }
  .media {
    position: relative;
    display: grid;
    width: 100%;
    height: min(62dvh, max(21rem, 56.25vw), 33rem);
    place-items: center;
    overflow: clip;
    user-select: none;
  }
  /* Levels with several typos a line run hot: a glow that breathes at the edges. */
  .stage.hot .media {
    animation: hot 2.6s ease-in-out infinite alternate;
  }
  @keyframes hot {
    from {
      box-shadow:
        var(--th-shadow),
        inset 0 0 50px 0 color-mix(in oklab, var(--level) 22%, transparent);
    }
    to {
      box-shadow:
        var(--th-shadow),
        inset 0 0 100px 8px color-mix(in oklab, var(--level) 50%, transparent);
    }
  }
  .host {
    position: absolute;
    inset: 0;
  }
  .media:not(.video) .host {
    visibility: hidden;
  }
  .card {
    position: relative;
    align-self: start;
    padding: 9% 1.5rem 0;
    text-align: center;
    pointer-events: none;
  }
  .story {
    margin: 0;
    color: color-mix(in oklab, var(--level) 45%, white);
    font: 800 clamp(1.75rem, 6vw, 2.875rem) / 1.05 var(--th-font-heading);
    opacity: 0.9;
  }
  .byline,
  .mode {
    margin: 0.4rem 0 0;
    color: #b9b0ca;
  }
  .mode {
    font-size: 0.875rem;
  }

  /*
   * Two fixed slots, low on the picture, sitting together: lines take turns, so a line never
   * moves while it is on screen. The newest is flagged in the level's color.
   */
  .slots {
    position: absolute;
    inset: auto 0 1.4rem 0;
    z-index: 1;
    display: grid;
    gap: 0.6rem;
    padding-inline: 0.9rem;
    font-size: clamp(1.1875rem, 3.6vw, 1.6875rem);
  }
  .slot {
    display: flex;
    justify-content: center;
    min-height: calc(2 * 1.35em + 0.8rem);
  }
  .slot:first-child {
    align-items: flex-end;
  }
  .slot:last-child {
    align-items: flex-start;
  }
  .line {
    max-width: 100%;
    margin: 0;
    padding: 0.25em 0.6em;
    line-height: 1.35;
    text-align: center;
    white-space: pre-wrap;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      opacity 220ms,
      box-shadow 220ms;
    animation: enter 140ms ease-out;
  }
  .line:not(.leaving) {
    box-shadow: inset 4px 0 0 var(--level);
  }
  .line.leaving {
    opacity: 0.55;
  }
  .line.done {
    cursor: default;
  }
  .line :global([data-word]) {
    border-radius: 5px;
  }
  @media (hover: hover) {
    .line:not(.done) :global([data-word]:hover) {
      background: rgb(255 255 255 / 0.14);
    }
  }
  @keyframes enter {
    from {
      opacity: 0;
    }
  }

  /* The level's name lands big in its color; a difficulty spike slams in. */
  .banner {
    position: absolute;
    inset: 28% 0 auto;
    z-index: 2;
    display: grid;
    justify-items: center;
    padding-inline: 1rem;
    text-align: center;
    pointer-events: none;
    animation: banner 1700ms var(--th-ease) forwards;
  }
  .banner b {
    color: var(--level);
    font: 800 clamp(2.125rem, 8vw, 3.875rem) / 1 var(--th-font-heading);
    text-shadow: 0 4px 0 rgb(0 0 0 / 0.5);
  }
  .banner span {
    margin-top: 0.5rem;
    color: #f7f3ff;
    font-weight: 700;
  }
  .banner em {
    margin-bottom: 0.6rem;
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 0.8125rem / 1 var(--th-font-heading);
    font-style: normal;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .banner.spike {
    animation: slam 2400ms var(--th-ease) forwards;
  }
  .banner.spike b {
    font-size: clamp(3.25rem, 13vw, 6rem);
    text-shadow:
      0 0 28px var(--level),
      0 5px 0 rgb(0 0 0 / 0.55);
  }
  .banner.spike span {
    font-size: 1.125rem;
  }
  @keyframes banner {
    0% {
      opacity: 0;
      transform: scale(0.6);
    }
    15% {
      opacity: 1;
      transform: scale(1.06);
    }
    75% {
      opacity: 1;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: translateY(-24px);
    }
  }
  @keyframes slam {
    0% {
      opacity: 0;
      transform: scale(2.6);
    }
    12% {
      opacity: 1;
      transform: scale(0.92);
    }
    20% {
      transform: scale(1.04);
    }
    28%,
    80% {
      opacity: 1;
      transform: scale(1);
    }
    100% {
      opacity: 0;
      transform: translateY(-28px);
    }
  }
  /* What a mistake was, in cold slate. */
  .strip {
    position: absolute;
    top: 0.75rem;
    z-index: 2;
    max-width: calc(100% - 1.5rem);
    margin: 0;
    padding: 0.5rem 0.9rem;
    border-radius: 0.75rem;
    background: #2b3650;
    color: #e6ecf7;
    font-size: 0.9375rem;
    font-weight: 700;
    text-align: center;
    pointer-events: none;
    animation: strip 2400ms ease-out forwards;
  }
  @keyframes strip {
    0% {
      opacity: 0;
    }
    8%,
    85% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }

  .overlay {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.25rem;
    padding: 1rem;
    background: rgb(12 10 18 / 0.72);
    backdrop-filter: blur(12px);
    color: white;
    text-align: center;
  }
  .overlay.quiet {
    background: transparent;
    backdrop-filter: none;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem;
  }
  .message {
    max-width: 30rem;
    margin: 0;
    font-size: 1.125rem;
  }
  .message.big {
    font: 800 clamp(2rem, 6vw, 2.5rem) / 1 var(--th-font-heading);
  }
  .spinner {
    width: 44px;
    height: 44px;
    border: 5px solid rgb(255 255 255 / 0.25);
    border-top-color: var(--level);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }

  .hint {
    margin: 0.25rem auto 0;
    color: var(--th-muted);
    font-size: 0.9375rem;
    text-align: center;
  }
  kbd {
    padding: 0.2rem 0.35rem;
    border: 1.5px solid currentColor;
    border-radius: 0.375rem;
    font: 700 0.75rem / 1 var(--th-font);
    opacity: 0.8;
  }

  @media (max-width: 35rem) {
    .hud {
      flex-wrap: nowrap;
      gap: 0.4rem;
    }
    .tier {
      padding: 0.4rem 0.6rem;
      font-size: 0.9375rem;
    }
    .pips i {
      width: 0.5rem;
      height: 0.5rem;
    }
    .pips-label {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line,
    .spinner,
    .stage.hot .media {
      animation: none;
    }
    .banner,
    .strip {
      animation-duration: 1ms;
      animation-delay: 1500ms;
    }
  }
</style>
