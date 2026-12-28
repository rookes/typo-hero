<!--
  Sets the reading speed that Normal pauses to suit: a slider from slow to fast, with the speed
  in the language's own units. Choosing a difficulty puts it back to where it starts.
-->
<script lang="ts">
  import type { GamePack, ReadingPace } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { PACES, paceName } from "../difficulty";
  import Info from "./Info.svelte";

  interface Props {
    pack: Pick<GamePack, "reading">;
    value: ReadingPace;
  }
  let { pack, value = $bindable() }: Props = $props();

  const id = $props.id();
  const name = $derived(paceName(pack, value));
</script>

<div class="pace" style:--filled={PACES.indexOf(value) / (PACES.length - 1)}>
  <div class="head">
    <span>
      <label for={id}>{m.pace_label()}</label>
      <Info label={m.info_about({ what: m.pace_label() })} note={m.pace_note()} />
    </span>
    <output for={id}>{name}</output>
  </div>
  <input
    {id}
    type="range"
    min="0"
    max={PACES.length - 1}
    step="1"
    aria-valuetext={name}
    bind:value={() => PACES.indexOf(value), (at) => (value = PACES[at]!)}
  />
</div>

<style>
  .pace {
    width: 100%;
    max-width: 28rem;
  }
  .head {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0 1rem;
    font: 700 1.25rem var(--th-font-heading);
  }
  output {
    font-size: 1rem;
  }
  input {
    display: block;
    width: 100%;
    height: 44px;
    margin: 0;
    border-radius: 999px;
    background: none;
    appearance: none;
    cursor: pointer;
  }
  /* A chunky groove and knob, like the other controls. Each browser names its own parts. */
  input::-webkit-slider-runnable-track {
    height: 14px;
    border: 2px solid var(--th-line);
    border-radius: 999px;
    background: linear-gradient(var(--level) 0 0) 0 / calc(var(--filled) * 100%) 100% no-repeat
      var(--th-surface);
  }
  input::-moz-range-track {
    height: 10px;
    border: 2px solid var(--th-line);
    border-radius: 999px;
    background: var(--th-surface);
  }
  input::-moz-range-progress {
    height: 10px;
    border-radius: 999px;
    background: var(--level);
  }
  input::-webkit-slider-thumb {
    width: 32px;
    height: 32px;
    margin-top: -11px;
    border: 2px solid color-mix(in oklab, var(--level) 58%, black);
    border-radius: 50%;
    background: var(--level);
    box-shadow: inset 0 -4px 0 color-mix(in oklab, var(--level) 58%, black);
    appearance: none;
    transition: transform var(--th-motion) var(--th-ease);
  }
  input::-moz-range-thumb {
    width: 28px;
    height: 28px;
    border: 2px solid color-mix(in oklab, var(--level) 58%, black);
    border-radius: 50%;
    background: var(--level);
    box-shadow: inset 0 -4px 0 color-mix(in oklab, var(--level) 58%, black);
    transition: transform var(--th-motion) var(--th-ease);
  }
  @media (hover: hover) {
    input:hover::-webkit-slider-thumb {
      transform: scale(1.1);
    }
    input:hover::-moz-range-thumb {
      transform: scale(1.1);
    }
  }
  input:active::-webkit-slider-thumb {
    transform: scale(0.94);
  }
  input:active::-moz-range-thumb {
    transform: scale(0.94);
  }
</style>
