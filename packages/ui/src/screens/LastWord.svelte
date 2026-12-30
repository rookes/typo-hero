<!--
  The Last Word screen: the scene that leads up to a line, then the line with a blank for each
  of its endings. The player hears it as often as they like, types a reading (or uses the
  chart) to fill each blank, and checks. Wrong guesses leave clues. There is no clock. Pressing a
  line plays from it, and pressing it or the picture again stops.
  A touch screen gets a keypad of its own, docked at the bottom, so the line stays in view.
-->
<script lang="ts">
  import AudioLines from "@lucide/svelte/icons/audio-lines";
  import Check from "@lucide/svelte/icons/check";
  import Ear from "@lucide/svelte/icons/ear";
  import Delete from "@lucide/svelte/icons/delete";
  import Flag from "@lucide/svelte/icons/flag";
  import Grid from "@lucide/svelte/icons/grid-3x3";
  import House from "@lucide/svelte/icons/house";
  import KeyboardIcon from "@lucide/svelte/icons/keyboard";
  import History from "@lucide/svelte/icons/history";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Next from "@lucide/svelte/icons/arrow-right";
  import Square from "@lucide/svelte/icons/square";
  import Turtle from "@lucide/svelte/icons/turtle";
  import {
    chars,
    matchParticles,
    respellEnding,
    type Blank,
    type LastWordResult,
    type ParticleClue,
  } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import {
    createLastWordPlay,
    markOf,
    type LastWordPlay,
    type LastWordState,
    type PastEnding,
  } from "../lib/play/last-word";
  import { dayTitle } from "../lib/daily";
  import { showsPicture, type Prepared } from "../lib/prepare";
  import { theme } from "../lib/theme";
  import { app } from "../lib/app";
  import Button from "../lib/ui/Button.svelte";
  import GameMenu from "../lib/ui/GameMenu.svelte";
  import Keypad from "../lib/ui/Keypad.svelte";
  import MediaCover from "../lib/ui/MediaCover.svelte";
  import ParticleChart from "../lib/ui/ParticleChart.svelte";
  import ReportDialog from "../lib/ui/ReportDialog.svelte";
  import Sign from "../lib/ui/Sign.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";
  import { lastTone } from "../lib/tones";

  interface Props {
    prepared: Extract<Prepared, { mode: "last-word" }>;
    ondone: (result: LastWordResult) => void;
    onback: () => void;
    onhome: () => void;
  }
  let { prepared, ondone, onback, onhome }: Props = $props();

  /** The most choices shown for what was typed. */
  const MOST_CHOICES = 12;

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let field = $state<HTMLInputElement>();
  let play: LastWordPlay | undefined;
  let view = $state.raw<LastWordState>({
    loading: true,
    starting: false,
    needsTap: false,
    begun: false,
    error: null,
    line: null,
    blanks: [],
    guessesLeft: 0,
    done: false,
    context: [],
    more: false,
    after: [],
    speaking: null,
    playing: false,
    held: false,
    marks: [],
    ends: [],
    total: 0,
  });
  /** The particles chosen for each blank, and the blank being filled. */
  let picks = $state<string[][]>([]);
  let active = $state(0);
  let typed = $state("");
  let cursor = $state(0);
  let said = $state("");
  /** The player is reporting lines, and the game waits. */
  let reporting = $state(false);
  /** A touch screen gets the keypad, and types into the blank itself. */
  const touch = matchMedia("(pointer: coarse)").matches;
  let showChart = $state(false);

  const chart = $derived(prepared.chart);
  const lang = $derived(prepared.pack.language.code);
  const picture = $derived(showsPicture(prepared.source.media));
  const choices = $derived(matchParticles(typed, chart).slice(0, MOST_CHOICES));
  const readings = $derived(new Map(chart.particles.map((p) => [p.text, p.syllable + p.tone])));
  const read = (particles: readonly string[]) => particles.map((p) => readings.get(p)).join(" ");
  const ready = $derived(view.blanks.every((b, i) => b.result || picks[i]?.length));

  /** The lines before and after may scroll: keep the one being heard in view, or the nearest. */
  let before = $state<HTMLElement>();
  let after = $state<HTMLElement>();
  function follow(
    list: HTMLElement | undefined,
    lines: readonly { index: number }[],
    rest: number,
  ) {
    if (!list) return;
    const at = lines.findIndex((line) => line.index === view.speaking);
    const line = list.children[at < 0 ? rest : at] as HTMLElement | undefined;
    if (line) list.scrollTo({ top: line.offsetTop - 2 });
  }
  $effect(() => follow(before, view.context, view.context.length - 1));
  $effect(() => follow(after, view.after, 0));

  /** On a very short screen, the line and its clues matter more than the top of the picture. */
  let plate = $state<HTMLElement>();
  let hints = $state<HTMLElement>();
  $effect(() => {
    if (!touch || view.loading) return;
    const clued = view.blanks.some((b) => !b.result && b.guesses.length);
    (clued ? hints : plate)?.scrollIntoView({ block: "nearest" });
  });

  const LIT = { caught: "on", found: "dim", missed: "off" } as const;
  /** Which half of a sign a clue lights. */
  const HALF = { right: "both", syllable: "syllable", tone: "tone", neither: "both" } as const;
  /** The sign's color: that of its last particle, picked or said. */
  const toneOf = (blank: Blank, i: number) =>
    blank.result === "missed"
      ? undefined
      : (lastTone(chart, blank.result ? blank.ending.particles : (picks[i] ?? [])) ?? undefined);

  // The page takes the color of what was picked or lit last. An answer only shown lights nothing.
  $effect(() => {
    const tones = view.blanks.map(toneOf);
    const tone = tones[active] ?? tones.findLast((t) => t);
    if (tone) document.documentElement.dataset.tone = String(tone);
  });

  /** Play from a line, or stop it. The box keeps the focus, so the player can go on typing. */
  function hearFrom(index: number) {
    void play?.hearFrom(index);
    if (!touch) field?.focus({ preventScroll: true });
  }
  /** A press on the line itself, but not on a blank in it, plays that line alone. */
  function hearLine(event: MouseEvent) {
    if (!view.line || (event.target as HTMLElement).closest("button")) return;
    if (view.speaking === view.line.index) play?.toggle();
    else void play?.hear("line");
  }

  /** The line in pieces: its text, and its blanks in their places. */
  const pieces = $derived.by(() => {
    if (!view.line) return [];
    const c = chars(view.line.original);
    const out: ({ text: string } | { blank: number })[] = [];
    let at = 0;
    view.line.endings.forEach((ending, blank) => {
      out.push({ text: c.slice(at, ending.from).join("") }, { blank });
      at = ending.to;
    });
    return [...out, { text: c.slice(at).join("") }];
  });

  /** An earlier line in pieces, with the endings that were played in it lit as they went. */
  function lit({ text, endings = [] }: { text: string; endings?: PastEnding[] }) {
    const c = chars(text);
    const out: { text: string; ending?: PastEnding }[] = [];
    let at = 0;
    for (const ending of endings) {
      out.push({ text: c.slice(at, ending.from).join("") });
      out.push({ text: c.slice(ending.from, ending.to).join(""), ending });
      at = ending.to;
    }
    return [...out, { text: c.slice(at).join("") }];
  }

  const CLUES: Record<ParticleClue["clue"], () => string> = {
    right: m.last_word_clue_right,
    syllable: m.last_word_clue_syllable,
    tone: m.last_word_clue_tone,
    neither: m.last_word_clue_neither,
  };
  const COUNTS = { more: m.last_word_clue_more, fewer: m.last_word_clue_fewer, same: null };

  function say(text: string) {
    said = "";
    void tick().then(() => (said = text));
  }

  onMount(() => {
    const controller = createLastWordPlay({
      prepared,
      players: app().players,
      mediaHost,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    const detachTheme = theme().attach(controller.round.events, stage);
    fresh();
    void controller.start();
    return () => {
      detachTheme();
      controller.destroy();
    };
  });

  /** Empty the blanks still open, and start on the first of them. */
  function clear() {
    picks = view.blanks.map(() => []);
    active = Math.max(
      0,
      view.blanks.findIndex((b) => !b.result),
    );
    typed = "";
    cursor = 0;
  }

  /** A new line is up. */
  function fresh() {
    if (play) view = play.state;
    clear();
    if (!touch) void tick().then(() => field?.focus({ preventScroll: true }));
  }

  function pick(particles: readonly string[]) {
    if (view.done || !picks[active]) return;
    // 嘅 then 啫 from the chart is the same ending as 㗎啫, and is written one way.
    picks[active] = respellEnding([...picks[active]!, ...particles], chart);
    typed = "";
    cursor = 0;
    settled(particles);
    if (!touch) field?.focus({ preventScroll: true });
  }

  /** Tell the theme what went into the blank, once it is drawn there. */
  function settled(particles: readonly string[]) {
    const [line, blank] = [view.line?.number, active];
    if (line === undefined) return;
    const contours = particles.flatMap((text) => {
      const tone = chart.particles.find((p) => p.text === text)?.tone;
      const pitch = tone && chart.contours?.[tone];
      return pitch ? [pitch] : [];
    });
    void tick().then(() => play?.round.events.emit("picked", { line, blank, contours }));
  }

  function typeKey(key: string) {
    typed += key;
    cursor = 0;
  }

  function erase() {
    if (touch && typed) typed = typed.slice(0, -1);
    else picks[active] = (picks[active] ?? []).slice(0, -1);
  }

  function choose(blank: number) {
    active = blank;
    if (!touch) field?.focus({ preventScroll: true });
  }

  /** Go to the next empty blank, or check the line when there is none. */
  function submit() {
    if (!ready) {
      active = view.blanks.findIndex((b, i) => !b.result && !picks[i]?.length);
      return;
    }
    check();
  }

  function check() {
    if (!play) return;
    const { result, done } = play.guess(picks);
    if (result === "repeated") return say(m.last_word_say_repeated());
    if (done) return finishLine(result === "right" ? m.last_word_say_right() : null);
    if (result === "wrong") {
      say(`${m.last_word_say_wrong()} ${clueText()}`);
      clear();
    }
  }

  /** Every clue on the line, for screen readers. */
  const clueText = () =>
    view.blanks
      .filter((b) => !b.result)
      .flatMap((b) => {
        const clues = b.guesses.at(-1)?.clues;
        if (!clues) return [];
        const count = COUNTS[clues.count];
        return [
          ...clues.particles.map((p) => `${p.text}: ${CLUES[p.clue]()}.`),
          ...(count ? [`${count()}.`] : []),
        ];
      })
      .join(" ");

  function finishLine(praise: string | null) {
    const answer = view.blanks.map((b) => b.ending.text).join(" · ");
    say([praise ?? m.last_word_say_wrong(), m.last_word_say_answer({ answer })].join(" "));
    typed = "";
  }

  function reveal() {
    play?.reveal();
    finishLine(null);
  }

  /** The lines on screen, which the player may report. Blanks still open stay blank. */
  const reportable = $derived.by(() => {
    const { line, context, blanks, after } = view;
    if (!line) return [];
    const whole = ({ index }: { index: number }) => {
      const { text, start, end } = prepared.cues[index]!;
      return { text, at: { start, end } };
    };
    const { original: text, start, end } = line;
    const hidden = blanks.filter((blank) => !blank.result).map((blank) => blank.ending);
    return [...context.map(whole), { text, at: { start, end }, hidden }, ...after.map(whole)];
  });
  function report(on: boolean) {
    reporting = on;
    play?.hold(on);
    if (!on && !touch) field?.focus({ preventScroll: true });
  }

  function resume() {
    play?.hold(false);
    if (!touch) field?.focus({ preventScroll: true });
  }

  function next() {
    play?.next();
    if (play && !play.round.over) fresh();
  }

  /** Home asks first, through the menu, unless nothing has been heard or answered yet. */
  const goHome = () => (view.begun || view.done || view.marks.length ? play?.hold(true) : onhome());

  function onkeydown(event: KeyboardEvent) {
    if (!play || view.loading || view.error || view.held) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // An input method is still composing: its keys are its own.
    if (event.isComposing || event.keyCode === 229) return;
    const target = event.target as HTMLElement;
    const { key } = event;
    // With no text box to type in, a keyboard plugged into a touch screen types all the same.
    if (touch && !view.done && /^[a-z1-9]$/i.test(key)) return typeKey(key.toLowerCase());
    const typing = target === field || (touch && key === "Backspace");
    if (!typing && target?.closest?.("button, a, [role=region]")) return;
    if (view.needsTap && (key === "Enter" || (key === " " && !typed))) {
      event.preventDefault();
      void play.hear("scene");
    } else if (key === "Escape") {
      event.preventDefault();
      goHome();
    } else if (key === " " && !(typing && typed)) {
      event.preventDefault();
      play.toggle();
    } else if (key === "Enter") {
      event.preventDefault();
      if (view.done) next();
      else if (typed.trim()) {
        const choice = choices[cursor];
        if (choice) pick(choice);
      } else submit();
    } else if (typing && key === "Backspace" && (touch || !typed)) {
      event.preventDefault();
      erase();
    } else if (typing && choices.length && (key === "ArrowDown" || key === "ArrowUp")) {
      event.preventDefault();
      cursor = (cursor + (key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length;
    }
  }

  const blankName = (blank: Blank, i: number) => {
    const name =
      view.blanks.length > 1
        ? m.last_word_blank({ number: i + 1, total: view.blanks.length })
        : m.last_word_blank_only();
    const text = blank.result ? blank.ending.text : (picks[i] ?? []).join("");
    const reading = touch && i === active ? typed : "";
    return `${name}: ${text + reading || m.last_word_empty()}`;
  };
</script>

<svelte:window {onkeydown} />

<main class="last-word" class:touch data-part="screen">
  <h1 class="sr-only">{prepared.daily ? dayTitle(prepared.daily) : m.mode_last_word()}</h1>
  <header class="hud">
    <Button variant="secondary" icon={House} label={m.menu_home()} onclick={goHome} />
    <!-- Each finished line hangs its last particle as a sign, and a line to come is a dot. -->
    <span
      class="progress"
      role="img"
      style:--total={view.total}
      aria-label={m.last_word_progress({
        current: Math.min(view.total, view.marks.length + (view.done ? 0 : 1)),
        total: view.total,
      })}
    >
      {#each { length: view.total } as _, i (i)}
        {@const mark = view.marks[i]}
        <span
          class={["step", mark]}
          class:now={!mark && view.line?.number === i}
          data-tone={mark && mark !== "missed" ? lastTone(chart, view.ends[i]!) : undefined}
          {lang}
        >
          {mark ? view.ends[i]!.at(-1) : ""}
        </span>
      {/each}
    </span>
    <SoundToggle />
  </header>

  <!-- On a phone this part shares the screen with the dock, and is the only part to scroll. -->
  <div class="view">
    {#snippet cover()}
      {#if !view.error && (view.needsTap || view.loading || view.starting)}
        <MediaCover ready={view.needsTap} quiet={view.begun} onstart={() => play?.hear("scene")} />
      {/if}
    {/snippet}

    <!-- A line that shows, which plays from there when it is pressed. -->
    {#snippet shown(line: { index: number; text: string; endings?: PastEnding[] })}
      {@const speaking = view.speaking === line.index}
      <li class:speaking>
        <button
          type="button"
          title={speaking ? m.last_word_stop() : m.last_word_from()}
          disabled={view.loading}
          onclick={() => hearFrom(line.index)}
        >
          {#each lit(line) as { text, ending }, i (i)}{#if ending}<b
                class={ending.mark}
                data-tone={ending.mark === "missed" ? undefined : lastTone(chart, ending.particles)}
              >
                {text}
              </b>{:else}{text}{/if}{/each}
        </button>
      </li>
    {/snippet}

    <div class="stage" data-part="stage" bind:this={stage}>
      <!-- Audio plays unseen; a video shows, as video sites require. -->
      <div class="frame" class:picture class:site={prepared.source.media.kind !== "url"}>
        <!-- The button below the lines does the same, for keys and screen readers. -->
        <div
          class="host"
          data-part="media"
          bind:this={mediaHost}
          role="presentation"
          onclick={() => play?.toggle()}
        ></div>
        {#if picture}{@render cover()}{/if}
      </div>

      {#if view.line}
        <ol class="context" {lang} bind:this={before}>
          {#each view.context as line (line.index)}{@render shown(line)}{/each}
        </ol>
        {#key view.line.number}<div class="plate" bind:this={plate}>
            <!-- "Just this line" does the same, for keys and screen readers. -->
            <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
            <p
              class="line"
              class:speaking={view.speaking === view.line.index}
              onclick={hearLine}
              data-part="subtitle"
              data-line={view.line.number}
              {lang}
            >
              {#each pieces as piece, i (`${view.line.number}-${i}`)}{#if "blank" in piece}
                  {@const blank = view.blanks[piece.blank]!}
                  <button
                    type="button"
                    class={["blank", blank.result && markOf(blank)]}
                    class:active={!view.done && active === piece.blank}
                    data-blank={piece.blank}
                    data-tone={toneOf(blank, piece.blank)}
                    disabled={!!blank.result}
                    aria-label={blankName(blank, piece.blank)}
                    aria-pressed={blank.result ? undefined : active === piece.blank}
                    onclick={() => choose(piece.blank)}
                  >
                    <Sign
                      particles={blank.result ? blank.ending.particles : (picks[piece.blank] ?? [])}
                      lit={blank.result ? LIT[markOf(blank)] : "dim"}
                      {chart}
                      {lang}
                    />{#if touch && !view.done && active === piece.blank}<span
                        class="typing"
                        aria-hidden="true"
                      >
                        <span>{typed}</span>
                      </span>{/if}
                  </button>
                {:else}{piece.text}{/if}{/each}
            </p>
            <button
              type="button"
              class="flag"
              aria-label={m.report_button()}
              title={m.report_button()}
              onclick={() => report(true)}
            >
              <Flag size={18} aria-hidden="true" />
            </button>
          </div>{/key}
        {#if view.after.length}
          <ol class="context after" {lang} bind:this={after}>
            {#each view.after as line (line.index)}{@render shown(line)}{/each}
          </ol>
        {/if}
      {/if}

      {#if view.error}
        <div class="overlay" role="alert">
          <p class="message">{view.error}</p>
          <Button onclick={onback}>{m.play_error_back()}</Button>
        </div>
      {:else if !picture}
        {@render cover()}
      {/if}
    </div>

    <div class="listen">
      <Button
        variant="secondary"
        icon={view.playing ? Square : RotateCcw}
        disabled={view.loading}
        onclick={() => play?.toggle()}
      >
        {view.playing ? m.last_word_stop() : m.last_word_scene()}
      </Button>
      <Button
        variant="secondary"
        icon={AudioLines}
        label={m.last_word_line()}
        disabled={view.loading}
        onclick={() => play?.hear("line")}
      />
      <Button
        variant="secondary"
        icon={Turtle}
        label={m.last_word_slow()}
        disabled={view.loading}
        onclick={() => play?.hear("slow")}
      />
      <Button
        variant="secondary"
        icon={History}
        label={m.last_word_earlier()}
        disabled={view.loading || !view.more}
        onclick={() => play?.earlier()}
      />
    </div>

    <div class="hints" bind:this={hints}>
      {#each view.blanks as blank, i (i)}
        {@const last = blank.guesses.at(-1)}
        {#if last && !blank.result && !view.done}
          {@const count = COUNTS[last.clues.count]}
          <ul class="clues">
            {#each last.clues.particles as clue, k (k)}
              <li class={clue.clue}>
                <Sign
                  particles={[clue.text]}
                  lit={clue.clue === "neither" ? "off" : "dim"}
                  half={HALF[clue.clue]}
                  {chart}
                  {lang}
                />
                <!-- A phone has room for the clue alone, so two fit side by side. -->
                <span>{touch ? "" : `${read([clue.text])}: `}{CLUES[clue.clue]()}</span>
              </li>
            {/each}
            {#if count}<li class="count">{count()}</li>{/if}
          </ul>
        {/if}
      {/each}
    </div>
  </div>

  {#if view.done}
    <section class="answer" class:dock={touch}>
      <ul class="told">
        {#each view.blanks as blank, i (i)}
          <li class={markOf(blank)}>
            <Sign particles={blank.ending.particles} lit={LIT[markOf(blank)]} {chart} {lang} />
            <span class="reading">{read(blank.ending.particles)}</span>
            {#if blank.result !== "first" && blank.guesses[0]}
              {@const heard = blank.guesses[0].particles}
              <span class="heard">
                <Ear size={16} aria-hidden="true" />
                <span class="sr-only">{m.last_word_heard()}</span>
                <span {lang}>{heard.join("")}</span>
                {read(heard)}
              </span>
            {/if}
          </li>
        {/each}
      </ul>
      <Button size="lg" icon={Next} onclick={next}>
        {view.marks.length < view.total ? m.last_word_next() : m.last_word_finish()}
      </Button>
    </section>
  {:else}
    <section class="answer" class:dock={touch}>
      {#if !touch}
        <div class="entry">
          <label class="field">
            <span class="sr-only">{m.last_word_type()}</span>
            <input
              bind:this={field}
              bind:value={typed}
              oninput={() => (cursor = 0)}
              placeholder={m.last_word_type_hint()}
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
            />
          </label>
          <Button
            variant="quiet"
            icon={Delete}
            label={m.last_word_erase()}
            disabled={!picks[active]?.length}
            data-press="erase"
            onclick={erase}
          />
          <Button
            variant="quiet"
            icon={Grid}
            label={showChart ? m.last_word_chart_hide() : m.last_word_chart_show()}
            aria-expanded={showChart}
            onclick={() => (showChart = !showChart)}
          />
        </div>
      {/if}

      <!-- The choices take the place of Check, so neither pushes the other off the screen. -->
      <div class="act">
        {#if choices.length}
          <!-- A new list for each thing typed, so it starts from the likeliest. -->
          {#key typed}
            <ul class="choices" aria-label={m.last_word_choices()}>
              {#each choices as choice, i (choice.join(" "))}
                <li>
                  <button
                    type="button"
                    class="choice"
                    class:on={cursor === i}
                    onclick={() => pick(choice)}
                  >
                    <Sign particles={choice} {chart} {lang} />
                    <span>{read(choice)}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/key}
        {:else if typed.trim()}
          <p class="note">{m.last_word_no_match()}</p>
        {:else}
          <div class="go">
            <Button size="lg" icon={Check} disabled={!ready || view.loading} onclick={check}>
              {m.last_word_check()}
            </Button>
            <Button variant="quiet" disabled={view.loading} onclick={reveal}>
              {m.last_word_reveal()}
            </Button>
            <span class="note">
              {view.guessesLeft === 1
                ? m.last_word_guesses_one()
                : m.last_word_guesses_n({ count: view.guessesLeft })}
            </span>
          </div>
        {/if}
      </div>

      {#if touch && !showChart}
        <Keypad
          {chart}
          {typed}
          erasable={!!typed || !!picks[active]?.length}
          onkey={typeKey}
          onerase={erase}
          onchart={() => (showChart = true)}
        />
      {:else if touch}
        <div class="chart">
          <ParticleChart {chart} {lang} onpick={(p) => pick([p])} />
          <div class="tools">
            <Button
              variant="quiet"
              icon={Delete}
              label={m.last_word_erase()}
              disabled={!picks[active]?.length}
              data-press="erase"
              onclick={erase}
            />
            <Button
              variant="quiet"
              icon={KeyboardIcon}
              label={m.last_word_pad_show()}
              onclick={() => (showChart = false)}
            />
          </div>
        </div>
      {:else if showChart}
        <ParticleChart {chart} {lang} onpick={(p) => pick([p])} />
      {/if}

      <p class="note keys">{m.last_word_keys()}</p>
    </section>
  {/if}
  <p class="sr-only" aria-live="assertive" aria-atomic="true">{said}</p>
</main>

{#if reporting}
  <ReportDialog
    source={prepared.source}
    lines={reportable}
    picked={view.context.length}
    words={prepared.words}
    language={prepared.pack.language}
    onclose={() => report(false)}
  />
{/if}

<GameMenu
  open={view.held && !reporting}
  end={m.last_word_end()}
  onresume={resume}
  onend={() => play?.quit()}
  {onhome}
/>

<style>
  .last-word {
    display: grid;
    /* As wide as the screen and no wider, however many signs hang along the top. */
    grid-template-columns: minmax(0, 1fr);
    /* Light from a sign may reach past the edge, which must not make the page scroll. */
    overflow-x: clip;
    align-content: start;
    gap: 0.5rem;
    min-height: 100dvh;
    padding: 0.5rem clamp(0.5rem, 3vw, 2rem) 1.5rem;
  }
  .view {
    display: contents;
  }
  .hints {
    display: grid;
    gap: 0.5rem;
  }
  .hints:empty,
  .hints:not(:has(ul)) {
    display: none;
  }
  .last-word > :not(:global(.sr-only), .view),
  .view > * {
    width: 100%;
    max-width: 44rem;
    margin-inline: auto;
  }
  .hud {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .hud > :global(.btn) {
    flex: none;
  }

  /*
   * The street so far: a dot for each line to come, and a small sign once it is done. Each has
   * an equal share of the row, and the character is sized from it, so it always fits.
   */
  .progress {
    container-type: inline-size;
    display: flex;
    flex: 1;
    align-items: center;
    min-width: 0;
    min-height: 3rem;
    gap: 0.2rem;
  }
  .step {
    --size: min(1.75rem, (100cqw - (var(--total) - 1) * 0.2rem) / var(--total));
    display: grid;
    flex: none;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 0.35rem;
    font: 700 calc(var(--size) * 0.68) / 1 var(--th-font-subtitle);
  }
  .step:empty::before {
    content: "";
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--th-line);
  }
  .step.now::before {
    width: 0.8rem;
    height: 0.8rem;
    background: var(--level);
  }
  /* The frame is drawn inside the box, so it takes no room from the character. */
  .step:is(.caught, .found, .missed) {
    outline: 1.5px solid var(--level);
    outline-offset: -1.5px;
    color: var(--level);
    animation: hang 320ms ease-out backwards;
  }
  .step.caught {
    background: color-mix(in oklab, var(--level) 18%, transparent);
    box-shadow: 0 0 0.6rem color-mix(in oklab, var(--level) 45%, transparent);
  }
  .step.found {
    outline-color: color-mix(in oklab, var(--level) 45%, transparent);
  }
  .step.missed {
    outline: 1.5px dashed var(--th-line);
    color: var(--th-muted);
  }
  @keyframes hang {
    from {
      opacity: 0;
      transform: translateY(-0.5rem);
    }
  }

  .stage {
    position: relative;
    display: grid;
    gap: 0.5rem;
  }
  .host {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
  }
  .frame.picture {
    position: relative;
    /* Smaller on a short screen, so the answer fits below. YouTube needs 200px of height. */
    width: min(100%, 26rem, max(356px, 50dvh));
    min-height: 200px;
    aspect-ratio: 16 / 9;
    margin: 0 auto;
    border-radius: var(--th-radius);
    overflow: clip;
  }
  /* Too narrow for 200px of height in this shape. */
  @media (max-width: 24rem) {
    .frame.picture {
      height: 200px;
      aspect-ratio: auto;
    }
  }
  .picture .host {
    inset: 0;
    width: 100%;
    height: 100%;
  }
  /* A scene may have many lines, so only a few show at once, and the rest scroll. */
  .context {
    --row: 1.6em;
    position: relative;
    display: grid;
    max-height: calc(3 * var(--row));
    overflow-y: auto;
    scrollbar-width: thin;
    margin: 0;
    padding: 0;
    color: var(--th-muted);
    font: 600 1.125rem / var(--row) var(--th-font-subtitle);
    list-style: none;
    text-align: center;
    white-space: pre-line;
  }
  @media (min-height: 50rem) {
    .context {
      max-height: calc(6 * var(--row));
    }
  }
  .context.after {
    max-height: calc(2 * var(--row));
  }
  .context button {
    padding: 0 0.6em;
    border: 0;
    border-radius: 0.35em;
    background: none;
    color: inherit;
    font: inherit;
    white-space: inherit;
    cursor: pointer;
    transition: color var(--th-motion);
  }
  .context button:active {
    background: color-mix(in oklab, var(--th-text) 16%, transparent);
  }
  @media (hover: hover) {
    .context button:hover {
      background: color-mix(in oklab, var(--th-text) 10%, transparent);
    }
  }
  /* A new scene settles in from the top down. */
  .context li,
  .plate {
    animation: settle 280ms ease-out backwards;
  }
  .context li:nth-child(2) {
    animation-delay: 50ms;
  }
  .context li:nth-child(3) {
    animation-delay: 100ms;
  }
  .plate {
    animation-delay: 150ms;
  }
  @keyframes settle {
    from {
      opacity: 0;
      transform: translateY(0.4rem);
    }
  }
  .context .speaking {
    color: var(--th-text);
  }
  /* An ending already played keeps its light, as its sign at the top does. */
  .context b {
    color: var(--level);
    font-weight: 700;
  }
  .context .caught {
    text-shadow: 0 0 0.6em color-mix(in oklab, var(--level) 70%, transparent);
  }
  .context .missed {
    color: inherit;
    text-decoration: underline dashed var(--th-line);
    text-underline-offset: 0.25em;
  }
  .plate {
    position: relative;
  }
  /* On the plate, which is dark whatever the page is. */
  .flag {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    display: grid;
    place-content: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: #9fb2d8;
    cursor: pointer;
  }
  @media (hover: hover) {
    .flag:hover {
      background: rgb(255 255 255 / 0.14);
      color: #ffffff;
    }
  }
  .line {
    margin: 0;
    padding: 0.2em 2.75rem;
    font-size: clamp(1.5rem, 6vw, 2.125rem);
    line-height: 1.6;
    text-align: center;
    white-space: pre-line;
  }
  .line.speaking {
    outline: 3px solid var(--th-accent);
    outline-offset: 2px;
  }

  @media (max-width: 30rem) {
    .line {
      padding-left: 0.6rem;
    }
  }

  /* A blank does not say how many particles it takes: it grows as they are picked. */
  .blank {
    display: inline-block;
    min-width: 2em;
    min-height: 1.65em;
    margin: 0 0.12em;
    padding: 0 0.25em;
    border: 2px dashed #9fb2d8;
    border-radius: 0.3em;
    background: rgb(255 255 255 / 0.08);
    color: inherit;
    font: inherit;
    line-height: 1.3;
    vertical-align: middle;
    cursor: pointer;
  }
  .blank.active {
    border: 2px solid #ffffff;
    background: rgb(255 255 255 / 0.2);
  }
  /* What is being typed, in the blank itself, with a caret. */
  .typing {
    display: inline-flex;
    align-items: center;
    height: 1.65em;
    vertical-align: top;
  }
  .typing span {
    font: 600 0.7em/1 var(--th-font);
    letter-spacing: 0.02em;
  }
  .typing::after {
    content: "";
    width: 2px;
    height: 1em;
    margin-left: 2px;
    border-radius: 1px;
    background: #ffffff;
    animation: caret 1.1s ease-in-out infinite;
  }
  @keyframes caret {
    50% {
      opacity: 0.15;
    }
  }
  .blank:disabled {
    cursor: default;
    opacity: 1;
  }
  .blank.caught {
    border: 2px solid var(--level);
    background: color-mix(in oklab, var(--level) 14%, transparent);
    box-shadow:
      0 0 0.5em color-mix(in oklab, var(--level) 55%, transparent),
      inset 0 0 0.4em color-mix(in oklab, var(--level) 35%, transparent);
  }
  .blank.found {
    border: 2px solid color-mix(in oklab, var(--level) 55%, transparent);
    background: none;
  }
  .blank.missed {
    border: 2px dashed #9fb2d8;
    color: #9fb2d8;
  }

  .overlay {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1rem;
    min-height: 12rem;
    padding: 1rem;
    border-radius: var(--th-radius);
    background: color-mix(in oklab, var(--th-bg) 88%, transparent);
    text-align: center;
  }
  .message {
    margin: 0;
    font-size: 1.125rem;
  }
  .listen,
  .go,
  .entry {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
  }
  .answer {
    display: grid;
    gap: 0.5rem;
  }
  .field {
    flex: 1;
    min-width: 12rem;
    max-width: 22rem;
  }
  input {
    width: 100%;
    min-height: 52px;
    padding: 0 1rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 0.75);
    background: var(--th-raised);
    color: var(--th-text);
    font: 700 1.25rem var(--th-font);
  }
  input::placeholder {
    color: var(--th-muted);
    font-weight: 400;
    font-size: 1.0625rem;
    opacity: 1;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
  }
  .choice {
    display: grid;
    justify-items: center;
    min-width: 4rem;
    margin-bottom: var(--th-depth);
    padding: 0.35rem 0.7rem;
    border: var(--th-border) solid var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-raised);
    color: var(--th-text);
    box-shadow: 0 var(--th-depth) 0 var(--th-line);
    font: 400 0.9375rem var(--th-font);
    cursor: pointer;
    transition:
      transform var(--th-motion) var(--th-ease),
      box-shadow var(--th-motion) var(--th-ease);
  }
  .choice :global(.sign) {
    font-size: 1.75rem;
  }
  .choice.on {
    border-color: var(--th-text);
    box-shadow: 0 var(--th-depth) 0 var(--th-text);
  }
  @media (hover: hover) {
    .choice:hover {
      transform: translateY(calc(-1 * var(--th-lift)));
      box-shadow: 0 calc(var(--th-depth) + var(--th-lift)) 0 var(--th-line);
    }
  }
  .choice:active {
    transform: translateY(var(--th-depth));
    box-shadow: 0 0 0 var(--th-line);
  }

  .clues,
  .told {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
  }
  .clues li,
  .told li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.1rem 0.5rem;
    padding: 0.15rem 0.9rem;
    border: var(--th-border) dashed var(--th-line);
    border-radius: var(--th-radius);
    background: var(--th-surface);
  }
  .clues :global(.sign),
  .told > li > :global(.sign) {
    font-size: 1.5rem;
  }
  .clues .right,
  .clues .syllable,
  .clues .tone,
  .told .caught,
  .told .found {
    border-style: solid;
  }
  .clues .count {
    align-items: center;
    font-weight: 700;
  }
  .told {
    font-size: 1.125rem;
  }
  .told .heard {
    color: var(--th-muted);
  }
  .answer > :global(.btn) {
    justify-self: center;
  }
  .note {
    margin: 0;
    color: var(--th-muted);
    text-align: center;
  }
  @media (pointer: coarse) {
    .keys {
      display: none;
    }
  }

  /*
   * On a touch screen what the thumb needs is docked at the bottom: one row for the choices or
   * Check, then the keys. The rest shares what height is left. When that is short, the lines
   * before give way first, down to one, and scroll to whichever is being heard.
   */
  .touch {
    --side: clamp(0.5rem, 3vw, 2rem);
    display: flex;
    flex-direction: column;
    gap: 0;
    height: 100dvh;
    min-height: 0;
    padding: 0;
  }
  /* Above the part that scrolls, so the way home is always in view. */
  .touch .hud {
    flex: none;
    max-width: none;
    padding: 0.3rem max(var(--side), 50% - 22rem) 0;
  }
  .touch .view {
    display: grid;
    flex: 1;
    /* The picture, the lines before, the line, the lines after, the replays, the clues. */
    grid-template-rows: auto minmax(1.65rem, max-content) auto auto auto auto;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 0.3rem;
    min-height: 0;
    padding: 0.3rem var(--side) 0.2rem;
    overflow: hidden auto;
    scrollbar-width: none;
  }
  .touch .stage {
    grid-row: 1 / span 4;
    grid-template-rows: subgrid;
    grid-template-columns: minmax(0, 1fr);
    gap: inherit;
  }
  .touch .context {
    align-content: start;
    /* Whole lines only, so none is cut through the middle. The pixel is for rows a hair short. */
    height: round(down, 100% + 1px, var(--row));
    overscroll-behavior: contain;
    scrollbar-width: none;
    font-size: 1rem;
  }
  .touch .context.after {
    height: auto;
  }
  .touch .progress {
    min-height: 0;
  }
  .touch .hud :global(.round),
  .touch .listen :global(.round) {
    width: 46px;
    height: 46px;
  }
  .touch .listen :global(.btn) {
    min-height: 46px;
  }
  .touch .line {
    line-height: 1.45;
  }
  .touch .clues li {
    gap: 0 0.35rem;
    padding: 0 0.55rem;
    font-size: 0.8125rem;
  }
  .touch .clues :global(.sign) {
    font-size: 1.25rem;
  }

  .last-word.touch > .dock {
    max-width: none;
    padding: 0.375rem max(var(--side), 50% - 22rem) max(0.5rem, env(safe-area-inset-bottom));
    border-top: 1px solid color-mix(in oklab, var(--th-line) 35%, transparent);
    background: color-mix(in oklab, var(--th-bg) 70%, transparent);
  }
  .dock {
    gap: 0.375rem;
  }
  .dock .act {
    display: grid;
    /* As wide as the dock, however many choices there are to scroll to. */
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    min-height: 3.875rem;
  }
  .dock .choices {
    flex-wrap: nowrap;
    justify-content: safe center;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scrollbar-width: none;
    /* Room for the shadow and the focus ring, which the scroller would cut off. */
    margin: 0 -0.25rem;
    padding: 0.25rem 0.25rem 0;
  }
  .dock .choice {
    min-width: 3.75rem;
    padding: 0.1rem 0.6rem 0.15rem;
    line-height: 1.2;
  }
  .dock .choice :global(.sign) {
    font-size: 1.5rem;
  }
  /* Check, and beside it Show me over the guesses left. */
  .dock .go {
    display: grid;
    grid-template: auto auto / auto auto;
    gap: 0 0.75rem;
  }
  .dock .go > :global(:first-child) {
    grid-row: 1 / 3;
    min-height: 52px;
  }
  .dock .go > :global(.quiet) {
    min-height: 34px;
    padding-block: 0;
  }
  .dock .go .note {
    font-size: 0.875rem;
    line-height: 1.2;
  }
  .dock .choice > span {
    white-space: nowrap;
  }
  /* The chart stands where the keys did, and is as tall, so nothing above it moves. */
  .chart {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.35rem;
    height: 8.675rem;
  }
  .chart :global(.box) {
    max-height: 100%;
  }
  .chart .tools {
    display: grid;
    align-content: space-between;
  }
  .tools :global(.round) {
    width: 44px;
    height: 60px;
  }
  /*
   * A phone on its side has the picture and the lines on one side, and what the thumb needs on
   * the other. The picture gives way first, then the lines before.
   */
  @media (orientation: landscape) and (max-height: 30rem) {
    .touch {
      /* The least height of the picture. */
      --least: 5rem;
      display: grid;
      grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr) clamp(18.5rem, 42%, 25rem);
      align-content: stretch;
      gap: 0.4rem 0.75rem;
      /* Shorter than this, not even the keys fit, and the page scrolls. */
      height: max(var(--screen-height), 18.5rem);
      padding: 0.4rem 0.6rem;
    }
    .touch .view {
      display: contents;
    }
    .last-word.touch > :not(:global(.sr-only)),
    .touch .view > * {
      max-width: none;
      margin: 0;
    }
    .touch .hud {
      grid-area: 1 / 2;
      padding: 0;
    }
    .touch .listen {
      grid-area: 2 / 2;
      flex-wrap: nowrap;
    }
    .touch .stage {
      grid-area: 1 / 1 / 4 / 2;
      grid-template-rows: minmax(var(--least), 1fr) minmax(1.6rem, max-content) auto auto;
      gap: 0.3rem;
      min-height: 0;
    }
    .touch .hints {
      grid-area: 4 / 1;
    }
    .last-word.touch > .dock {
      grid-area: 3 / 2 / 5 / 3;
      align-self: end;
      padding: 0;
      border: 0;
      background: none;
    }
    .touch .frame.picture {
      width: 100%;
      height: 100%;
      min-height: 0;
      aspect-ratio: auto;
    }
    .touch .stage:not(:has(> .picture)) {
      --least: 0;
    }
    /* A video site asks for more, so there the clues take the place of the lines before. */
    .touch .stage:has(> .site.picture) {
      --least: 200px;
    }
    .touch:has(.site.picture) .clues {
      flex-wrap: nowrap;
      justify-content: safe center;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .touch:has(.site.picture):has(.clues) .context {
      display: none;
    }
    .touch:has(.site.picture):has(.clues) .stage {
      grid-template-rows: minmax(var(--least), 1fr) auto auto;
    }
    .touch .line {
      font-size: clamp(1.25rem, 7dvh, 1.75rem);
      line-height: 1.35;
    }
    .touch .hud :global(.round),
    .touch .listen :global(.round) {
      width: 42px;
      height: 42px;
    }
    .touch .listen :global(.btn) {
      min-height: 42px;
    }
    .dock .go > :global(.btn) {
      padding-inline: 1.1em;
      white-space: nowrap;
    }
    .dock :global(.pad) {
      gap: 0.3rem;
    }
    .dock :global(.key) {
      height: clamp(2rem, 10.8dvh, 2.625rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .step:is(.caught, .found, .missed),
    .context li,
    .plate {
      animation: none;
    }
  }
</style>
