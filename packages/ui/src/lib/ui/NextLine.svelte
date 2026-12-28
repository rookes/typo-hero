<!--
  The prompt to go on: to the next line, for a difficulty that waits for the player after each
  one, or to the next scene. It keeps its space while the line plays, so nothing moves when it appears.
-->
<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import { m } from "../../paraglide/messages.js";
  import Button from "./Button.svelte";

  interface Props {
    /** The game waits for the player now. */
    waiting: boolean;
    /** The words on the button. */
    label?: string;
    onnext: () => void;
  }
  let { waiting, label = m.play_next_line(), onnext }: Props = $props();
</script>

<div class="next" data-part="next-line" aria-live="polite">
  {#if waiting}
    <Button size="lg" icon={ArrowRight} onclick={onnext}>
      {label} <kbd>Enter</kbd>
    </Button>
  {/if}
</div>

<style>
  .next {
    display: grid;
    min-height: calc(60px + var(--th-depth));
    place-items: center;
  }
  kbd {
    padding: 0.2rem 0.35rem;
    border: 1.5px solid currentColor;
    border-radius: 0.375rem;
    font: 700 0.75rem / 1 var(--th-font);
    opacity: 0.8;
  }
  /* On a phone held sideways it stands in the margin, so its words go under its arrow. */
  @media (orientation: landscape) and (max-height: 30rem) {
    .next {
      min-height: 0;
    }
    .next :global(.btn) {
      flex-direction: column;
      width: 100%;
      min-height: 5.5rem;
      padding: 0.5rem;
      border-radius: 1.5rem;
      font-size: 1.125rem;
    }
    kbd {
      display: none;
    }
  }
  /* A phone has no Enter key to name. */
  @media (hover: none) {
    kbd {
      display: none;
    }
  }
</style>
