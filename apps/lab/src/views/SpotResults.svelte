<!-- How a spot test went: each time beside its rating, by kind and rule, and as data to copy. -->
<script lang="ts">
  import { LEVELS } from "@typo-hero/ui";
  import { plain } from "../lib/numbers";
  import { type Answer, groupsOf, tableOf } from "../lib/spot";
  import { toTyped } from "../lib/story";
  import Rated from "./Rated.svelte";
  import Wide from "./Wide.svelte";

  let {
    answers,
    code,
    onopen,
  }: {
    answers: Answer[];
    code: string;
    onopen: (right: string, typo: string) => void;
  } = $props();

  let copied = $state("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(tableOf(answers));
      copied = "Copied. Paste it into a spreadsheet.";
    } catch {
      copied = "The browser did not allow copying.";
    }
  }

  const sorted = $derived(
    [...answers].sort((a, b) => a.spot.edit.difficulty - b.spot.edit.difficulty),
  );
  const time = ({ seconds }: Answer) => (seconds === null ? "not found" : `${plain(seconds)} s`);

  // The chart, in its own units. The row above the plot is for those not found.
  const [WIDTH, HEIGHT, LEFT, TOP, BOTTOM] = [600, 260, 64, 44, 30];
  const STEPS = [1, 2, 5, 10, 20, 30, 60, 120, 300, 600];
  const most = $derived(Math.max(1, ...answers.map((a) => a.seconds ?? 0)));
  /** The clearest step that needs no more than five lines. */
  const step = $derived(STEPS.find((s) => most / s <= 5) ?? most / 5);
  const top = $derived(Math.ceil(most / step) * step);
  const ticks = $derived(Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step));
  const x = (rating: number) => LEFT + ((rating - 1) / 4) * (WIDTH - LEFT - 16);
  const y = (seconds: number | null) =>
    seconds === null ? 16 : HEIGHT - BOTTOM - (seconds / top) * (HEIGHT - BOTTOM - TOP);
</script>

{#snippet groups(title: string, by: (answer: Answer) => string)}
  <table>
    <thead>
      <tr>
        <th scope="col">{title}</th>
        <th scope="col">Mean rating</th>
        <th scope="col" class="num">Found</th>
        <th scope="col" class="num">Middle time</th>
      </tr>
    </thead>
    <tbody>
      {#each groupsOf(answers, by) as group (group.name)}
        <tr>
          <th scope="row"><code>{group.name}</code></th>
          <td><Rated rating={group.rating} /></td>
          <td class="num">{group.found} of {group.tries}</td>
          <td class="num">{group.median === null ? "–" : `${plain(group.median)} s`}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

<h3>Time to find each typo, by its rating</h3>
<div class="card">
  <Wide label="Time by rating">
    <svg
      viewBox="0 0 {WIDTH} {HEIGHT}"
      role="img"
      aria-label="Seconds taken against rating. The table below has the same numbers."
    >
      {#each ticks as tick (tick)}
        <line class="grid" x1={LEFT} x2={WIDTH - 8} y1={y(tick)} y2={y(tick)} />
        <text x={LEFT - 8} y={y(tick) + 4} text-anchor="end">{tick} s</text>
      {/each}
      <text x={LEFT - 8} y={y(null) + 4} text-anchor="end">missed</text>
      {#each LEVELS as level (level)}
        <text x={x(level)} y={HEIGHT - 8} text-anchor="middle">{level}</text>
      {/each}
      {#each answers as answer, i (i)}
        <circle
          class:missed={answer.seconds === null}
          cx={x(answer.spot.edit.difficulty)}
          cy={y(answer.seconds)}
          r="6"
        >
          <title>
            {answer.spot.shown}: rated {answer.spot.edit.difficulty}, {time(answer)}
          </title>
        </circle>
      {/each}
    </svg>
  </Wide>
</div>

<div class="card scroll">{@render groups("Kind", (a) => a.spot.edit.kind)}</div>
<div class="card scroll">{@render groups("Rule", (a) => a.spot.edit.rule)}</div>

<h3>Every line</h3>
<div class="card scroll">
  <table>
    <thead>
      <tr>
        <th scope="col">With the typo</th>
        <th scope="col">Rating</th>
        <th scope="col" class="num">Time</th>
        <th scope="col" class="num">Wrong</th>
        <th scope="col">It felt</th>
      </tr>
    </thead>
    <tbody>
      {#each sorted as answer, i (i)}
        {@const { original, shown, edit } = answer.spot}
        <tr>
          <td>
            <button
              class="link"
              lang={code}
              title="Open in Typo"
              onclick={() => onopen(toTyped(original), toTyped(shown))}
            >
              {toTyped(shown)}
            </button>
          </td>
          <td><Rated rating={edit.difficulty} /></td>
          <td class="num">{time(answer)}</td>
          <td class="num">{answer.wrong}</td>
          <td>{answer.opinion ?? ""}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
<div class="row">
  <button class="btn" onclick={copy}>Copy the data</button>
  <span class="muted small" role="status">{copied}</span>
</div>

<style>
  svg {
    display: block;
    width: 100%;
    min-width: 30rem;
    max-width: 40rem;
  }
  text {
    fill: var(--th-muted);
    font: 13px var(--th-font-body);
    font-variant-numeric: tabular-nums;
  }
  .grid {
    stroke: color-mix(in oklab, var(--th-line) 35%, transparent);
  }
  circle {
    fill: var(--th-accent);
    stroke: var(--th-surface);
    stroke-width: 2;
  }
  .missed {
    fill: var(--th-surface);
    stroke: var(--th-accent);
  }
</style>
