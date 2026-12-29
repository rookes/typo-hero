<!--
  The fruit a game added to the player's collection, on the results: how many they have of each, and
  how many of those are new.
-->
<script lang="ts">
  import { countFruit, type FruitCounts } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { LEVELS, levelName } from "../levels";
  import CollectedFruit from "./CollectedFruit.svelte";
  import Fruit from "./Fruit.svelte";

  let { gained, total }: { gained: FruitCounts; total: FruitCounts } = $props();
</script>

<section class="harvest">
  <h2>{m.fruit_heading()}</h2>
  <ul>
    {#each LEVELS as level, i (level)}
      {@const more = gained[level - 1]!}
      {@const all = total[level - 1]!}
      <li class:none={!all} data-level={level} style:--i={i}>
        <span class="room" aria-hidden="true">
          {#if more}
            <CollectedFruit {level} {i} />
            <span class="more">+{more}</span>
          {:else}
            <Fruit {level} size="fill" />
          {/if}
        </span>
        <span class="sr-only">{m.fruit_count({ name: levelName(level), count: all })}</span>
        <b aria-hidden="true">{all.toLocaleString()}</b>
        {#if more}<span class="sr-only">{m.fruit_gained({ count: more })}</span>{/if}
      </li>
    {/each}
  </ul>
  {#if !countFruit(total)}<p>{m.fruit_none()}</p>{/if}
</section>

<style>
  h2 {
    margin: 2rem 0 0.75rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.25rem;
    margin: 0;
    padding: 1rem 0.5rem 0.75rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    list-style: none;
  }
  li {
    display: grid;
    justify-items: center;
    align-content: end;
    gap: 0.35rem;
  }
  .room {
    position: relative;
    display: grid;
    place-items: center;
    width: min(100%, 56px);
    aspect-ratio: 1;
  }
  .none .room {
    opacity: 0.35;
    filter: grayscale(1);
  }
  b {
    font: 800 1.375rem / 1 var(--th-font-heading);
    font-variant-numeric: tabular-nums;
  }
  .none b {
    color: var(--th-muted);
  }
  .more {
    position: absolute;
    top: -0.5rem;
    right: -0.6rem;
    padding: 0.05em 0.45em;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1rem / 1.4 var(--th-font-heading);
    animation: more 420ms calc(500ms + var(--i) * 140ms) var(--th-ease) backwards;
  }
  @keyframes more {
    from {
      opacity: 0;
      transform: translateY(1.4rem) scale(0.4);
    }
  }
  p {
    margin: 0.6rem 0 0;
    color: var(--th-muted);
  }
  @media (prefers-reduced-motion: reduce) {
    .more {
      animation: none;
    }
  }
</style>
