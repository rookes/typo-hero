<!--
  How a player gains a fruit: juice sprays from the typos of a perfect segment and swirls into
  the middle of the screen, where its fruit bursts out, which then shrinks into its place at the top.
  It lies over the page and never takes the pointer. The player may go on at once, and `hurry` then
  brings it home sooner. With reduced motion there is nothing to see here: the fruit is just there.
-->
<script lang="ts">
  import type { Level } from "@typo-hero/core";
  import { onDestroy, tick } from "svelte";
  import type { Box } from "../play/marking";
  import { spray } from "../play/spray";
  import Fruit from "./Fruit.svelte";

  interface Flight {
    level: Level;
    /** Where the juice comes from: around the typos. */
    from: readonly Box[];
    /** How long until they start, in milliseconds. */
    after: number;
    /** The fruit in its place, which may still be hidden. */
    place: () => Element | null | undefined;
  }

  /** Milliseconds from the first juice: when the fruit forms, when it sets off, and how long both take. */
  const FORM = { at: 620, takes: 380 };
  const FLY = { at: 1350, takes: 560 };
  /** How many times faster it all goes once the player has gone on. */
  const HURRY = 5;
  const BOUNCE = "cubic-bezier(0.34, 1.56, 0.64, 1)";

  let shown = $state.raw<{ level: Level; size: number } | null>(null);
  let layer = $state<HTMLElement>();
  let canvas = $state<HTMLCanvasElement>();
  let running: Animation[] = [];
  let frame = 0;

  function stop() {
    cancelAnimationFrame(frame);
    for (const animation of running) animation.cancel();
    running = [];
  }
  onDestroy(stop);

  /** Go faster, since the player has moved on. */
  export function hurry() {
    for (const animation of running) animation.updatePlaybackRate(HURRY);
  }

  /** Draw the juice, frame by frame, in the fruit's color. */
  function draw(specksAt: ReturnType<typeof spray>, now: () => number) {
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen) return;
    const dense = Math.min(2, devicePixelRatio);
    canvas.width = innerWidth * dense;
    canvas.height = innerHeight * dense;
    pen.scale(dense, dense);
    pen.lineCap = "round";
    const juice = getComputedStyle(canvas).color;
    const next = () => {
      frame = requestAnimationFrame(next);
      pen.clearRect(0, 0, innerWidth, innerHeight);
      for (const { from, to, size, opacity, bright } of specksAt(now())) {
        const streak = (color: string, share: number, width: number, seen: number) => {
          pen.globalAlpha = opacity * seen;
          pen.strokeStyle = color;
          pen.lineWidth = width;
          pen.beginPath();
          pen.moveTo(to.x + (from.x - to.x) * share, to.y + (from.y - to.y) * share);
          pen.lineTo(to.x, to.y);
          pen.stroke();
        };
        // The tail is faint and thin, the head full.
        streak(juice, 1, size, 0.35);
        streak(juice, 0.45, size * 1.6, 1);
        if (bright) streak("#fff", 0.2, size * 0.8, 0.75);
      }
    };
    next();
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
    draw(
      spray({ from, to: middle, bursts: FORM.at + 40, width: art }),
      // It keeps the fruit's own time, so it hurries with it.
      () => Number(home.currentTime ?? 0) - after,
    );
    try {
      await home.finished;
      cancelAnimationFrame(frame);
      shown = null;
      running = [];
    } catch {
      // It was stopped: another began, or the screen has gone.
    }
  }
</script>

{#if shown}
  <div class="flight" data-level={shown.level} aria-hidden="true" bind:this={layer}>
    <canvas bind:this={canvas}></canvas>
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
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--level);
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
