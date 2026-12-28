<!--
  A segment of a Proof on the results screen. Closed, it is how the segment starts and its typos.
  Open, it is the whole text put right, a row for each line, with every mark on it, and what it
  earned. Many lines scroll in a box of their own, so what it earned stays in view.
-->
<script lang="ts">
  import Ear from "@lucide/svelte/icons/ear";
  import Eye from "@lucide/svelte/icons/eye";
  import Star from "@lucide/svelte/icons/star";
  import Timer from "@lucide/svelte/icons/timer";
  import { m } from "../../paraglide/messages.js";
  import { linesOf, type Piece, type SegmentCard } from "../cards";
  import FixChip from "./FixChip.svelte";
  import Sentence from "./Sentence.svelte";

  interface Props {
    segment: SegmentCard;
    pieces: Piece[];
    open: boolean;
    lang: string;
  }
  let { segment, pieces, open, lang }: Props = $props();

  /** The typos a closed card lists; the rest are counted. */
  const FEW = 4;
  const few = $derived(
    segment.typos.length > FEW + 1 ? segment.typos.slice(0, FEW) : segment.typos,
  );
</script>

{#if open}
  <!-- It may scroll, so it takes the focus for the arrow keys. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <span class="lines" role="group" aria-label={m.proof_card_lines()} tabindex="0">
    {#each linesOf(pieces) as line, i (i)}
      <span class="line"><Sentence pieces={line} {lang} /></span>
    {/each}
  </span>
  <span class="earned">
    <b title={m.proof_points({ points: segment.points })}>{segment.points}</b>
    {#if segment.perfect}
      <span class="sign" role="img" aria-label={m.proof_perfect()} title={m.proof_perfect()}>
        <Star size={18} aria-hidden="true" />
      </span>
    {/if}
    {#if segment.first}
      <span class="sign" role="img" aria-label={m.proof_first()} title={m.proof_first()}>
        <Ear size={18} aria-hidden="true" />
      </span>
    {/if}
    {#if segment.unaided}
      <span class="sign" role="img" aria-label={m.proof_unaided()} title={m.proof_unaided()}>
        <Eye size={18} aria-hidden="true" />
      </span>
    {/if}
    <span class="time"><Timer size={16} aria-hidden="true" /> {segment.time}</span>
  </span>
{:else}
  <span class="start" {lang}>{segment.text}</span>
  {#if few.length}
    <span class="typos">
      {#each few as typo, i (i)}
        <FixChip fix={typo} mark={typo.mark} title={typo.kind} {lang} />
      {/each}
      {#if few.length < segment.typos.length}
        <span class="more">+{segment.typos.length - few.length}</span>
      {/if}
    </span>
  {/if}
{/if}

<style>
  .lines {
    display: grid;
    max-height: min(15rem, 32dvh);
    overflow-y: auto;
    border-radius: 0.35rem;
  }
  .lines:focus-visible {
    outline: 3px solid var(--th-focus);
  }
  .line + .line {
    border-top: 1px solid color-mix(in oklab, var(--th-text) 12%, transparent);
  }
  .start {
    overflow: hidden;
    font-family: var(--th-font-subtitle);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .typos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem;
    min-width: 0;
  }
  .more {
    color: var(--th-muted);
    font-size: 0.875rem;
  }
  .earned {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-variant-numeric: tabular-nums;
  }
  .earned b {
    font: 800 1.25rem/1 var(--th-font-heading);
  }
  .sign {
    display: grid;
    color: color-mix(in oklab, var(--sq) 58%, var(--th-text));
  }
  .sign :global(.lucide-star) {
    fill: var(--sq);
  }
  .time {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    margin-inline-start: 0.25rem;
    color: var(--th-muted);
    font-size: 0.9375rem;
  }
</style>
