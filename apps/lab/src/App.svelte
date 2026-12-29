<!-- The lab: what is open along the top, a view on the left, and the settings on the right. -->
<script lang="ts">
  import { useFruits, type Prepared } from "@typo-hero/ui";
  import { openLab } from "./lib/lab.svelte";
  import Settings from "./settings/Settings.svelte";
  import Game from "./views/Game.svelte";
  import Lines from "./views/Lines.svelte";
  import Play from "./views/Play.svelte";
  import Spot from "./views/Spot.svelte";
  import Story from "./views/Story.svelte";
  import Typo from "./views/Typo.svelte";

  const lab = openLab();
  const VIEWS = {
    typo: "Typo",
    lines: "Lines",
    story: "Story",
    play: "Play",
    spot: "Spot test",
    settings: "Settings",
  } as const;
  type View = keyof typeof VIEWS;
  let view = $state<View>("typo");
  // Beside the settings, there is always one of the other views.
  let beside = $state<Exclude<View, "settings">>("typo");
  /** The game being played, which takes the whole page. */
  let game = $state.raw<Prepared | null>(null);

  $effect(() => lab.keep());
  $effect.pre(() => useFruits(lab.pack));

  function show(id: View) {
    view = id;
    if (id !== "settings") beside = id;
  }
  function openTypo(right: string, typo: string) {
    lab.right = right;
    lab.typo = typo;
    show("typo");
    scrollTo(0, 0);
  }

  const FILE = "file";
  function pickSource(event: Event & { currentTarget: HTMLSelectElement }) {
    const { value } = event.currentTarget;
    const source = [...lab.samples, ...(lab.own ? [lab.own] : [])].find((s) => s.id === value);
    if (source) lab.chooseSource(source);
  }
  function pickFile(event: Event & { currentTarget: HTMLInputElement }) {
    const file = event.currentTarget.files?.[0];
    if (file) lab.chooseFile(file);
    event.currentTarget.value = "";
  }
</script>

{#if game}<Game
    bind:prepared={() => game!, (next) => (game = next)}
    onclose={() => (game = null)}
  />{/if}
<!-- The lab waits behind a game, so nothing open in it is lost. -->
<div class="lab" lang="en" hidden={!!game}>
  <header>
    <div class="title">
      <h1>Typo Hero lab</h1>
      <p class="muted small">
        For people building a language or game pack. See how typos are rated, and tune it. <a
          href="https://github.com/rookes/typo-hero/blob/main/docs/write-a-language-pack.md"
        >
          Guide to packs
        </a>
      </p>
    </div>
    <div class="row open">
      <label class="pick">
        <span class="small">Pack</span>
        <select
          value={lab.pack.id}
          onchange={(e) =>
            lab.choosePack(lab.packs.find((p) => p.id === e.currentTarget.value) ?? lab.pack)}
        >
          {#each lab.packs as pack (pack.id)}<option value={pack.id}>{pack.name}</option>{/each}
        </select>
      </label>
      <label class="pick">
        <span class="small">House style</span>
        <select
          value={lab.standard?.id ?? ""}
          onchange={(e) => lab.chooseStyle(e.currentTarget.value || null)}
        >
          <option value="">None</option>
          {#each lab.styles as style (style.id)}<option value={style.id}>
              {style.name}
            </option>{/each}
        </select>
      </label>
      <label class="pick">
        <span class="small">Story</span>
        <select value={lab.source?.id} onchange={pickSource}>
          {#each lab.samples as source (source.id)}
            <option value={source.id}>{source.title}</option>
          {/each}
          {#if lab.own}<option value={lab.own.id}>{lab.own.title}</option>{/if}
        </select>
      </label>
      <label class="btn file" for={FILE}>
        Open a subtitle file
        <input id={FILE} type="file" accept=".srt,.vtt,.ass,.ssa" onchange={pickFile} />
      </label>
    </div>
    <nav class="row" aria-label="Views">
      {#each Object.entries(VIEWS) as [id, name] (id)}
        <button
          class={["btn", id === "settings" && "narrow"]}
          aria-current={view === id ? "page" : undefined}
          onclick={() => show(id as View)}
        >
          {name}
        </button>
      {/each}
    </nav>
  </header>

  {#if lab.problem}<p class="problem" role="alert">{lab.problem}</p>{/if}

  {#if lab.story && lab.tuning && lab.settings}
    <main data-view={view}>
      <div class="stack view">
        {#if beside === "typo"}
          <Typo {lab} story={lab.story} tuning={lab.settings} />
        {:else if beside === "lines"}
          <Lines {lab} story={lab.story} tuning={lab.settings} onopen={openTypo} />
        {:else if beside === "story"}
          <Story {lab} story={lab.story} tuning={lab.settings} onopen={openTypo} />
        {:else if beside === "play"}
          <Play story={lab.story} tuning={lab.settings} onplay={(ready) => (game = ready)} />
        {:else}
          <Spot {lab} story={lab.story} tuning={lab.settings} onopen={openTypo} />
        {/if}
      </div>
      <section class="stack settings" aria-label="Settings">
        <Settings {lab} story={lab.story} bind:tuning={lab.tuning} />
      </section>
    </main>
  {:else if !lab.problem}
    <p class="muted" role="status">Loading the {lab.pack.name} pack…</p>
  {/if}
</div>

<style>
  .lab {
    display: grid;
    gap: 1rem;
    max-width: 1500px;
    margin: 0 auto;
    padding: 1rem;
  }
  .lab[hidden] {
    display: none;
  }
  header {
    display: grid;
    gap: 0.75rem;
  }
  h1 {
    font-size: 1.625rem;
  }
  a {
    color: var(--th-accent);
  }
  .pick {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
  }
  .pick select {
    max-width: min(20rem, 80vw);
  }
  .open {
    align-items: end;
  }
  .file {
    position: relative;
    display: inline-flex;
    align-items: center;
  }
  .file input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .file:has(:focus-visible) {
    outline: 3px solid var(--th-focus);
    outline-offset: 3px;
  }
  .problem {
    padding: 0.6rem 0.8rem;
    border-left: 4px solid var(--th-bad);
    background: var(--th-surface);
  }
  main {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(340px, 420px);
    gap: 1.25rem;
    align-items: start;
  }
  .settings {
    position: sticky;
    top: 1rem;
    max-height: calc(100dvh - 2rem);
    overflow-y: auto;
    padding: 0.25rem;
  }
  @media (min-width: 961px) {
    .narrow {
      display: none;
    }
  }
  /* One at a time where there is no room for two. */
  @media (max-width: 960px) {
    main {
      grid-template-columns: minmax(0, 1fr);
    }
    .settings {
      position: static;
      max-height: none;
      overflow: visible;
      padding: 0;
    }
    main:not([data-view="settings"]) .settings,
    main[data-view="settings"] .view {
      display: none;
    }
  }
</style>
