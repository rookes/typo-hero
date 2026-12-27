<!--
  A labelled text field. Its border warms under the pointer, and it glows in the level's
  color while typing.
-->
<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";

  interface Props extends HTMLInputAttributes {
    label: string;
    hint?: string;
    value?: string;
  }
  let { label, hint, value = $bindable(""), id, ...rest }: Props = $props();
  const fieldId = $derived(id ?? `field-${label.toLowerCase().replace(/\W+/g, "-")}`);
</script>

<div class="field">
  <label for={fieldId}>{label}</label>
  <input
    id={fieldId}
    bind:value
    aria-describedby={hint ? `${fieldId}-hint` : undefined}
    {...rest}
  />
  {#if hint}
    <p id="{fieldId}-hint" class="hint">{hint}</p>
  {/if}
</div>

<style>
  .field {
    display: grid;
    gap: 0.35rem;
  }
  label {
    font: 700 1.25rem var(--th-font-heading);
  }
  input {
    min-height: 52px;
    padding: 0 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 0.75);
    background: var(--th-raised);
    color: var(--th-text);
    font: 1.125rem var(--th-font);
    transition:
      border-color var(--th-motion) ease-out,
      box-shadow var(--th-motion) ease-out;
  }
  @media (hover: hover) {
    input:hover {
      border-color: var(--th-text);
    }
  }
  input:focus {
    outline: none;
    border-color: color-mix(in oklab, var(--level) 70%, var(--th-text));
    box-shadow: 0 0 0 5px color-mix(in oklab, var(--level) 40%, transparent);
  }
  input:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: 3px;
  }
  .hint {
    margin: 0;
    color: var(--th-muted);
    font-size: 0.9375rem;
  }
</style>
