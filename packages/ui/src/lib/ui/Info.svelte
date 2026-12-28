<!--
  A note that stays out of the way: a small "i" that shows it in a bubble, while a pointer rests on
  it or once it is pressed. The bubble opens under the nearest positioned parent, at its full width.
-->
<script lang="ts">
  import InfoIcon from "@lucide/svelte/icons/info";

  let { label, note }: { /** What the note is about. */ label: string; note: string } = $props();
  const id = $props.id();
  let open = $state(false);
</script>

<button
  type="button"
  aria-label={label}
  aria-expanded={open}
  aria-describedby={id}
  onclick={() => (open = !open)}
  onblur={() => (open = false)}
  onkeydown={(event) => {
    if (event.key === "Escape") open = false;
  }}
>
  <InfoIcon size={18} aria-hidden="true" />
</button>
<span {id} class="bubble" class:open role="tooltip">{note}</span>

<style>
  button {
    display: inline-grid;
    place-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--th-muted);
    vertical-align: middle;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: -2px;
  }
  .bubble {
    position: absolute;
    top: calc(100% + 0.25rem);
    left: 0;
    z-index: 5;
    max-width: 100%;
    padding: 0.6rem 0.8rem;
    border: 2px solid var(--th-line);
    border-radius: calc(var(--th-radius) * 0.6);
    background: var(--th-raised);
    color: var(--th-text);
    font: 0.9375rem/1.4 var(--th-font);
    box-shadow: var(--th-shadow);
    visibility: hidden;
    opacity: 0;
    transition: opacity var(--th-motion);
  }
  .bubble.open {
    visibility: visible;
    opacity: 1;
  }
  @media (hover: hover) {
    button:hover {
      color: var(--th-text);
    }
    button:hover + .bubble {
      visibility: visible;
      opacity: 1;
    }
  }
</style>
