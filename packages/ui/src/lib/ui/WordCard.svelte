<!--
  A word looked up: how it is read, and what it means. It floats above the word, or under it where
  there is no room, and takes no presses, so the player can go on to the next word through it.
-->
<script lang="ts">
  import type { Gloss } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import type { Box } from "../play/marking";

  interface Props {
    gloss: Gloss;
    /** Where the word is on the page. */
    at: Box;
    /** Whose dictionary it is. */
    source: string;
    lang: string;
  }
  let { gloss, at, source, lang }: Props = $props();

  /** The meanings shown for the word as it is read here, and for each other way to read it. */
  const FIRST = 4;
  const OTHER = 1;
  /** The other readings shown. */
  const READINGS = 2;
  /** Between the card and its word, and the card and the edge of the screen, in pixels. */
  const GAP = 8;

  const shown = $derived(
    gloss.readings.slice(0, 1 + READINGS).map(({ reading, senses }, i) => {
      const some = senses.slice(0, i ? OTHER : FIRST);
      return { reading, senses: some, more: senses.length - some.length };
    }),
  );

  let width = $state(0);
  let height = $state(0);
  let screen = $state({ width: 0, height: 0 });
  const left = $derived(
    Math.max(GAP, Math.min((at.left + at.right - width) / 2, screen.width - width - GAP)),
  );
  const top = $derived.by(() => {
    const above = at.top - height - GAP;
    return above >= GAP ? above : Math.min(at.bottom + GAP, screen.height - height - GAP);
  });
</script>

<svelte:window bind:innerWidth={screen.width} bind:innerHeight={screen.height} />

<div
  class="word"
  data-part="word"
  style:left="{left}px"
  style:top="{top}px"
  bind:offsetWidth={width}
  bind:offsetHeight={height}
>
  <p class="head">
    <b {lang}>{gloss.text}</b>
    {#if gloss.reading}<span class="reading">{gloss.reading}</span>{/if}
  </p>
  {#each shown as { reading, senses, more }, i (i)}
    {#if i}<p class="other">{reading}</p>{/if}
    <ul>
      {#each senses as { kind, text }, k (k)}
        <li>
          {#if kind}<i>{kind}</i>{/if}
          {text}
        </li>
      {/each}
      {#if more && !i}<li class="more">{m.word_more({ count: more })}</li>{/if}
    </ul>
  {:else}
    <p class="none">{m.word_none()}</p>
  {/each}
  <p class="source">{source}</p>
</div>

<style>
  .word {
    position: fixed;
    z-index: 20;
    width: max-content;
    max-width: min(22rem, calc(100vw - 16px));
    max-height: calc(100dvh - 16px);
    padding: 0.6rem 0.8rem 0.5rem;
    overflow: hidden;
    border: 2px solid var(--level);
    border-radius: calc(var(--th-radius) * 0.75);
    background: #0c0a12;
    color: white;
    font: 0.9375rem/1.35 var(--th-font);
    pointer-events: none;
    box-shadow: var(--th-shadow);
    animation: arrive 120ms ease-out;
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }
  p,
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.6rem;
    margin-bottom: 0.2rem;
  }
  .head b {
    font: 700 1.5rem/1.3 var(--th-font-subtitle);
  }
  .reading {
    color: color-mix(in oklab, var(--level) 55%, white);
    font-weight: 700;
    font-size: 1.0625rem;
  }
  li {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  li + li {
    margin-top: 0.2rem;
  }
  i,
  .more,
  .none,
  .source {
    color: #b9b0ca;
  }
  .other {
    margin-top: 0.35rem;
    padding-top: 0.35rem;
    border-top: 1px solid rgb(255 255 255 / 0.18);
    font-weight: 700;
  }
  .source {
    font-size: 0.8125rem;
    text-align: end;
  }
  @media (prefers-reduced-motion: reduce) {
    .word {
      animation: none;
    }
  }
</style>
