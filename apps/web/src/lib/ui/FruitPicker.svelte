<!--
  Picks a level. Each level is a fruit card that leans and lifts under the pointer and fills
  with its color when chosen. It is a group of radio buttons, so arrow keys move the choice.
-->
<script lang="ts">
  import type { GamePack, Level } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { LEVELS, levelName, levelNote } from "../levels";
  import Fruit from "./Fruit.svelte";

  interface Props {
    value?: Level;
    name?: string;
    /** The pack whose notes describe each level; the app's general notes without one. */
    pack?: GamePack | null;
  }

  let { value = $bindable(1 as Level), name = "level", pack = null }: Props = $props();
</script>

<fieldset class="picker">
  <legend>{m.level_label()}</legend>
  <div class="ends" aria-hidden="true">
    <span>{m.level_easier()}</span>
    <span>{m.level_harder()}</span>
  </div>
  <div class="options">
    {#each LEVELS as level (level)}
      <label
        class="option"
        style:--fruit="var(--th-level-{level})"
        style:--on-fruit="var(--th-on-level-{level})"
      >
        <input type="radio" {name} value={level} bind:group={value} />
        <span class="art"><Fruit {level} size={44} /></span>
        <span class="name">{levelName(level)}</span>
      </label>
    {/each}
  </div>
  <p class="note" aria-live="polite">
    <strong>{levelName(value)}</strong>
    {levelNote(value, pack)}
  </p>
</fieldset>

<style>
  .picker {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 0.4rem;
    font: 700 1.25rem var(--th-font-heading);
  }
  .ends {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.35rem;
    color: var(--th-muted);
    font-size: 0.875rem;
  }
  .options {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: clamp(0.35rem, 2vw, 0.75rem);
  }
  .option {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.25rem;
    padding: 0.7rem 0.25rem 0.55rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    box-shadow: 0 var(--th-depth) 0 var(--th-line);
    margin-bottom: var(--th-depth);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease),
      background-color var(--th-motion) ease-out;
  }
  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .art {
    transition: transform var(--th-motion) var(--th-ease);
  }
  .name {
    font: 700 0.875rem/1.1 var(--th-font-heading);
  }

  @media (hover: hover) {
    .option:hover {
      transform: translateY(calc(-1 * var(--th-lift))) rotate(-2deg);
      box-shadow: 0 calc(var(--th-depth) + var(--th-lift)) 0 var(--th-line);
    }
    .option:hover .art {
      transform: scale(1.12) rotate(8deg);
    }
  }
  .option:active {
    transform: translateY(var(--th-depth));
    box-shadow: 0 0 0 var(--th-line);
    transition-duration: 40ms;
  }

  /* The chosen fruit fills its card with its color. */
  .option:has(input:checked) {
    --edge: color-mix(in oklab, var(--fruit) 58%, black);
    border-color: var(--edge);
    background: var(--fruit);
    color: var(--on-fruit);
    box-shadow: 0 var(--th-depth) 0 var(--edge);
  }
  /* A pale disc behind the chosen fruit, so it never blends into its own color. */
  .option:has(input:checked) .art {
    border-radius: 50%;
    background: color-mix(in oklab, var(--fruit) 30%, white);
    box-shadow: 0 0 0 4px color-mix(in oklab, var(--fruit) 30%, white);
    transform: scale(1.1);
  }
  .option:has(input:focus-visible) {
    outline: 3px solid var(--th-focus);
    outline-offset: 4px;
  }

  .note {
    min-height: 3em;
    margin: 0.5rem 0 0;
    color: var(--th-muted);
  }
  .note strong {
    color: var(--th-text);
    font-family: var(--th-font-heading);
  }

  /* On narrow screens the cards show only the fruit; the note below names it. */
  @media (max-width: 30rem) {
    .name {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    .option {
      padding: 0.6rem 0.2rem;
    }
  }
</style>
