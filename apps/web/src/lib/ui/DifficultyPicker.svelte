<!--
  Picks the player's difficulty: a row of plain choices, with a line on what the chosen one
  is like. Nothing is chosen until the player, or the trial, has.
-->
<script lang="ts">
  import { m } from "../../paraglide/messages.js";
  import { DIFFICULTIES, difficultyName, difficultyNote } from "../difficulty";
  import Segmented from "./Segmented.svelte";

  interface Props {
    /** The chosen difficulty's id, or "" for none. */
    value: string;
    label?: string;
  }
  let { value = $bindable(), label = m.difficulty_label() }: Props = $props();
</script>

<div>
  <Segmented
    {label}
    name="difficulty"
    bind:value
    options={DIFFICULTIES.map(({ id }) => ({ value: id as string, label: difficultyName(id) }))}
  />
  <p aria-live="polite">{difficultyNote(value)}</p>
</div>

<style>
  p {
    min-height: 1.5em;
    margin: 0.5rem 0 0;
    color: var(--th-muted);
  }
</style>
