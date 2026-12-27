<!--
  How hard a clip is to read: five bars, filled up to its rating, and a word for it. It uses
  neither fruit nor a level's color, which are for typos.
-->
<script lang="ts">
  import { levelOf, type MaterialRating } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { clipName } from "../difficulty";

  let { rating }: { rating: Pick<MaterialRating, "rating"> } = $props();
  const filled = $derived(levelOf(rating.rating));
</script>

<span class="rating">
  <span class="bars" aria-hidden="true">
    {#each { length: 5 } as _, i (i)}<i class:on={i < filled} style:--i={i}></i>{/each}
  </span>
  <span class="sr-only">{m.clip_rating_label({ name: clipName(rating) })}</span>
  <span aria-hidden="true">{clipName(rating)}</span>
</span>

<style>
  .rating {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.8125rem;
    font-weight: 700;
  }
  .bars {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
    height: 0.9rem;
  }
  i {
    width: 4px;
    height: calc(35% + var(--i) * 16%);
    border-radius: 2px;
    background: currentColor;
    opacity: 0.25;
  }
  i.on {
    opacity: 1;
  }
</style>
