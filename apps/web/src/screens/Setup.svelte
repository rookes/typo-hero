<!--
  The setup screen: the mode, what to play (a sample story in the language chosen on the
  title screen, or the player's own files, read in that language), the difficulty, the number of
  clips and the house style. Each clip shows how hard it is to read, worked out from its
  subtitles. One big Start button builds the game.
-->
<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import FileUp from "@lucide/svelte/icons/file-up";
  import Target from "@lucide/svelte/icons/target";
  import Wifi from "@lucide/svelte/icons/wifi";
  import Play from "@lucide/svelte/icons/play";
  import {
    DIFFICULTIES,
    type ContentLibrary,
    type MaterialRating,
    type ParticleChart,
    type Track,
  } from "@typo-hero/core";
  import { onMount, untrack } from "svelte";
  import { m } from "../paraglide/messages.js";
  import {
    chartOf,
    chosenPack,
    librariesFor,
    needsConnection,
    ownSource,
    packFor,
    particlesIn,
    rateSource,
    standardsFor,
    startingStandard,
    trackSource,
    warmUp,
    type Choices,
    type Source,
  } from "../lib/prepare";
  import { difficultyOf, withPace } from "../lib/difficulty";
  import { isNamed, loadParticles } from "../lib/particles";
  import {
    CLIP_CHOICES,
    modesFor,
    withDifficulty,
    type Mode,
    type Settings,
  } from "../lib/settings";
  import Button from "../lib/ui/Button.svelte";
  import Field from "../lib/ui/Field.svelte";
  import ClipRating from "../lib/ui/ClipRating.svelte";
  import DifficultyPicker from "../lib/ui/DifficultyPicker.svelte";
  import PacePicker from "../lib/ui/PacePicker.svelte";
  import Segmented from "../lib/ui/Segmented.svelte";

  interface Props {
    settings: Settings;
    onback: () => void;
    /** Build the game and start it. Rejects with a message to show if it cannot. */
    onstart: (source: Source, choices: Choices, release?: () => void) => Promise<void>;
    /** Play the trial, to find a difficulty. */
    ontrial: () => void;
  }
  let { settings = $bindable(), onback, onstart, ontrial }: Props = $props();

  const OWN = "own";
  let tracks = $state<{ key: string; library: ContentLibrary; track: Track }[]>([]);
  let chosen = $state("");
  /** A long list of samples shows its first few until the player asks for the rest. */
  const FIRST_FEW = 6;
  let showAll = $state(false);
  const shown = $derived(
    showAll || tracks.length <= FIRST_FEW + 1
      ? tracks
      : tracks.filter((t, i) => i < FIRST_FEW || t.key === chosen),
  );
  // When every sample needs a connection, that is said once, above them.
  const allOnline = $derived(
    tracks.length > 0 && tracks.every((t) => needsConnection(t.track.media)),
  );
  let subtitleFile = $state<File | null>(null);
  let mediaFile = $state<File | null>(null);
  let seed = $state("");
  let busy = $state(false);
  let problem = $state<string | null>(null);

  // The language chosen on the title screen: its samples, and the language of own files.
  const ownPack = chosenPack(settings.language);

  onMount(async () => {
    try {
      const lists = await Promise.all(
        (ownPack ? librariesFor(ownPack) : []).map(async (library) =>
          (await library.tracks()).map((track) => ({
            key: `${library.id}/${track.id}`,
            library,
            track,
          })),
        ),
      );
      tracks = lists.flat();
      chosen ||= tracks[0]?.key ?? OWN;
    } catch {
      problem = m.setup_samples_failed();
      chosen = OWN;
    }
  });

  // A library's tracks are played with the pack for its language.
  const pack = $derived(
    chosen === OWN
      ? ownPack
      : packFor(tracks.find((t) => t.key === chosen)?.library.language ?? ""),
  );
  const styles = $derived(pack ? standardsFor(pack) : []);
  const NONE = "";
  let style = $state(NONE);
  // Show the style last chosen for this language, or its default until one is chosen.
  $effect(() => {
    if (!pack) return;
    style = startingStandard(pack, settings.standards[pack.language.id])?.id ?? NONE;
  });

  // Load the pack while the player chooses, so the game is ready soon after Start.
  $effect(() => {
    if (pack) warmUp(pack, style || null);
  });

  // Last Word is offered under a house style with a particle chart.
  let chart = $state.raw<ParticleChart | null>(null);
  $effect(() => {
    const standard = styles.find((s) => s.id === style) ?? null;
    let left = false;
    chartOf(standard)
      .catch(() => null)
      .then((found) => {
        if (!left) chart = found;
      });
    return () => (left = true);
  });
  const modes = $derived(modesFor(!!chart, settings.mode));
  const mode = $derived(modes.mode);
  const byEar = $derived(mode === "last-word");

  /** How many particles of each sample the player has not named yet, by its key. */
  let unnamed = $state<Record<string, number>>({});
  $effect(() => {
    const using = chart;
    if (!byEar || !using) return;
    const history = loadParticles(style);
    let left = false;
    void (async () => {
      for (const { key, library, track } of shown) {
        await pause();
        if (left || busy) return;
        const found = await particlesIn(trackSource(library, track), using).catch(() => null);
        if (found && !left) unnamed[key] = found.filter((p) => !isNamed(history, p)).length;
      }
    })();
    return () => (left = true);
  });
  const newParticles = (count: number) =>
    count === 0
      ? m.last_word_new_none()
      : count === 1
        ? m.last_word_new_one()
        : m.last_word_new_n({ count });

  /** How hard each clip is to read, by its key, once worked out. */
  let ratings = $state<Record<string, MaterialRating>>({});
  const pause = () => new Promise((done) => setTimeout(done));
  // Rate the samples on show one at a time, so the screen stays quick, and stop for a game.
  $effect(() => {
    const waiting = shown.filter((t) => !untrack(() => ratings[t.key]));
    let left = false;
    void (async () => {
      for (const { key, library, track } of waiting) {
        await pause();
        if (left || busy) return;
        const rating = await rateSource(trackSource(library, track)).catch(() => null);
        if (rating) ratings[key] = rating;
      }
    })();
    return () => (left = true);
  });
  // The player's own file, as soon as they choose one.
  $effect(() => {
    const file = subtitleFile;
    delete ratings[OWN];
    if (!file || !ownPack) return;
    let left = false;
    const { source } = ownSource(file, null, ownPack.language.code);
    rateSource(source)
      .then((rating) => {
        if (!left) ratings[OWN] = rating;
      })
      // A file that cannot be read says so when the game starts.
      .catch(() => undefined);
    return () => (left = true);
  });

  /** The player's difficulty in this language: chosen, or found by the trial. */
  const difficulty = $derived(settings.difficulties[ownPack?.language.id ?? ""] ?? "");
  function setDifficulty(id: string) {
    if (ownPack) settings = withDifficulty(settings, ownPack.language.id, id);
  }
  /** What will be played: the difficulty, at the reading speed set by hand if there is one. */
  const playing = $derived.by(() => {
    const found = difficultyOf(difficulty);
    return found && withPace(found, settings.paces[ownPack?.language.id ?? ""]);
  });
  function setPace(pace: number) {
    if (!ownPack) return;
    settings = { ...settings, paces: { ...settings.paces, [ownPack.language.id]: pace } };
  }

  const remember = (key: keyof Settings, value: unknown) =>
    (settings = { ...settings, [key]: value });

  const MODE_NAMES: Record<Mode, () => string> = {
    clips: m.mode_clips,
    rush: m.mode_rush,
    hunt: m.mode_hunt,
    "last-word": m.mode_last_word,
  };
  const MODE_NOTES: Record<Mode, () => string> = {
    clips: m.mode_clips_note,
    rush: m.mode_rush_note,
    hunt: m.mode_hunt_note,
    "last-word": m.mode_last_word_note,
  };

  async function start(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    problem = null;
    let source: Source;
    let release: (() => void) | undefined;
    if (chosen === OWN) {
      if (!subtitleFile) {
        problem = m.setup_need_subtitles();
        return;
      }
      if (!ownPack) return;
      ({ source, release } = ownSource(subtitleFile, mediaFile, ownPack.language.code));
    } else {
      const item = tracks.find((t) => t.key === chosen);
      if (!item) return;
      source = trackSource(item.library, item.track);
    }
    if (pack)
      settings = {
        ...settings,
        standards: { ...settings.standards, [pack.language.id]: style || null },
      };
    // Last Word has no difficulty; the easiest only fills its place.
    const setting = playing ?? (byEar ? DIFFICULTIES[0] : null);
    if (!setting) return;
    const number = Number.parseInt(seed, 10);
    busy = true;
    try {
      await onstart(
        source,
        {
          mode,
          difficulty: setting,
          clips: settings.clips,
          standard: style || null,
          ...(Number.isFinite(number) && { seed: number }),
        },
        release,
      );
    } catch (error) {
      release?.();
      problem = error instanceof Error ? error.message : String(error);
      busy = false;
    }
  }

  const fileOf = (event: Event) => (event.currentTarget as HTMLInputElement).files?.[0] ?? null;
</script>

<main class="setup" data-part="screen">
  <header>
    <Button variant="quiet" icon={ArrowLeft} label={m.setup_back()} onclick={onback} />
    <h1>{m.setup_title()}</h1>
  </header>

  <form onsubmit={start} aria-busy={busy}>
    <div class="mode">
      <Segmented
        label={m.mode_label()}
        name="mode"
        bind:value={() => mode, (chosen) => remember("mode", chosen)}
        options={modes.offered.map((mode) => ({ value: mode, label: MODE_NAMES[mode]() }))}
      />
      <p class="mode-note">{MODE_NOTES[mode]()}</p>
    </div>

    <fieldset class="what">
      <legend>{m.setup_what()}</legend>
      {#if allOnline}
        <p class="online"><Wifi size={16} aria-hidden="true" /> {m.setup_all_need_connection()}</p>
      {/if}
      <div class="cards">
        {#each shown as { key, track } (key)}
          <label class="card">
            <input type="radio" name="what" value={key} bind:group={chosen} />
            <span class="card-title">{track.title}</span>
            {#if track.byline}<span class="card-byline">{track.byline}</span>{/if}
            <span class="card-note rating">
              {#if byEar}
                {#if unnamed[key] !== undefined}{newParticles(unnamed[key])}{/if}
              {:else if ratings[key]}
                <ClipRating rating={ratings[key]} />
              {/if}
            </span>
            {#if !allOnline && needsConnection(track.media)}
              <span class="card-note">
                <Wifi size={16} aria-hidden="true" />
                {m.setup_needs_connection()}
              </span>
            {/if}
          </label>
        {/each}
        <label class="card own">
          <input type="radio" name="what" value={OWN} bind:group={chosen} />
          <span class="card-title"><FileUp size={20} aria-hidden="true" /> {m.setup_own()}</span>
          <span class="card-byline">{m.setup_own_note()}</span>
        </label>
      </div>
      {#if shown.length < tracks.length}
        <div class="all">
          <Button variant="quiet" onclick={() => (showAll = true)}>
            {m.setup_show_all({ count: tracks.length })}
          </Button>
        </div>
      {/if}
      {#if chosen === OWN}
        <div class="files">
          <label class="file">
            <span class="file-label">{m.setup_subtitles()}</span>
            <input
              type="file"
              accept=".srt,.vtt,.ass,.ssa,text/vtt,application/x-subrip"
              onchange={(e) => (subtitleFile = fileOf(e))}
            />
            <span class="hint">{m.setup_subtitles_hint()}</span>
            {#if ratings[OWN] && !byEar}<ClipRating rating={ratings[OWN]} />{/if}
          </label>
          <label class="file">
            <span class="file-label">{m.setup_media()}</span>
            <input type="file" accept="audio/*,video/*" onchange={(e) => (mediaFile = fileOf(e))} />
            <span class="hint">{byEar ? m.setup_media_needed() : m.setup_media_hint()}</span>
          </label>
          {#if ownPack}
            <p class="hint">{m.setup_own_language({ language: ownPack.language.name })}</p>
          {/if}
        </div>
      {/if}
    </fieldset>

    {#if !byEar}
      <div class="difficulty">
        <DifficultyPicker bind:value={() => difficulty, setDifficulty} />
        <Button variant="quiet" icon={Target} onclick={ontrial}>{m.trial_offer()}</Button>
        <!-- Hunt goes by its own clock, not by how fast lines are read. -->
        {#if ownPack?.reading && playing && mode !== "hunt"}
          <PacePicker pack={ownPack} bind:value={() => playing.pace, setPace} />
        {/if}
      </div>
    {/if}

    <div class="row">
      {#if mode === "clips"}
        <Segmented
          label={m.clips_label()}
          name="clips"
          bind:value={() => settings.clips, (clips) => remember("clips", clips)}
          options={CLIP_CHOICES.map((n) => ({ value: n, label: String(n) }))}
        />
      {/if}
      {#if styles.length}
        <Segmented
          label={m.setup_style()}
          name="style"
          bind:value={style}
          options={[
            { value: NONE, label: m.setup_style_none() },
            ...styles.map((s) => ({ value: s.id, label: s.name })),
          ]}
        />
      {/if}
    </div>

    <details class="more">
      <summary>{m.setup_more()}</summary>
      <Field label={m.seed_label()} hint={m.seed_hint()} bind:value={seed} inputmode="numeric" />
    </details>

    {#if problem}
      <p class="problem" role="alert">{problem}</p>
    {/if}

    <div class="go">
      <Button
        type="submit"
        size="xl"
        icon={Play}
        disabled={busy || !chosen || !(difficulty || byEar)}
      >
        {busy ? m.setup_starting() : m.setup_start()}
      </Button>
    </div>
  </form>
</main>

<style>
  .setup {
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 4vw, 3rem) 3rem;
  }
  header,
  form {
    max-width: 44rem;
    margin-inline: auto;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  h1 {
    margin: 0;
    font: 800 clamp(2.25rem, 8vw, 3.25rem) / 1 var(--th-font-heading);
    letter-spacing: -0.02em;
  }
  form {
    display: grid;
    gap: 2rem;
  }
  .mode-note {
    margin: 0.5rem 0 0;
    color: var(--th-muted);
  }
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend,
  summary {
    margin-bottom: 0.4rem;
    font: 700 1.25rem var(--th-font-heading);
  }

  /* Each story is a card that lifts and tilts under the pointer, and takes the main color
     when chosen. */
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.75rem;
  }
  .card {
    position: relative;
    display: grid;
    align-content: start;
    gap: 0.2rem;
    margin-bottom: var(--th-depth);
    padding: 0.9rem 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    box-shadow: 0 var(--th-depth) 0 var(--th-line);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease),
      background-color var(--th-motion) ease-out;
  }
  .card input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .card-title {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font: 800 1.25rem/1.15 var(--th-font-heading);
  }
  .card-byline {
    color: var(--th-muted);
    font-size: 0.9375rem;
    line-height: 1.35;
  }
  @media (hover: hover) {
    .card:hover {
      transform: translateY(calc(-1 * var(--th-lift))) rotate(-1deg);
      box-shadow: 0 calc(var(--th-depth) + var(--th-lift)) 0 var(--th-line);
    }
  }
  .card:active {
    transform: translateY(var(--th-depth));
    box-shadow: 0 0 0 var(--th-line);
    transition-duration: 40ms;
  }
  .card:has(input:checked) {
    --edge: color-mix(in oklab, var(--level) 58%, black);
    border-color: var(--edge);
    background: var(--level);
    color: var(--on-level);
    box-shadow: 0 var(--th-depth) 0 var(--edge);
  }
  .online {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0 0 0.6rem;
    color: var(--th-muted);
    font-size: 0.9375rem;
  }
  .all {
    display: flex;
    justify-content: center;
    margin-top: 0.5rem;
  }
  .card-note {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.2rem;
    color: var(--th-muted);
    font-size: 0.8125rem;
  }
  /* Room for the rating while it is worked out, so the cards do not jump. */
  .card-note.rating {
    min-height: 1.25rem;
  }
  .card:has(input:checked) .card-byline,
  .card:has(input:checked) .card-note {
    color: inherit;
  }
  .card:has(input:focus-visible) {
    outline: 3px solid var(--th-focus);
    outline-offset: 4px;
  }

  .files {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: 1rem;
    margin-top: 1rem;
    padding: 1rem;
    border: var(--th-border) dashed var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-surface);
  }
  .file {
    display: grid;
    gap: 0.35rem;
  }
  .file-label {
    font: 700 1.0625rem var(--th-font-heading);
  }
  .file input {
    max-width: 100%;
    font: inherit;
  }
  .file input::file-selector-button {
    margin-right: 0.75rem;
    padding: 0.5rem 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: 999px;
    background: var(--th-raised);
    color: var(--th-text);
    font: 700 1rem var(--th-font-heading);
    cursor: pointer;
    transition: background-color var(--th-motion) ease-out;
  }
  .file input::file-selector-button:hover {
    background: color-mix(in oklab, var(--level) 35%, var(--th-raised));
  }
  .hint {
    color: var(--th-muted);
    font-size: 0.9375rem;
  }

  .difficulty {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 1.5rem 2.5rem;
  }

  .more summary {
    width: fit-content;
    cursor: pointer;
    text-underline-offset: 0.2em;
  }
  .more summary:hover {
    text-decoration: underline;
  }
  .more[open] summary {
    margin-bottom: 1rem;
  }

  .problem {
    margin: 0;
    padding: 0.8rem 1rem;
    border-left: 6px solid var(--th-bad);
    border-radius: calc(var(--th-radius) * 0.5);
    background: color-mix(in oklab, var(--th-bad) 14%, var(--th-raised));
  }
  .go {
    display: flex;
    justify-content: center;
    margin-top: 0.5rem;
  }
</style>
