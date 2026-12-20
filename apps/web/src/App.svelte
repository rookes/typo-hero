<!--
  The app: one screen at a time. It opens on the title screen, then goes through setup, play
  (in the chosen mode) and results. The daily climb starts straight from the title screen.
  The gallery (#/gallery) shows every control and effect, for reviews.
-->
<script lang="ts">
  import { dayOf, saveDay } from "./lib/daily";
  import { keepMedia } from "./lib/offline.svelte";
  import {
    chosenPack,
    librariesFor,
    prepare,
    prepareDaily,
    trackSource,
    type Choices,
    type Prepared,
    type Source,
  } from "./lib/prepare";
  import { clipsReport, huntReport, rushReport, type Report } from "./lib/results";
  import { loadSettings, saveSettings } from "./lib/settings";
  import { m } from "./paraglide/messages.js";
  import Gallery from "./screens/Gallery.svelte";
  import Hunt from "./screens/Hunt.svelte";
  import Play from "./screens/Play.svelte";
  import Results from "./screens/Results.svelte";
  import Rush from "./screens/Rush.svelte";
  import Setup from "./screens/Setup.svelte";
  import Title from "./screens/Title.svelte";
  import type { HuntResult, RushResult } from "@typo-hero/core";

  type Screen = "title" | "setup" | "play" | "results";

  let route = $state(location.hash);
  let screen = $state<Screen>("title");
  let settings = $state(loadSettings());
  let prepared = $state.raw<Prepared | null>(null);
  let report = $state.raw<Report | null>(null);
  let problem = $state<string | null>(null);
  /** Frees the player's own media file, when one is in use. */
  let release: (() => void) | undefined;

  $effect(() => {
    const follow = () => (route = location.hash);
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  });

  $effect(() => saveSettings(settings));

  /** The language chosen on the title screen. */
  const pack = $derived(chosenPack(settings.language));
  const language = $derived(pack?.language.id ?? "");

  // The page carries the language, so a theme may style each one its own way.
  $effect(() => {
    if (language) document.documentElement.dataset.language = language;
  });

  // The page takes the level's color: the one being chosen, or the one played. Rush and Hunt
  // change it as their level rises.
  $effect(() => {
    const root = document.documentElement;
    if (route === "#/gallery") return;
    if (screen === "title") delete root.dataset.level;
    else if (screen === "setup") root.dataset.level = String(settings.level);
    else if (screen === "results" && report) root.dataset.level = String(report.level);
    else if (prepared) root.dataset.level = String(prepared.choices.level);
  });

  const go = (hash: string) => (location.hash = hash);

  function show(next: Screen) {
    screen = next;
    scrollTo(0, 0);
  }

  /** Build a game and start playing it. How long the build takes is measured for tests. */
  async function start(source: Source, choices: Choices, freeMedia?: () => void) {
    performance.mark("prepare-start");
    const ready = await prepare(source, choices);
    performance.measure("prepare", "prepare-start");
    if (freeMedia !== release) release?.();
    release = freeMedia;
    prepared = ready;
    show("play");
  }

  /** The chosen language's samples, for the daily climb. */
  async function samples(): Promise<Source[]> {
    if (!pack) return [];
    const lists = await Promise.all(
      librariesFor(pack).map(async (library) =>
        (await library.tracks()).map((track) => trackSource(library, track)),
      ),
    );
    return lists.flat();
  }

  /** Today's climb. Played already today, it is practice. */
  async function daily() {
    problem = null;
    try {
      const ready = await prepareDaily(await samples(), dayOf(language));
      release?.();
      release = undefined;
      prepared = ready;
      show("play");
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }

  /** The same mode and choices again, with a new seed; the daily climb again, as practice. */
  async function again() {
    if (!prepared) return;
    if (prepared.mode === "rush" && prepared.daily) return daily();
    const { seed: _, ...choices } = prepared.choices;
    await start(prepared.source, choices, release);
  }

  /** A game ended: show the results, and keep its media for offline play if it can be. */
  function finished(result?: RushResult | HuntResult) {
    if (!prepared) return;
    if (prepared.mode === "clips") report = clipsReport(prepared.game, prepared.pack);
    else if (prepared.mode === "rush") {
      const run = result as RushResult;
      report = rushReport(run, prepared.pack, prepared.daily);
      if (prepared.daily) {
        const caught = run.typos.filter((t) => t.outcome === "caught").length;
        saveDay(prepared.daily, {
          reached: run.reached,
          cleared: run.cleared,
          caught,
          typos: run.typos.length,
        });
      }
    } else report = huntReport(result as HuntResult, prepared.pack);
    show("results");
    void keepMedia(prepared.source.media);
  }

  function toSetup() {
    release?.();
    release = undefined;
    prepared = null;
    show("setup");
  }

  function toTitle() {
    release?.();
    release = undefined;
    prepared = null;
    show("title");
  }

  const againLabel = $derived(
    prepared?.mode === "rush" && prepared.daily ? m.daily_practice() : m.results_again(),
  );
</script>

{#if route === "#/gallery"}
  <Gallery onback={() => go("")} />
{:else if screen === "setup"}
  <Setup bind:settings onback={() => show("title")} onstart={start} />
{:else if screen === "play" && prepared}
  {#key prepared}
    {#if prepared.mode === "clips"}
      <Play {prepared} ondone={() => finished()} onback={toSetup} />
    {:else if prepared.mode === "rush"}
      <Rush {prepared} ondone={finished} onback={toSetup} />
    {:else}
      <Hunt {prepared} ondone={finished} onback={toSetup} />
    {/if}
  {/key}
{:else if screen === "results" && prepared && report}
  <Results {report} {prepared} {againLabel} onagain={again} onsettings={toSetup} onhome={toTitle} />
{:else}
  <Title
    bind:language={() => language, (id) => (settings = { ...settings, language: id })}
    onplay={() => show("setup")}
    ondaily={daily}
    {problem}
  />
{/if}
