<!--
  The Hunt screen: the page number, its typos as fruits to fill, the clock, and a page of
  lines. The narration reads the page on its own. Clicking a line's words edits it in place, with the
  clicked word selected; a click in the space just above or below the words picks the nearest
  one. Enter saves and Esc cancels. Clicking a line's time, or beside its text, plays the
  narration from it, and Space pauses or plays the narration.
-->
<script lang="ts">
  import House from "@lucide/svelte/icons/house";
  import Pause from "@lucide/svelte/icons/pause";
  import PlayIcon from "@lucide/svelte/icons/play";
  import { chars, tapAt, type GameEventMap, type HuntResult } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { createHuntPlay, type HuntPlay, type HuntState } from "../lib/play/hunt";
  import { nearestLetter } from "../lib/play/nearest";
  import { showsPicture, type Prepared } from "../lib/prepare";
  import { theme } from "../lib/theme";
  import { followCatches } from "../lib/tint";
  import { app } from "../lib/app";
  import Button from "../lib/ui/Button.svelte";
  import GameMenu from "../lib/ui/GameMenu.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import LineText from "../lib/ui/LineText.svelte";
  import MediaCover from "../lib/ui/MediaCover.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";

  interface Props {
    prepared: Extract<Prepared, { mode: "hunt" }>;
    ondone: (result: HuntResult) => void;
    onback: () => void;
    onhome: () => void;
  }
  let { prepared, ondone, onback, onhome }: Props = $props();

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let play: HuntPlay | undefined;
  let view = $state<HuntState>({
    loading: true,
    needsTap: false,
    error: null,
    time: 45,
    share: 0.75,
    page: 0,
    rows: [],
    slots: [],
    reading: null,
    listening: true,
    cleared: false,
    held: false,
  });
  let editing = $state<{ number: number; text: string } | null>(null);
  let area = $state<HTMLTextAreaElement>();
  let said = $state("");

  const source = $derived(prepared.source);
  const lang = $derived(prepared.pack.language.code);

  function say(text: string) {
    said = "";
    void tick().then(() => (said = text));
  }

  function listen(events: HuntPlay["hunt"]["events"]) {
    const hit = (e: GameEventMap["hit"]) => say(e.rare ? m.say_rare() : m.hunt_say_fixed());
    const wrong = () => say(m.hunt_say_wrong());
    events.on("hit", hit);
    events.on("wrong-tap", wrong);
    return () => {
      events.off("hit", hit);
      events.off("wrong-tap", wrong);
    };
  }

  onMount(() => {
    const controller = createHuntPlay({
      prepared,
      players: app().players,
      mediaHost,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    const detachTheme = theme().attach(controller.hunt.events, stage);
    const quiet = listen(controller.hunt.events);
    const untint = followCatches(controller.hunt.events, document.documentElement);
    void controller.start();
    return () => {
      quiet();
      detachTheme();
      untint();
      controller.destroy();
    };
  });

  /** The page changed: close any line still open. */
  const page = $derived(view.page);
  $effect(() => {
    void page;
    editing = null;
  });

  const clock = (seconds: number) => {
    const s = Math.floor(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  /** Open a line for editing, with the clicked word selected (or the caret at a gap). */
  async function open(number: number, index: number) {
    const row = view.rows[number];
    if (!row || row.result) return;
    if (editing) await save();
    const text = view.rows[number]!.text.replace(/\s/g, " ");
    editing = { number, text };
    await tick();
    if (!area) return;
    area.focus();
    const reach = tapAt(text, index, prepared.words);
    const units = (n: number) => chars(text).slice(0, n).join("").length;
    if (reach && !reach.gap) area.setSelectionRange(units(reach.from), units(reach.to));
    else area.setSelectionRange(units(index), units(index));
    size();
  }

  /** Close the open line and judge it, once the line is back on the page for the feedback. */
  async function save() {
    const open = editing;
    if (!open || !area) return;
    const text = area.value;
    editing = null;
    await tick();
    play?.submit(open.number, text);
  }

  function cancel() {
    editing = null;
  }

  function size() {
    if (!area) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  }

  /**
   * The letter a click on a line means: the one under the pointer, or the nearest one when the
   * click lands in the space around the words. Null when the click missed the line.
   */
  function letterAt(event: MouseEvent): number | null {
    const target = event.target as HTMLElement;
    const letter = target.closest<HTMLElement>("[data-i]");
    if (letter) return Number(letter.dataset.i);
    const line = target.closest<HTMLElement>(".line");
    if (!line) return null;
    const boxes = [...line.querySelectorAll<HTMLElement>("[data-i]")].map((span) => {
      const { left, right, top, bottom } = span.getBoundingClientRect();
      return { index: Number(span.dataset.i), left, right, top, bottom };
    });
    return nearestLetter(boxes, event.clientX, event.clientY);
  }

  /** A click on a line, or the space around its words, edits it; beside it plays it. */
  function clickRow(event: MouseEvent, number: number) {
    // The row's own button plays its line.
    if (!play || (event.target as Element).closest(".time")) return;
    // The open line handles its own clicks: they move the caret or the selection.
    if (editing?.number === number) return;
    const row = view.rows[number];
    const index = row && !row.result ? letterAt(event) : null;
    if (index !== null) void open(number, index);
    else {
      if (editing) void save();
      void play.hear(number);
    }
  }

  /** Keep the open line open when its own row is pressed outside the text box. */
  function pressRow(event: MouseEvent, number: number) {
    if (editing?.number === number && !(event.target as HTMLElement).closest("textarea")) {
      event.preventDefault();
    }
  }

  /** Home asks first, through the menu, unless nothing has been played yet. */
  const goHome = () => (view.error || view.loading || view.needsTap ? onhome() : play?.hold(true));

  function onkeydown(event: KeyboardEvent) {
    if (!play || view.held || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target?.localName === "textarea" || target?.closest?.("button, a")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      goHome();
    } else if (event.key === " ") {
      event.preventDefault();
      if (view.needsTap) void play.tapToStart();
      else play.toggleListening();
    }
  }

  function areaKeys(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      void save();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  }
</script>

<svelte:window {onkeydown} />

<main class="hunt" data-part="screen">
  <h1 class="sr-only">{m.mode_hunt()}</h1>
  <header class="hud">
    <Button variant="secondary" icon={House} label={m.menu_home()} onclick={goHome} />
    <span class="tier">{m.hunt_page({ number: view.page + 1 })}</span>
    <span
      class="slots"
      role="img"
      aria-label={m.hunt_slots({
        found: view.slots.filter((s) => s.state !== "hidden").length,
        total: view.slots.length,
      })}
    >
      {#each view.slots as slot, i (`${view.page}-${i}`)}
        <span class={["slot", slot.state]}><Fruit level={slot.level} size={34} /></span>
      {/each}
    </span>
    <span
      class="clock"
      class:low={view.time < 10}
      role="timer"
      aria-label={m.hunt_time({ time: clock(view.time) })}
    >
      <i style:width={`${view.share * 100}%`}></i>
    </span>
    <b class="seconds" aria-hidden="true">{clock(view.time)}</b>
    <span class="grow"></span>
    <SoundToggle />
    <Button
      variant="secondary"
      icon={view.listening ? Pause : PlayIcon}
      label={view.listening ? m.hunt_listen_pause() : m.hunt_listen_play()}
      onclick={() => play?.toggleListening()}
    />
  </header>

  <div class="stage" data-part="stage" bind:this={stage}>
    <!-- Audio plays unseen; a video shows above the page, as video sites require. -->
    <div
      class="host"
      class:picture={showsPicture(source.media)}
      bind:this={mediaHost}
      aria-hidden="true"
    ></div>
    <p class="page-title">
      {source.title} · {m.hunt_page({ number: view.page + 1 })}
    </p>
    <ol class="page" class:cleared={view.cleared}>
      {#each view.rows as row (`${view.page}-${row.number}`)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <li
          class={["row", row.result]}
          class:reading={view.reading === row.number}
          onclick={(e) => clickRow(e, row.number)}
          onmousedown={(e) => pressRow(e, row.number)}
        >
          <button
            type="button"
            class="time"
            aria-label={m.hunt_hear({ time: clock(row.start) })}
            onclick={() => void play?.hear(row.number)}
          >
            <PlayIcon size={14} aria-hidden="true" />{clock(row.start)}
          </button>
          {#if editing?.number === row.number}
            <span class="editor">
              <textarea
                bind:this={area}
                rows="1"
                value={editing.text}
                spellcheck="false"
                autocapitalize="off"
                aria-label={m.hunt_edit_label()}
                {lang}
                oninput={size}
                onkeydown={areaKeys}
                onblur={() => void save()}></textarea>
              <span class="edit-hint">{m.hunt_edit_hint()}</span>
            </span>
          {:else if row.result}
            <p class="line" data-part="subtitle" data-line={row.number} {lang}>
              <LineText text={row.text} marks={row.marks} words={prepared.words} />
            </p>
          {:else}
            <!-- Enter opens the line from the keyboard; a click opens it at the word clicked. -->
            <div
              class="line"
              data-part="subtitle"
              data-line={row.number}
              {lang}
              tabindex="0"
              role="button"
              aria-label={m.hunt_line_label({ text: row.text })}
              onkeydown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void open(row.number, 0);
                }
              }}
            >
              <LineText text={row.text} marks={row.marks} words={prepared.words} />
            </div>
          {/if}
        </li>
      {/each}
    </ol>

    {#if view.error}
      <div class="overlay" role="alert">
        <p class="message">{view.error}</p>
        <Button onclick={onback}>{m.play_error_back()}</Button>
      </div>
    {:else if view.needsTap || view.loading}
      <MediaCover
        ready={view.needsTap}
        quiet={!showsPicture(source.media)}
        onstart={() => play?.tapToStart()}
      />
    {/if}
  </div>

  <p class="hint">{m.hunt_hint()}</p>
  <p class="sr-only" aria-live="assertive" aria-atomic="true">{said}</p>
</main>

<GameMenu
  open={view.held}
  end={m.hunt_end()}
  onresume={() => play?.hold(false)}
  onend={() => play?.quit()}
  {onhome}
/>

<style>
  .hunt {
    display: grid;
    align-content: start;
    gap: 0.75rem;
    min-height: 100dvh;
    padding: 0.5rem clamp(0.5rem, 3vw, 2rem) 1rem;
  }
  .hunt > :not(:global(.sr-only)) {
    width: 100%;
    max-width: 52rem;
    margin-inline: auto;
  }
  .hud {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  .grow {
    flex: 1;
  }
  /* On a phone, the clock takes a row of its own under the buttons. */
  @media (max-width: 40rem) {
    .hud {
      column-gap: 0.4rem;
    }
    /* The page names itself below, so the buttons and typos fit on one row. */
    .tier {
      display: none;
    }
    .clock {
      order: 1;
      flex-basis: calc(100% - 3.5rem);
    }
    .seconds {
      order: 2;
    }
  }
  .tier {
    padding: 0.35rem 0.9rem;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1.125rem var(--th-font-heading);
  }
  .slots {
    display: inline-flex;
    gap: 0.15rem;
  }
  .slot {
    display: inline-flex;
    transition: filter var(--th-motion);
  }
  .slot.hidden {
    filter: grayscale(1) opacity(0.3);
  }
  .slot.found {
    filter: saturate(0.4) opacity(0.7);
  }
  .clock {
    position: relative;
    flex: 1;
    min-width: 5rem;
    height: 1rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--th-line) 25%, transparent);
    overflow: hidden;
  }
  .clock i {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--level);
    transition: width 300ms linear;
  }
  .clock.low i {
    background: var(--th-bad);
    animation: low 500ms ease-in-out infinite alternate;
  }
  @keyframes low {
    to {
      opacity: 0.5;
    }
  }
  .seconds {
    min-width: 2.75rem;
    font: 800 1.125rem var(--th-font-heading);
    font-variant-numeric: tabular-nums;
  }

  /* A page of script: ink on paper, raised from the table. */
  .stage {
    position: relative;
    padding: 0.875rem 0.75rem;
    border: 2px solid color-mix(in oklab, var(--th-line) 30%, transparent);
    border-radius: var(--th-radius);
    background: var(--th-surface);
    box-shadow: var(--th-shadow);
  }
  .host {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }
  .host.picture {
    position: relative;
    width: min(100%, 26rem);
    height: auto;
    min-height: 200px;
    aspect-ratio: 16 / 9;
    margin: 0 auto 0.75rem;
    border-radius: calc(var(--th-radius) * 0.6);
    background: #000;
  }
  /* Too narrow for 200px of height in this shape. */
  @media (max-width: 26rem) {
    .host.picture {
      height: 200px;
      aspect-ratio: auto;
    }
  }
  .page-title {
    margin: 0 0 0.5rem 0.25rem;
    color: var(--th-muted);
  }
  /* The rows meet with no gap, so every click on the page lands on a line. */
  .page {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
    transition: opacity 300ms;
  }
  .page.cleared {
    opacity: 0.55;
  }
  .row {
    display: grid;
    grid-template-columns: 4.25rem minmax(0, 1fr);
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.2rem;
    border-radius: calc(var(--th-radius) * 0.6);
    cursor: pointer;
    transition: background var(--th-motion);
  }
  .row.reading {
    background: color-mix(in oklab, var(--level) 18%, transparent);
  }
  .time {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    padding: 0.3rem 0.4rem;
    border: 0;
    border-radius: 0.5rem;
    background: none;
    color: var(--th-muted);
    font: 600 0.9rem var(--th-font);
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .time:hover {
    color: var(--th-text);
  }
  .time:focus-visible,
  .line:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: 2px;
  }
  /* The lines are printed on the page, so they drop the theme's dark plate. Their padding
     fills the row from top to bottom, so a click just above or below the words opens the line. */
  .line {
    justify-self: start;
    margin: 0;
    padding: calc(0.375rem + 0.15em) 0.3em;
    background: none;
    color: var(--th-text);
    font-size: clamp(1.0625rem, 3vw, 1.3125rem);
    line-height: 1.35;
    white-space: pre-wrap;
    cursor: text;
  }
  .line :global([data-word]) {
    border-radius: 5px;
  }
  @media (hover: hover) {
    .row:not(.fixed, .found) .line :global([data-word]:hover) {
      background: color-mix(in oklab, var(--level) 25%, transparent);
    }
  }
  .line span {
    position: relative;
  }
  .row.fixed .line,
  .row.found .line {
    cursor: default;
  }
  .row.fixed .line {
    box-shadow: inset 4px 0 0 var(--level);
  }
  .row.found .line {
    box-shadow: inset 4px 0 0 color-mix(in oklab, var(--level) 45%, var(--th-muted));
  }
  .editor {
    display: grid;
    gap: 0.2rem;
    padding-block: 0.375rem;
  }
  textarea {
    width: 100%;
    padding: 0.2em 0.6em;
    border: 3px solid var(--level);
    border-radius: 0.5rem;
    background: var(--th-bg);
    color: var(--th-text);
    font: 700 clamp(1.0625rem, 3vw, 1.3125rem) / 1.35 var(--th-font-subtitle);
    word-spacing: 0.1em;
    resize: none;
    overflow: hidden;
  }
  textarea:focus {
    outline: none;
  }
  .edit-hint {
    color: var(--th-muted);
    font-size: 0.875rem;
  }

  .overlay {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    border-radius: inherit;
    background: rgb(12 10 18 / 0.72);
    color: white;
    text-align: center;
  }
  /* A page is taller than a phone, so what covers it speaks from the top. */
  .stage > :global(.loading),
  .stage > :global(.ready) {
    place-content: start center;
    padding-top: 6rem;
  }
  .message {
    max-width: 30rem;
    margin: 0;
  }
  .hint {
    margin-block: 0;
    color: var(--th-muted);
    text-align: center;
  }

  /* On a phone held sideways the picture stays put beside the page, which alone may scroll. */
  @media (orientation: landscape) and (max-height: 30rem) {
    .hunt {
      grid-template-rows: auto minmax(0, 1fr);
      align-content: stretch;
      gap: 0.4rem;
      height: var(--screen-height);
      min-height: 0;
      padding: 0.4rem 0.75rem;
    }
    .hunt > :not(:global(.sr-only)) {
      max-width: 64rem;
    }
    .hud {
      flex-wrap: nowrap;
    }
    .hud > :global(.btn) {
      flex: none;
      width: 46px;
      height: 46px;
    }
    .stage {
      display: grid;
      padding: 0.4rem 0.6rem;
    }
    .stage:has(> .picture) {
      grid-template-columns: minmax(200px, 2fr) 3fr;
      gap: 0.6rem;
    }
    .host.picture {
      align-self: center;
      width: 100%;
      margin: 0;
    }
    .page {
      align-content: safe center;
      min-height: 0;
      overflow-y: auto;
    }
    .row {
      grid-template-columns: 3.5rem minmax(0, 1fr);
    }
    .line {
      padding-block: 0.25rem;
      font-size: 1.0625rem;
    }
    .page-title,
    .hint {
      display: none;
    }
    .stage > :global(.loading),
    .stage > :global(.ready) {
      place-content: center;
      padding-top: 0;
    }
  }
</style>
