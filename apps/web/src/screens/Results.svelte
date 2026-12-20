<!--
  The results screen, the same for every mode: the headline in the level's color, a few
  counts, then the typos. Each typo is a juice splotch in its row (a clip, or a level) and a
  card in the list below, in the same order; a splotch and its card light each other up, and
  choosing one selects both. The cards scroll in their own box. Then the share image, and
  what next.
-->
<script lang="ts">
  import Copy from "@lucide/svelte/icons/copy";
  import Download from "@lucide/svelte/icons/download";
  import Home from "@lucide/svelte/icons/house";
  import ImageIcon from "@lucide/svelte/icons/image";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Settings from "@lucide/svelte/icons/settings-2";
  import Share from "@lucide/svelte/icons/share-2";
  import { tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { levelName } from "../lib/levels";
  import type { Prepared } from "../lib/prepare";
  import { exportLog, type Mark, type MarkedLine, type Report } from "../lib/results";
  import { canShareImage, drawShare, pngOf, sendImage, WIDTH } from "../lib/share-image";
  import Button from "../lib/ui/Button.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import Splotch from "../lib/ui/Splotch.svelte";

  interface Props {
    report: Report;
    prepared: Prepared;
    /** The words on the main button: "Play again", or "Practice this climb". */
    againLabel: string;
    onagain: () => Promise<void>;
    onsettings: () => void;
    onhome: () => void;
  }
  let { report, prepared, againLabel, onagain, onsettings, onhome }: Props = $props();

  let busy = $state(false);
  let lit = $state<number | null>(null);
  let chosen = $state<number | null>(null);
  let details = $state(false);
  let copied = $state<string | null>(null);
  /** The share image, once drawn, and whether this device shares it through a share sheet. */
  let image = $state<{ url: string; blob: Blob; sheet: boolean } | null>(null);
  let box = $state<HTMLElement>();
  let above = $state(false);
  let below = $state(false);

  const lang = $derived(prepared.pack.language.code);
  /** Every card, numbered in the order the splotches show them. */
  const cards = $derived(report.rows.flatMap((r) => r.cards).map((card, i) => ({ ...card, i })));
  const rows = $derived.by(() => {
    let i = 0;
    return report.rows.map((row) => ({
      ...row,
      cards: row.cards.map((card) => ({ ...card, i: i++ })),
    }));
  });
  const STATUS: Record<Mark, () => string> = {
    caught: m.results_status_caught,
    found: m.results_status_found,
    missed: m.results_status_missed,
  };

  async function again() {
    busy = true;
    try {
      await onagain();
    } finally {
      busy = false;
    }
  }

  /** Choose a typo, or let it go if it was chosen; a splotch brings its card into view. */
  async function choose(i: number, scroll: boolean) {
    chosen = chosen === i ? null : i;
    if (chosen === null || !scroll) return;
    await tick();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    box
      ?.querySelector(`[data-card="${i}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }

  /** The splotch opens or closes its card; closing drops any text selected in it. */
  function toggle(event: MouseEvent, i: number) {
    const selection = getSelection();
    const card = (event.currentTarget as HTMLElement).closest("li");
    if (selection?.anchorNode && card?.contains(selection.anchorNode)) selection.removeAllRanges();
    void choose(i, false);
  }

  /** A click on a closed card's text opens it, unless it ended a drag that selected some. */
  function open(i: number) {
    if (chosen !== i && !getSelection()?.toString()) void choose(i, false);
  }

  /** Shade the box's edges where more cards are hidden. */
  function edges() {
    if (!box) return;
    above = box.scrollTop > 2;
    below = box.scrollTop + box.clientHeight < box.scrollHeight - 2;
  }
  $effect(() => {
    void details;
    void tick().then(edges);
  });

  // Draw the share image for this report.
  $effect(() => {
    const shown = report;
    let url: string | null = null;
    let gone = false;
    drawShare(shown)
      .then(pngOf)
      .then((blob) => {
        if (gone) return;
        url = URL.createObjectURL(blob);
        image = { url, blob, sheet: canShareImage(blob) };
      })
      .catch(() => (image = null));
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  });

  async function send() {
    if (!image) return;
    const sent = await sendImage(image.blob, "typo-hero");
    copied =
      sent === "copied"
        ? m.results_image_copied()
        : sent === "saved"
          ? m.results_image_saved()
          : null;
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(report.share);
      copied = m.results_copied();
    } catch {
      copied = m.results_copy_failed();
    }
  }

  function save() {
    if (prepared.mode !== "clips") return;
    const { game, source } = prepared;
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

{#snippet sentence(marked: MarkedLine, slip: boolean)}
  <span class="sentence" {lang}>
    {marked.before}<mark class:gap={marked.gap} class:slip>
      {marked.gap ? "‸" : marked.typo}
    </mark>{marked.after}
  </span>
{/snippet}

<main class="results" data-part="screen">
  <h1 class="sr-only">{m.results_title()}</h1>

  <section class="lead">
    <p class="kicker">{report.kicker}</p>
    <div class="badge">
      <span class="fruit"><Fruit level={report.level} size={64} /></span>
      <span class="share" class:small={report.headline.length > 5}>{report.headline}</span>
      <span class="share-label">{report.headlineLabel}</span>
    </div>
    <p class="played">{report.title}</p>
  </section>

  <dl class="stats">
    {#each report.stats as stat (stat.label)}
      <div class={["stat", stat.tone]}>
        <dt>{stat.label}</dt>
        <dd>{stat.value}</dd>
      </div>
    {/each}
  </dl>

  <section class="typos">
    <h2>{m.results_typos_heading()}</h2>
    {#if cards.length}
      <div class="rows" aria-label={m.results_marks_label()}>
        {#each rows as row (row.label)}
          <span class="row-label" style:--row={`var(--th-level-${row.level})`}>{row.label}</span>
          <span class="spots">
            {#each row.cards as card (card.i)}
              <button
                type="button"
                class={["spot", card.mark]}
                class:lit={lit === card.i}
                class:chosen={chosen === card.i}
                aria-label={`${STATUS[card.mark]()}: ${card.change}`}
                aria-pressed={chosen === card.i}
                onpointerenter={() => (lit = card.i)}
                onpointerleave={() => (lit = null)}
                onfocus={() => (lit = card.i)}
                onblur={() => (lit = null)}
                onclick={() => choose(card.i, true)}
              >
                <Splotch seed={card.i} level={card.level} mark={card.mark} />
              </button>
            {/each}
          </span>
          <span class="row-count">
            {row.cards.filter((c) => c.mark === "caught").length}/{row.cards.length}
          </span>
        {/each}
      </div>
      <p class="note">{report.note}</p>

      <div class="box" class:above class:below>
        <ol class="cards" bind:this={box} onscroll={edges}>
          {#each cards as card (card.i)}
            <li
              data-card={card.i}
              class={["card", card.mark]}
              class:lit={lit === card.i}
              class:chosen={chosen === card.i}
              style:--sq={`var(--th-level-${card.level})`}
              onpointerenter={() => (lit = card.i)}
              onpointerleave={() => (lit = null)}
            >
              <div class="head">
                <button
                  type="button"
                  class="toggle"
                  aria-expanded={details || chosen === card.i}
                  aria-label={`${STATUS[card.mark]()}: ${card.change}`}
                  onfocus={() => (lit = card.i)}
                  onblur={() => (lit = null)}
                  onclick={(event) => toggle(event, card.i)}
                >
                  <span class="spot small" aria-hidden="true">
                    <Splotch seed={card.i} level={card.level} mark={card.mark} />
                  </span>
                </button>
                <!-- A click opens the card; keys do it on the button. Once open, the text is
                     the player's to select, so only the button closes it. -->
                <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
                <span
                  class="versions"
                  class:open={details || chosen === card.i}
                  onclick={() => open(card.i)}
                >
                  {#if details || chosen === card.i}
                    <span class="version">
                      <span class="tag">{m.results_as_shown()}</span>
                      {@render sentence(card.shown, true)}
                    </span>
                    <span class="version">
                      <span class="tag">{m.results_should_read()}</span>
                      {@render sentence(card.line, false)}
                    </span>
                  {:else}
                    {@render sentence(card.line, false)}
                  {/if}
                </span>
              </div>
              {#if details || chosen === card.i}
                <p class="about">
                  <b>{STATUS[card.mark]()}</b> · {card.kind}:
                  <code {lang}>{card.change}</code>
                  · <Fruit level={card.fruit} size={18} />
                  {m.results_rated({ rating: card.rating.toFixed(1) })}
                  {#if card.typed}
                    · {m.results_typed({ text: card.typed })}
                  {/if}
                </p>
              {/if}
            </li>
          {/each}
        </ol>
      </div>
      <Button variant="quiet" onclick={() => (details = !details)}>
        {details ? m.results_hide_details() : m.results_show_details()}
      </Button>
    {:else}
      <p class="note">{m.results_none_played()}</p>
    {/if}
  </section>

  <section class="share-box">
    <h2>{m.results_share()}</h2>
    <div class="share-frame" style:--w="{WIDTH}px">
      {#if image}
        <img class="share-image" src={image.url} alt={report.share} width={WIDTH} />
      {/if}
    </div>
    <div class="share-actions">
      <Button
        variant="secondary"
        icon={image?.sheet ? Share : ImageIcon}
        onclick={send}
        disabled={!image}
      >
        {image?.sheet ? m.results_share_image() : m.results_copy_image()}
      </Button>
      <Button variant="quiet" icon={Copy} onclick={copyText}>{m.results_copy_text()}</Button>
      <span class="copied" role="status">{copied ?? ""}</span>
    </div>
  </section>

  <div class="actions">
    <Button size="lg" icon={RotateCcw} onclick={again} disabled={busy}>{againLabel}</Button>
    {#if prepared.mode === "rush" && prepared.daily}
      <Button variant="secondary" size="lg" icon={Home} onclick={onhome}>{m.results_home()}</Button>
    {:else}
      <Button variant="secondary" size="lg" icon={Settings} onclick={onsettings}>
        {m.results_settings()}
      </Button>
    {/if}
  </div>

  {#if report.details.length || prepared.mode === "clips"}
    <details class="details">
      <summary>{m.results_details()}</summary>
      {#if report.details.length}
        <dl class="counts">
          {#each report.details as d (d.label)}
            <div>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          {/each}
        </dl>
      {/if}
      {#if prepared.mode === "clips"}
        <p class="seed">
          {m.results_seed({ seed: prepared.game.session.seed })} · {levelName(report.level)}
        </p>
        <Button variant="secondary" icon={Download} onclick={save}>{m.results_export()}</Button>
      {/if}
    </details>
  {/if}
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

  /* The headline, large, on a badge of the level's color that pops in. */
  .lead {
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    text-align: center;
  }
  .kicker {
    margin: 0;
    color: var(--th-muted);
    font: 700 1rem var(--th-font-heading);
    letter-spacing: 0.04em;
    text-transform: uppercase;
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
    font-size: clamp(2.5rem, 11vw, 3.25rem);
  }
  .share-label {
    max-width: 9rem;
    font: 700 1.125rem var(--th-font-heading);
  }
  .played {
    margin: 0.5rem 0 0;
    font: 800 clamp(1.5rem, 6vw, 2rem) / 1.1 var(--th-font-heading);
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

  h2 {
    margin: 2.5rem auto 0.75rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }

  /* Rows of splotches: one per clip or level. */
  .rows {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  .row-label {
    color: color-mix(in oklab, var(--row) 55%, var(--th-text));
    font: 700 1rem var(--th-font-heading);
  }
  .row-count {
    color: var(--th-muted);
    font-variant-numeric: tabular-nums;
  }
  .spots {
    display: flex;
    flex-wrap: wrap;
    gap: 0.15rem;
  }
  .spot {
    display: block;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease);
  }
  .spot.small {
    flex: none;
    align-self: center;
    width: 1.25rem;
    height: 1.25rem;
    cursor: inherit;
  }
  .spot.lit,
  button.spot:hover {
    transform: translateY(-3px) scale(1.15) rotate(-8deg);
  }
  .spot.chosen {
    box-shadow:
      0 0 0 2px var(--th-bg),
      0 0 0 5px var(--th-focus);
  }
  .spot:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: 1px;
  }
  .note {
    margin: 0.75rem 0;
    color: var(--th-muted);
  }

  /* The cards scroll in their own box; shading at the edges says there is more. */
  .box {
    position: relative;
  }
  .box::before,
  .box::after {
    content: "";
    position: absolute;
    inset-inline: 0;
    height: 1.5rem;
    pointer-events: none;
    opacity: 0;
    transition: opacity var(--th-motion);
  }
  .box::before {
    top: 0;
    background: linear-gradient(var(--th-bg), transparent);
  }
  .box::after {
    bottom: 0;
    background: linear-gradient(transparent, var(--th-bg));
  }
  .box.above::before,
  .box.below::after {
    opacity: 1;
  }
  .cards {
    display: grid;
    gap: 0.4rem;
    max-height: min(26rem, 55dvh);
    margin: 0;
    padding: 0.25rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    list-style: none;
  }
  .card {
    border: 2px solid transparent;
    border-radius: calc(var(--th-radius) * 0.6);
    background: var(--th-surface);
    transition:
      border-color var(--th-motion),
      transform var(--th-motion) var(--th-ease);
  }
  .card.lit {
    border-color: color-mix(in oklab, var(--sq) 70%, transparent);
  }
  .card.chosen {
    border-color: var(--th-focus);
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.2rem;
    padding: 0 0.8rem 0 0.2rem;
  }
  /* The splotch opens and closes the card. It is a roomy target for a thumb. */
  .toggle {
    flex: none;
    align-self: stretch;
    display: flex;
    align-items: center;
    padding: 0.55rem 0.4rem;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }
  .toggle:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: -3px;
  }
  .versions {
    display: grid;
    flex: 1;
    gap: 0.3rem;
    min-width: 0;
    padding: 0.55rem 0;
    cursor: pointer;
  }
  /* An open card's text can be selected and copied. */
  .versions.open {
    cursor: text;
    user-select: text;
  }
  /* A card opened up: the line as it was shown above the line as it should read. */
  .version {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
  }
  .tag {
    flex: none;
    width: 5.5rem;
    color: var(--th-muted);
    font: 700 0.75rem var(--th-font-heading);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .sentence {
    font-family: var(--th-font-subtitle);
  }
  mark {
    padding: 0 0.1em;
    border-radius: 0.25em;
    background: color-mix(in oklab, var(--sq) 55%, transparent);
    color: inherit;
  }
  mark.gap {
    font-weight: 700;
  }
  /* The slip as the player saw it, in cold slate whatever the outcome. */
  mark.slip {
    background: color-mix(in oklab, var(--th-bad) 25%, transparent);
    text-decoration: underline wavy var(--th-bad);
    text-underline-offset: 0.2em;
  }
  .about {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    padding: 0 0.8rem 0.6rem 2.6rem;
    color: var(--th-muted);
    font-size: 0.9375rem;
  }
  .about b {
    color: var(--th-text);
  }

  /* The image at its own size, or narrower on small screens; the frame keeps its place. */
  .share-frame {
    width: min(100%, var(--w));
    min-height: 8rem;
    margin: 0 0 0.75rem;
    border-radius: calc(var(--th-radius) * 0.75);
    overflow: hidden;
    background: var(--th-surface);
    box-shadow: var(--th-shadow);
  }
  .share-image {
    display: block;
    width: 100%;
    height: auto;
  }
  .share-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1rem;
  }
  .copied {
    color: var(--th-muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem;
    margin-top: 2.5rem;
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
  .seed {
    color: var(--th-muted);
  }

  @media (max-width: 35rem) {
    .version {
      flex-direction: column;
      gap: 0;
    }
    .tag {
      width: auto;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .badge,
    .fruit {
      animation: none;
    }
  }
</style>
