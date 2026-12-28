<!-- One setting: its name as code writes it, a slider, a box to type in, and the way back. -->
<script lang="ts">
  import { plain } from "../lib/numbers";

  let {
    name,
    about,
    of,
    min,
    max,
    step,
    pack,
    value = $bindable(),
  }: {
    name: string;
    about?: string;
    /** What it belongs to, for screen readers, since many share a name. */
    of: string;
    min: number;
    max: number;
    step: number;
    /** The pack's own value, or null when the pack does not use this. */
    pack: number | null;
    value: number;
  } = $props();

  const id = $props.id();
  /** An empty or half-typed number is ignored until it is one. */
  const set = (event: Event & { currentTarget: HTMLInputElement }) => {
    const next = event.currentTarget.valueAsNumber;
    if (Number.isFinite(next)) value = next;
  };
</script>

<div class="slider">
  <label for={id}><code>{name}</code> <span class="sr-only">of {of}</span></label>
  {#if pack !== null && pack !== value}
    <button class="btn small" title="Back to the pack's own" onclick={() => (value = pack)}>
      pack: {plain(pack)}
    </button>
  {/if}
  <input
    {id}
    class="range"
    type="range"
    min={Math.min(min, value)}
    max={Math.max(max, value)}
    {step}
    {value}
    oninput={set}
    aria-describedby={about ? `${id}-about` : undefined}
  />
  <input type="number" {step} {value} oninput={set} aria-label="{name} of {of}, as a number" />
  {#if about}<p id="{id}-about" class="muted">{about}</p>{/if}
</div>

<style>
  .slider {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto 4.75rem;
    gap: 0.1rem 0.5rem;
    align-items: center;
  }
  label {
    grid-column: 1;
  }
  button {
    grid-column: 2 / 4;
    justify-self: end;
  }
  .range {
    grid-column: 1 / 3;
    grid-row: 2;
    width: 100%;
    min-height: 28px;
    margin: 0;
  }
  input[type="number"] {
    grid-column: 3;
    grid-row: 2;
    width: 100%;
    min-height: 32px;
    padding: 0.15rem 0.35rem;
  }
  p {
    grid-column: 1 / -1;
    font-size: 0.8125rem;
    line-height: 1.35;
  }
</style>
