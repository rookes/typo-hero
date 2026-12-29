<!--
  A bonus as it is applied: "×1.2" pops out of what earned it, stays a moment and is gone. Whoever
  uses it says where. Decorative, since the points are read out.
-->
<script lang="ts">
  import { m } from "../../paraglide/messages.js";

  interface Props {
    times: number;
    /** What it is for, where that needs saying. It is then drawn larger. */
    label?: string;
    /** How long to wait first, in milliseconds, so several come one after another. */
    after?: number;
  }
  let { times, label, after = 0 }: Props = $props();
  const shown = $derived(
    m.proof_times({ times: times.toLocaleString(undefined, { maximumFractionDigits: 1 }) }),
  );
</script>

<span
  class={["multiplier", label && "big"]}
  data-part="multiplier"
  style:--after="{after}ms"
  aria-hidden="true"
>
  {#if label}<span>{label}</span>{/if}
  <b>{shown}</b>
</span>

<style>
  .multiplier {
    display: inline-flex;
    gap: 0.35em;
    align-items: baseline;
    width: max-content;
    padding: 0.2em 0.5em;
    border: 2px solid color-mix(in oklab, var(--level) 58%, black);
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font: 800 1.0625rem / 1.1 var(--th-font-heading);
    font-variant-numeric: tabular-nums;
    pointer-events: none;
    animation: times 1700ms var(--after) ease-out both;
  }
  .big {
    font-size: 1.3125rem;
    animation-duration: 2100ms;
  }
  b {
    font-weight: inherit;
  }
  @keyframes times {
    0% {
      opacity: 0;
      transform: translateY(1.4rem) scale(0.4);
    }
    12% {
      opacity: 1;
      transform: translateY(0) scale(1.25);
    }
    20%,
    76% {
      opacity: 1;
      transform: none;
    }
    100% {
      opacity: 0;
      transform: translateY(-0.7rem);
    }
  }
  /* It only shows for a while. */
  @media (prefers-reduced-motion: reduce) {
    .multiplier {
      animation-name: show;
      animation-timing-function: step-end;
    }
    @keyframes show {
      0% {
        opacity: 1;
      }
      100% {
        opacity: 0;
      }
    }
  }
</style>
