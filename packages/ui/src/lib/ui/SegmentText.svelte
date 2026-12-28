<!--
  A segment of a Proof on the results screen. Closed, it is how the segment starts and a list of
  its typos, each cut short where there is no room. Open, it is the whole text twice: as it was
  shown, with every mark, and as it should read. Marks look as they did in the game: juice where
  the player was right, a dry outline where they missed something, and slate where nothing was wrong.
-->
<script lang="ts">
  import type { Piece, SegmentCard } from "../cards";

  interface Props {
    segment: SegmentCard;
    open: boolean;
    lang: string;
    /** What to call the two versions of the text. */
    names: { shown: string; right: string };
  }
  let { segment, open, lang, names }: Props = $props();

  /** The typos a closed card lists; the rest are counted. */
  const FEW = 3;
  const few = $derived(
    segment.typos.length > FEW + 1 ? segment.typos.slice(0, FEW) : segment.typos,
  );
</script>

{#snippet text(pieces: Piece[])}
  <span class="text" {lang}>
    {#each pieces as { text, mark }, i (i)}{#if mark}<mark class={[mark, !text.trim() && "gap"]}>
          {text}
        </mark>{:else}{text}{/if}{/each}
  </span>
{/snippet}

{#if open}
  <span class="version"><span class="tag">{names.shown}</span>{@render text(segment.shown)}</span>
  <span class="version"><span class="tag">{names.right}</span>{@render text(segment.right)}</span>
{:else}
  <span class="start" {lang}>{segment.text}</span>
  <span class="typos">
    {#each few as { change, mark }, i (i)}<code class={mark} {lang}>{change}</code>{/each}
    {#if few.length < segment.typos.length}
      <span class="more">+{segment.typos.length - few.length}</span>
    {/if}
  </span>
{/if}

<style>
  .version {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr);
    align-items: baseline;
    gap: 0.6rem;
  }
  .tag {
    color: var(--th-muted);
    font: 700 0.75rem var(--th-font-heading);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .text {
    font-family: var(--th-font-subtitle);
    font-size: 1.125rem;
    line-height: 1.7;
    white-space: pre-line;
  }
  .start {
    overflow: hidden;
    font-family: var(--th-font-subtitle);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .typos {
    display: flex;
    gap: 0.35rem;
    min-width: 0;
    overflow: hidden;
  }
  code {
    flex: 0 1 auto;
    min-width: 2.5rem;
    overflow: hidden;
    padding: 0.05rem 0.5rem;
    border: 1.5px solid var(--sq);
    border-radius: 999px;
    font: 0.875rem var(--th-font-subtitle);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .more {
    flex: none;
    color: var(--th-muted);
    font-size: 0.875rem;
  }

  mark {
    padding: 0.08em 0.12em;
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
    border-style: dashed;
    border-color: var(--th-line);
  }
  mark.missed {
    outline: 1.5px dashed var(--th-line);
    outline-offset: -1px;
  }
  .wrong {
    color: var(--th-bad);
    text-decoration: line-through 2px;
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

  @media (max-width: 35rem) {
    .version {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }
</style>
