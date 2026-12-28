<!--
  A line's text once its marks are locked in. Where it was wrong, the right characters fit into
  place and the line closes up or opens around them, while the wrong ones shrink away above, in
  gray. Each character that was right keeps its `data-i`, and so does the start of each swap.
-->
<script lang="ts">
  import { chars, type WordFinder } from "@typo-hero/core";
  import { swapGroups, type Swap, type SwapGroup } from "../play/swaps";
  import { tied } from "../play/words";

  let { text, swaps, words }: { text: string; swaps: Swap[]; words: WordFinder } = $props();
  const letters = $derived(chars(text));
  const parts = $derived(
    tied(swapGroups(text, swaps, words), ({ pieces }) => [
      charsOf(pieces[0]).at(0),
      charsOf(pieces.at(-1)).at(-1),
    ]),
  );
  /** The characters of a piece as it should read. */
  const charsOf = (piece?: number | Swap): (string | undefined)[] =>
    typeof piece === "number" ? [letters[piece]] : chars(piece?.now ?? "");

  /** Give a swap its widths, before and after, which it moves between. */
  function sized(node: HTMLElement) {
    const em = parseFloat(getComputedStyle(node).fontSize) || 16;
    for (const part of node.querySelectorAll<HTMLElement>("[data-width]")) {
      const width = part.dataset.empty === undefined ? part.offsetWidth / em : 0;
      node.style.setProperty(`--${part.dataset.width}`, `${width.toFixed(3)}em`);
    }
    node.dataset.sized = "";
  }
</script>

{#snippet part(group: SwapGroup)}<span
    class={{ whole: group.swaps }}
    data-word={group.word || undefined}
  >
    {#each group.pieces as piece, p (p)}{#if typeof piece === "number"}<span data-i={piece}>
          {letters[piece]}
        </span>{:else}<span
          class={["swap", piece.look]}
          data-i={piece.from < piece.to ? piece.from : undefined}
          data-swap={piece.number}
          style:--at="{piece.delay}ms"
          {@attach sized}
        >
          <!-- An empty place still needs a line of text in it, to sit level with the rest. --><span
            class="now"
            data-width="now"
            data-empty={piece.now ? undefined : ""}
          >
            {piece.now || "\u200b"}
          </span>{#if piece.was}<span class="was" data-width="was" aria-hidden="true">
              {piece.was}
            </span>{/if}
        </span>{/if}{/each}
  </span>{/snippet}

{#each parts as groups, g (g)}{#if groups.length > 1}<span class="tied">
      {#each groups as group, k (k)}{@render part(group)}{/each}
    </span>{:else}{@render part(groups[0]!)}{/if}{/each}

<style>
  /* A swap would let the line break around it, even inside a word. */
  .whole,
  .tied {
    white-space: pre;
  }
  .swap {
    position: relative;
    display: inline-flex;
    justify-content: center;
    white-space: pre;
  }
  .swap:global([data-sized]) {
    width: var(--now);
    animation: refit 260ms calc(var(--at) + 60ms) var(--th-ease) backwards;
  }
  @keyframes refit {
    from {
      width: var(--was, 0em);
    }
  }
  .now {
    flex: none;
    animation: settle 340ms calc(var(--at) + 60ms) cubic-bezier(0.3, 1.5, 0.5, 1) backwards;
  }
  .missed .now {
    color: color-mix(in oklab, var(--level) 60%, white);
  }
  @keyframes settle {
    from {
      transform: translateY(0.55em) scale(0.3);
      opacity: 0;
    }
  }
  .was {
    position: absolute;
    top: 0;
    left: 50%;
    color: #a49db6;
    transform: translate(-50%, -0.94em) scale(0.6);
    pointer-events: none;
    animation: leave 260ms var(--at) ease-out backwards;
  }
  @keyframes leave {
    from {
      transform: translate(-50%, 0);
      color: #ffffff;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .swap:global([data-sized]),
    .now,
    .was {
      animation: none;
    }
  }
</style>
