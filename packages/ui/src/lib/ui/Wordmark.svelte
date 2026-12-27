<!--
  The title, which plays its own typo. It first reads "Tyop"; a proofreader's swap mark is
  drawn over the last two letters, they hop into place, and a highlighter sweeps under the
  word. The finished title is what the page holds, so screen readers and reduced motion get
  "Typo Hero" straight away.
-->
<script lang="ts">
  import { onMount } from "svelte";

  let p: HTMLElement;
  let o: HTMLElement;
  let word: HTMLElement;
  let mark: SVGSVGElement;
  let stroke: SVGPathElement;
  let highlight: HTMLElement;
  let shown = $state(false);

  /** Wait for the fonts, so the letters are measured at their final widths. */
  const fontsLoaded = () =>
    Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 900))]);

  onMount(() => {
    const animations: Animation[] = [];
    let cancelled = false;

    void fontsLoaded().then(() => {
      if (cancelled) return;
      shown = true;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const wp = p.offsetWidth;
      const wo = o.offsetWidth;
      const hop = { delay: 900, duration: 480, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" };
      const wrong = [{ color: "var(--th-bad)" }, { color: "var(--th-bad)" }];
      animations.push(
        // "Tyop": the p starts where the o ends up, and the o where the p does.
        p.animate(
          [
            { transform: `translate(${wo}px, 0)` },
            { transform: `translate(${wo / 2}px, -0.22em)` },
            { transform: "none" },
          ],
          { ...hop, fill: "backwards" },
        ),
        o.animate(
          [
            { transform: `translate(${-wp}px, 0)` },
            { transform: `translate(${-wp / 2}px, 0.16em)` },
            { transform: "none" },
          ],
          { ...hop, fill: "backwards" },
        ),
        p.animate(wrong, { duration: 1100, fill: "backwards" }),
        o.animate(wrong, { duration: 1100, fill: "backwards" }),
        mark.animate([{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], {
          delay: 250,
          duration: 1250,
          fill: "both",
        }),
        stroke.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], {
          delay: 250,
          duration: 450,
          easing: "ease-in-out",
          fill: "both",
        }),
        highlight.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], {
          delay: 1350,
          duration: 380,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
          fill: "backwards",
        }),
        word.animate(
          [
            { transform: "none" },
            { transform: "scale(1.06) rotate(-2deg)" },
            { transform: "none" },
          ],
          { delay: 1350, duration: 420, easing: "ease-out" },
        ),
      );
    });

    return () => {
      cancelled = true;
      for (const animation of animations) animation.cancel();
    };
  });
</script>

<span class="wordmark" class:shown aria-hidden="true">
  <span class="word" bind:this={word}>
    <span class="highlight" bind:this={highlight}></span>
    <!-- The letters must touch: any space between them would show. -->
    <!-- prettier-ignore -->
    <span class="letters">Ty<span class="letter" bind:this={p}>p</span><span class="letter" bind:this={o}>o</span></span>
    <svg class="mark" bind:this={mark} viewBox="0 0 100 100" preserveAspectRatio="none">
      <!-- The proofreader's mark for "swap these": over the first letter, under the second. -->
      <path bind:this={stroke} pathLength="1" d="M4 30 C4 0 48 0 50 50 S96 100 96 70" />
    </svg>
  </span>
  <span class="word">Hero</span>
</span>

<style>
  .wordmark {
    display: inline-grid;
    justify-items: center;
    font: 800 clamp(4rem, 19vw, 9.5rem) / 0.88 var(--th-font-heading);
    letter-spacing: -0.035em;
    opacity: 0;
    transition: opacity 200ms ease-out;
  }
  .wordmark.shown {
    opacity: 1;
  }
  .word {
    position: relative;
    display: inline-block;
    isolation: isolate;
  }
  .letter {
    display: inline-block;
  }
  .highlight {
    position: absolute;
    inset: 52% -0.08em 6% -0.08em;
    z-index: -1;
    border-radius: 0.12em;
    background: color-mix(in oklab, var(--level) 45%, transparent);
    transform-origin: left;
  }
  .mark {
    position: absolute;
    /* Spans the last two letters: about the right half of "Typo". */
    left: 47%;
    width: 52%;
    top: -12%;
    height: 118%;
    overflow: visible;
    opacity: 0;
    pointer-events: none;
  }
  .mark path {
    fill: none;
    stroke: var(--level);
    /* In the mark's own units: its box is nearly square, so the line stays even. */
    stroke-width: 4;
    stroke-linecap: round;
    stroke-dasharray: 1;
  }
</style>
