<!--
  Reporting subtitles that look wrong. The player picks whole lines, or just the wrong text in
  them, may hear each line again to be sure, and reads what will happen before anything is sent.
  Draw it to open it; it calls `onclose` once it is done with.
-->
<script lang="ts">
  import AudioLines from "@lucide/svelte/icons/audio-lines";
  import Flag from "@lucide/svelte/icons/flag";
  import { chars, type Language, markUnitOf, type Range, type WordFinder } from "@typo-hero/core";
  import { onMount } from "svelte";
  import { m } from "../../paraglide/messages.js";
  import { app } from "../app";
  import type { SourceLine } from "../cards";
  import { createListener } from "../play/listen";
  import { charAt, type CharBox } from "../play/marking";
  import { showsPicture, type Source } from "../prepare";
  import { reportLines, type Reported, stretchesOf } from "../report-line";
  import Button from "./Button.svelte";
  import { presses, type Press } from "./presses";
  import ReportNote from "./ReportNote.svelte";

  interface Props {
    source: Source;
    /** The lines to pick from, in order. A hidden part is an answer the player does not have yet. */
    lines: readonly (SourceLine & { hidden?: readonly Range[] })[];
    /** The line to start on, already picked, or null for none. */
    picked: number | null;
    words: WordFinder;
    language: Language;
    onclose: () => void;
  }
  let { source, lines, picked, words, language, onclose }: Props = $props();
  const lang = $derived(language.code);

  /** What each line's pick is: null for none, or the characters picked, where none means all. */
  let picks = $state.raw<(ReadonlySet<number> | null)[]>([]);
  let sending = $state(false);
  let reported = $state.raw<Reported | null>(null);

  let dialog: HTMLDialogElement;
  let list = $state<HTMLElement>();
  let host = $state<HTMLElement>();
  onMount(() => {
    picks = lines.map((_, i) => (i === picked ? new Set<number>() : null));
    dialog.showModal();
    if (picked !== null) list?.children[picked]?.scrollIntoView({ block: "nearest" });
  });

  const letters = $derived(
    lines.map(({ text, hidden = [] }) =>
      chars(text).map((ch, i) => (hidden.some(({ from, to }) => from <= i && i < to) ? "○" : ch)),
    ),
  );
  const chosen = $derived(picks.some((pick) => pick));
  const pick = (line: number, to: ReadonlySet<number> | null) =>
    (picks = picks.map((now, i) => (i === line ? to : now)));

  // ---- Hearing a line ---------------------------------------------------------------------

  let hearing = $state<number | null>(null);
  let unheard = $state(false);
  let listened = $state(false);
  // svelte-ignore state_referenced_locally
  const ear = createListener(source.media, () => {
    if (!ear.playing) hearing = null;
  });
  onMount(() => () => ear.destroy());
  const audible = $derived(source.media.kind !== "none");
  const picture = $derived(showsPicture(source.media));

  async function hear(line: number) {
    hearing = line;
    listened = true;
    unheard = false;
    const heard = await ear.hear(host!, lines[line]!.at);
    if (heard) return;
    unheard = true;
    hearing = null;
  }

  // ---- Picking text -----------------------------------------------------------------------

  interface Drag {
    from: number;
    boxes: CharBox[];
    before: ReadonlySet<number> | null;
    /** The first character was picked already, so the drag clears. */
    clears: boolean;
    moved: boolean;
  }

  /** What a tap on a character is about: its word, or just itself where characters are counted. */
  function tapped(line: number, i: number): Range {
    const word =
      markUnitOf(language) === "word" &&
      words(lines[line]!.text).find(({ from, to }) => from <= i && i < to);
    return word || { from: i, to: i + 1 };
  }

  /** A tap picks a word or a character, or lets it go. A drag does so for just what it passes. */
  function picking(line: number) {
    let drag: Drag | null = null;
    const set = ({ from, to }: Range) => {
      const before = [...(drag!.before ?? [])];
      const passed = Array.from({ length: to - from }, (_, i) => from + i);
      const next = new Set(
        drag!.clears ? before.filter((i) => i < from || i >= to) : [...before, ...passed],
      );
      pick(line, next.size ? next : null);
    };
    const charNear = (boxes: CharBox[], { clientX, clientY }: Press) =>
      charAt(boxes, clientX, clientY);
    return presses({
      down(event) {
        const text = list!.querySelector(`[data-report="${line}"]`)!;
        const boxes = [...text.querySelectorAll("span")].map((span, i): CharBox => {
          const { left, right, top, bottom } = span.getBoundingClientRect();
          return { left, right, top, bottom, space: !letters[line]![i]!.trim() };
        });
        const from = charNear(boxes, event);
        const before = picks[line]!;
        drag =
          from === null ? null : { from, boxes, before, clears: !!before?.has(from), moved: false };
      },
      move(event) {
        if (!drag) return;
        const to = charNear(drag.boxes, event);
        if (to === null || (to === drag.from && !drag.moved)) return;
        drag.moved = true;
        set({ from: Math.min(drag.from, to), to: Math.max(drag.from, to) + 1 });
      },
      up(canceled) {
        if (!drag) return;
        const { from } = drag;
        if (canceled) pick(line, drag.before);
        else if (!drag.moved) set(tapped(line, from));
        drag = null;
      },
    });
  }

  async function send() {
    sending = true;
    ear.stop();
    const wrong = lines.flatMap(({ text, at }, i) =>
      picks[i] ? [{ text, at, parts: stretchesOf(picks[i]) }] : [],
    );
    reported = await reportLines(source, wrong);
    sending = false;
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="report-heading"
  aria-describedby="report-note"
  {onclose}
  onclick={(event) => {
    if (event.target === dialog) dialog.close();
  }}
>
  <div class="panel">
    <h2 id="report-heading">{m.report_title()}</h2>
    {#if !reported}
      <p>{m.report_pick()}</p>
      {#if audible}
        <!-- Audio plays unseen; a video shows, as video sites require. -->
        <div class={["player", listened && picture && source.media.kind]} aria-hidden="true">
          <div class="host" bind:this={host}></div>
        </div>
      {/if}
      <ol bind:this={list} aria-label={m.report_lines()}>
        {#each lines as _, i (i)}
          {@const now = picks[i] ?? null}
          <li class:picked={now} class:whole={now && !now.size} class:hearing={hearing === i}>
            {#if audible}
              <button
                type="button"
                aria-label={m.report_hear({ text: letters[i]!.join("") })}
                title={m.last_word_hear_line()}
                onclick={() => hear(i)}
              >
                <AudioLines size={18} aria-hidden="true" />
              </button>
            {/if}
            <!-- One span to a character, on one line, since the space between tags would show. -->
            <!-- prettier-ignore -->
            <p {lang} data-report={i} {@attach picking(i)}>{#each letters[i]! as ch, k (k)}<span class:on={now?.has(k)}>{ch}</span>{/each}</p>
            <input
              type="checkbox"
              aria-label={m.report_whole({ text: letters[i]!.join("") })}
              checked={!!now}
              onchange={(event) => pick(i, event.currentTarget.checked ? new Set() : null)}
            />
          </li>
        {/each}
      </ol>
      {#if unheard}<p role="status">{m.report_unheard()}</p>{/if}
    {/if}
    <div class="outcome">
      <ReportNote {reported} early={lines.some((line) => line.hidden?.length)} />
    </div>
    <div class="foot">
      {#if reported}
        <Button onclick={() => dialog.close()}>{m.report_done()}</Button>
      {:else}
        <p class="note" id="report-note">{app().report?.note ?? m.report_note()}</p>
        <Button variant="secondary" onclick={() => dialog.close()}>{m.report_cancel()}</Button>
        <Button icon={Flag} disabled={!chosen || sending} onclick={send}>
          {app().report ? m.report_send() : m.report_copy()}
        </Button>
      {/if}
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(34rem, calc(100vw - 1rem));
    max-height: calc(100dvh - 1rem);
    padding: 0;
    overflow: hidden;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 1.4);
    background: var(--th-surface);
    color: var(--th-text);
    box-shadow: var(--th-shadow);
  }
  dialog[open] {
    display: grid;
    grid-template-rows: minmax(0, 1fr);
    animation: arrive 200ms var(--th-ease);
  }
  dialog::backdrop {
    background: rgb(10 8 16 / 0.6);
    backdrop-filter: blur(8px);
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.95);
    }
  }
  /*
   * Only the lines scroll, so what happens next and the buttons stay in view. All of it scrolls
   * just where a video leaves no room for them.
   */
  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-height: 0;
    overflow-y: auto;
    padding: 1rem 1.1rem;
  }
  .panel > :not(ol) {
    flex: none;
  }
  h2 {
    margin: 0;
    font: 800 1.5rem/1.1 var(--th-font-heading);
  }
  p {
    margin: 0;
  }
  ol {
    display: grid;
    gap: 0.3rem;
    min-height: 4rem;
    margin: 0;
    padding: 2px;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.25rem;
    padding: 0.1rem 0.5rem 0.1rem 0.1rem;
    border: 2px solid transparent;
    border-radius: calc(var(--th-radius) * 0.6);
    background: var(--th-raised);
  }
  li.picked {
    border-color: var(--level);
  }
  li.whole {
    background: color-mix(in oklab, var(--level) 24%, var(--th-raised));
  }
  li > p {
    grid-column: 2;
    padding: 0.4rem 0.25rem;
    font: 700 1.125rem/1.7 var(--th-font-subtitle);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
    cursor: pointer;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  li > p .on {
    background: color-mix(in oklab, var(--level) 50%, var(--th-raised));
  }
  li > button {
    display: grid;
    place-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--th-text);
    cursor: pointer;
  }
  @media (hover: hover) {
    li > button:hover {
      background: color-mix(in oklab, var(--th-text) 9%, transparent);
    }
  }
  li.hearing > button {
    background: var(--level);
    color: var(--on-level);
  }
  li > button:focus-visible,
  input:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: -1px;
  }
  input {
    width: 1.5rem;
    height: 1.5rem;
    margin: 0.4rem;
    accent-color: var(--level);
    cursor: pointer;
  }
  .player {
    position: relative;
    height: 0;
    overflow: hidden;
  }
  .player.url,
  .player.hosted {
    align-self: center;
    height: min(9.5rem, 24dvh);
    aspect-ratio: 16 / 9;
    border-radius: calc(var(--th-radius) * 0.6);
    background: #000;
  }
  /* YouTube asks for a player of at least 200 pixels each way. */
  .player.hosted {
    height: 200px;
    max-width: 100%;
  }
  .host {
    position: absolute;
    inset: 0;
  }
  .outcome:not(:has(p)) {
    display: none;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.6rem;
  }
  .note {
    flex: 1 0 100%;
    color: var(--th-muted);
    font-size: 0.9375rem;
    line-height: 1.4;
  }
  /* On a phone held sideways there is little height, so everything draws in. */
  @media (max-height: 30rem) {
    dialog {
      width: min(44rem, calc(100vw - 1rem));
    }
    .panel {
      gap: 0.35rem;
      padding: 0.6rem 0.8rem;
    }
    h2 {
      font-size: 1.25rem;
    }
    .foot {
      flex-wrap: nowrap;
      align-items: center;
    }
    .note {
      flex: 1 1 0;
      font-size: 0.875rem;
      line-height: 1.25;
    }
    .player.url {
      height: 5rem;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
</style>
