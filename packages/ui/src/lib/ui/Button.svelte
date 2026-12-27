<!--
  A chunky button that stands up from the page and presses down like a key.
  It rises under the pointer, sinks when pressed, and shows the focus ring from the keyboard.
  The main button takes the level's color; with no children it is a round icon button,
  named by `label`.
-->
<script lang="ts">
  import type { LucideIcon } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import type { HTMLButtonAttributes } from "svelte/elements";

  interface Props extends HTMLButtonAttributes {
    variant?: "primary" | "secondary" | "quiet";
    size?: "md" | "lg" | "xl";
    icon?: LucideIcon;
    /** The spoken name of an icon-only button, also shown as its tooltip. */
    label?: string;
    children?: Snippet;
    /** The button element, for moving the focus to it. */
    element?: HTMLButtonElement;
  }

  let {
    variant = "primary",
    size = "md",
    icon: Icon,
    label,
    children,
    class: className,
    type = "button",
    element = $bindable(),
    ...rest
  }: Props = $props();

  const iconSize = { md: 22, lg: 26, xl: 30 };
</script>

<button
  bind:this={element}
  {type}
  class={["btn", variant, size, !children && "round", className]}
  aria-label={children ? undefined : label}
  title={children ? undefined : label}
  {...rest}
>
  {#if Icon}
    <Icon size={iconSize[size]} strokeWidth={2.6} aria-hidden="true" />
  {/if}
  {#if children}
    <span>{@render children()}</span>
  {/if}
</button>

<style>
  .btn {
    /* The face, the text on it, and the darker edge that shows the button's depth. */
    --face: var(--level);
    --ink: var(--on-level);
    --edge: color-mix(in oklab, var(--face) 58%, black);
    --gloss: inset 0 2px 0 rgb(255 255 255 / 0.35);

    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5em;
    min-height: 48px;
    margin-bottom: var(--th-depth);
    padding: 0.5em 1.4em;
    border: var(--th-border) solid var(--edge);
    border-radius: 999px;
    background: var(--face);
    color: var(--ink);
    box-shadow:
      0 var(--th-depth) 0 var(--edge),
      var(--gloss);
    font: 700 1.125rem/1.1 var(--th-font-heading);
    letter-spacing: 0.01em;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease),
      background-color var(--th-motion) ease-out;
  }

  @media (hover: hover) {
    .btn:hover:not(:disabled) {
      background: color-mix(in oklab, var(--face) 88%, white);
      transform: translateY(calc(-1 * var(--th-lift)));
      box-shadow:
        0 calc(var(--th-depth) + var(--th-lift)) 0 var(--edge),
        var(--gloss);
    }
  }

  .btn:active:not(:disabled) {
    transform: translateY(var(--th-depth));
    box-shadow:
      0 0 0 var(--edge),
      var(--gloss);
    transition-duration: 40ms;
  }

  .btn:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: 4px;
  }

  .btn:disabled {
    cursor: not-allowed;
    opacity: 0.45;
  }

  .secondary {
    --face: var(--th-raised);
    --ink: var(--th-text);
    --edge: var(--th-line);
  }

  .quiet {
    --face: transparent;
    --edge: transparent;
    --ink: var(--th-text);
    --gloss: 0 0 transparent;
    margin-bottom: 0;
    box-shadow: none;
  }
  @media (hover: hover) {
    .quiet:hover:not(:disabled) {
      --face: color-mix(in oklab, var(--th-text) 9%, transparent);
      box-shadow: none;
    }
  }
  .quiet:active:not(:disabled) {
    transform: scale(0.96);
    box-shadow: none;
  }

  .lg {
    min-height: 60px;
    padding: 0.5em 1.7em;
    font-size: 1.375rem;
  }

  .xl {
    min-height: 76px;
    padding: 0.45em 2.2em;
    font-size: 1.875rem;
    letter-spacing: 0.02em;
  }

  .round {
    width: 56px;
    height: 56px;
    min-height: 0;
    padding: 0;
  }
  .round.lg {
    width: 68px;
    height: 68px;
  }
</style>
