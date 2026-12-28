<!-- How often each kind is planted at each level: the pack's `levelMix`. -->
<script lang="ts">
  import { Fruit, LEVELS, levelName } from "@typo-hero/ui";
  import type { Bench } from "../lib/bench";
  import { plain } from "../lib/numbers";
  import { sameValue } from "../lib/values";
  import Wide from "../views/Wide.svelte";

  let { bench, mix = $bindable() }: { bench: Bench; mix: Record<string, number>[] | null } =
    $props();

  const { kinds } = $derived(bench.pack);
  const changed = $derived(!sameValue($state.snapshot(mix), bench.own.mix));

  /** Every kind alike, to start from. */
  const even = () =>
    LEVELS.map(() =>
      Object.fromEntries(kinds.map(({ id }) => [id, Math.round(100 / kinds.length)])),
    );
  function set(event: Event & { currentTarget: HTMLInputElement }, level: number, kind: string) {
    const next = event.currentTarget.valueAsNumber;
    if (next >= 0 && next <= 100) mix![level]![kind] = next;
  }
</script>

<details class="card">
  <summary>
    <span>Kind mix</span>
    <code class="muted">levelMix</code>
    {#if changed}<span class="changed">changed</span>{/if}
  </summary>
  <div class="stack">
    <p class="muted small">
      How often each kind is planted when a typo aims at a level. Only the shares within a level
      matter, so they need not add up to 100. A kind at 0 is never planted there.
    </p>
    {#if changed}
      <button class="btn small back" onclick={() => (mix = structuredClone(bench.own.mix))}>
        Back to the pack's own
      </button>
    {/if}
    {#if mix}
      <Wide label="Kind mix">
        <table>
          <thead>
            <tr>
              <th>Kind</th>
              {#each LEVELS as level (level)}
                <th scope="col" title={levelName(level)}>
                  <Fruit {level} size={20} /><span class="sr-only">{levelName(level)}</span>
                </th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each kinds as kind (kind.id)}
              <tr>
                <th scope="row" class="small">{kind.label}</th>
                {#each LEVELS as level (level)}
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={mix[level - 1]![kind.id]}
                      oninput={(e) => set(e, level - 1, kind.id)}
                      aria-label="{kind.label} at {levelName(level)}"
                    />
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" class="small">Total</th>
              {#each mix as level, i (i)}
                <td class="small">{plain(Object.values(level).reduce((a, b) => a + b, 0))}</td>
              {/each}
            </tr>
          </tfoot>
        </table>
      </Wide>
    {:else}
      <p class="small">This pack has none, so a kind is picked by its rules' weights alone.</p>
      <button class="btn" onclick={() => (mix = even())}>Add a kind mix</button>
    {/if}
  </div>
</details>

<style>
  details > .stack {
    margin-top: 0.75rem;
  }
  .back {
    justify-self: start;
  }
  th,
  td {
    padding: 0.2rem 0.15rem;
  }
  input {
    width: 2.6rem;
    /* No arrows, which would hide the number in a box this small. */
    appearance: textfield;
    min-height: 32px;
    padding: 0.15rem 0.3rem;
  }
  tfoot td {
    padding-left: 0.55rem;
  }
</style>
