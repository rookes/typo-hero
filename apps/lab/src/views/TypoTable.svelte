<!-- Typos in their lines, each with its rating and its chance. One opens in the Typo view. -->
<script lang="ts">
  import { applyEdit } from "@typo-hero/core";
  import { percent } from "../lib/numbers";
  import type { Chance } from "../lib/statistics";
  import { toTyped } from "../lib/story";
  import Rated from "./Rated.svelte";

  let {
    code,
    typos,
    onopen,
  }: {
    /** The language's code. */
    code: string;
    typos: readonly (Pick<Chance, "edit" | "chance"> & { text: string })[];
    onopen: (right: string, typo: string) => void;
  } = $props();
</script>

<div class="scroll">
  <table>
    <thead>
      <tr>
        <th>With the typo</th>
        <th>Rating</th>
        <th class="num">Chance</th>
        <th>Kind, rule</th>
      </tr>
    </thead>
    <tbody>
      {#each typos as { text, edit, chance }, i (i)}
        {@const shown = toTyped(applyEdit(text, edit))}
        <tr>
          <td class="typo">
            <button
              class="link"
              lang={code}
              title="Open in Typo"
              onclick={() => onopen(toTyped(text), shown)}
            >
              {shown}
            </button>
            <div class="muted small">{edit.note}</div>
          </td>
          <td><Rated rating={edit.difficulty} /></td>
          <td class="num">{percent(chance)}</td>
          <td><code>{edit.kind}</code><br /><code class="muted">{edit.rule}</code></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  /* Room for a few words a row on a phone, where the table scrolls. */
  .typo {
    min-width: 11rem;
  }
</style>
