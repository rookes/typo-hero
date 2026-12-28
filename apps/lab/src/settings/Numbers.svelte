<!-- One of the pack's fields that is plain numbers: reading, density or segments. -->
<script lang="ts">
  import type { Bench, Tuning } from "../lib/bench";
  import { differing, type Field, SPECS, type Values } from "../lib/values";
  import Slider from "./Slider.svelte";

  let {
    bench,
    field,
    name,
    about,
    values = $bindable(),
  }: {
    bench: Bench;
    field: Field;
    name: string;
    about: string;
    values: Values;
  } = $props();

  const own = $derived(bench.own[field as keyof Tuning] as Values);
  const changed = $derived(!!differing($state.snapshot(values), own));
  const at = (from: Values, key: string, i: number): number => {
    const value = from[key]!;
    return typeof value === "number" ? value : value[i]!;
  };
  function set(key: string, i: number, next: number) {
    const value = values[key]!;
    if (typeof value === "number") values[key] = next;
    else value[i] = next;
  }
</script>

<details class="card">
  <summary>
    <span>{name}</span>
    <code class="muted">{field}</code>
    {#if changed}<span class="changed">changed</span>{/if}
  </summary>
  <div class="stack">
    <p class="muted small">{about}</p>
    {#if changed}
      <button class="btn small back" onclick={() => (values = structuredClone(own))}>
        Back to the pack's own
      </button>
    {/if}
    {#each Object.entries(SPECS[field]) as [key, spec] (key)}
      {#if spec.names}
        <section aria-label="{field}.{key}">
          <code>{key}</code>
          <p class="muted">{spec.about}</p>
          {#each spec.names as part, i (part)}
            <Slider
              name={part}
              of="{field}.{key}"
              min={spec.min}
              max={spec.max}
              step={spec.step}
              pack={at(own, key, i)}
              bind:value={() => at(values, key, i), (next) => set(key, i, next)}
            />
          {/each}
        </section>
      {:else}
        <Slider
          name={key}
          of={field}
          about={spec.about}
          min={spec.min}
          max={spec.max}
          step={spec.step}
          pack={at(own, key, 0)}
          bind:value={() => at(values, key, 0), (next) => set(key, 0, next)}
        />
      {/if}
    {/each}
  </div>
</details>

<style>
  details > .stack {
    margin-top: 0.75rem;
  }
  .back {
    justify-self: start;
  }
  section {
    display: grid;
    gap: 0.25rem;
  }
  section > code {
    font-weight: 700;
  }
  section > p {
    font-size: 0.8125rem;
    line-height: 1.35;
  }
</style>
