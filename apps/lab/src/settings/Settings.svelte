<!-- Every setting the lab can change, and ways to take the changes out: as text and as code. -->
<script lang="ts">
  import { problemOf, type Tuning } from "../lib/bench";
  import { codeOf } from "../lib/code";
  import type { Lab } from "../lib/lab.svelte";
  import { changesOf } from "../lib/saved";
  import type { Story } from "../lib/story";
  import Mix from "./Mix.svelte";
  import Numbers from "./Numbers.svelte";
  import RatingEditor from "./RatingEditor.svelte";

  let { lab, story, tuning = $bindable() }: { lab: Lab; story: Story; tuning: Tuning } = $props();

  const { bench } = $derived(story);
  const plainTuning = $derived($state.snapshot(tuning) as Tuning);
  const code = $derived(codeOf(bench, plainTuning));
  const text = $derived(JSON.stringify(changesOf(bench, plainTuning), null, 2));
  /** Why the app would refuse the pack like this. */
  const refused = $derived(problemOf(bench, plainTuning));
  /** Rules rated by their kind, which can be given a rating of their own. */
  const byKind = $derived(bench.pack.rules.filter((rule) => !tuning.rules[rule.id]));

  let copied = $state("");
  let pasted = $state("");
  let pasteProblem = $state("");

  async function copy(what: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      copied = `Copied the ${what}.`;
    } catch {
      copied = "The browser did not allow copying. Select the text and copy it yourself.";
    }
  }

  function paste() {
    try {
      pasteProblem = lab.use(JSON.parse(pasted)).join(" ");
      if (!pasteProblem) pasted = "";
    } catch {
      pasteProblem = "That is not JSON. Paste settings copied from the lab.";
    }
  }

  function ownRating(event: Event & { currentTarget: HTMLSelectElement }) {
    const rule = bench.pack.rules.find((r) => r.id === event.currentTarget.value);
    // It starts from what rates it now, so nothing changes until a setting does.
    if (rule)
      tuning.rules[rule.id] =
        structuredClone(bench.own.rules[rule.id]) ??
        ($state.snapshot(tuning.kinds[rule.kind]!) as Tuning["adjust"]);
    event.currentTarget.value = "";
  }
</script>

<div class="row head">
  <h2>Settings</h2>
  <button class="btn small" disabled={text === "{}"} onclick={() => lab.use({})}>
    Undo all changes
  </button>
</div>
<p class="muted small">
  A rating is its kind's start and factors, or its rule's own, plus what every typo gets. It is kept
  within 1 to 5.
</p>

{#if refused}<p class="refused small" role="alert">{refused}</p>{/if}

<h3>Every typo</h3>
<RatingEditor
  {bench}
  name="Added to all"
  id="adjust"
  start="adjust"
  own={bench.own.adjust}
  bind:rating={tuning.adjust}
/>

<h3>Kinds</h3>
{#each bench.pack.kinds as kind (kind.id)}
  <RatingEditor
    {bench}
    name={kind.label}
    id={kind.id}
    own={bench.own.kinds[kind.id]!}
    bind:rating={tuning.kinds[kind.id]!}
  />
{/each}

<h3>Rules with a rating of their own</h3>
{#each Object.keys(tuning.rules) as id (id)}
  <RatingEditor
    {bench}
    name={bench.pack.kinds.find((k) => k.id === bench.pack.rules.find((r) => r.id === id)?.kind)
      ?.label ?? id}
    {id}
    own={bench.own.rules[id] ?? null}
    bind:rating={tuning.rules[id]!}
    onremove={() => delete tuning.rules[id]}
  />
{:else}
  <p class="muted small">None: every rule is rated by its kind.</p>
{/each}
<label class="stack rule small">
  Rate a rule on its own
  <select onchange={ownRating}>
    <option value="">Choose one…</option>
    {#each byKind as rule (rule.id)}<option value={rule.id}>{rule.id} ({rule.kind})</option>{/each}
  </select>
</label>

<h3>What gets planted</h3>
<Mix {bench} bind:mix={tuning.mix} />
<Numbers
  {bench}
  field="density"
  name="Typo density"
  about="How much text there is for each typo. Proof goes by it, and so do Rush, Hunt and Clips."
  bind:values={tuning.density}
/>
<Numbers
  {bench}
  field="segments"
  name="Proof's segments"
  about="How a Proof is cut up, how many typos each segment gets, and how it is rated."
  bind:values={tuning.segments}
/>
{#if tuning.reading}
  <Numbers
    {bench}
    field="reading"
    name="Reading"
    about="What reading adds to a typo's rating in Rush, Hunt and Clips, and when they pause. See it under In play, in Typo."
    bind:values={tuning.reading}
  />
{:else}
  <p class="muted small">This pack has no <code>reading</code>, so reading adds nothing.</p>
{/if}

<h3>Take it with you</h3>
<details class="card">
  <summary>Code for the pack</summary>
  {#if code}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre class="scroll" tabindex="0" role="region" aria-label="Code for the pack"><code>{code}</code
      ></pre>
    <button class="btn" onclick={() => copy("code", code)}>Copy the code</button>
  {:else}
    <p class="muted small">Nothing has changed yet.</p>
  {/if}
</details>
<details class="card">
  <summary>Settings as JSON</summary>
  <div class="stack">
    <button class="btn" disabled={text === "{}"} onclick={() => copy("settings", text)}>
      Copy the settings
    </button>
    <label for="pasted">Paste settings from someone else</label>
    <textarea id="pasted" rows="4" spellcheck="false" bind:value={pasted}></textarea>
    <button class="btn" disabled={!pasted.trim()} onclick={paste}>Use these</button>
    {#if pasteProblem}<p role="alert" class="small">{pasteProblem}</p>{/if}
  </div>
</details>
<p class="small muted" role="status">{copied}</p>

<style>
  .head {
    justify-content: space-between;
  }
  .rule {
    gap: 0.25rem;
  }
  .refused {
    padding: 0.5rem 0.75rem;
    border-left: 4px solid var(--th-bad);
    background: var(--th-surface);
  }
  pre {
    max-height: 24rem;
    margin: 0.5rem 0;
    padding: 0.6rem;
    border-radius: 8px;
    background: var(--th-bg);
  }
  details > .stack {
    margin-top: 0.5rem;
  }
</style>
