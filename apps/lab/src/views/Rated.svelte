<!-- A rating: its fruit, its number, and the fruit's name for those who need it. -->
<script lang="ts">
  import { levelOf } from "@typo-hero/core";
  import { Fruit, levelName } from "@typo-hero/ui";

  let { rating, size = 20 }: { rating: number; size?: number } = $props();
  const level = $derived(levelOf(rating));
</script>

<span class="rated" title={levelName(level)}>
  <Fruit {level} {size} />
  <span>{rating.toFixed(1)}</span>
  <span class="sr-only">, {levelName(level)}</span>
</span>

<style>
  .rated {
    display: inline-flex;
    align-items: center;
    gap: 0.35em;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
</style>
