<!--
  The results screen: the share of typos caught, in the level's color, then the counts and
  times, every line that played with its typo marked, and the details.
-->
<script lang="ts">
  import Download from "@lucide/svelte/icons/download";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Settings from "@lucide/svelte/icons/settings-2";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import { m } from "../paraglide/messages.js";
  import { levelName } from "../lib/levels";
  import type { Prepared } from "../lib/prepare";
  import { exportLog, markTypo, resultsOf } from "../lib/results";
  import Button from "../lib/ui/Button.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";

  let {
    prepared,
    onagain,
    onsettings,
  }: { prepared: Prepared; onagain: () => Promise<void>; onsettings: () => void } = $props();

  const { game, pack, source } = $derived(prepared);
  const level = $derived(game.session.level);
  const results = $derived(resultsOf(game, pack));
  const summary = $derived(results.summary);
  let busy = $state(false);

  const number = (value: number, digits = 0) =>
    new Intl.NumberFormat(undefined, {
      maximumFractionDigits: digits,
      minimumFractionDigits: digits,
    }).format(value);
  const percent = (share: number) =>
    new Intl.NumberFormat(undefined, { style: "percent" }).format(share);
  /** Seconds as "1:05", or "42 s" under a minute. */
  function clock(seconds: number) {
    if (seconds < 60) return m.seconds({ value: number(seconds) });
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  const details = $derived(
    [
      { label: m.results_wrong_spots(), value: summary.wrongSpots },
      { label: m.results_false_alarms(), value: summary.falseAlarms },
      { label: m.results_idle(), value: summary.idleStops },
      { label: m.results_fixes(), value: summary.correctFixes },
    ].filter((d) => d.value > 0),
  );

  async function again() {
    busy = true;
    try {
      await onagain();
    } finally {
      busy = false;
    }
  }

  function save() {
    const data = JSON.stringify(exportLog(game, { id: source.id, title: source.title }), null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), {
      href: url,
      download: `typo-hero-${game.session.seed}.json`,
    });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<main class="results" data-part="screen">
  <h1 class="sr-only">{m.results_title()}</h1>

  <section class="lead">
    <div class="badge">
      <span class="fruit"><Fruit {level} size={64} /></span>
      {#if summary.percent === null}
        <span class="share small">{m.results_no_typos()}</span>
      {:else}
        <span class="share">{percent(summary.percent)}</span>
        <span class="share-label">{m.results_caught_share()}</span>
      {/if}
    </div>
    <p class="played">{m.results_played({ fruit: levelName(level) })}</p>
    {#if summary.rareFinds}
      <p class="rare">
        <Sparkles size={20} aria-hidden="true" />
        {summary.rareFinds === 1
          ? m.results_rare_one()
          : m.results_rare({ count: summary.rareFinds })}
      </p>
    {/if}
  </section>

  <dl class="stats">
    <div class="stat good">
      <dt>{m.results_caught()}</dt>
      <dd>{summary.caught}</dd>
    </div>
    <div class="stat bad">
      <dt>{m.results_missed()}</dt>
      <dd>{summary.missed}</dd>
    </div>
    <div class="stat">
      <dt>{m.results_time()}</dt>
      <dd>{clock(summary.seconds)}</dd>
    </div>
    <div class="stat">
      <dt>{m.results_per_char()}</dt>
      <dd>
        {summary.perCharacter === null
          ? "–"
          : m.seconds({ value: number(summary.perCharacter, 2) })}
      </dd>
    </div>
  </dl>

  <div class="actions">
    <Button size="lg" icon={RotateCcw} onclick={again} disabled={busy}>{m.results_again()}</Button>
    <Button variant="secondary" size="lg" icon={Settings} onclick={onsettings}>
      {m.results_settings()}
    </Button>
  </div>

  <section class="lines">
    <h2>{m.results_lines()}</h2>
    {#each results.clips as clip (clip.number)}
      <h3>
        {m.results_clip({ number: clip.number })}
        {#if clip.skipped}<span class="skipped">{m.results_skipped()}</span>{/if}
      </h3>
      <ol>
        {#each clip.lines as line (line.index)}
          {@const marked = markTypo(line)}
          <li class={["line", line.outcome]}>
            <span class="text" lang={pack.language.code}>
              {marked.before}{#if line.edit}<mark class:gap={marked.gap}>
                  {marked.gap ? "‸" : marked.typo}
                </mark>{/if}{marked.after}
            </span>
            {#if line.outcome === "caught"}
              <span class="verdict">
                <span aria-hidden="true">✓</span><span class="sr-only">
                  {m.results_line_caught()}
                </span>
              </span>
            {:else if line.outcome === "missed"}
              <span class="verdict">
                <span aria-hidden="true">✗</span><span class="sr-only">
                  {m.results_line_missed()}
                </span>
              </span>
            {/if}
            <span
              class="bar"
              style:--share={line.time / results.longest}
              title={m.seconds({ value: number(line.time / 1000, 1) })}
            ></span>
          </li>
        {/each}
      </ol>
    {/each}
  </section>

  <details class="details">
    <summary>{m.results_details()}</summary>
    {#if details.length || summary.averageReaction !== null}
      <dl class="counts">
        {#each details as d (d.label)}
          <div>
            <dt>{d.label}</dt>
            <dd>{d.value}</dd>
          </div>
        {/each}
        {#if summary.averageReaction !== null}
          <div>
            <dt>{m.results_reaction()}</dt>
            <dd>{m.seconds({ value: number(summary.averageReaction, 1) })}</dd>
          </div>
        {/if}
      </dl>
    {/if}
    {#if results.typos.length}
      <h3>{m.results_typos()}</h3>
      <ul class="typos">
        {#each results.typos as typo (typo.line)}
          <li class={typo.line.outcome}>
            <Fruit level={typo.level} size={24} />
            <span class="kind">{typo.kind}</span>
            <code lang={pack.language.code}>{typo.change}</code>
            {#if typo.line.fixed === false && typo.line.typed}
              <span class="typed">{m.results_typed({ text: typo.line.typed })}</span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
    <p class="seed">{m.results_seed({ seed: game.session.seed })}</p>
    <Button variant="secondary" icon={Download} onclick={save}>{m.results_export()}</Button>
  </details>
</main>

<style>
  .results {
    min-height: 100dvh;
    padding: 2rem clamp(1rem, 4vw, 3rem) 4rem;
  }
  .results > * {
    max-width: 44rem;
    margin-inline: auto;
  }

  /* The share caught, large, on a badge of the level's color that pops in. */
  .lead {
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    text-align: center;
  }
  .badge {
    --edge: color-mix(in oklab, var(--level) 58%, black);
    position: relative;
    display: grid;
    place-content: center;
    justify-items: center;
    width: clamp(12rem, 52vw, 15rem);
    aspect-ratio: 1;
    border: var(--th-border) solid var(--edge);
    border-radius: 50%;
    background: var(--level);
    color: var(--on-level);
    box-shadow:
      0 calc(var(--th-depth) * 2) 0 var(--edge),
      inset 0 4px 0 rgb(255 255 255 / 0.35);
    animation: pop 520ms var(--th-ease) backwards;
  }
  .fruit {
    position: absolute;
    top: -1.25rem;
    right: -0.5rem;
    transform: rotate(14deg);
    animation: pop 520ms 180ms var(--th-ease) backwards;
  }
  .share {
    font: 800 clamp(3.5rem, 16vw, 4.75rem) / 1 var(--th-font-heading);
    letter-spacing: -0.03em;
  }
  .share.small {
    max-width: 9rem;
    font-size: 1.5rem;
    line-height: 1.1;
  }
  .share-label {
    font: 700 1.125rem var(--th-font-heading);
  }
  .played {
    margin: 0.5rem 0 0;
    font: 800 clamp(1.5rem, 6vw, 2rem) / 1.1 var(--th-font-heading);
  }
  .rare {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    padding: 0.3rem 0.9rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--level) 22%, var(--th-raised));
    font-weight: 700;
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(0.6);
    }
  }

  .stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr));
    gap: 0.75rem;
    margin-top: 2rem;
    margin-bottom: 0;
  }
  .stat {
    padding: 0.8rem 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    transition: transform var(--th-motion) var(--th-ease);
  }
  @media (hover: hover) {
    .stat:hover {
      transform: translateY(calc(-1 * var(--th-lift))) rotate(-1deg);
    }
  }
  .stat dt {
    color: var(--th-muted);
    font-size: 0.9375rem;
  }
  .stat dd {
    margin: 0;
    font: 800 2rem/1.1 var(--th-font-heading);
  }
  .stat.good dd {
    color: color-mix(in oklab, var(--level) 45%, var(--th-text));
  }
  .stat.bad dd {
    color: var(--th-bad);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem;
    margin-top: 2rem;
  }

  h2 {
    margin: 2.5rem auto 0.5rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }
  h3 {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin: 1.25rem 0 0.4rem;
    font: 700 1.125rem var(--th-font-heading);
  }
  .skipped {
    color: var(--th-muted);
    font: 400 0.9375rem var(--th-font);
  }
  ol,
  .typos {
    display: grid;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .line {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.15rem 0.75rem;
    padding: 0.45rem 0.8rem;
    border-radius: calc(var(--th-radius) * 0.6);
    background: var(--th-surface);
    font-family: var(--th-font-subtitle);
  }
  mark {
    padding: 0 0.1em;
    border-radius: 0.25em;
    background: color-mix(in oklab, var(--level) 55%, transparent);
    color: inherit;
  }
  .missed mark {
    background: color-mix(in oklab, var(--th-bad) 30%, transparent);
    text-decoration: underline wavy var(--th-bad);
  }
  mark.gap {
    font-weight: 700;
  }
  .verdict {
    font: 800 1.25rem var(--th-font-heading);
  }
  .caught .verdict {
    color: color-mix(in oklab, var(--level) 45%, var(--th-text));
  }
  .missed .verdict {
    color: var(--th-bad);
  }
  /* The time spent on a line, as a short bar under it. */
  .bar {
    grid-column: 1 / -1;
    width: calc(var(--share) * 100%);
    min-width: 4px;
    height: 4px;
    border-radius: 2px;
    background: color-mix(in oklab, var(--th-text) 25%, transparent);
  }

  .details {
    margin-top: 2.5rem;
  }
  .details summary {
    width: fit-content;
    font: 800 1.5rem var(--th-font-heading);
    cursor: pointer;
  }
  .details summary:hover {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .counts {
    display: grid;
    gap: 0.3rem;
    margin: 1rem 0 0;
  }
  .counts div {
    display: flex;
    justify-content: space-between;
    max-width: 22rem;
  }
  .counts dd {
    margin: 0;
    font-weight: 700;
  }
  .typos li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .kind {
    font-weight: 700;
  }
  .typed {
    color: var(--th-muted);
  }
  .seed {
    color: var(--th-muted);
  }

  @media (prefers-reduced-motion: reduce) {
    .badge,
    .fruit {
      animation: none;
    }
  }
</style>
