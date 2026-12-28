<!-- Finds every typo of the story, showing how far it is, then draws what needs them. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Lab } from "../lib/lab.svelte";
  import { MOST_LINES } from "../lib/pool";
  import type { ReadLine } from "../lib/statistics";

  let { lab, children }: { lab: Lab; children: Snippet<[readonly ReadLine[]]> } = $props();

  $effect(() => void lab.readAll());
</script>

{#if lab.all}
  {#if (lab.story?.cues.length ?? 0) > MOST_LINES}
    <p class="muted small">Only the story's first {MOST_LINES} lines are used.</p>
  {/if}
  {@render children(lab.all)}
{:else}
  <label class="stack">
    Finding every typo in the story, once…
    <progress value={lab.read}></progress>
  </label>
{/if}

<style>
  label {
    gap: 0.4rem;
  }
  progress {
    width: min(24rem, 100%);
    accent-color: var(--th-accent);
  }
</style>
