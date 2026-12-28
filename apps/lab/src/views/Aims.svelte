<!-- What typos aim at, and which game picks them. -->
<script lang="ts">
  import { LEVELS, levelName } from "@typo-hero/ui";
  import type { Aim } from "../lib/statistics";

  let { aim = $bindable() }: { aim: Aim } = $props();
  const id = $props.id();
</script>

<div class="row">
  <label class="row small" for="{id}-at">
    Typos aimed at
    <select id="{id}-at" bind:value={aim.at}>
      <option value="even">all five fruits, evenly</option>
      {#each LEVELS as level (level)}<option value={level}>
          {levelName(level)} ({level})
        </option>{/each}
      <option value="none">no rating</option>
    </select>
  </label>
  <label class="row small" for="{id}-as">
    Picked as in
    <select id="{id}-as" bind:value={aim.as}>
      <option value="rush">Rush</option>
      <option value="proof">Proof</option>
    </select>
  </label>
</div>
