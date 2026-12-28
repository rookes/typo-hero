<!--
  The gallery: every control and effect of the current theme, for reviews and screenshots.
  The scheme and level can be switched, and each game event can be played on a sample stage.
-->
<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import Check from "@lucide/svelte/icons/check";
  import Pause from "@lucide/svelte/icons/pause";
  import Play from "@lucide/svelte/icons/play";
  import SkipBack from "@lucide/svelte/icons/skip-back";
  import SkipForward from "@lucide/svelte/icons/skip-forward";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import {
    createGameEvents,
    THEME_TOKENS,
    type Edit,
    type GameEventMap,
    type Level,
    type PlayLine,
  } from "@typo-hero/core";
  import { onMount } from "svelte";
  import {
    Button,
    CatchPlate,
    DifficultyPicker,
    enterScene,
    Field,
    LAST_WORD_SCENE,
    leaveScene,
    levelName,
    LEVELS,
    LineText,
    ProgressDots,
    Segmented,
    sightsOf,
    Sign,
    theme,
  } from "@typo-hero/ui";
  import { m } from "@typo-hero/ui/messages";

  let { onback }: { onback: () => void } = $props();

  // A sign for each tone, for the look of Last Word.
  const contours = { 1: [5, 5], 2: [2, 5], 3: [3, 3], 4: [2, 1], 5: [2, 3], 6: [2, 2] };
  const signs = {
    contours,
    particles: [..."啦𠸎喇嗱哩嚹"].map((text, i) => ({ text, syllable: "laa", tone: `${i + 1}` })),
  };

  let scheme = $state<"auto" | "light" | "dark">("auto");
  let level = $state<Level>(3);
  let clips = $state(10);
  let difficulty = $state("normal");
  let caught = $state(0);
  let streak = $state(0);
  let seed = $state("");
  let clip = $state(1);
  let stage: HTMLElement;

  // The page's scheme and level follow the choices here, and are put back on leaving.
  $effect(() => {
    const root = document.documentElement;
    root.style.colorScheme = scheme === "auto" ? "" : scheme;
    root.dataset.level = String(level);
    return () => {
      root.style.colorScheme = "";
      delete root.dataset.level;
    };
  });

  const events = createGameEvents();
  onMount(() => theme().attach(events, stage));

  // A sample line with a typo: "presently" shown as "presnetly". The stage only draws, so
  // the events carry just the parts of a line and typo that the effects look at.
  const original = "My aunt will be down presently,";
  const shown = "My aunt will be down presnetly,";
  const line = { original, shown } as PlayLine;
  const edit = { start: 25, end: 27, replacement: "ne" } as Edit;
  /** "aunt": a correct part of the line, for the wrong-spot effect. */
  const aunt = { from: 3, to: 7 };
  const fire = <K extends keyof GameEventMap>(name: K, event: GameEventMap[K]) =>
    events.emit(name, event);

  const answer = (perfect: boolean) =>
    fire("answer", {
      level,
      typos: [
        { line: 0, range: { from: 25, to: 27 }, outcome: "caught" },
        ...(perfect ? [] : [{ line: 0, range: { from: 13, to: 15 }, outcome: "missed" as const }]),
      ],
      wrong: perfect ? [] : [{ line: 0, range: aunt }],
      perfect,
      points: 100,
    });

  const effects = [
    {
      label: m.effect_catch,
      run: () => fire("catch", { line, edit, reaction: 1, rare: false, level }),
    },
    {
      label: m.effect_rare,
      run: () => fire("catch", { line, edit, reaction: 1, rare: true, level }),
    },
    { label: m.effect_fix, run: () => fire("fix", { line, edit, correct: true }) },
    {
      label: m.effect_wrong_spot,
      run: () => fire("wrong-spot", { line, range: aunt }),
    },
    { label: m.effect_false_alarm, run: () => fire("false-alarm", { line }) },
    { label: m.effect_too_late, run: () => fire("too-late", { line, edit }) },
    { label: m.effect_nothing, run: () => fire("nothing-chosen", { line }) },
    { label: m.effect_miss, run: () => fire("miss", { line, edit }) },
    { label: m.effect_stop, run: () => fire("stop", { line, at: 0 }) },
    {
      label: m.effect_clip_end,
      run: () => {
        fire("clip-end", { clip });
        clip = (clip + 1) % 5;
      },
    },
    // Proof: a mark, and a segment judged with something right, wrong and missed, or all right.
    { label: m.effect_mark, run: () => fire("mark", { on: true, marks: 1 }) },
    { label: m.effect_unmark, run: () => fire("mark", { on: false, marks: 0 }) },
    { label: m.effect_answer, run: () => answer(false) },
    { label: m.effect_perfect, run: () => answer(true) },
  ];

  // Last Word's own effects, and the way there and back.
  let street: HTMLElement;
  const nightEvents = createGameEvents();
  onMount(() => theme().attach(nightEvents, street));
  let tone = 0;
  const at = { line: 0, blank: 0 };
  const nights = [
    {
      label: m.effect_enter,
      run: () =>
        enterScene(
          theme(),
          { scene: LAST_WORD_SCENE, name: m.mode_last_word(), sights: sightsOf(signs) },
          () => undefined,
        ),
    },
    { label: m.effect_leave, run: () => leaveScene(theme(), LAST_WORD_SCENE, () => undefined) },
    {
      // Each press hums the next tone.
      label: m.effect_picked,
      run: () =>
        nightEvents.emit("picked", {
          ...at,
          contours: [Object.values(contours)[tone++ % Object.keys(contours).length]!],
        }),
    },
    { label: m.effect_named, run: () => nightEvents.emit("named", { ...at, first: true }) },
    { label: m.effect_named_later, run: () => nightEvents.emit("named", { ...at, first: false }) },
    { label: m.effect_misheard, run: () => nightEvents.emit("misheard", at) },
  ];

  const colors = THEME_TOKENS.filter(
    (t) => !/font|radius|border|shadow|depth|lift|motion|ease/.test(t),
  );
</script>

<main class="gallery" data-part="screen">
  <header>
    <Button variant="quiet" icon={ArrowLeft} label={m.gallery_back()} onclick={onback} />
    <h1>{m.gallery_title()}</h1>
  </header>
  <p class="intro">{m.gallery_intro()}</p>

  <div class="switches">
    <Segmented
      label={m.gallery_scheme()}
      name="scheme"
      bind:value={scheme}
      options={[
        { value: "auto", label: m.gallery_scheme_auto() },
        { value: "light", label: m.gallery_scheme_light() },
        { value: "dark", label: m.gallery_scheme_dark() },
      ]}
    />
    <Segmented
      label={m.gallery_fruit()}
      name="level"
      bind:value={level}
      options={LEVELS.map((n) => ({ value: n, label: levelName(n) }))}
    />
  </div>

  <section>
    <h2>{m.gallery_buttons()}</h2>
    <div class="row">
      <Button size="xl" icon={Play}>{m.title_play()}</Button>
      <Button size="lg">{m.how_done()}</Button>
      <Button icon={Sparkles}>{m.effect_rare()}</Button>
    </div>
    <div class="row">
      <Button variant="secondary" size="lg">{m.title_how()}</Button>
      <Button variant="secondary">{m.effect_stop()}</Button>
      <Button variant="quiet">{m.gallery_back()}</Button>
      <Button disabled>{m.gallery_disabled()}</Button>
    </div>
    <div class="row">
      <Button variant="secondary" icon={SkipBack} label={m.control_previous()} />
      <Button size="lg" icon={Pause} label={m.control_stop()} />
      <Button variant="secondary" icon={SkipForward} label={m.control_next()} />
      <Button variant="secondary" icon={Check} label={m.control_confirm()} />
    </div>
  </section>

  <section>
    <h2>{m.gallery_choices()}</h2>
    <div class="row top">
      <Segmented
        label={m.clips_label()}
        name="clips"
        bind:value={clips}
        options={[5, 10, 15].map((n) => ({ value: n, label: String(n) }))}
      />
      <Field label={m.seed_label()} hint={m.seed_hint()} bind:value={seed} inputmode="numeric" />
      <DifficultyPicker bind:value={difficulty} />
    </div>
  </section>

  <section>
    <h2>{m.gallery_catches()}</h2>
    <div class="row">
      <CatchPlate {caught} {streak} {level} />
      <Button variant="secondary" onclick={() => (caught++, streak++)}>{m.effect_catch()}</Button>
      <Button variant="secondary" onclick={() => (streak = 0)}>{m.effect_miss()}</Button>
    </div>
  </section>

  <section>
    <h2>{m.gallery_signs()}</h2>
    <div class="night">
      {#each ["on", "dim", "off"] as const as lit (lit)}
        <div class="row">
          {#each signs.particles as { text } (text)}
            <Sign particles={[text]} chart={signs} lang="yue-Hant-HK" {lit} />
          {/each}
        </div>
      {/each}
    </div>
    <!-- A finished line of Last Word, to see and hear what happens to it. -->
    <div class="night sample" data-part="stage" bind:this={street}>
      <p data-part="subtitle" data-line="0" lang="yue-Hant-HK">
        走<span data-blank="0" data-tone="3">
          <Sign particles={["喇"]} chart={signs} lang="yue-Hant-HK" lit="on" />
        </span>
      </p>
    </div>
    <div class="row effects">
      {#each nights as { label, run } (label)}
        <Button variant="secondary" onclick={run}>{label()}</Button>
      {/each}
    </div>
  </section>

  <section>
    <h2>{m.gallery_stage()}</h2>
    <p class="intro">{m.gallery_stage_hint()}</p>
    <div class="stage" data-part="stage" bind:this={stage}>
      <ProgressDots total={5} current={clip} />
      <div class="media" data-part="media">
        <div class="card">
          <p class="story">The Open Window</p>
          <p class="byline">Saki</p>
        </div>
        <p class="subtitle" data-part="subtitle" data-line="0">
          <LineText text={shown} />
        </p>
      </div>
      <div class="controls" data-part="controls">
        <Button variant="secondary" icon={SkipBack} label={m.control_previous()} />
        <Button size="lg" icon={Pause} label={m.control_stop()} />
        <Button variant="secondary" icon={SkipForward} label={m.control_next()} />
      </div>
    </div>
    <div class="row effects">
      {#each effects as effect (effect.label)}
        <Button variant="secondary" onclick={effect.run}>{effect.label()}</Button>
      {/each}
    </div>
  </section>

  <section>
    <h2>{m.gallery_colors()}</h2>
    <ul class="swatches">
      {#each colors as token (token)}
        <li><span class="chip" style:background="var({token})"></span><code>{token}</code></li>
      {/each}
    </ul>
  </section>
</main>

<style>
  .gallery {
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 4vw, 3rem) 4rem;
  }
  .gallery > * {
    max-width: 56rem;
    margin-inline: auto;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  h1 {
    margin: 0;
    font: 800 clamp(2.25rem, 8vw, 3.5rem) / 1 var(--th-font-heading);
    letter-spacing: -0.02em;
  }
  h2 {
    margin: 0 0 1rem;
    font: 800 1.75rem/1.1 var(--th-font-heading);
  }
  .intro {
    color: var(--th-muted);
  }
  section {
    margin-top: 2.5rem;
  }
  .switches {
    display: grid;
    gap: 1.5rem;
    padding: 1.25rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-surface);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .row.top {
    align-items: start;
    gap: 2rem;
  }
  .night {
    padding: 1.25rem 1.5rem 0.25rem;
    border-radius: var(--th-radius);
    background: var(--th-bg);
    color-scheme: dark;
    font-size: 2rem;
  }
  .sample {
    margin-top: 1rem;
    padding: 1.25rem;
    text-align: center;
  }
  .sample p {
    display: inline-block;
    margin: 0;
    padding: 0.1em 0.6em;
  }
  .effects {
    gap: 0.6rem;
    margin-top: 1rem;
  }

  .stage {
    display: grid;
    gap: 1rem;
    justify-items: center;
    padding: 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-surface);
  }
  .media {
    position: relative;
    display: grid;
    width: 100%;
    aspect-ratio: 16 / 9;
    max-height: 22rem;
    place-items: center;
    overflow: hidden;
  }
  .card {
    text-align: center;
  }
  .story {
    margin: 0;
    font: 800 clamp(1.5rem, 5vw, 2.5rem) / 1.1 var(--th-font-heading);
  }
  .byline {
    margin: 0.25rem 0 0;
    opacity: 0.8;
  }
  .subtitle {
    position: absolute;
    bottom: 6%;
    margin: 0;
    padding: 0.2em 0.6em;
    font-size: clamp(1.125rem, 3.6vw, 1.625rem);
    line-height: 1.3;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .swatches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.6rem;
    padding: 0;
    list-style: none;
  }
  .swatches li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .chip {
    width: 2.25rem;
    height: 2.25rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: 10px;
  }
  code {
    font-size: 0.875rem;
  }
</style>
