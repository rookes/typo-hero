<!--
  How a player gains a fruit: bubbles rise from the typos of a perfect segment and gather in the
  middle of the screen, where they become its fruit, which then shrinks into its place at the top.
  It lies over the page and never takes the pointer. The player may go on at once, and `hurry` then
  brings it home sooner. With reduced motion there is nothing to see here: the fruit is just there.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";
  import { onDestroy, tick } from "svelte";
  import type { Box } from "../play/marking";
  import Fruit from "./Fruit.svelte";

  interface Flight {
    level: Level;
    /** Where the bubbles come from: around the typos. */
    from: readonly Box[];
    /** How long until they start, in milliseconds. */
    after: number;
    /** The fruit in its place, which may still be hidden. */
    place: () => Element | null | undefined;
  }

  /** Milliseconds from the first bubble: when the fruit forms, when it sets off, and how long both take. */
  const FORM = { at: 620, takes: 380 };
  const FLY = { at: 1350, takes: 560 };
  const BUBBLES = 34;
  /** A bubble's own journey, and how far apart the first and the last set off. */
  const TRIP = 560;
  const SPREAD = 260;
  /** How many times faster it all goes once the player has gone on. */
  const HURRY = 5;
  const BOUNCE = "cubic-bezier(0.34, 1.56, 0.64, 1)";

  let shown = $state.raw<{ level: Level; size: number } | null>(null);
  let layer = $state<HTMLElement>();
  let running: Animation[] = [];

  const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

  function stop() {
    for (const animation of running) animation.cancel();
    running = [];
  }
  onDestroy(stop);

  /** Go faster, since the player has moved on. */
  export function hurry() {
    for (const animation of running) animation.updatePlaybackRate(HURRY);
  }

  /** Show it. Resolves once the fruit is in its place, or at once with reduced motion. */
  export async function gather({ level, from, after, place }: Flight): Promise<void> {
    stop();
    if (!from.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    shown = { level, size: Math.round(Math.min(230, Math.max(150, innerWidth * 0.42))) };
    await tick();
    if (!layer) return;
    const fly = layer.querySelector<HTMLElement>(".fly")!;
    const form = layer.querySelector<HTMLElement>(".form")!;
    const glow = layer.querySelector<HTMLElement>(".glow")!;
    const middle = { x: innerWidth / 2, y: innerHeight / 2 };
    const art = form.firstElementChild!.getBoundingClientRect().width;
    type Frames = Parameters<Element["animate"]>[0];
    interface Timing {
      duration: number;
      delay: number;
      easing?: string;
      fill?: "both" | "forwards";
    }
    const animate = (element: Element, frames: Frames, { delay, ...timing }: Timing) => {
      const animation = element.animate(frames, { fill: "both", ...timing, delay: after + delay });
      running.push(animation);
      return animation;
    };

    layer.querySelectorAll<HTMLElement>(".bubble").forEach((bubble, i) => {
      const box = from[i % from.length]!;
      const start = { x: between(box.left, box.right), y: between(box.top, box.bottom) };
      // Each has a spot of its own inside the fruit, so together they take its shape.
      const angle = between(0, 2 * Math.PI);
      const reach = Math.sqrt(Math.random()) * art * 0.38;
      const end = {
        x: middle.x + Math.cos(angle) * reach,
        y: middle.y + Math.sin(angle) * reach,
      };
      // It swings out to one side on the way.
      const bend = between(-0.3, 0.3);
      const half = {
        x: (start.x + end.x) / 2 - (end.y - start.y) * bend,
        y: (start.y + end.y) / 2 + (end.x - start.x) * bend,
      };
      const at = ({ x, y }: { x: number; y: number }, scale: number) =>
        `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale})`;
      const delay = (i / BUBBLES) * SPREAD;
      animate(
        bubble,
        [
          { transform: at(start, 0), easing: "ease-out" },
          { transform: at({ x: start.x, y: start.y - between(8, 26) }, 1), offset: 0.28 },
          { transform: at(half, 0.9), offset: 0.62, easing: "ease-out" },
          { transform: at(end, between(1, 1.5)) },
        ],
        { duration: TRIP, delay },
      );
      bubble.style.opacity = "1";
      animate(bubble, [{ opacity: 1 }, { opacity: 0 }], {
        ...{ duration: 200, delay: FORM.at + 140, fill: "forwards" },
      });
    });

    animate(
      form,
      [
        { transform: "scale(0) rotate(-24deg)", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: "none", opacity: 1 },
      ],
      { duration: FORM.takes, delay: FORM.at, easing: BOUNCE },
    );
    animate(
      glow,
      [
        { transform: "scale(0.2)", opacity: 0 },
        { transform: "scale(1)", opacity: 1, offset: 0.3 },
        { transform: "scale(1.12)", opacity: 0.9, offset: 0.75 },
        { transform: "scale(0.5)", opacity: 0 },
      ],
      { duration: FLY.at + 180 - FORM.at, delay: FORM.at, easing: "ease-out" },
    );

    const target = place()?.getBoundingClientRect();
    const to = target?.width
      ? {
          x: target.left + target.width / 2 - middle.x,
          y: target.top + target.height / 2 - middle.y,
          scale: target.width / art,
        }
      : { x: 0, y: -middle.y, scale: 0.1 };
    const home = animate(
      fly,
      [
        { transform: "none", easing: "ease-out" },
        // It sinks a little first, like something about to jump.
        { transform: "translateY(12px) scale(1.07)", offset: 0.24, easing: "ease-in-out" },
        { transform: `translate(${to.x}px, ${to.y}px) scale(${to.scale})` },
      ],
      { duration: FLY.takes, delay: FLY.at },
    );
    try {
      await home.finished;
      shown = null;
      running = [];
    } catch {
      // It was stopped: another began, or the screen has gone.
    }
  }
</script>

{#if shown}
  <div class="flight" data-level={shown.level} aria-hidden="true" bind:this={layer}>
    {#each { length: BUBBLES } as _, i (i)}
      <i class="bubble" style:--size="{7 + ((i * 5) % 11)}px"></i>
    {/each}
    <div class="fly">
      <div class="glow"></div>
      <div class="form"><Fruit level={shown.level} size={shown.size} /></div>
    </div>
  </div>
{/if}

<style>
  .flight {
    position: fixed;
    inset: 0;
    z-index: 15;
    overflow: hidden;
    pointer-events: none;
  }
  .bubble {
    position: absolute;
    top: 0;
    left: 0;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: radial-gradient(
      circle at 34% 30%,
      color-mix(in oklab, var(--level) 35%, white) 0 18%,
      var(--level) 46%
    );
    box-shadow: 0 0 0 1px color-mix(in oklab, var(--level) 60%, black);
    opacity: 0;
    will-change: transform;
  }
  .fly {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    will-change: transform;
  }
  .fly > * {
    grid-area: 1 / 1;
  }
  .glow {
    width: 19rem;
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      color-mix(in oklab, var(--level) 70%, white) 0,
      color-mix(in oklab, var(--level) 60%, transparent) 38%,
      transparent 70%
    );
  }
  .form {
    filter: drop-shadow(0 8px 14px rgb(0 0 0 / 0.35));
  }
</style>
