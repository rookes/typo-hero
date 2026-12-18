<!--
  The title screen: the first thing the player sees. The title, one line on what the game
  is, and two choices: Play, or How to play. When a new version has downloaded, it offers
  to switch to it here, where no game can be cut short.
-->
<script lang="ts">
  import CircleHelp from "@lucide/svelte/icons/circle-question-mark";
  import Play from "@lucide/svelte/icons/play";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import { m } from "../paraglide/messages.js";
  import { LEVELS } from "../lib/levels";
  import { offline, takeUpdate } from "../lib/offline.svelte";
  import Button from "../lib/ui/Button.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import HowToPlay from "../lib/ui/HowToPlay.svelte";
  import Wordmark from "../lib/ui/Wordmark.svelte";

  let { onplay }: { onplay: () => void } = $props();
  let how: HowToPlay;
</script>

<main class="title-screen" data-part="screen">
  <div class="center">
    <h1 data-part="title" aria-label={m.app_name()}><Wordmark /></h1>
    <p class="tagline">{m.title_tagline()}</p>
    <div class="fruits" aria-hidden="true">
      {#each LEVELS as level, i (level)}
        <span class="fruit" style:--i={i}><Fruit {level} size={40} /></span>
      {/each}
    </div>
    <div class="actions">
      <Button size="xl" icon={Play} onclick={onplay}>{m.title_play()}</Button>
      <Button variant="secondary" size="lg" icon={CircleHelp} onclick={() => how.open()}>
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
  <HowToPlay bind:this={how} />
</main>

<style>
  .title-screen {
    display: grid;
    grid-template-rows: 1fr auto;
    min-height: 100dvh;
    padding: 1.5rem 1rem 1rem;
    overflow: hidden;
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
