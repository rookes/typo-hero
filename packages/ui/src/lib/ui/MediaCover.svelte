<!--
  Covers media until it plays, so a website's own buttons and spinners never show. While it
  loads, the lines of a subtitle fill in; once it is ready there is a button to start it. It
  fades away as the media starts. A player that is held up, as by an ad, comes in front of it
  (see [data-front] in base.css). `quiet` leaves the media in view, for a wait part-way through.
-->
<script lang="ts">
  import Play from "@lucide/svelte/icons/play";
  import { onMount } from "svelte";
  import { fade } from "svelte/transition";
  import { m } from "../../paraglide/messages.js";
  import Button from "./Button.svelte";

  interface Props {
    /** The media is ready, and waits for the player to start it. */
    ready: boolean;
    onstart: () => void;
    quiet?: boolean;
  }
  let { ready, onstart, quiet = false }: Props = $props();

  /** Say so when a wait is long. */
  const LONG = 7000;
  let long = $state(false);
  let button = $state<HTMLButtonElement>();

  onMount(() => {
    const timer = setTimeout(() => (long = true), LONG);
    return () => clearTimeout(timer);
  });
  // Ready for Enter or Space, unless the player is busy elsewhere, such as in a text box.
  $effect(() => {
    if (button && document.activeElement === document.body) button.focus({ preventScroll: true });
  });

  /** The words of a two-line subtitle, by their widths. */
  const LINES = [
    [2.6, 1.5, 3.4],
    [1.9, 3, 1.3],
  ];
</script>

<div
  class={["overlay", ready ? "ready" : "loading", quiet && "quiet"]}
  role={ready ? undefined : "status"}
  out:fade={{ duration: 260 }}
>
  {#if ready}
    <Button bind:element={button} size="lg" icon={Play} data-press="start" onclick={onstart}>
      {m.play_tap()}
    </Button>
  {:else}
    <div class="loader" data-part="loader" aria-hidden="true">
      {#each LINES as words, line (line)}
        <div>
          {#each words as width, word (word)}
            <span style:width="{width}rem" style:--i={line * words.length + word}><i></i></span>
          {/each}
        </div>
      {/each}
    </div>
    <p>{long ? m.play_loading_slow() : m.play_loading()}</p>
  {/if}
</div>

<style>
  .overlay {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.1rem;
    padding: 1rem;
    border-radius: inherit;
    /* The stage's own dark, in both schemes, and solid: nothing behind it shows. */
    background: #0c0a12;
    color: #d8d1e6;
    text-align: center;
  }
  /* Out of the way, and only when there is a wait to speak of. */
  .quiet.loading {
    background: transparent;
    pointer-events: none;
    animation: appear 1ms 400ms backwards;
  }
  .quiet p {
    display: none;
  }
  p {
    margin: 0;
    font-size: 1rem;
  }
  .ready > :global(.btn) {
    animation: arrive 260ms ease-out backwards;
  }

  .loader,
  .loader div {
    display: grid;
    gap: 0.55rem;
    justify-content: center;
  }
  .loader div {
    grid-auto-flow: column;
  }
  .loader span {
    display: block;
    height: 0.6rem;
    border-radius: 999px;
    background: rgb(255 255 255 / 0.14);
    overflow: hidden;
  }
  /* Each word fills in turn, then all clear together. */
  .loader i {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--level);
    transform-origin: left;
    animation: word 2.6s calc(var(--i) * 260ms) cubic-bezier(0.4, 0, 0.2, 1) infinite backwards;
  }
  @keyframes word {
    0% {
      transform: scaleX(0);
      opacity: 1;
    }
    12%,
    62% {
      transform: none;
      opacity: 1;
    }
    76%,
    100% {
      transform: none;
      opacity: 0;
    }
  }
  @keyframes pulse {
    0%,
    60%,
    100% {
      opacity: 0.2;
    }
    25% {
      opacity: 1;
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: scale(0.92);
    }
  }
  /* A still picture would look stuck, so with reduced motion the words glow in turn instead. */
  @media (prefers-reduced-motion: reduce) {
    .loader i {
      animation: pulse 2.6s calc(var(--i) * 260ms) ease-in-out infinite backwards;
    }
    .ready > :global(.btn) {
      animation: none;
    }
  }
</style>
