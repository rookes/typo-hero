<!--
  The Rush screen, also used for the daily climb and the trial: typos caught and the streak,
  how far through the run it is, then the story's card with two fixed line slots. Lines take
  turns in the slots, so a line never moves under the pointer. When a scene ends, a button
  leads to the next one. A tap on a word or a gap goes
  to the run; the theme draws the feedback, and a strip says what a mistake was.
-->
<script lang="ts">
  import House from "@lucide/svelte/icons/house";
  import Pause from "@lucide/svelte/icons/pause";
  import type { GameEventMap, Level, RushResult } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { DIFFICULTIES, difficultyName } from "../lib/difficulty";
  import { levelName, stageLevel } from "../lib/levels";
  import { createRushPlay, type RushPlay, type RushState } from "../lib/play/rush";
  import { dayTitle } from "../lib/daily";
  import { namedAt, showsPicture, type Prepared } from "../lib/prepare";
  import { changeText } from "../lib/cards";
  import { theme } from "../lib/theme";
  import { followCatches, followStages } from "../lib/tint";
  import { app } from "../lib/app";
  import Button from "../lib/ui/Button.svelte";
  import GameMenu from "../lib/ui/GameMenu.svelte";
  import CatchPlate from "../lib/ui/CatchPlate.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import LineText from "../lib/ui/LineText.svelte";
  import NextLine from "../lib/ui/NextLine.svelte";
  import MediaCover from "../lib/ui/MediaCover.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";

  interface Props {
    prepared: Extract<Prepared, { mode: "rush" | "trial" }>;
    ondone: (result: RushResult) => void;
    onback: () => void;
    onhome: () => void;
  }
  let { prepared, ondone, onback, onhome }: Props = $props();

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let play: RushPlay | undefined;
  let view = $state<RushState>({
    loading: true,
    needsTap: false,
    paused: false,
    skipping: false,
    sceneOver: false,
    error: null,
    caught: 0,
    streak: 0,
    waiting: false,
    waits: false,
    progress: 0,
    sections: 1,
    section: 0,
    slots: [null, null],
  });
  /** The fruit of the stage being played. The trial's parts are difficulties, not fruits. */
  const stageFruit = $derived(
    prepared.mode === "rush" ? stageLevel(view.section + 1, view.sections) : null,
  );
  let banner = $state<{ title: string; sub: string; spike: boolean; key: number } | null>(null);
  let strip = $state<{ text: string; key: number } | null>(null);
  let hot = $state(false);
  /** The fruit of the last catch. */
  let fruit = $state<Level | null>(null);
  let said = $state("");

  const source = $derived(prepared.source);
  const video = $derived(showsPicture(source.media));
  /** What the section being played comes from. */
  const story = $derived(
    namedAt(source, prepared.rush.lines.find((l) => l.section === view.section)?.start ?? 0),
  );
  const label = $derived(
    prepared.mode === "trial"
      ? m.trial_name()
      : !prepared.daily
        ? m.mode_rush()
        : dayTitle(prepared.daily),
  );
  const lang = $derived(prepared.pack.language.code);
  /**
   * What the lower slot will hold, unseen in it from the start: the slot is then as tall as its
   * tallest line needs, and the line above never moves.
   */
  const sizers = $derived([
    ...new Set(prepared.rush.lines.flatMap((l) => (l.number % 2 ? [l.original, l.shown] : []))),
  ]);
  /** Some lines, or a scene's end, wait for the player, so the prompt to go on needs a place. */
  const prompts = $derived(prepared.rush.breaks.some((b) => b.seconds === Infinity));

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

  /** What the banner says at a new stage: its fruit, or in the trial, the difficulty reached. */
  function newsOf({ stage: number, of: total, spike }: GameEventMap["stage"]) {
    if (prepared.mode === "trial")
      return {
        title: difficultyName(DIFFICULTIES[number - 1]?.id ?? ""),
        sub: m.rush_part_note({ number, total }),
      };
    const name = levelName(stageLevel(number, total));
    return spike
      ? { title: m.rush_frenzy({ fruit: name }), sub: m.rush_frenzy_note() }
      : { title: name, sub: m.rush_stage_note() };
  }

  function listen(events: PlayEvents) {
    const lines = prepared.rush.lines;
    const handlers: { [K in keyof GameEventMap]?: (e: GameEventMap[K]) => void } = {
      hit: (e) => {
        fruit = e.level;
        say(e.rare ? m.say_rare() : m.say_catch());
      },
      "wrong-tap": () => say(tappedGap ? m.rush_not_missing() : m.rush_not_typo(), true),
      "line-missed": (e) => {
        const line = lines[e.line];
        const typo = line?.marks.find((mk) => mk.on);
        if (!line || !typo) return;
        const more = line.marks.filter((mk) => mk.on).length - 1;
        const change = changeText(line.original, typo.edit);
        say(more ? m.rush_missed_more({ change, more }) : m.rush_missed({ change }), true);
      },
      stage: (e) => {
        hot = e.hot;
        const { title, sub } = newsOf(e);
        banner = { title, sub, spike: e.spike, key: ++keys };
        say(`${title}. ${sub}`);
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
      players: app().players,
      mediaHost,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    hot = prepared.rush.lines[0]?.hot ?? false;
    const tint = prepared.mode === "rush" ? followStages : followCatches;
    const untint = tint(controller.rush.events, document.documentElement);
    const detachTheme = theme().attach(controller.rush.events, stage);
    const quiet = listen(controller.rush.events);
    void controller.start();
    return () => {
      clearTimeout(stripTimer);
      quiet();
      detachTheme();
      untint();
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

  /** Home asks first, through the menu, unless nothing has been played yet. */
  const goHome = () => (view.error || !view.progress ? onhome() : play?.pause());

  function onkeydown(event: KeyboardEvent) {
    if (!play || event.altKey || event.ctrlKey || event.metaKey) return;
    if (![" ", "Enter", "Escape"].includes(event.key)) return;
    if ((event.target as HTMLElement)?.closest?.("button, a")) return;
    event.preventDefault();
    if (view.needsTap) void play.tapToStart();
    else if ((view.waiting || view.sceneOver) && event.key !== "Escape") play.goOn();
    // Where lines wait, Space only goes on, so pressing it a little early does not pause.
    else if (event.key === "Escape" || (event.key === " " && (view.paused || !view.waits)))
      play.toggle();
  }
</script>

<svelte:window {onkeydown} />

<main class="rush" class:prompts data-part="screen">
  <h1 class="sr-only">{label}</h1>
  <header class="hud">
    <div class="side start">
      <Button variant="secondary" icon={House} label={m.menu_home()} onclick={goHome} />
      <span class="grow"></span>
      <CatchPlate caught={view.caught} streak={view.streak} level={fruit} />
      {#if stageFruit}
        <span class="tier">
          <Fruit level={stageFruit} size={22} /> <span>{levelName(stageFruit)}</span>
        </span>
      {/if}
    </div>
    <div class="side end">
      <SoundToggle />
      <Button
        variant="secondary"
        icon={Pause}
        label={m.rush_pause()}
        disabled={view.loading || view.needsTap}
        onclick={() => play?.pause()}
      />
    </div>
  </header>
  <!-- How far through the run: a piece for each stage, filled in its fruit's color. -->
  <div class="track" aria-hidden="true">
    {#each { length: view.sections } as _, i (i)}
      {@const filled = Math.min(1, Math.max(0, view.progress * view.sections - i))}
      <span data-level={stageFruit && stageLevel(i + 1, view.sections)}>
        <i style:width={`${filled * 100}%`}></i>
      </span>
    {/each}
  </div>

  <div class="stage" class:hot data-part="stage" bind:this={stage}>
    <div class="media" class:video data-part="media">
      <div
        class="host"
        class:skipping={view.skipping}
        class:over={view.sceneOver}
        bind:this={mediaHost}
      ></div>
      {#if !video}
        <div class="card" class:aside={banner} aria-hidden="true">
          <p class="story">{story.title}</p>
          {#if story.byline}<p class="byline">{story.byline}</p>{/if}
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
                  {lang}
                  onpointerdown={(e) => tapLine(e, slot.number)}
                >
                  <LineText text={slot.text} marks={slot.marks} words={prepared.words} />
                </p>
              {/key}
            {/if}
            {#if k === 1}
              {#each sizers as text (text)}
                <p class="line sizer" data-part="subtitle" {lang} aria-hidden="true">{text}</p>
              {/each}
            {/if}
          </div>
        {/each}
      </div>

      {#if banner}
        {#key banner.key}
          <div
            class="banner"
            class:spike={banner.spike}
            aria-hidden="true"
            onanimationend={() => (banner = null)}
          >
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
      {:else if view.needsTap || view.loading}
        <MediaCover ready={view.needsTap} quiet={!video} onstart={() => play?.tapToStart()} />
      {/if}
    </div>
  </div>

  {#if prompts}
    <NextLine
      waiting={(view.waiting || view.sceneOver) && !view.paused}
      label={view.sceneOver ? m.rush_next_scene() : m.play_next_line()}
      onnext={() => play?.goOn()}
    />
  {/if}
  <p class="hint">
    {m.rush_hint()}
    <span class="keys"><kbd>{view.waits ? "Esc" : "Space"}</kbd> {m.rush_hint_pauses()}</span>
  </p>
  <p class="sr-only" aria-live="assertive" aria-atomic="true">{said}</p>
</main>

<GameMenu
  open={view.paused}
  end={m.rush_end()}
  onresume={() => play?.resume()}
  onend={() => play?.quit()}
  {onhome}
/>

<style>
  .rush {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    min-height: 100dvh;
    padding: 0.5rem clamp(0.5rem, 3vw, 2rem) 1rem;
  }
  .rush > :not(:global(.sr-only)) {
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
  .side {
    display: flex;
    align-items: center;
    gap: inherit;
  }
  .side.start {
    flex: 1;
    flex-wrap: wrap;
  }
  .grow {
    display: none;
  }
  .tier {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.35rem 0.85rem 0.35rem 0.5rem;
    border: 2px solid var(--level);
    border-radius: 999px;
    font: 800 1rem / 1 var(--th-font-heading);
    transition: border-color 600ms;
  }
  .track {
    display: flex;
    gap: 4px;
  }
  .track span {
    flex: 1;
    height: 7px;
    border-radius: 4px;
    background: color-mix(in oklab, var(--level) 28%, transparent);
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
    /* The lines take the room they need, and what is over them keeps to the rest. */
    grid-template-rows: minmax(0, 1fr) auto;
    width: 100%;
    height: min(62dvh, max(21rem, 56.25vw), 33rem);
    place-items: center;
    overflow: clip;
    user-select: none;
  }
  /* Room for the prompt under the picture, on a phone held sideways. */
  .prompts .media {
    height: min(62dvh, max(21rem, 56.25vw), 33rem, max(10.5rem, 100dvh - 12.5rem));
  }
  /* The frenzy, with several typos a line, runs hot: a glow that breathes at the edges. */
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
    transition: opacity 220ms;
  }
  /* Between two scenes the picture dips to dark, so the jump does not show. */
  .host.skipping {
    opacity: 0;
  }
  /* A scene is over: the picture steps back, and the prompt to go on stands out. */
  .host.over {
    opacity: 0.4;
  }
  .media:not(.video) .host {
    visibility: hidden;
  }
  .card {
    grid-area: 1 / 1;
    align-self: start;
    transition: opacity 220ms;
    padding: 9% 1.5rem 0;
    text-align: center;
    pointer-events: none;
  }
  /* The title makes way for a stage's news. */
  .card.aside {
    opacity: 0;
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
   * Two fixed slots at the picture's foot, sitting together: lines take turns, so a line never
   * moves while it is on screen. A line of two rows in the upper slot reaches up. The newest is
   * flagged in the stage's color.
   */
  .slots {
    grid-area: 2 / 1;
    z-index: 2;
    display: grid;
    gap: 0.6rem;
    width: 100%;
    padding: 0 0.9rem 1.4rem;
    font-size: clamp(1.1875rem, 3.6vw, 1.6875rem);
  }
  .slot {
    display: grid;
    justify-items: center;
    min-height: 1.85em;
  }
  .slot:first-child {
    align-items: end;
  }
  .slot:last-child {
    align-items: start;
  }
  .slot > * {
    grid-area: 1 / 1;
  }
  .sizer {
    visibility: hidden;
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
    transition: box-shadow 220ms;
    animation: enter 140ms ease-out;
  }
  .line:not(.leaving) {
    box-shadow: inset 4px 0 0 var(--level);
  }
  /* Its words fade but its plate stays solid, so the picture's own text never shows through. */
  .line.leaving > :global(*) {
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

  /*
   * Each stage lands big in its fruit's color; the frenzy slams in. It keeps to the space above
   * the lines, and under them as it lands, so they can always be read.
   */
  .banner {
    grid-area: 1 / 1;
    z-index: 1;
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
  .banner.spike {
    animation: slam 2400ms var(--th-ease) forwards;
  }
  .banner.spike b {
    font-size: clamp(2.5rem, 11vw, 6rem);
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
  .message {
    max-width: 30rem;
    margin: 0;
    font-size: 1.125rem;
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

  /*
   * On a phone held sideways the picture takes the full height, and everything else stands in
   * the margins beside it: home and the score on one side, the controls on the other.
   */
  @media (orientation: landscape) and (max-height: 30rem) {
    .rush {
      --pad: 0.5rem;
      --margin: 5.25rem;
      --high: calc(var(--screen-height) - 2 * var(--pad) - 11px);
      --wide: min(var(--high) * 16 / 9, var(--screen-width) - 2 * var(--margin) - 4 * var(--pad));
      grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) var(--wide) minmax(0, 1fr);
      align-content: stretch;
      gap: 6px var(--pad);
      height: var(--screen-height);
      min-height: 0;
      padding: var(--pad);
    }
    .hud {
      display: contents;
    }
    .side,
    .rush > :global([data-part="next-line"]) {
      width: 100%;
      max-width: 7rem;
      margin-inline: auto;
    }
    .side {
      grid-row: 1 / -1;
      flex-direction: column;
      gap: 0.4rem;
    }
    .side.start {
      flex-wrap: nowrap;
      grid-column: 1;
    }
    .side.end {
      grid-column: 3;
    }
    .side > :global(.btn) {
      flex: none;
      width: 48px;
      height: 48px;
    }
    .grow {
      display: block;
      flex: 1;
    }
    .side > :global(.plate) {
      flex-direction: column;
      gap: 0.2rem;
      min-height: 0;
    }
    .tier {
      flex-direction: column;
      gap: 0.15rem;
      padding: 0;
      border: 0;
      font-size: 0.9375rem;
    }
    .track {
      grid-area: 1 / 2;
    }
    .track span {
      height: 5px;
    }
    .stage {
      grid-area: 2 / 2;
    }
    .media,
    .prompts .media {
      height: 100%;
    }
    .slots {
      gap: 0.3rem;
      padding: 0 0.5rem 0.5rem;
      font-size: clamp(1.125rem, 6.2dvh, 1.5rem);
    }
    .line {
      padding-block: 0.15em;
    }
    .slot {
      min-height: 1.65em;
    }
    .rush > :global([data-part="next-line"]) {
      grid-area: 2 / 3;
      align-self: end;
    }
    .hint {
      display: none;
    }
  }

  /* On a phone held sideways there is room above the lines for a few words at most. */
  @media (max-height: 30rem) {
    .card,
    .banner span {
      display: none;
    }
    .banner b,
    .banner.spike b {
      font-size: 1.75rem;
    }
    .strip {
      left: 0.75rem;
    }
  }

  @media (max-width: 35rem) {
    .hud {
      gap: 0.4rem;
    }
    .hud,
    .side.start {
      flex-wrap: nowrap;
    }
    /*
     * The bar stays on one row, even with a streak in it: smaller buttons, and no fruit, which
     * the banner has just named and the track below shows in color.
     */
    .side > :global(.btn) {
      flex: none;
      width: 48px;
      height: 48px;
    }
    .tier {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .line,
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
