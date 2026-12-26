<!--
  Particles as a neon sign: each character in its tone's color, over a tube bent to the way
  the tone's pitch moves. The theme makes it glow (`data-part="sign"`). A clue lights only
  the half that was right. The text is the particles alone, for screen readers.
-->
<script lang="ts">
  import type { ParticleChart } from "@typo-hero/core";
  import { CONTOUR, contourPath, toneNumber } from "../tones";

  interface Props {
    particles: readonly string[];
    chart: ParticleChart;
    lang: string;
    lit?: "on" | "dim" | "off";
    /** The half to light: the character (its syllable), the tube (its tone), or both. */
    half?: "both" | "syllable" | "tone";
  }
  let { particles, chart, lang, lit = "dim", half = "both" }: Props = $props();

  const glyphs = $derived(
    particles.map((text) => {
      const tone = chart.particles.find((p) => p.text === text)?.tone;
      const pitch = tone ? chart.contours?.[tone] : undefined;
      return { text, tone: tone ? toneNumber(chart, tone) : undefined, pitch };
    }),
  );
</script>

<span class={["sign", half]} data-part="sign" data-lit={lit} {lang}>
  {#each glyphs as { text, tone, pitch }, i (i)}<span class="glyph" data-tone={tone}>
      {text}{#if pitch}<svg viewBox="0 0 {CONTOUR.width} {CONTOUR.height}" aria-hidden="true">
          <path d={contourPath(pitch)} />
        </svg>{/if}
    </span>{/each}
</span>

<style>
  .sign {
    display: inline-flex;
    gap: 0.08em;
    font-family: var(--th-font-subtitle);
    font-weight: 700;
    line-height: 1.15;
  }
  .glyph {
    display: inline-grid;
    justify-items: center;
    color: var(--level);
  }
  svg {
    display: block;
    width: 0.8em;
    height: 0.37em;
    overflow: visible;
  }
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 3;
    stroke-linecap: round;
  }
  /* A dark sign, or the dark half of one. */
  [data-lit="off"] .glyph,
  .tone .glyph {
    color: var(--th-muted);
  }
  .tone path {
    stroke: var(--level);
  }
  /* The right syllable says nothing of the tone, so it has no tone's color. */
  .syllable .glyph {
    color: var(--th-text);
  }
  .syllable path,
  [data-lit="off"] path {
    stroke: var(--th-line);
  }
</style>
