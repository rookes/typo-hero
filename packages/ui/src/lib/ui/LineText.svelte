<!--
  A subtitle line's text, for themes and taps: one `data-i` span per character, and each
  word's characters inside a `data-word` span, marked when a typo there was found (in its fruit) or missed.
-->
<script lang="ts">
  import { chars, type WordFinder, wordsOf } from "@typo-hero/core";
  import { runsOf, type Marks } from "../play/words";

  let {
    text,
    marks = [],
    words = wordsOf,
  }: { text: string; marks?: Marks; words?: WordFinder } = $props();
  const letters = $derived(chars(text));
  const runs = $derived(
    runsOf(text, marks, words).map((run) => ({
      ...run,
      at: Array.from({ length: run.to - run.from }, (_, k) => run.from + k),
    })),
  );
</script>

{#each runs as run, r (r)}{#if run.word}<span data-word data-mark={run.mark} data-level={run.level}>
      {#each run.at as i (i)}<span data-i={i}>{letters[i]}</span>{/each}
    </span>{:else}{#each run.at as i (i)}<span data-i={i}>{letters[i]}</span>{/each}{/if}{/each}
