<!--
  A subtitle line's text, for themes and taps: one `data-i` span per character, and each
  word's characters inside a `data-word` span, marked when a typo there was found (in its fruit) or missed.
  A word and the comma after it are kept on one row.
-->
<script lang="ts">
  import { chars, type WordFinder, wordsOf } from "@typo-hero/core";
  import { runsOf, tied, type Marks, type Run } from "../play/words";

  let {
    text,
    marks = [],
    words = wordsOf,
  }: { text: string; marks?: Marks; words?: WordFinder } = $props();
  const letters = $derived(chars(text));
  const groups = $derived(
    tied(runsOf(text, marks, words), (run) => [letters[run.from], letters[run.to - 1]]),
  );
  const placesIn = ({ from, to }: Run) => Array.from({ length: to - from }, (_, k) => from + k);
</script>

{#snippet part(run: Run)}{#if run.word}<span data-word data-mark={run.mark} data-level={run.level}>
      {#each placesIn(run) as i (i)}<span data-i={i}>{letters[i]}</span>{/each}
    </span>{:else}{#each placesIn(run) as i (i)}<span data-i={i}>
        {letters[i]}
      </span>{/each}{/if}{/snippet}

{#each groups as group, g (g)}{#if group.length > 1}<span class="tied">
      {#each group as run (run.from)}{@render part(run)}{/each}
    </span>{:else}{@render part(group[0]!)}{/if}{/each}

<style>
  .tied {
    white-space: pre;
  }
</style>
