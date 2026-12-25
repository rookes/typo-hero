<!--
  What a round of Last Word says about the player's ear: which particles they heard as
  others, and their chart, with the particles named for the first time marked.
-->
<script lang="ts">
  import { m } from "../../paraglide/messages.js";
  import type { ParticleReport } from "../results";
  import ParticleChart from "./ParticleChart.svelte";

  let { report, note, lang }: { report: ParticleReport; note: string; lang: string } = $props();
  const reading = (text: string) => {
    const p = report.chart.particles.find((x) => x.text === text);
    return p ? p.syllable + p.tone : "";
  };
</script>

{#if report.heardAs.length}
  <section>
    <h2>{m.last_word_mixups()}</h2>
    <ul class="mixups">
      {#each report.heardAs as { said, heard, count } (said + heard)}
        <li>
          <span class="sr-only">{m.last_word_heard_as({ said, heard })}</span>
          <span class="pair" aria-hidden="true">
            <b {lang}>{said}</b> <small>{reading(said)}</small>
            <span class="arrow">→</span>
            <b class="heard" {lang}>{heard}</b> <small>{reading(heard)}</small>
          </span>
          {#if count > 1}<span class="times">{m.last_word_times({ count })}</span>{/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<section>
  <h2>{m.last_word_your_chart()}</h2>
  <p>{note}</p>
  <ParticleChart chart={report.chart} history={report.history} fresh={report.fresh} {lang} />
</section>

<style>
  h2 {
    margin: 2.5rem 0 0.75rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }
  p {
    margin: 0 0 0.75rem;
    color: var(--th-muted);
  }
  .mixups {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    padding: 0.5rem 0.9rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
  }
  b {
    font: 700 1.5rem/1.2 var(--th-font-subtitle);
  }
  .heard {
    color: var(--th-bad);
  }
  small,
  .times,
  .arrow {
    color: var(--th-muted);
  }
</style>
