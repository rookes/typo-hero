<!-- What the chances take into account, and what they leave out. -->
<script lang="ts">
  import type { PlayedAs } from "../lib/statistics";

  let { as }: { as: PlayedAs } = $props();
</script>

<p class="muted small">
  Ratings are the typos' own, before any reading is added. A line is drawn by {as === "proof"
    ? "how many typos it has room for"
    : "its length"}, then a kind by <code>levelMix</code>, then a typo by its weight and how near it
  is to the rating aimed at. A real game also avoids repeating itself, which is left out here.
</p>
