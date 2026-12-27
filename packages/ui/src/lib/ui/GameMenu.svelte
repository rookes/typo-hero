<!--
  The menu every game opens from its Home button, and from its Pause button if it has one: play
  on, end the game and see the results, or go home. The game waits while it is open. Esc and a
  press outside the panel play on.
-->
<script lang="ts">
  import House from "@lucide/svelte/icons/house";
  import PlayIcon from "@lucide/svelte/icons/play";
  import { m } from "../../paraglide/messages.js";
  import Button from "./Button.svelte";

  interface Props {
    open: boolean;
    /** The words for ending the game early, such as "End the run". */
    end: string;
    onresume: () => void;
    onend: () => void;
    onhome: () => void;
  }
  let { open, end, onresume, onend, onhome }: Props = $props();

  let dialog: HTMLDialogElement;
  let leaving = false;

  $effect(() => {
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  });

  /** Close the menu before leaving: it would lie over the way to the next screen. */
  function leave(go: () => void) {
    leaving = true;
    dialog.close();
    go();
  }
</script>

<!-- The browser closes it on Esc, and then the game must go on. -->
<dialog
  bind:this={dialog}
  aria-labelledby="menu-heading"
  onclose={() => {
    if (open && !leaving) onresume();
  }}
  onclick={(event) => {
    if (event.target === dialog) onresume();
  }}
>
  <div class="panel">
    <h2 id="menu-heading">{m.menu_title()}</h2>
    <Button size="lg" icon={PlayIcon} onclick={onresume}>{m.menu_resume()}</Button>
    <Button variant="secondary" onclick={() => leave(onend)}>{end}</Button>
    <Button variant="secondary" icon={House} onclick={() => leave(onhome)}>
      {m.menu_home()}
    </Button>
    <p>{m.menu_home_note()}</p>
  </div>
</dialog>

<style>
  dialog {
    width: min(20rem, calc(100vw - 2rem));
    padding: 0;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 1.4);
    background: var(--th-surface);
    color: var(--th-text);
    box-shadow: var(--th-shadow);
  }
  dialog[open] {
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
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
  .panel {
    display: grid;
    gap: 0.75rem;
    padding: 1.25rem 1.5rem;
  }
  h2 {
    margin: 0 0 0.25rem;
    font: 800 2rem/1.1 var(--th-font-heading);
    text-align: center;
  }
  p {
    margin: 0;
    color: var(--th-muted);
    font-size: 0.9375rem;
    text-align: center;
  }
</style>
