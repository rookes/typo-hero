<!--
  A line with its typo picked out: as it should read, or, with `slip`, as the player saw it.
  A caret marks the place of missing text.
-->
<script lang="ts">
  import type { MarkedLine } from "../cards";

  interface Props {
    line: MarkedLine;
    /** The subtitles' language. */
    lang: string;
    /** The line holds the typo, rather than the text it replaced. */
    slip?: boolean;
  }
  let { line, lang, slip = false }: Props = $props();
</script>

<span class="sentence" {lang}>
  {line.before}<mark class:gap={line.gap} class:slip>
    {line.gap ? "‸" : line.typo}
  </mark>{line.after}
</span>

<style>
  .sentence {
    font-family: var(--th-font-subtitle);
  }
  mark {
    padding: 0 0.1em;
    border-radius: 0.25em;
    background: color-mix(in oklab, var(--sq) 55%, transparent);
    color: inherit;
  }
  mark.gap {
    font-weight: 700;
  }
  /* The slip as the player saw it, in cold slate whatever the outcome. */
  mark.slip {
    background: color-mix(in oklab, var(--th-bad) 25%, transparent);
    text-decoration: underline wavy var(--th-bad);
    text-underline-offset: 0.2em;
  }
</style>
