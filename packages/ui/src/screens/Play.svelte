<!--
  The play screen: the clip, its subtitle line and the controls, with as little text as
  possible. The controller (lib/play/controller.ts) runs the game; this screen draws its
  state, passes on taps and keys, and announces feedback to screen readers.
-->
<script lang="ts">
  import Check from "@lucide/svelte/icons/check";
  import ChevronsRight from "@lucide/svelte/icons/chevrons-right";
  import House from "@lucide/svelte/icons/house";
  import Pause from "@lucide/svelte/icons/pause";
  import PlayIcon from "@lucide/svelte/icons/play";
  import SkipBack from "@lucide/svelte/icons/skip-back";
  import SkipForward from "@lucide/svelte/icons/skip-forward";
  import type { GameEventMap } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { createPlay, type PlayController, type PlayState } from "../lib/play/controller";
  import { SubtitleLine } from "../lib/play/line";
  import { namedAt, showsPicture, type Prepared } from "../lib/prepare";
  import { theme } from "../lib/theme";
  import { followCatches } from "../lib/tint";
  import { app } from "../lib/app";
  import Button from "../lib/ui/Button.svelte";
  import GameMenu from "../lib/ui/GameMenu.svelte";
  import ProgressDots from "../lib/ui/ProgressDots.svelte";
  import NextLine from "../lib/ui/NextLine.svelte";
  import MediaCover from "../lib/ui/MediaCover.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";
  import { presses, type Press } from "../lib/ui/presses";

  let {
    prepared,
    ondone,
    onback,
    onhome,
  }: {
    prepared: Extract<Prepared, { mode: "clips" }>;
    ondone: () => void;
    onback: () => void;
    onhome: () => void;
  } = $props();

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let lineElement: HTMLElement;
  let nextButton = $state<HTMLButtonElement>();
  let play: PlayController | undefined;
  let view = $state<PlayState>({
    mode: "ready",
    clip: 0,
    clips: 0,
    loading: true,
    needsTap: false,
    editing: false,
    waiting: false,
    held: false,
    error: null,
  });
  let said = $state("");

  const source = $derived(prepared.source);
  const video = $derived(showsPicture(source.media));
  /** What the clip being played comes from. */
  const story = $derived(namedAt(source, prepared.game.clips[view.clip]?.start ?? 0));
  const last = $derived(view.clip + 1 >= view.clips);
  /** Lines wait for the player, so the prompt to go on needs a place. */
  const prompts = $derived(
    prepared.game.clips.some((clip) => clip.lines.some((line) => line.pause === Infinity)),
  );
  const moving = $derived(view.mode === "playing" || view.mode === "stopped");

  /**
   * Say something to screen readers. What is said at the same moment (a catch and its fix)
   * is read together, and the same words twice are still read twice.
   */
  let saying: string[] = [];
  function say(text: string) {
    if (!saying.length)
      queueMicrotask(() => {
        const words = saying.join(" ");
        saying = [];
        said = "";
        void tick().then(() => (said = words));
      });
    saying.push(text);
  }

  function announce(events: PlayController["game"]["events"]) {
    const handlers: { [K in keyof GameEventMap]?: (e: GameEventMap[K]) => void } = {
      stop: (e) => say(e.line && !play?.game.stop?.locked ? m.say_stop() : m.say_stop_locked()),
      catch: (e) => say(e.rare ? m.say_rare() : m.say_catch()),
      fix: (e) => say(e.correct ? m.say_fix_right() : m.say_fix_wrong()),
      "wrong-spot": () => say(m.say_wrong_spot()),
      "false-alarm": () => say(m.say_false_alarm()),
      "too-late": () => say(m.say_too_late()),
      "nothing-chosen": () => say(m.say_nothing()),
      miss: () => say(m.say_miss()),
      "clip-end": () => say(m.say_clip_end()),
    };
    for (const [name, handler] of Object.entries(handlers))
      events.on(name as keyof GameEventMap, handler as never);
    return () => {
      for (const [name, handler] of Object.entries(handlers))
        events.off(name as keyof GameEventMap, handler as never);
    };
  }

  onMount(() => {
    const line = new SubtitleLine(lineElement, prepared.words);
    const controller = createPlay({
      prepared,
      players: app().players,
      mediaHost,
      line,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    const detachTheme = theme().attach(controller.game.events, stage);
    const quiet = announce(controller.game.events);
    const untint = followCatches(controller.game.events, document.documentElement);
    void controller.start();
    return () => {
      quiet();
      detachTheme();
      untint();
      controller.destroy();
    };
  });

  // Between clips, the Next button takes the focus, so Enter or Space moves on.
  $effect(() => {
    if (view.mode === "between") void tick().then(() => nextButton?.focus());
  });

  /** A tap on the subtitle while it plays stops on the tapped letter. */
  function tapLine(event: Press) {
    if (!play || view.mode !== "playing") return;
    event.preventDefault();
    const letter = (event.target as HTMLElement).closest<HTMLElement>("[data-i]");
    play.stop(letter ? Number(letter.dataset.i) : null);
  }

  const typing = (target: EventTarget | null) =>
    target instanceof HTMLElement &&
    (target.isContentEditable || target.localName === "input" || target.localName === "textarea");
  const onButton = (target: EventTarget | null) =>
    target instanceof HTMLElement && !!target.closest("button, a, summary");

  /** Home asks first, through the menu, unless nothing has been played yet. */
  const goHome = () =>
    view.error || (view.clip === 0 && view.mode === "ready") ? onhome() : play?.hold(true);

  function onkeydown(event: KeyboardEvent) {
    if (!play || view.held || event.isComposing || event.keyCode === 229) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    switch (event.key) {
      case " ":
        if (typing(event.target) || onButton(event.target)) return;
        event.preventDefault();
        play.toggle();
        break;
      case "Enter":
        if (onButton(event.target) && !typing(event.target)) return;
        event.preventDefault();
        if (view.waiting) play.goOn();
        else if (view.mode === "stopped") play.confirm();
        else if (view.mode === "between") void play.next();
        break;
      case "Escape":
        event.preventDefault();
        if (view.mode === "stopped") play.escape();
        else goHome();
        break;
      case "ArrowUp":
      case "ArrowDown":
        if (!moving) return;
        event.preventDefault();
        void (event.key === "ArrowUp" ? play.previousLine() : play.nextLine());
        break;
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="play" data-part="screen">
  <h1 class="sr-only">{source.title}</h1>
  <header class="bar">
    <Button variant="quiet" icon={House} label={m.menu_home()} onclick={goHome} />
    <ProgressDots total={view.clips} current={view.clip} />
    <span class="bar-end">
      <SoundToggle variant="quiet" />
      <Button
        variant="quiet"
        icon={ChevronsRight}
        label={m.play_skip()}
        disabled={view.mode === "ready" || view.mode === "done"}
        onclick={() => play?.skip()}
      />
    </span>
  </header>

  <div class="stage" class:prompts data-part="stage" bind:this={stage}>
    <div class="media" class:video data-part="media">
      <div class="host" bind:this={mediaHost}></div>
      {#if !video}
        <div class="card" aria-hidden="true">
          <p class="story">{story.title}</p>
          {#if story.byline}<p class="byline">{story.byline}</p>{/if}
        </div>
      {/if}
      <!-- A tap on the picture stops or plays. The Stop button does the same from the keyboard. -->
      <button
        class="tap-layer"
        tabindex="-1"
        aria-label={m.play_media_label()}
        onclick={() => play?.toggle()}
      ></button>
      <!-- In the subtitles' own language, so the browser picks fonts that suit its script. -->
      <p
        class="subtitle"
        lang={prepared.pack.language.code}
        bind:this={lineElement}
        {@attach presses({ down: tapLine })}
        class:editing={view.editing}
      ></p>

      {#if view.error}
        <div class="overlay" role="alert">
          <p class="message">{view.error}</p>
          <Button onclick={onback}>{m.play_error_back()}</Button>
        </div>
      {:else if view.needsTap || view.loading}
        <MediaCover
          ready={view.needsTap}
          quiet={!video || view.clip > 0}
          onstart={() => play?.tapToStart()}
        />
      {:else if view.mode === "between"}
        <div class="overlay">
          <p class="message big">{m.play_clip_done()}</p>
          <Button bind:element={nextButton} size="xl" onclick={() => play?.next()}>
            {last ? m.play_results() : m.play_next()}
          </Button>
        </div>
      {/if}
    </div>

    {#if prompts}<NextLine waiting={view.waiting} onnext={() => play?.goOn()} />{/if}

    <div class="controls" data-part="controls">
      <Button
        variant="secondary"
        icon={SkipBack}
        label={m.control_previous()}
        disabled={!moving}
        onclick={() => play?.previousLine()}
      />
      {#if view.mode === "stopped"}
        <Button size="lg" icon={PlayIcon} label={m.play_resume()} onclick={() => play?.resume()} />
      {:else}
        <Button
          size="lg"
          icon={Pause}
          label={m.control_stop()}
          disabled={view.mode !== "playing"}
          onclick={() => play?.stop()}
        />
      {/if}
      <Button
        variant="secondary"
        icon={SkipForward}
        label={m.control_next()}
        disabled={!moving}
        onclick={() => play?.nextLine()}
      />
      <Button
        variant="secondary"
        icon={Check}
        label={m.control_confirm()}
        disabled={!view.editing}
        onclick={() => play?.confirm()}
      />
    </div>
  </div>

  <p class="sr-only said" aria-live="assertive" aria-atomic="true">{said}</p>
</main>

<GameMenu
  open={view.held}
  end={m.play_quit()}
  onresume={() => play?.hold(false)}
  onend={() => play?.quit()}
  {onhome}
/>

<style>
  .play {
    display: grid;
    grid-template-rows: auto 1fr;
    min-height: 100dvh;
    padding: 0.5rem clamp(0.5rem, 3vw, 2rem) 1rem;
  }
  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    width: 100%;
    max-width: 56rem;
    margin-inline: auto;
  }
  .bar-end {
    display: flex;
    gap: 0.25rem;
  }
  .stage {
    display: grid;
    align-content: start;
    justify-items: center;
    gap: 1.25rem;
    width: 100%;
    max-width: 56rem;
    margin: 0.5rem auto 0;
  }

  .media {
    position: relative;
    display: grid;
    width: 100%;
    aspect-ratio: 16 / 9;
    max-height: 62dvh;
    place-items: center;
    overflow: hidden;
    user-select: none;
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
    padding: 0 1.5rem 18%;
    text-align: center;
  }
  .story {
    margin: 0;
    color: color-mix(in oklab, var(--level) 45%, white);
    font: 800 clamp(1.5rem, 6vw, 3rem) / 1.05 var(--th-font-heading);
    letter-spacing: -0.01em;
    opacity: 0.9;
  }
  .byline {
    margin: 0.4rem 0 0;
    color: #b9b0ca;
    font-size: clamp(1rem, 3vw, 1.25rem);
  }
  .tap-layer {
    position: absolute;
    inset: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  /* The line sits low on the picture, above the tap layer, and is tapped to stop. */
  .subtitle {
    position: absolute;
    bottom: 6%;
    z-index: 1;
    max-width: 92%;
    margin: 0;
    padding: 0.25em 0.6em;
    font-size: clamp(1.25rem, 4.2vw, 2rem);
    line-height: 1.35;
    text-align: center;
    white-space: pre-wrap;
    cursor: pointer;
    user-select: none;
  }
  .subtitle:global([data-empty]) {
    visibility: hidden;
  }
  .subtitle.editing {
    cursor: text;
    user-select: text;
    caret-color: var(--level);
    outline: 3px solid var(--level);
    outline-offset: 3px;
  }

  .overlay {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.25rem;
    padding: 1rem;
    background: rgb(12 10 18 / 0.72);
    text-align: center;
    animation: fade-in var(--th-motion) ease-out;
  }
  .message {
    max-width: 30rem;
    margin: 0;
    font-size: 1.125rem;
  }
  .message.big {
    font: 800 clamp(1.75rem, 6vw, 2.75rem) / 1 var(--th-font-heading);
  }
  @keyframes fade-in {
    from {
      opacity: 0;
    }
  }

  .controls {
    display: flex;
    align-items: center;
    gap: clamp(0.6rem, 3vw, 1.25rem);
  }

  /*
   * On a phone held sideways the picture takes the full height. The top bar becomes the margin on
   * one side of it, and the controls stand in the other, under the prompt to go on.
   */
  @media (orientation: landscape) and (max-height: 30rem) {
    .play {
      --pad: 0.5rem;
      --high: calc(var(--screen-height) - 2 * var(--pad));
      --wide: min(var(--high) * 16 / 9, var(--screen-width) - 11.5rem - 4 * var(--pad));
      grid-template: minmax(0, 1fr) / minmax(3.5rem, auto) auto;
      justify-content: center;
      gap: var(--pad);
      height: var(--screen-height);
      min-height: 0;
      padding: var(--pad);
    }
    .bar,
    .bar-end {
      flex-direction: column;
      justify-content: start;
      gap: 0.4rem;
      width: auto;
    }
    .bar-end {
      order: -1;
    }
    .bar > :global(.btn) {
      order: -2;
    }
    .bar > :global(.dots) {
      flex-direction: column;
    }
    .stage,
    .stage.prompts {
      grid-template: minmax(0, 1fr) auto / var(--wide) 7rem;
      justify-items: stretch;
      gap: 0.6rem var(--pad);
      height: 100%;
      margin: 0;
    }
    .media {
      grid-row: 1 / -1;
      height: 100%;
      max-height: none;
      aspect-ratio: auto;
    }
    .subtitle {
      bottom: 0.6rem;
      font-size: clamp(1.25rem, 7dvh, 1.75rem);
    }
    .stage > :global([data-part="next-line"]) {
      grid-area: 1 / 2;
      align-self: end;
    }
    .controls {
      grid-area: 2 / 2;
      display: grid;
      grid-template-columns: 1fr 1fr;
      justify-items: center;
      gap: 0.4rem;
    }
    /* Back and forward above, then Stop and Confirm. */
    .controls > :global(:nth-child(3)) {
      order: -1;
    }
    .controls > :global(:first-child) {
      order: -2;
    }
    .controls > :global(.btn),
    .bar > :global(.btn),
    .bar-end > :global(.btn) {
      width: 50px;
      height: 50px;
    }
  }

  /* On a phone held upright, the controls sit low, within reach of a thumb. */
  @media (max-width: 40rem) and (orientation: portrait) {
    .stage {
      grid-template-rows: auto 1fr;
    }
    .stage.prompts {
      grid-template-rows: auto auto 1fr;
    }
    .controls {
      align-self: end;
      padding-bottom: max(1.5rem, env(safe-area-inset-bottom));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .overlay {
      animation: none;
    }
  }
</style>
