<!-- How a rating adds up: each part with the number it read, its formula and what it added. -->
<script lang="ts">
  import type { Bench } from "../lib/bench";
  import { plain, signed } from "../lib/numbers";
  import type { Sum, Worked } from "../lib/rate";
  import Wide from "./Wide.svelte";

  let { bench, worked, name }: { bench: Bench; worked: Worked; name: string } = $props();

  const groups = $derived<{ name: string; start: string; sum: Sum }[]>([
    { name, start: "start", sum: worked.own },
    { name: "adjust (every typo)", start: "adjust", sum: worked.adjust },
  ]);
  /** The longest bar stands for this much, or for the largest amount here if that is more. */
  const most = $derived(
    Math.max(1.5, ...groups.flatMap(({ sum }) => sum.factors.map((f) => Math.abs(f.amount)))),
  );
</script>

{#snippet bar(amount: number)}
  <span class="bar" aria-hidden="true">
    <span class={amount < 0 ? "easier" : "harder"} style:width="{(Math.abs(amount) / most) * 50}%"
    ></span>
  </span>
{/snippet}

<Wide label="How it adds up as {name}">
  <table>
    <thead>
      <tr>
        <th>Part</th>
        <th>Reads</th>
        <th>Formula and settings</th>
        <th class="num">Adds</th>
        <th><span class="sr-only">Easier or harder</span></th>
      </tr>
    </thead>
    {#each groups as group (group.name)}
      {#if group.sum.start || group.sum.factors.length}
        <tbody>
          <tr>
            <td><code>{group.start}</code></td>
            <td></td>
            <td class="muted">{group.name}</td>
            <td class="num">
              {group.start === "start" ? plain(group.sum.start) : signed(group.sum.start)}
            </td>
            <td></td>
          </tr>
          {#each group.sum.factors as { id, value, settings, amount, parts } (id)}
            {@const { factor } = bench.factors.get(id)!}
            <tr class:off={value === null}>
              <td>
                <code title={factor.about}>{id}</code>
                {#if parts.length}<div class="muted small">
                    {parts.map((p) => p.why).join(", ")}
                  </div>{/if}
              </td>
              <td>
                {#if value === null}<span class="muted">does not apply</span>
                {:else}<code>{factor.reads ?? "value"} = {plain(value)}</code>{/if}
              </td>
              <td>
                <code>{factor.formula ?? "(no formula written)"}</code>
                <div class="muted small">
                  {#each Object.entries(settings) as [key, set] (key)}<code class="setting">
                      {key} = {plain(set)}
                    </code>
                  {/each}
                </div>
              </td>
              <td class="num">{value === null ? "" : signed(amount)}</td>
              <td>
                {#if value !== null}{@render bar(amount)}{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      {/if}
    {/each}
    <tfoot>
      <tr>
        <th colspan="3">
          Total{#if worked.total < 1 || worked.total > 5}, kept within 1 to 5{/if}
        </th>
        <td class="num">
          {plain(worked.total)}
          {#if plain(worked.total) !== plain(worked.difficulty)}→ <strong>
              {worked.difficulty.toFixed(1)}
            </strong>{/if}
        </td>
        <td></td>
      </tr>
    </tfoot>
  </table>
</Wide>

<style>
  .off {
    color: var(--th-muted);
  }
  .setting {
    margin-right: 0.75em;
    white-space: nowrap;
  }
  /* Zero is in the middle: easier to the left, harder to the right. */
  .bar {
    position: relative;
    display: block;
    width: 7rem;
    height: 12px;
    margin-top: 0.35rem;
    background: linear-gradient(var(--th-line), var(--th-line)) center / 1px 100% no-repeat;
  }
  .bar span {
    position: absolute;
    inset-block: 0;
  }
  .harder {
    left: 50%;
    border-radius: 0 4px 4px 0;
    background: var(--th-accent);
  }
  .easier {
    right: 50%;
    border-radius: 4px 0 0 4px;
    background: var(--th-bad);
  }
</style>
