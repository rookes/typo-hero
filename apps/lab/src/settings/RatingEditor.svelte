<!-- One list of parts: where it starts, and its factors, which can be tuned, added and removed. -->
<script lang="ts">
  import { R } from "@typo-hero/core";
  import type { Bench, Origin, Rating } from "../lib/bench";
  import { plain } from "../lib/numbers";
  import { sameRating } from "../lib/saved";
  import Slider from "./Slider.svelte";

  let {
    bench,
    name,
    id,
    own,
    start = "start",
    rating = $bindable(),
    onremove,
  }: {
    bench: Bench;
    name: string;
    /** Its id in the pack. */
    id: string;
    /** The pack's own, or null when the pack has none here. */
    own: Rating | null;
    /** What the first number is called. */
    start?: string;
    rating: Rating;
    /** Take the whole list away, where that means something. */
    onremove?: () => void;
  } = $props();

  const changed = $derived(!sameRating($state.snapshot(rating), own ?? undefined));
  const ORIGINS: [Origin, string][] = [
    ["pack", "This pack's"],
    ["core", "The core's"],
    ["measure", "From a measure"],
  ];
  const free = $derived(
    ORIGINS.map(([origin, label]) => ({
      label,
      ids: [...bench.factors.values()]
        .filter((f) => f.origin === origin && !rating.factors[f.factor.id])
        .map((f) => f.factor.id),
    })).filter(({ ids }) => ids.length),
  );

  function add(event: Event & { currentTarget: HTMLSelectElement }) {
    const { value } = event.currentTarget;
    const found = bench.factors.get(value);
    if (found) rating.factors[value] = { ...(own?.factors[value] ?? R.use(found.factor).settings) };
    event.currentTarget.value = "";
  }
</script>

<details class="card">
  <summary>
    <span>{name}</span>
    <code class="muted">{id}</code>
    {#if changed}<span class="changed">changed</span>{/if}
    <span class="muted small start">{plain(rating.start)}</span>
  </summary>
  <div class="stack">
    {#if changed && own}
      <button class="btn small back" onclick={() => (rating = structuredClone(own))}>
        Back to the pack's own
      </button>
    {/if}
    {#if onremove}
      <button class="btn small back" onclick={onremove}>Rate it by its kind instead</button>
    {/if}
    <Slider
      name={start}
      of={name}
      min={start === "start" ? 1 : -2}
      max={start === "start" ? 5 : 2}
      step={0.1}
      pack={own?.start ?? null}
      bind:value={rating.start}
    />
    {#each Object.keys(rating.factors) as key (key)}
      {@const { factor } = bench.factors.get(key)!}
      <section aria-label="{key}, {name}">
        <div class="row">
          <h4><code>{key}</code></h4>
          <button
            class="btn small"
            aria-label="Remove {key} from {name}"
            onclick={() => delete rating.factors[key]}
          >
            Remove
          </button>
        </div>
        <p class="muted small">{factor.about}</p>
        {#if factor.formula}<p class="small"><code>{factor.formula}</code></p>{/if}
        {#each Object.entries(factor.settings) as [setting, s] (setting)}
          <Slider
            name={setting}
            of="{key}, {name}"
            about={s.about}
            min={s.min}
            max={s.max}
            step={s.step}
            pack={own?.factors[key]?.[setting] ?? null}
            bind:value={rating.factors[key]![setting]!}
          />
        {/each}
      </section>
    {/each}
    <label class="stack add small">
      Add a factor
      <select onchange={add}>
        <option value="">Choose one…</option>
        {#each free as { label, ids } (label)}
          <optgroup {label}>
            {#each ids as factor (factor)}<option value={factor}>{factor}</option>{/each}
          </optgroup>
        {/each}
      </select>
    </label>
  </div>
</details>

<style>
  .card {
    padding: 0.5rem 0.75rem;
  }
  summary {
    font-weight: 700;
  }
  summary code {
    font-weight: 400;
  }
  .start {
    float: right;
  }
  .changed {
    margin-left: 0.35rem;
    padding: 0 0.45rem;
    border-radius: 999px;
    background: var(--th-accent);
    color: var(--th-on-accent);
    font-size: 0.75rem;
  }
  details > .stack {
    margin-top: 0.75rem;
  }
  .back {
    justify-self: start;
  }
  section {
    display: grid;
    gap: 0.4rem;
    padding-top: 0.6rem;
    border-top: 1px solid color-mix(in oklab, var(--th-line) 35%, transparent);
  }
  h4 {
    margin: 0 auto 0 0;
    font-size: 1.0625rem;
  }
  .add {
    gap: 0.25rem;
  }
</style>
