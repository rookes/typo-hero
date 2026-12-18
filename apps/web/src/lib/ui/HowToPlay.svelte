<!--
  The rules in three steps, in a dialog. Keyboard hints are hidden on touch screens.
-->
<script lang="ts">
  import Eye from "@lucide/svelte/icons/eye";
  import Hand from "@lucide/svelte/icons/hand";
  import Pencil from "@lucide/svelte/icons/pencil";
  import { m } from "../../paraglide/messages.js";
  import Button from "./Button.svelte";

  let dialog: HTMLDialogElement;

  export const open = () => dialog.showModal();

  const steps = [
    { icon: Eye, level: 1, title: m.how_watch_title, body: m.how_watch_body, keys: null },
    { icon: Hand, level: 3, title: m.how_stop_title, body: m.how_stop_body, keys: m.how_stop_keys },
    { icon: Pencil, level: 5, title: m.how_fix_title, body: m.how_fix_body, keys: m.how_fix_keys },
  ];

  // A click on the backdrop, outside the panel, closes the dialog.
  const onclick = (event: MouseEvent) => {
    if (event.target === dialog) dialog.close();
  };
</script>

<dialog bind:this={dialog} aria-labelledby="how-heading" {onclick}>
  <div class="panel">
    <h2 id="how-heading">{m.how_heading()}</h2>
    <ol>
      {#each steps as step, i (i)}
        <li
          style:--step="var(--th-level-{step.level})"
          style:--on-step="var(--th-on-level-{step.level})"
        >
          <span class="badge"><step.icon size={26} strokeWidth={2.6} aria-hidden="true" /></span>
          <div>
            <h3>{step.title()}</h3>
            <p>
              {step.body()}
              {#if step.keys}<span class="keys">{step.keys()}</span>{/if}
            </p>
          </div>
        </li>
      {/each}
    </ol>
    <form method="dialog">
      <Button type="submit" size="lg">{m.how_done()}</Button>
    </form>
  </div>
</dialog>

<style>
  dialog {
    width: min(32rem, calc(100vw - 2rem));
    padding: 0;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 1.4);
    background: var(--th-surface);
    color: var(--th-text);
    box-shadow: var(--th-shadow);
  }
  dialog[open] {
    animation: arrive 260ms var(--th-ease);
  }
  dialog::backdrop {
    background: rgb(10 8 16 / 0.55);
    backdrop-filter: blur(4px);
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(16px) scale(0.94);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
  .panel {
    padding: 1.5rem 1.5rem 1rem;
  }
  h2 {
    margin: 0 0 1rem;
    font: 800 2rem/1.1 var(--th-font-heading);
  }
  ol {
    display: grid;
    gap: 1.1rem;
    margin: 0 0 1.5rem;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 1rem;
    align-items: start;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border: var(--th-border) solid color-mix(in oklab, var(--step) 58%, black);
    border-radius: 16px;
    background: var(--step);
    color: var(--on-step);
    transform: rotate(-4deg);
  }
  li:nth-child(2) .badge {
    transform: rotate(3deg);
  }
  h3 {
    margin: 0 0 0.15rem;
    font: 700 1.25rem/1.2 var(--th-font-heading);
  }
  p {
    margin: 0;
    color: var(--th-muted);
  }
  form {
    display: flex;
    justify-content: flex-end;
  }
</style>
