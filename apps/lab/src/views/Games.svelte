<!-- Games planned as the app plans them: what each segment of a Proof, or stage of a Rush, holds. -->
<script lang="ts">
  import { DIFFICULTIES } from "@typo-hero/core";
  import type { Tuning } from "../lib/bench";
  import { planGames, type PlannedGame } from "../lib/games";
  import type { Story } from "../lib/story";
  import Rated from "./Rated.svelte";

  let { story, tuning }: { story: Story; tuning: Tuning } = $props();

  const GAMES = 8;
  let mode = $state("proof");
  let busy = $state(false);
  let problem = $state("");
  let planned = $state.raw<{
    games: PlannedGame[];
    proof: boolean;
    by: Tuning;
    of: Story;
  } | null>(null);
  const columns = $derived(Math.max(0, ...(planned?.games.map((g) => g.parts.length) ?? [])));

  async function plan() {
    busy = true;
    problem = "";
    const rush = DIFFICULTIES.find((d) => d.id === mode) ?? null;
    const [by, of] = [tuning, story];
    try {
      // The same seed each time, so what differs is the settings.
      planned = {
        games: await planGames(of, by, { games: GAMES, seed: 1, rush }),
        proof: !rush,
        by,
        of,
      };
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    busy = false;
  }
</script>

<div class="row">
  <label class="row small">
    Mode
    <select bind:value={mode}>
      <option value="proof">Proof</option>
      {#each DIFFICULTIES as { id } (id)}<option value={id}>Rush, {id}</option>{/each}
    </select>
  </label>
  <button class="btn" disabled={busy} onclick={plan}>
    {busy ? "Planning…" : `Plan ${GAMES} games`}
  </button>
  {#if planned && (planned.by !== tuning || planned.of !== story)}
    <span class="muted small" role="status">Something has changed since these were planned.</span>
  {/if}
</div>
{#if problem}<p role="alert">{problem}</p>{/if}
{#if planned}
  <p class="muted small">
    {#if planned.proof}
      A segment's rating comes from its typos, how much is said in a second and how rare its words
      are (<code>segments</code>).
    {:else}
      A stage's rating is the mean of its typos', with reading added.
    {/if}
    The same games are planned each time, so any difference comes from your settings.
  </p>
  <div class="card scroll">
    <table>
      <thead>
        <tr>
          <th>Game</th>
          {#each { length: columns }, i (i)}
            <th scope="col">{planned.proof ? "Segment" : "Stage"} {i + 1}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each planned.games as { parts }, i (i)}
          <tr>
            <th scope="row">{i + 1}</th>
            {#each { length: columns }, j (j)}
              {@const part = parts[j]}
              <td>
                {#if part}
                  {#if part.rating === null}<span class="muted">–</span>{:else}
                    <Rated rating={part.rating} />
                  {/if}
                  <div class="muted small">
                    {part.typos}
                    {part.typos === 1 ? "typo" : "typos"}, {part.lines}
                    {part.lines === 1 ? "line" : "lines"}
                  </div>
                {/if}
              </td>
            {/each}
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}
