<!--
  A line, or several, as they should read. Where the player saw or heard something else, that sits
  small and gray above what is right. Marks look as they did in the game: juice where the player
  was right, a dry outline where they missed something, and a cold wave where nothing was wrong.
-->
<script lang="ts">
  import type { Piece } from "../cards";
  import { visible } from "./visible";

  interface Props {
    pieces: readonly Piece[];
    /** The subtitles' language. */
    lang: string;
  }
  let { pieces, lang }: Props = $props();
</script>

<!-- On one line, since the space between tags would show. -->
<!-- prettier-ignore -->
<span class="sentence" {lang}>{#each pieces as { text, was, mark }, i (i)}{#if !mark}{text}{:else if !text && was}<del
        class={mark}>{visible(was)}</del>{:else if was}<ruby
        ><mark class={mark}>{text}</mark><rt><del>{visible(was)}</del></rt></ruby>{:else}<mark
        class={[mark, !text.trim() && "gap"]}>{text}</mark>{/if}{/each}</span>

<style>
  .sentence {
    font-family: var(--th-font-subtitle);
    font-size: 1.0625rem;
    line-height: 2;
    overflow-wrap: anywhere;
  }
  ruby {
    ruby-align: center;
  }
  rt {
    font-size: 0.72em;
    line-height: 1.1;
    user-select: none;
    -webkit-user-select: none;
  }
  del {
    color: var(--th-muted);
    text-decoration: none;
  }
  /* Text that should not have been there has nothing under it, so it is struck out instead. */
  .sentence > del {
    padding: 0 0.12em;
    border-radius: 0.35em;
    text-decoration: line-through;
  }
  mark {
    padding: 0.05em 0.12em;
    border-radius: 0.35em;
    background: none;
    color: inherit;
  }
  .caught {
    background: color-mix(in oklab, var(--sq) 45%, var(--th-surface));
  }
  .found {
    background: linear-gradient(
      90deg,
      color-mix(in oklab, var(--sq) 45%, var(--th-surface)) 50%,
      transparent 50%
    );
    box-shadow: inset 0 0 0 1.5px var(--sq);
  }
  .missed {
    outline: 1.5px dashed color-mix(in oklab, var(--sq) 60%, var(--th-text));
    outline-offset: -1px;
  }
  .wrong {
    text-decoration: underline wavy var(--th-bad) 1.5px;
    text-underline-offset: 0.22em;
  }
  /* A gap has no text to color, so it is a thin bar. */
  .gap {
    display: inline-block;
    width: 0.32em;
    height: 1.15em;
    padding: 0;
    vertical-align: -0.2em;
  }
  .gap.wrong {
    background: var(--th-bad);
    opacity: 0.6;
  }
</style>
