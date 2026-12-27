<!--
  A row of choices, one of which is on, such as the number of clips. The chosen one takes
  the level's color; the others lift under the pointer. A group of radio buttons underneath.
-->
<script lang="ts" generics="T extends string | number">
  let {
    label,
    options,
    value = $bindable(),
    name,
    quiet = false,
  }: {
    label: string;
    options: { value: T; label: string }[];
    value: T;
    name: string;
    /** Say the label to screen readers only, where the choices speak for themselves. */
    quiet?: boolean;
  } = $props();
</script>

<fieldset class="segmented">
  <legend class:sr-only={quiet}>{label}</legend>
  <div class="track">
    {#each options as option (option.value)}
      <label class="option">
        <input type="radio" {name} value={option.value} bind:group={value} />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .segmented {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.4rem;
    font: 700 1.25rem var(--th-font-heading);
  }
  .track {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    padding: 0.35rem;
    border: var(--th-border) solid var(--th-line);
    /* Round ends on one row; a rounded box when the choices wrap onto more rows. */
    border-radius: 28px;
    background: var(--th-surface);
  }
  .option {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 1.1rem;
    border-radius: 999px;
    font: 700 1rem var(--th-font-heading);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--th-motion) var(--th-ease),
      background-color var(--th-motion) ease-out;
  }
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  @media (hover: hover) {
    .option:hover {
      background: color-mix(in oklab, var(--th-text) 9%, transparent);
      transform: translateY(calc(-1 * var(--th-lift) / 2));
    }
  }
  .option:active {
    transform: scale(0.95);
  }
  .option:has(input:checked) {
    background: var(--level);
    color: var(--on-level);
    box-shadow: inset 0 -3px 0 color-mix(in oklab, var(--level) 58%, black);
  }
  .option:has(input:focus-visible) {
    outline: 3px solid var(--th-focus);
    outline-offset: 2px;
  }
</style>
