<!--
  Progress through a session: one dot per clip. Played clips are filled, and the current one
  is larger and gently pulses. No numbers are shown; screen readers hear "Clip 2 of 5".
-->
<script lang="ts">
  import { m } from "../../paraglide/messages.js";

  let { total, current }: { total: number; current: number } = $props();
</script>

<div
  class="dots"
  data-part="progress"
  role="progressbar"
  aria-label={m.progress_name()}
  aria-valuemin={1}
  aria-valuemax={total}
  aria-valuenow={current + 1}
  aria-valuetext={m.progress_label({ current: current + 1, total })}
>
  {#each { length: total }, clip (clip)}
    <span
      class="dot"
      data-clip={clip}
      data-state={clip < current ? "done" : clip === current ? "current" : "next"}
    ></span>
  {/each}
</div>

<style>
  .dots {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }
  .dot {
    width: 12px;
    height: 12px;
    border: var(--th-border) solid var(--th-line);
    border-radius: 50%;
    transition:
      background-color var(--th-motion) ease-out,
      transform var(--th-motion) var(--th-ease);
  }
  .dot[data-state="done"] {
    border-color: color-mix(in oklab, var(--level) 58%, black);
    background: var(--level);
  }
  .dot[data-state="current"] {
    width: 18px;
    height: 18px;
    border: 3px solid var(--level);
    background: var(--th-bg);
    animation: pulse 1.6s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      box-shadow: 0 0 0 5px color-mix(in oklab, var(--level) 30%, transparent);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .dot[data-state="current"] {
      animation: none;
    }
  }
</style>
