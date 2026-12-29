<!--
  The app: one screen at a time. It opens on the title screen, then goes through setup, play
  (in the chosen mode) and results. The dailies start straight from the title screen.
  The first game in a language that has a difficulty stops at the trial, to find the player's.
  The gallery (#/gallery) shows every control and effect, for reviews.
-->
<script lang="ts">
  import { keepMedia } from "./lib/offline.svelte";
  import {
    chosenPack,
    clipsReport,
    dayOf,
    dayTitle,
    difficultyOf,
    hasDifficulty,
    enterScene,
    huntReport,
    HuntScreen,
    LAST_WORD_SCENE,
    lastWordReport,
    LastWordScreen,
    leaveScene,
    librariesFor,
    loadFruit,
    loadSettings,
    PlayScreen,
    prepare,
    prepareDaily,
    prepareParticleDaily,
    prepareTrial,
    proofReport,
    ProofScreen,
    ResultsScreen,
    rushReport,
    RushScreen,
    saveDay,
    saveFruit,
    saveParticles,
    saveSettings,
    sightsOf,
    theme,
    trackSource,
    useFruits,
    TrialScreen,
    withDifficulty,
    type Choices,
    type Prepared,
    type Report,
    type Source,
  } from "@typo-hero/ui";
  import { m } from "@typo-hero/ui/messages";
  import Gallery from "./screens/Gallery.svelte";
  import Settings from "./screens/Settings.svelte";
  import Setup from "./screens/Setup.svelte";
  import Title from "./screens/Title.svelte";
  import {
    DIFFICULTIES,
    suggestDifficulty,
    type HuntResult,
    type LastWordResult,
    type ProofResult,
    type RushResult,
    type SectionScore,
  } from "@typo-hero/core";

  type Screen = "title" | "settings" | "trial" | "setup" | "play" | "results";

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

  // The theme gives every control on every screen its sound.
  $effect(() => theme().attachControls?.(document.body));

  /** How the last trial went, where the player goes after it, and where Back leads. */
  let trialScores = $state.raw<readonly SectionScore[] | null>(null);
  let afterTrial: () => void = () => show("setup");
  let beforeTrial: Screen = "title";
  /** The screen the settings were opened from, to go back to. */
  let settingsFrom = $state<"title" | "setup">("title");
  function openSettings(from: "title" | "setup") {
    settingsFrom = from;
    show("settings");
  }

  /** The language chosen on the title screen. */
  const pack = $derived(chosenPack(settings.language));
  const language = $derived(pack?.language.id ?? "");

  // The fruits are the language's own. They come before anything is drawn in their colors.
  $effect.pre(() => useFruits(pack));

  // The page carries the language, so a theme may style each one its own way.
  $effect(() => {
    if (language) document.documentElement.dataset.language = language;
  });

  /** The player's difficulty in this language, or null before they have one. */
  const difficulty = $derived(difficultyOf(settings.difficulties[language]));
  function setDifficulty(id: string) {
    if (!language) return;
    settings = withDifficulty(settings, language, id);
  }

  /** Last Word and its results are a place of their own, which the theme dresses. */
  const scene = $derived(
    (screen === "play" || screen === "results") && prepared?.mode === "last-word"
      ? LAST_WORD_SCENE
      : null,
  );

  // The page takes a fruit's color, which the play screens set (the stage's, or the last
  // caught), or on the results the hardest caught. Elsewhere it has the theme's own.
  // It runs before a new screen is drawn, so it never undoes the color that screen sets.
  $effect.pre(() => {
    const root = document.documentElement;
    if (route === "#/gallery") return;
    if (screen === "results" && report?.level) root.dataset.level = String(report.level);
    else delete root.dataset.level;
    if (screen === "results" && report?.tone) root.dataset.tone = String(report.tone);
    else delete root.dataset.tone;
    if (scene) root.dataset.scene = scene;
    else delete root.dataset.scene;
    // A new game of the same mode starts afresh too.
    void prepared;
  });

  const go = (hash: string) => (location.hash = hash);

  function show(next: Screen) {
    screen = next;
    scrollTo(0, 0);
  }

  /** Play a game that is ready. The player walks to a scene they are not in yet. */
  async function playGame(ready: Prepared, freeMedia?: () => void) {
    const change = () => {
      if (freeMedia !== release) release?.();
      release = freeMedia;
      prepared = ready;
      show("play");
    };
    if (ready.mode !== "last-word" || scene) return change();
    const { chart, daily, pack } = ready;
    const trip = {
      scene: LAST_WORD_SCENE,
      name: daily ? dayTitle(daily) : m.mode_last_word(),
      sights: sightsOf(chart),
      lang: pack.language.code,
    };
    await enterScene(theme(), trip, change);
  }

  /** Go back to a screen of the app's own, out of a scene if the player is in one. */
  function leave(to: Screen) {
    const change = () => {
      release?.();
      release = undefined;
      prepared = null;
      show(to);
    };
    if (scene) void leaveScene(theme(), scene, change);
    else change();
  }

  /** Build a game and start playing it. How long the build takes is measured for tests. */
  async function start(source: Source, choices: Choices, freeMedia?: () => void) {
    performance.mark("prepare-start");
    const ready = await prepare(source, choices);
    performance.measure("prepare", "prepare-start");
    await playGame(ready, freeMedia);
  }

  /** The chosen language's samples, for the dailies. */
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
  const daily = () => open(async () => prepareDaily(await samples(), dayOf("climb", language)));

  /** Today's final particle daily, which has no difficulty. Played already today, it is practice. */
  const particleDaily = () =>
    open(async () => prepareParticleDaily(await samples(), dayOf("particles", language)));

  /** The daily being played, if it is one. */
  const today = $derived(prepared && "daily" in prepared ? prepared.daily : null);

  /** Build a game with no media of the player's own, and play it, or say why it cannot. */
  async function open(build: () => Promise<Prepared>) {
    problem = null;
    try {
      await playGame(await build());
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
  }

  /** Offer the trial, then go on to what the player came for. Back leads where they were. */
  function findDifficulty(then: () => void) {
    beforeTrial = screen;
    problem = null;
    trialScores = null;
    afterTrial = then;
    show("trial");
  }

  /** The trial plays the language's first sample, so everyone is measured on the same story. */
  const trial = () =>
    open(async () => {
      const [first] = await samples();
      if (!first) throw new Error(m.setup_samples_failed());
      return prepareTrial(first);
    });

  /** The trial ended: keep the difficulty it suggests, unless it ended before any typo. */
  function trialDone({ sections }: RushResult) {
    trialScores = sections.some((s) => s.typos) ? sections : null;
    if (trialScores) setDifficulty(suggestDifficulty(sections, DIFFICULTIES).id);
    prepared = null;
    show("trial");
  }

  /** The same mode and choices again, with a new seed; a daily again, as practice. */
  async function again() {
    if (!prepared) return;
    if (today) return today.daily === "climb" ? daily() : particleDaily();
    const { seed: _, ...choices } = prepared.choices;
    await start(prepared.source, choices, release);
  }

  /** A game ended: show the results, and keep its media for offline play if it can be. */
  function finished(result?: ProofResult | RushResult | HuntResult | LastWordResult) {
    if (!prepared || prepared.mode === "trial") return;
    const setting = { clip: prepared.clip, difficulty: prepared.choices.difficulty };
    if (prepared.mode === "clips") report = clipsReport(prepared.game, prepared.pack, setting);
    else if (prepared.mode === "proof") {
      const played = result as ProofResult;
      report = proofReport(played, prepared.pack, prepared.daily, loadFruit(language));
      if (report.fruit) saveFruit(language, report.fruit.total);
      if (prepared.daily) {
        const typos = played.segments.flatMap((s) => s.typos);
        const caught = typos.filter((t) => t.outcome === "caught").length;
        saveDay(prepared.daily, { caught, typos: played.planted, points: played.points });
      }
    } else if (prepared.mode === "rush")
      report = rushReport(result as RushResult, prepared.pack, setting);
    else if (prepared.mode === "hunt")
      report = huntReport(result as HuntResult, prepared.pack, setting);
    else {
      const { daily, chart, history, source } = prepared;
      const played = result as LastWordResult;
      // The answers are known by a daily's second play, so it adds nothing to the chart.
      const round = daily?.practice ? { ...played, history } : played;
      const endings = prepared.round.lines.reduce((sum, line) => sum + line.endings.length, 0);
      report = lastWordReport(round, chart, history, source, daily && { ...daily, endings });
      if (daily) saveDay(daily, { caught: round.first, typos: endings });
      if (prepared.choices.standard) saveParticles(prepared.choices.standard, round.history);
    }
    show("results");
    void keepMedia(prepared.source.media);
  }

  const toSetup = () => leave("setup");
  const toTitle = () => leave("title");

  const againLabel = $derived(
    today?.daily === "climb"
      ? m.daily_practice()
      : today
        ? m.particle_daily_practice()
        : m.results_again(),
  );
</script>

{#if route === "#/gallery"}
  <Gallery onback={() => go("")} />
{:else if screen === "setup" || screen === "settings"}
  {#if screen === "settings"}
    <Settings
      bind:settings
      onback={() => show(settingsFrom)}
      ontrial={() => findDifficulty(() => show("settings"))}
    />
  {/if}
  {#if screen === "setup" || settingsFrom === "setup"}
    <!-- Setup stays behind the settings, so the story or files chosen there are not lost. -->
    <div hidden={screen !== "setup"}>
      {#key language}
        <Setup
          bind:settings
          onback={() => show("title")}
          onstart={start}
          ontrial={() => findDifficulty(() => show("setup"))}
          onsettings={() => openSettings("setup")}
        />
      {/key}
    </div>
  {/if}
{:else if screen === "trial"}
  <TrialScreen
    bind:difficulty={() => difficulty?.id ?? "", setDifficulty}
    scores={trialScores}
    onstart={trial}
    oncontinue={() => afterTrial()}
    onback={() => show(beforeTrial)}
    {problem}
  />
{:else if screen === "play" && prepared}
  {#key prepared}
    {#if prepared.mode === "clips"}
      <PlayScreen {prepared} ondone={() => finished()} onback={toSetup} onhome={toTitle} />
    {:else if prepared.mode === "trial"}
      <RushScreen {prepared} ondone={trialDone} onback={() => show("trial")} onhome={toTitle} />
    {:else if prepared.mode === "proof"}
      <ProofScreen {prepared} ondone={finished} onback={toSetup} onhome={toTitle} />
    {:else if prepared.mode === "rush"}
      <RushScreen {prepared} ondone={finished} onback={toSetup} onhome={toTitle} />
    {:else if prepared.mode === "hunt"}
      <HuntScreen {prepared} ondone={finished} onback={toSetup} onhome={toTitle} />
    {:else}
      <LastWordScreen {prepared} ondone={finished} onback={toSetup} onhome={toTitle} />
    {/if}
  {/key}
{:else if screen === "results" && prepared && report}
  <ResultsScreen
    {report}
    {prepared}
    {againLabel}
    onagain={again}
    onnew={toSetup}
    onhome={toTitle}
  />
{:else}
  <Title
    bind:language={() => language, (id) => (settings = { ...settings, language: id })}
    onplay={() =>
      // A mode with no difficulty needs no trial.
      difficulty || !hasDifficulty(settings.mode)
        ? show("setup")
        : findDifficulty(() => show("setup"))}
    ondaily={(kind) => (kind === "climb" ? daily() : particleDaily())}
    onsettings={() => openSettings("title")}
    {problem}
  />
{/if}
