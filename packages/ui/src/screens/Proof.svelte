<!--
  The Proof screen, also used for the daily climb. The picture is above, and under it the lines of
  one segment, in large type, which show as they are said and then wait. The player marks what is
  wrong: a tap on a character or on the gap between two, a drag along several, or the arrow keys
  and Space. A button beside each line plays it again. Another lets the player look words up, and
  until it is pressed again the text shows what each word means and takes no marks. It still works
  once the marks are locked in, when a flag that reports the lines comes too. One big button
  locks the marks in, and then goes on. Each segment has a fruit, whose
  color the page and the marks take, and leaves its splotch in the row at the top. A perfect one
  leaves the fruit itself, which the player keeps, unless this is practice. A short line
  that is in no segment shows by itself as it plays by.
-->
<script lang="ts">
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Ear from "@lucide/svelte/icons/ear";
  import Check from "@lucide/svelte/icons/check";
  import Eye from "@lucide/svelte/icons/eye";
  import Flag from "@lucide/svelte/icons/flag";
  import House from "@lucide/svelte/icons/house";
  import PlayIcon from "@lucide/svelte/icons/play";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Search from "@lucide/svelte/icons/search";
  import {
    chars,
    charSpot,
    gapSpot,
    type Gloss,
    type Glossary,
    type GameEventMap,
    isGap,
    loadGlossary,
    PROOF_SCORE,
    revealStep,
    type ProofLine as Line,
    type ProofResult,
    type ProofScore,
    type Spot,
  } from "@typo-hero/core";
  import { onMount, tick } from "svelte";
  import { m } from "../paraglide/messages.js";
  import { app } from "../lib/app";
  import { changeText } from "../lib/cards";
  import { dayTitle } from "../lib/daily";
  import { levelName } from "../lib/levels";
  import { createProofPlay, type ProofPlay, type ProofState } from "../lib/play/proof";
  import type { Box } from "../lib/play/marking";
  import { gradedOn, marksOn } from "../lib/play/proof-marks";
  import { swapsOn } from "../lib/play/swaps";
  import { namedAt, showsPicture, type Prepared } from "../lib/prepare";
  import { wrongText } from "../lib/results";
  import { theme } from "../lib/theme";
  import Button from "../lib/ui/Button.svelte";
  import CollectedFruit from "../lib/ui/CollectedFruit.svelte";
  import Fruit from "../lib/ui/Fruit.svelte";
  import FruitFlight from "../lib/ui/FruitFlight.svelte";
  import GameMenu from "../lib/ui/GameMenu.svelte";
  import MediaCover from "../lib/ui/MediaCover.svelte";
  import Multiplier from "../lib/ui/Multiplier.svelte";
  import ProofLine, { type LineMark } from "../lib/ui/ProofLine.svelte";
  import ReportDialog from "../lib/ui/ReportDialog.svelte";
  import SoundToggle from "../lib/ui/SoundToggle.svelte";
  import { presses, type Press } from "../lib/ui/presses";
  import Splotch from "../lib/ui/Splotch.svelte";
  import WordCard from "../lib/ui/WordCard.svelte";

  interface Props {
    prepared: Extract<Prepared, { mode: "proof" }>;
    ondone: (result: ProofResult) => void;
    onback: () => void;
    onhome: () => void;
  }
  let { prepared, ondone, onback, onhome }: Props = $props();

  let stage: HTMLElement;
  let mediaHost: HTMLElement;
  let sheet: HTMLElement;
  let lineBox: HTMLElement;
  let play: ProofPlay | undefined;
  let view = $state.raw<ProofState | null>(null);
  let said = $state("");

  const source = $derived(prepared.source);
  const video = $derived(showsPicture(source.media));
  const lang = $derived(prepared.pack.language.code);
  const label = $derived(prepared.daily ? dayTitle(prepared.daily) : m.mode_proof());
  const segment = $derived(view?.segment ?? null);
  const story = $derived(namedAt(source, segment?.lines[0]?.start ?? 0));
  const score = $derived(view?.score ?? null);
  /** The player can mark now: something shows, and it is not locked in. */
  const open = $derived(!!segment && !score && !!view?.shown);

  onMount(() => {
    const controller = createProofPlay({
      prepared,
      players: app().players,
      mediaHost,
      onState: (state) => (view = state),
      onDone: ondone,
    });
    play = controller;
    const detachTheme = theme().attach(controller.proof.events, stage);
    controller.proof.events.on("answer", collect);
    void controller.start();
    return () => {
      detachTheme();
      controller.destroy();
    };
  });

  // The page takes the segment's fruit color. The app takes it off again.
  $effect(() => {
    if (segment) document.documentElement.dataset.level = String(segment.level);
  });

  // ---- Collecting fruit -------------------------------------------------------------------

  /** Perfect segments give the player their fruit, but not when they know the answers already. */
  const collects = $derived(!prepared.daily?.practice);
  let flight: FruitFlight;
  /** The segments whose fruit has reached its place in the row, by number. */
  let landed = $state.raw<readonly number[]>([]);
  /** The first juice sprays this long after the last typo is shown, in milliseconds. */
  const RISE = 160;

  /** Show the fruit of a perfect segment come out of its typos. */
  async function collect({ level, typos, perfect }: GameEventMap["answer"]) {
    const number = segment?.number;
    if (!perfect || !collects || number === undefined) return;
    // Where the typos are now, as putting them right moves the text.
    for (const line of lineViews) line?.measure();
    const places = typos.map(({ line, range }) => {
      const view = lineViews[line];
      // Dropped text has no place of its own, so it is what stands beside the gap.
      const near = { from: Math.max(0, range.from - 1), to: range.to + 1 };
      return view?.placeOf(range) ?? view?.placeOf(near);
    });
    const from = places.filter((box) => !!box);
    await tick();
    await flight.gather({
      level,
      from: from.length ? from : [lineBox.getBoundingClientRect()],
      after: typos.length * revealStep(typos.length) + RISE,
      place: () => stage.parentElement?.querySelector(`[data-place="${number}"] .fruit`),
    });
    landed = [...landed, number];
    play?.proof.events.emit("fruit", { level });
  }
  // The player went on, so it comes home sooner.
  $effect(() => {
    if (segment) flight.hurry();
  });

  // ---- The size of the type ---------------------------------------------------------------

  /**
   * Sizes to try, largest first, in rem. The first that fits the room under the picture will do,
   * but a smaller one is better when the lines then take fewer rows, or none is left with just a
   * character or two.
   */
  const SIZES = [2.375, 2.125, 1.9375, 1.75, 1.5625, 1.4375, 1.3125, 1.1875, 1.0625, 0.9375];
  let size = $state(1.75);
  /** Even the smallest does not fit, so the lines scroll. */
  let crowded = $state(false);
  /** Short lines grow no larger than this, and a little more on a wide screen. */
  const LARGEST = 1.75;
  const WIDE = 640;
  /** Lines do not shrink past this just to take fewer rows. */
  const SMALLEST_ROW = 1.1875;
  /** Counts the fits, so a newer one stops an older one from measuring its sizes. */
  let fits = 0;
  async function fit() {
    if (!sheet?.clientHeight) return;
    const mine = ++fits;
    let fitting: number | null = null;
    let best: { size: number; rows: number } | null = null;
    for (const next of SIZES) {
      if (next > LARGEST && sheet.clientWidth < WIDE) continue;
      if (fitting && next < SMALLEST_ROW) break;
      size = next;
      await tick();
      if (mine !== fits || !sheet) return;
      if (lineBox.offsetHeight > sheet.clientHeight) continue;
      fitting ??= next;
      const lines = lineViews.flatMap((line) => line?.rows() ?? []);
      const rows = lines.reduce((sum, { count }) => sum + count, 0);
      if (!lines.some(({ stray }) => stray) && (!best || rows < best.rows))
        best = { size: next, rows };
      if (!lines.some(({ wraps }) => wraps)) break;
    }
    size = best?.size ?? fitting ?? size;
    crowded = fitting === null;
  }
  $effect(() => {
    void segment;
    void tick().then(fit);
  });
  onMount(() => {
    let last = "";
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      const now = `${Math.round(width)}x${Math.round(height)}`;
      if (now === last) return;
      last = now;
      void fit();
    });
    observer.observe(sheet);
    // Lines put right may be a little longer than they were, and then need smaller type.
    const grown = new ResizeObserver(() => {
      if (!score || lineBox.offsetHeight <= sheet.clientHeight) return;
      size = SIZES.find((next) => next < size) ?? size;
    });
    grown.observe(lineBox);
    return () => {
      observer.disconnect();
      grown.disconnect();
    };
  });

  // ---- Marking ----------------------------------------------------------------------------

  let lineViews = $state<(ProofLine | null)[]>([]);
  /** The spot under the pointer, and the keyboard's, in the segment's own numbers. */
  let ghost = $state<Spot | null>(null);
  let cursor = $state<Spot | null>(null);
  /** What the finger is on, magnified above it, since a finger hides what it touches. */
  let loupe = $state<{ x: number; y: number } | null>(null);
  $effect(() => {
    void segment;
    letGo();
    // A word of the next one costs a bonus, so it is never looked up by accident.
    void inspect(false);
    shownHow = false;
  });

  interface Drag {
    /** Where it began: a spot, and whether it marks or clears. */
    spot: Spot;
    on: boolean;
    /** The spot it is on now. */
    at: Spot;
    x: number;
    y: number;
    /** The marks before it, and what it has changed since. */
    before: ReadonlySet<Spot>;
    touched: Set<Spot>;
    painting: boolean;
  }
  let drag: Drag | null = null;
  /** A pointer moves this far before it paints, so a tap that wobbles is a tap. */
  const WOBBLE = { mouse: 5, touch: 10 };

  /** The line a point is on, or nearest to, among those that show. */
  function lineAt(y: number): Line | null {
    let best: { line: Line; away: number } | null = null;
    for (const line of segment?.lines.slice(0, view?.shown) ?? []) {
      const box = stage.querySelector(`[data-line="${line.number}"]`)?.getBoundingClientRect();
      if (!box) continue;
      const away = Math.max(box.top - y, 0, y - box.bottom);
      if (!best || away < best.away) best = { line, away };
    }
    return best?.line ?? null;
  }
  function spotNear(event: Press): Spot | null {
    const line = lineAt(event.clientY);
    const spot = line && lineViews[line.number]?.spotNear(event);
    return line && spot != null ? segment!.spots.at(spot + 2 * line.from) : null;
  }
  function charNear(event: Press): number | null {
    const line = lineAt(event.clientY);
    const at = line && lineViews[line.number]?.charNear(event);
    return line && at != null ? at + line.from : null;
  }

  function press(event: Press) {
    letGo();
    if (!play || !(open || inspecting)) return;
    for (const line of lineViews) line?.measure();
    if (inspecting) return lookNear(event, true);
    const spot = spotNear(event);
    if (spot === null) return;
    event.preventDefault();
    cursor = ghost = null;
    const before = view!.marks;
    const on = !before.has(spot);
    const { clientX: x, clientY: y } = event;
    drag = { spot, on, at: spot, x, y, before, touched: new Set([spot]), painting: false };
    play.mark([spot], on);
    if (event.pointerType !== "mouse") loupe = { x, y };
  }
  /** Nothing holds the text any more. What was marked stays. */
  function letGo() {
    drag = null;
    loupe = null;
  }

  function move(event: Press) {
    if (!drag || !play) return;
    const { clientX: x, clientY: y } = event;
    const far = Math.hypot(x - drag.x, y - drag.y);
    const wobble = event.pointerType === "mouse" ? WOBBLE.mouse : WOBBLE.touch;
    if (loupe) loupe = { x, y };
    if (!drag.painting && far < wobble) return;
    const to = charNear(event);
    if (to === null) return;
    // From the character it began on, or from a gap, the first one on the way.
    const start = isGap(drag.spot)
      ? to * 2 < drag.spot
        ? segment!.spots.range(drag.spot).from - 1
        : segment!.spots.range(drag.spot).to
      : (drag.spot - 1) / 2;
    if (!drag.painting && to === start && !isGap(drag.spot)) return;
    drag.painting = true;
    drag.at = segment!.spots.at(charSpot(to));
    const first = Math.min(start, to);
    const passed = Array.from({ length: Math.abs(start - to) + 1 }, (_, i) =>
      segment!.spots.at(charSpot(first + i)),
    );
    // Clearing takes the marked gaps on the way too, and the one it began on or is on now.
    const ends = [drag.spot, spotNear(event)].filter((spot) => spot !== null && isGap(spot));
    const gaps = passed.slice(1).map((_, i) => segment!.spots.at(gapSpot(first + i + 1)));
    const wanted = new Set([
      ...passed.filter((spot) => !isGap(spot)),
      ...(drag.on ? [] : [...gaps, ...(ends as Spot[])]),
    ]);
    // What it passed and left again goes back to how it was.
    const back = [...drag.touched].filter((spot) => !wanted.has(spot));
    play.mark(
      back.filter((spot) => drag!.before.has(spot)),
      true,
    );
    play.mark(
      back.filter((spot) => !drag!.before.has(spot)),
      false,
    );
    play.mark([...wanted], drag.on);
    drag.touched = wanted;
  }

  function release(canceled: boolean) {
    // The browser took the touch for something of its own, so nothing was meant by it.
    if (canceled && drag && play) {
      const { touched, before } = drag;
      play.mark(
        [...touched].filter((spot) => before.has(spot)),
        true,
      );
      play.mark(
        [...touched].filter((spot) => !before.has(spot)),
        false,
      );
    }
    letGo();
  }
  const marking = presses({
    down: press,
    move,
    up: release,
    hover: (event) => {
      if (inspecting) lookNear(event, false);
      else ghost = open ? spotNear(event) : null;
    },
  });

  // ---- Looking words up -------------------------------------------------------------------

  /** The language has a dictionary for players. */
  const hasWords = $derived(!!prepared.pack.language.loadGlossary);
  let inspecting = $state(false);
  let glossary = $state.raw<Glossary | null>(null);
  let unread = $state(false);
  /** The word being looked up, and the line it is on. */
  let found = $state.raw<{ line: number; gloss: Gloss } | null>(null);
  /** Where it is on the page, which may move while the text is put right. */
  const foundAt = $derived(found && placeOf(found.line, found.gloss));
  /** A word of this segment has been looked up, so the player knows how. */
  let shownHow = $state(false);
  const mouse = matchMedia("(hover: hover)").matches;

  async function inspect(on: boolean) {
    inspecting = on;
    unread = false;
    ghost = cursor = found = null;
    letGo();
    if (!on || glossary) return;
    try {
      glossary = await loadGlossary(prepared.pack.language);
    } catch {
      unread = inspecting;
      inspecting = false;
    }
  }
  function placeOf(line: number, { start, end }: Gloss): Box | null {
    return lineViews[line]?.placeOf({ from: start, to: end }) ?? null;
  }
  /** A line as it reads now: put right, once the marks are locked in. */
  const textOf = (line: Line) => (score ? line.original : line.shown);
  /** Show the word at a character of a line. Pressed again, it goes away. */
  function lookUp(line: Line, i: number, again = false) {
    const same = found?.line === line.number && found.gloss.start <= i && i < found.gloss.end;
    if (same) {
      if (again) found = null;
      return;
    }
    const gloss = glossary?.lookUp(textOf(line), i);
    found = gloss && placeOf(line.number, gloss) ? { line: line.number, gloss } : null;
    if (!found) return;
    shownHow = true;
    play?.look();
  }
  function lookNear(event: Press, pressed: boolean) {
    const line = lineAt(event.clientY);
    const view = line && lineViews[line.number];
    const i = view && view.spotNear(event) !== null ? view.charNear(event) : null;
    // A tap on the word that shows closes it, as one beside the text does. A mouse just leaves it.
    if (line && i != null) lookUp(line, i, pressed && event.pointerType !== "mouse");
    else found = null;
  }
  /** What to do, or what went wrong, over the button. */
  const inspectNote = $derived(
    unread
      ? m.proof_inspect_failed()
      : !inspecting
        ? ""
        : !glossary
          ? m.proof_inspect_loading()
          : shownHow
            ? ""
            : mouse
              ? m.proof_inspect_point()
              : m.proof_inspect_tap(),
  );

  // ---- Keys -------------------------------------------------------------------------------

  /** The spots of the lines that show, in order. */
  const reachable = $derived.by(() => {
    const last = segment?.lines[(view?.shown ?? 0) - 1];
    if (!segment || !last) return [];
    const end = gapSpot(last.from + [...last.shown].length);
    return segment.spots.all.filter((spot) => spot <= end);
  });
  function step(key: string) {
    const spots = reachable;
    if (!spots.length || !segment) return;
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const by = key === "ArrowLeft" ? -1 : 1;
      // It starts at the first character, or at the end.
      const at = cursor === null ? (by > 0 ? 0 : spots.length) : spots.indexOf(cursor);
      cursor = spots[Math.min(spots.length - 1, Math.max(0, at + by))]!;
    } else {
      const at = cursor ?? 0;
      const own = segment.lines.findLast((l) => at >= 2 * l.from) ?? segment.lines[0]!;
      const by = key === "ArrowUp" ? -1 : 1;
      const to = segment.lines[own.number + by];
      if (!to || to.number >= (view?.shown ?? 0)) return;
      const place = Math.min(at - 2 * own.from, 2 * [...to.shown].length);
      cursor = segment.spots.at(2 * to.from + place);
    }
    if (inspecting) return lookAtCursor();
    say(nameOf(cursor));
  }
  /** Look up the word the keyboard is on, or that comes after the gap it is on. */
  function lookAtCursor() {
    const { from } = segment!.spots.range(cursor!);
    const line = segment!.lines.findLast((l) => from >= l.from)!;
    lookUp(line, Math.min(from - line.from, [...line.shown].length - 1));
    sayFound(nameOf(cursor!));
  }
  /** Once the text is put right it has no spots, so the keys go from word to word. */
  function stepWord(key: string) {
    const back = key === "ArrowLeft" || key === "ArrowUp";
    const lines = segment!.lines;
    if (found && (key === "ArrowUp" || key === "ArrowDown")) {
      const to = lines[found.line + (back ? -1 : 1)];
      if (to) lookUp(to, Math.min(found.gloss.start, chars(to.original).length - 1));
      return sayFound();
    }
    const places = lines.flatMap((line) => chars(line.original).map((_, i) => ({ line, i })));
    const on = found;
    const at = on
      ? places.findIndex(
          ({ line, i }) =>
            line.number === on.line && i === (back ? on.gloss.start : on.gloss.end - 1),
        )
      : -1;
    const ahead = back ? places.slice(0, on ? at : undefined).reverse() : places.slice(at + 1);
    const next = ahead.find(({ line, i }) => glossary?.lookUp(line.original, i));
    if (next) lookUp(next.line, next.i);
    sayFound();
  }
  /** Say the word that shows, for a screen reader, or else something in its place. */
  function sayFound(otherwise = "") {
    if (!found) return say(otherwise);
    const { text, reading, readings } = found.gloss;
    const meaning = readings[0]?.senses[0]?.text ?? m.word_none();
    say([text, reading, meaning].filter(Boolean).join(", "));
  }
  /** A spot in words, for a screen reader. */
  function nameOf(spot: Spot): string {
    const { chars: text } = segment!.spots;
    const { from, to } = segment!.spots.range(spot);
    const [before, after] = [text[from - 1], text[to]];
    const place = !isGap(spot)
      ? text[from]!
      : before && after
        ? m.proof_between({ before, after })
        : after
          ? m.proof_start({ after })
          : m.proof_finish({ before: before ?? "" });
    const name = segment!.free.has(spot) ? m.proof_in_name({ spot: place }) : place;
    return view!.marks.has(spot) ? m.proof_marked({ spot: name }) : name;
  }

  function onkeydown(event: KeyboardEvent) {
    if (!play || !view || view.held || event.altKey || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    if (key === "Escape") {
      event.preventDefault();
      return inspecting ? void inspect(false) : play.hold(true);
    }
    if (key.startsWith("Arrow")) {
      if (!open && !(score && inspecting)) return;
      event.preventDefault();
      return open ? step(key) : stepWord(key);
    }
    if ((event.target as HTMLElement)?.closest?.("button, a")) return;
    if (key !== " " && key !== "Enter") return;
    event.preventDefault();
    if (view.needsTap) void play.hear();
    else if (key === "Enter") {
      if (!event.repeat) play.goOn();
    } else if (inspecting) return;
    else if (cursor !== null && open) {
      play.mark([cursor], !view.marks.has(cursor));
      say(nameOf(cursor));
    } else if (!event.repeat) void play.hear();
  }

  // ---- What it says -----------------------------------------------------------------------

  function say(text: string) {
    said = "";
    void tick().then(() => (said = text));
  }
  function verdict({ level, typos, mistakes, perfect, points }: ProofScore): string {
    if (perfect)
      return [
        m.proof_say_perfect({ points }),
        ...(collects ? [m.proof_say_fruit({ fruit: levelName(level) })] : []),
      ].join(" ");
    const caught = typos.filter((t) => t.outcome === "caught").length;
    const missed = typos.filter((t) => t.outcome !== "caught");
    return [
      m.proof_say({ caught, total: typos.length, points }),
      ...(mistakes ? [wrongText(mistakes)] : []),
      ...(missed.length
        ? [
            m.proof_say_missed({
              changes: missed.map((t) => changeText(t.original, t.edit)).join(", "),
            }),
          ]
        : []),
    ].join(" ");
  }
  $effect(() => {
    if (!score) return;
    say(verdict(score));
    // The glass stays as it was, but the text it was over changes.
    ghost = cursor = found = null;
  });
  $effect(() => {
    if (!segment) return;
    const { number, level } = segment;
    say(
      m.proof_segment({
        number: number + 1,
        total: prepared.proof.segments.length,
        fruit: levelName(level),
      }),
    );
  });

  function marksFor(line: Line): LineMark[] {
    if (!segment || !view) return [];
    const { grade } = prepared.proof;
    const marks =
      score && grade
        ? gradedOn(segment, line, score, grade, view.marks)
        : marksOn(segment, line, view.marks, "mark");
    if (ghost !== null && !view.marks.has(ghost))
      marks.push(...marksOn(segment, line, [ghost], "ghost"));
    if (cursor !== null) marks.push(...marksOn(segment, line, [cursor], "cursor"));
    if (found?.line === line.number)
      marks.push({ from: found.gloss.start, to: found.gloss.end, look: "looked" });
    return marks;
  }

  /** Something is marked that counts, so there is an answer to lock in. */
  const counted = $derived([...(view?.marks ?? [])].some((spot) => !segment?.free.has(spot)));

  /** What each line of the segment changes, once it is locked in. */
  const swaps = $derived.by(() => {
    if (!segment || !score) return null;
    const step = revealStep(score.typos.length + score.wrong.length);
    return segment.lines.map((line) => swapsOn(line, score, step));
  });

  // ---- Reporting --------------------------------------------------------------------------

  /** The player is reporting lines, and nothing plays. */
  let reporting = $state(false);
  function report(on: boolean) {
    reporting = on;
    found = null;
    play?.hold(on);
  }
  /** The bonuses are applied one after another, this far apart, in milliseconds. */
  const COMBO = 220;
  /** How long putting the text right takes, in milliseconds. The flag waits for that. */
  const revealed = $derived.by(() => {
    const count = score ? score.typos.length + score.wrong.length : 0;
    return count * revealStep(count) + 400;
  });

  /** The text around the spot under the finger, and whether it is marked. */
  const seen = $derived.by(() => {
    if (!loupe || !drag || !segment) return null;
    void view;
    const { chars: text, range } = segment.spots;
    const spot = drag.at;
    const { from, to } = range(spot);
    return {
      before: text.slice(Math.max(0, from - 4), from).join(""),
      at: isGap(spot) ? "" : text[from],
      after: text.slice(to, to + 4).join(""),
      on: view!.marks.has(spot),
      free: segment.free.has(spot),
    };
  });

  const goHome = () =>
    !view || view.error || view.loading || view.needsTap ? onhome() : play?.hold(true);
  const lockLabel = $derived(
    !score
      ? m.proof_lock()
      : segment!.number + 1 < prepared.proof.segments.length
        ? m.proof_next()
        : m.proof_results(),
  );
</script>

<svelte:window {onkeydown} />

<main class="proof" data-part="screen">
  <h1 class="sr-only">{label}</h1>
  <header class="hud">
    <Button variant="secondary" icon={House} label={m.menu_home()} onclick={goHome} />
    <!-- A splotch for each segment answered, the fruit of this one, and a place for the rest. -->
    <div class="tray" data-part="progress" aria-hidden="true">
      {#each { length: view?.total ?? prepared.proof.segments.length } as _, i (i)}
        {@const done = view?.done[i]}
        <span class={["place", done?.mark, i === segment?.number && "now"]} data-place={i}>
          {#if done?.perfect && collects}
            <span class={["kept", landed.includes(i) && "landed"]}>
              <CollectedFruit level={done.level} {i} />
            </span>
          {:else if done}
            <Splotch seed={i} level={done.level} mark={done.mark} />
          {:else if i === segment?.number}
            <Fruit level={segment.level} size={30} />
          {/if}
        </span>
      {/each}
    </div>
    <p class="points" aria-label={m.proof_points({ points: view?.points ?? 0 })}>
      {#key view?.points}<b>{view?.points ?? 0}</b>{/key}
      {#if score?.points}
        {#key score}<span class="plus" aria-hidden="true">+{score.points}</span>{/key}
      {/if}
    </p>
    <SoundToggle />
  </header>

  <div class="stage" data-part="stage" bind:this={stage}>
    <div class="media" class:video class:hosted={source.media.kind === "hosted"} data-part="media">
      <div class="host" class:skipping={view?.skipping} bind:this={mediaHost}></div>
      {#if !video}
        <div class="card" aria-hidden="true">
          <p class="story">{story.title}</p>
          {#if story.byline}<p class="byline">{story.byline}</p>{/if}
        </div>
      {/if}
      {#if view?.error}
        <div class="overlay" role="alert">
          <p class="message">{view.error}</p>
          <Button onclick={onback}>{m.play_error_back()}</Button>
        </div>
      {:else if !view || view.loading || view.needsTap || (view.starting && !view.shown)}
        <MediaCover
          ready={!!view?.needsTap}
          quiet={!video || !!segment?.number}
          onstart={() => play?.hear()}
        />
      {/if}
    </div>

    <!-- Marking has its own keys, which work wherever the focus is. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="sheet"
      class:open
      class:inspecting
      class:crowded
      role="group"
      aria-label={m.proof_text()}
      tabindex="0"
      style:font-size="{size}rem"
      bind:this={sheet}
      {@attach marking}
      onpointerleave={(event) => {
        ghost = null;
        if (event.pointerType === "mouse") found = null;
      }}
      onscroll={() => (found = null)}
    >
      {#if view?.aside}
        <p class="aside" data-part="aside" {lang}>{view.aside.original}</p>
      {/if}
      <div class="lines" class:passing={view?.passing} bind:this={lineBox}>
        {#if segment && view}
          {#key segment.number}
            {#each segment.lines as line, i (line.number)}
              <div class="row">
                <!-- In a column of its own, clear of the text, since it costs the bonus too. -->
                <button
                  type="button"
                  class="replay-line"
                  class:ready={view.heard}
                  disabled={!view.heard}
                  aria-label={m.proof_replay_line({ text: line.shown })}
                  title={m.last_word_hear_line()}
                  onclick={() => play?.hear(i)}
                >
                  <PlayIcon size={16} fill="currentColor" aria-hidden="true" />
                </button>
                <ProofLine
                  bind:this={lineViews[i]}
                  text={line.shown}
                  number={line.number}
                  {lang}
                  words={prepared.words}
                  marks={marksFor(line)}
                  names={line.names}
                  swaps={swaps?.[i] ?? null}
                  shown={view.shown > i}
                  speaking={view.speaking === i}
                  hint={view.heard && !score && !inspecting}
                />
              </div>
            {/each}
          {/key}
        {/if}
      </div>
    </div>
    {#if found && foundAt && glossary}
      <WordCard gloss={found.gloss} at={foundAt} source={glossary.source} {lang} />
    {/if}
  </div>

  <div class="controls">
    <span class="side start">
      <span class="again">
        <Button
          variant="secondary"
          size="lg"
          icon={RotateCcw}
          label={m.proof_replay()}
          class={["replay", view?.playing && view.heard && "on"]}
          disabled={!view || view.loading || view.needsTap || !view.heard}
          onclick={() => play?.hear()}
        />
        <!-- A bonus for hearing the lines just once. Playing them again gives it up. -->
        <span
          class={["bonus", view?.replayed && "lost", score?.first && "won"]}
          class:ready={view?.heard}
          aria-hidden="true"
        >
          <Ear size={17} strokeWidth={2.6} />
        </span>
        {#if score?.points && score.first}
          <span class="times"><Multiplier times={PROOF_SCORE.first} /></span>
        {/if}
      </span>
    </span>
    <Button
      size="xl"
      icon={score ? ArrowRight : Check}
      label={lockLabel}
      class={["lock", !score && !counted && "bare"]}
      disabled={!view?.heard}
      onclick={() => play?.goOn()}
    />
    {#if score?.perfect}
      <span class="times perfect">
        <Multiplier times={PROOF_SCORE.perfect} label={m.proof_perfect()} after={2 * COMBO} />
      </span>
    {/if}
    <span class="side">
      {#if hasWords}
        <span class="look">
          <Button
            variant="secondary"
            size="lg"
            icon={Search}
            label={m.proof_inspect()}
            class={[inspecting && "on"]}
            aria-pressed={inspecting}
            disabled={!view?.heard}
            onclick={() => inspect(!inspecting)}
          />
          {#if inspecting}
            <span class="sparkles" aria-hidden="true"><i></i><i></i><i></i></span>
          {/if}
          <!-- A bonus for looking nothing up. The first word that shows gives it up. -->
          <span
            class={["bonus", view?.looked && "lost", score?.unaided && "won"]}
            class:ready={view?.heard}
            aria-hidden="true"
          >
            <Eye size={17} strokeWidth={2.6} />
          </span>
          {#if score?.points && score.unaided}
            <span class="times"><Multiplier times={PROOF_SCORE.unaided} after={COMBO} /></span>
          {/if}
          <span class="tip" role="status">{inspectNote}</span>
        </span>
      {/if}
      <span class="keys" aria-hidden="true"><kbd>Enter</kbd></span>
      <!-- Its place is there from the start, so nothing moves when it comes. -->
      <span class={["flag", score && "ready"]} style:--at="{revealed}ms">
        <Button variant="quiet" icon={Flag} label={m.proof_report()} onclick={() => report(true)} />
      </span>
    </span>
  </div>
  <p class="sr-only" aria-live="polite" aria-atomic="true">{said}</p>
</main>

<FruitFlight bind:this={flight} />

{#if loupe && seen}
  <div class="loupe" aria-hidden="true" {lang} style:left="{loupe.x}px" style:top="{loupe.y}px">
    <span class="before">{seen.before}</span><b
      class:gap={!seen.at}
      class:on={seen.on}
      class:free={seen.free}
    >
      {seen.at}
    </b><span class="after">{seen.after}</span>
  </div>
{/if}

{#if reporting && score}
  <ReportDialog
    source={prepared.source}
    lines={score.heard.map(({ original, start, end }) => ({ text: original, at: { start, end } }))}
    picked={score.heard.length > 1 ? null : 0}
    words={prepared.words}
    language={prepared.pack.language}
    onclose={() => report(false)}
  />
{/if}

<GameMenu
  open={!!view?.held && !reporting}
  end={m.proof_end()}
  onresume={() => play?.hold(false)}
  onend={() => play?.quit()}
  {onhome}
/>

<style>
  /* It fills the screen, so nothing scrolls under a finger that is marking. */
  .proof {
    display: grid;
    grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
    gap: 0.6rem;
    height: var(--screen-height);
    padding: 0.5rem clamp(0.5rem, 3vw, 2rem) max(0.6rem, env(safe-area-inset-bottom));
    overflow: hidden;
    touch-action: pinch-zoom;
    user-select: none;
    -webkit-user-select: none;
  }
  .proof > :not(:global(.sr-only)) {
    width: 100%;
    max-width: 60rem;
    margin-inline: auto;
  }

  .hud {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .hud > :global(.btn) {
    flex: none;
    width: 48px;
    height: 48px;
  }
  .tray {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: clamp(1px, 0.6vw, 6px);
    min-width: 0;
  }
  .place {
    flex: 0 1 28px;
    display: grid;
    place-items: center;
    min-width: 0;
    height: 28px;
  }
  .place :global(.splotch) {
    animation: land 380ms var(--th-ease) backwards;
  }
  .place:empty::before {
    content: "";
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: color-mix(in oklab, var(--th-text) 26%, transparent);
  }
  /* Its place is kept until the fruit gets there. */
  .kept {
    /* Where the row is crowded, it may lie over its neighbors a little. */
    --width: max(100%, 25px);
    width: var(--width);
    margin-inline: calc((100% - var(--width)) / 2);
    visibility: hidden;
  }
  .place:has(.kept) {
    flex-basis: 36px;
    height: 36px;
  }
  .kept.landed {
    visibility: visible;
    animation: arrive 420ms var(--th-ease);
  }
  @keyframes arrive {
    35% {
      transform: scale(1.5);
    }
  }
  .now {
    flex-shrink: 0;
    animation: land 380ms var(--th-ease) backwards;
  }
  @keyframes land {
    from {
      transform: scale(0.3) rotate(-30deg);
      opacity: 0;
    }
  }
  .points {
    position: relative;
    flex: none;
    min-width: 3.2rem;
    margin: 0;
    font: 800 1.5rem / 1 var(--th-font-heading);
    font-variant-numeric: tabular-nums;
    text-align: end;
  }
  .points b {
    display: inline-block;
    animation: count 320ms var(--th-ease);
  }
  @keyframes count {
    40% {
      transform: scale(1.22);
    }
  }
  .plus {
    position: absolute;
    top: 100%;
    right: 0;
    z-index: 4;
    padding: 0.15em 0.45em;
    border-radius: 999px;
    background: var(--level);
    color: var(--on-level);
    font-size: 1.0625rem;
    pointer-events: none;
    animation: plus 1700ms ease-out forwards;
  }
  @keyframes plus {
    0% {
      opacity: 0;
      transform: translateY(0.9rem) scale(0.7);
    }
    14%,
    72% {
      opacity: 1;
      transform: translateY(0.35rem);
    }
    100% {
      opacity: 0;
      transform: translateY(-0.2rem);
    }
  }

  .stage {
    display: grid;
    grid-template: auto minmax(0, 1fr) / minmax(0, 1fr);
    gap: 0.6rem;
    min-height: 0;
  }
  .media {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: clamp(5.5rem, 17dvh, 10rem);
    overflow: clip;
    user-select: none;
  }
  /* YouTube asks for a player of at least 200 pixels each way. */
  .media.video {
    width: min(100%, max(200px, 40dvh) * 16 / 9);
    height: auto;
    aspect-ratio: 16 / 9;
    min-height: 200px;
    max-height: max(200px, 40dvh);
    margin-inline: auto;
  }
  .host {
    position: absolute;
    inset: 0;
    transition: opacity 220ms;
  }
  .host.skipping {
    opacity: 0;
  }
  .media:not(.video) .host {
    visibility: hidden;
  }
  .card {
    padding: 0.5rem 1.5rem;
    text-align: center;
    pointer-events: none;
  }
  .story {
    margin: 0;
    color: color-mix(in oklab, var(--level) 45%, white);
    font: 800 clamp(1.375rem, 5vw, 2.25rem) / 1.05 var(--th-font-heading);
  }
  .byline {
    margin: 0.35rem 0 0;
    color: #b9b0ca;
    font-size: 0.9375rem;
  }
  .overlay {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
    background: #0c0a12;
    color: white;
    text-align: center;
  }
  .message {
    max-width: 30rem;
    margin: 0;
  }

  .sheet {
    display: grid;
    min-height: 0;
    overflow: hidden auto;
    border-radius: var(--th-radius);
    outline-offset: -3px;
  }
  .sheet.open {
    cursor: pointer;
    touch-action: none;
  }
  .sheet.inspecting {
    cursor: help;
  }
  .sheet.crowded {
    touch-action: pan-y;
  }
  .lines {
    display: grid;
    gap: 0.3em;
    align-self: start;
    padding: 2px;
    transition: opacity 160ms;
  }
  /* Each line is in the middle of what its button leaves, or of the sheet where there is room. */
  .row {
    --button: 2.5rem;
    display: grid;
    grid-template-columns: var(--button) minmax(0, 1fr);
    justify-items: center;
    align-items: center;
    column-gap: 0.4rem;
    font-size: 1em;
  }
  .replay-line {
    display: grid;
    place-content: center;
    align-self: stretch;
    width: 100%;
    padding: 0;
    border: 2px solid var(--th-line);
    border-radius: calc(var(--th-radius) * 0.6);
    background: var(--th-raised);
    color: var(--th-text);
    cursor: pointer;
    visibility: hidden;
  }
  .replay-line.ready {
    visibility: visible;
  }
  @media (hover: hover) {
    .replay-line:hover {
      background: color-mix(in oklab, var(--th-raised) 85%, var(--th-text));
    }
  }
  .replay-line:focus-visible {
    outline: 3px solid var(--th-focus);
    outline-offset: -1px;
  }
  @media (min-width: 40rem) {
    /* No wider than the longest line, so the buttons are near the text. */
    .lines {
      justify-self: center;
    }
    .row {
      grid-template-columns: var(--button) minmax(0, 1fr) var(--button);
    }
  }
  .lines.passing {
    opacity: 0;
    transition: none;
  }
  .sheet > * {
    grid-area: 1 / 1;
  }
  /* A line that only plays by: no plate, since there is nothing in it to mark. */
  .aside {
    align-self: center;
    justify-self: center;
    margin: 0;
    padding-inline: 1rem;
    color: var(--th-muted);
    font: 700 0.8em / 1.4 var(--th-font-subtitle);
    text-align: center;
    white-space: pre-line;
  }

  .controls {
    position: relative;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 1rem;
    min-height: calc(76px + var(--th-depth));
  }
  .again,
  .look {
    position: relative;
  }
  .start {
    justify-self: end;
  }
  .flag {
    visibility: hidden;
  }
  .flag.ready {
    visibility: visible;
    animation: flag 260ms var(--at) var(--th-ease) backwards;
  }
  .flag > :global(.btn) {
    width: 48px;
    height: 48px;
  }
  @keyframes flag {
    from {
      visibility: hidden;
      opacity: 0;
      transform: scale(0.6);
    }
  }
  .side {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  /* In use, its dark edge turns to gold and glows, and sparkles come and go around it. */
  .look {
    --gold: #ffd52e;
  }
  .look :global(.btn.on) {
    --face: var(--level);
    --ink: var(--on-level);
    --edge: var(--gold);
  }
  /* The glow is part of the button, so it rises and sinks with it. Mixing its color in oklab
     leaves stray cyan dots at its faint edge in Chrome. */
  .look :global(.btn.on)::before {
    content: "";
    position: absolute;
    inset: calc(-1 * var(--th-border));
    bottom: calc(-1 * var(--th-border) - var(--th-depth));
    border-radius: inherit;
    box-shadow:
      0 0 5px 1px var(--gold),
      0 0 16px 5px rgb(from var(--gold) r g b / 0.75);
    pointer-events: none;
    animation: glow 1.8s ease-in-out infinite alternate;
  }
  @keyframes glow {
    from {
      opacity: 0.55;
    }
  }
  .sparkles i {
    position: absolute;
    top: var(--y);
    left: var(--x);
    width: var(--size);
    height: var(--size);
    margin: calc(var(--size) / -2);
    background: var(--gold);
    clip-path: polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%);
    pointer-events: none;
    animation: sparkle 2.4s var(--at) ease-in-out infinite backwards;
  }
  /* Clear of the eye, which is at the top right. */
  .sparkles i:nth-child(1) {
    --x: 8%;
    --y: 10%;
    --size: 24px;
    --at: 0s;
  }
  .sparkles i:nth-child(2) {
    --x: 98%;
    --y: 78%;
    --size: 21px;
    --at: 0.8s;
  }
  .sparkles i:nth-child(3) {
    --x: 6%;
    --y: 92%;
    --size: 18px;
    --at: 1.6s;
  }
  @keyframes sparkle {
    0%,
    60%,
    100% {
      transform: scale(0);
    }
    30% {
      transform: scale(1) rotate(90deg);
    }
  }
  /* It lies over the foot of the text for a moment, and is gone once a word is looked up. */
  .tip {
    position: absolute;
    right: 0;
    bottom: calc(100% + 0.5rem);
    z-index: 4;
    width: max-content;
    max-width: min(16rem, 70vw);
    padding: 0.3rem 0.7rem;
    border-radius: 1rem;
    background: var(--level);
    color: var(--on-level);
    font-weight: 700;
    font-size: 0.9375rem;
    pointer-events: none;
  }
  .tip:empty {
    display: none;
  }
  .bonus {
    position: absolute;
    top: -0.4rem;
    right: -0.4rem;
    display: grid;
    padding: 0.2rem;
    border: 2px solid color-mix(in oklab, var(--level) 58%, black);
    border-radius: 50%;
    background: var(--level);
    color: var(--on-level);
    opacity: 0;
    pointer-events: none;
    transition: opacity 200ms;
  }
  .bonus.ready {
    opacity: 1;
  }
  /* What a bonus is worth pops out above it. */
  .times {
    position: absolute;
    right: 0.4rem;
    bottom: calc(100% + 0.9rem);
    z-index: 4;
    translate: 50% 0;
    pointer-events: none;
  }
  /* The ear's goes the other way, so there is room between them for the one of a perfect segment. */
  .again .times {
    right: auto;
    left: 0.6rem;
    translate: -50% 0;
  }
  /* This one comes from the main button, whose place in the grid it is laid out by. */
  .times.perfect {
    grid-area: 1 / 2 / 2 / 3;
    right: 50%;
    bottom: calc(100% + 0.6rem);
  }
  .bonus.won {
    animation: won 520ms var(--th-ease);
  }
  .bonus.lost {
    opacity: 0;
    animation: lost 480ms ease-in;
  }
  @keyframes won {
    45% {
      transform: translateY(-0.7rem) scale(1.7) rotate(72deg);
    }
  }
  @keyframes lost {
    from {
      opacity: 1;
    }
    to {
      opacity: 0;
      transform: translateY(1.6rem) rotate(80deg);
    }
  }
  .controls > :global(.lock) {
    width: 8.5rem;
    height: 76px;
  }
  /* With nothing marked it can still be locked, but does not ask to be. */
  .controls > :global(.lock.bare:not(:disabled)) {
    --face: color-mix(in oklab, var(--level) 45%, var(--th-raised));
    --ink: var(--th-text);
  }
  kbd {
    padding: 0.2rem 0.35rem;
    border: 1.5px solid currentColor;
    border-radius: 0.375rem;
    color: var(--th-muted);
    font: 700 0.75rem / 1 var(--th-font);
  }

  .loupe {
    position: fixed;
    z-index: 20;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    width: 9.5rem;
    height: 3.5rem;
    border: 3px solid var(--level);
    border-radius: 1.75rem;
    background: #0c0a12;
    color: white;
    font: 700 2rem / 1 var(--th-font-subtitle);
    white-space: pre;
    overflow: hidden;
    pointer-events: none;
    transform: translate(-50%, calc(-100% - 2.6rem));
    box-shadow: var(--th-shadow);
  }
  .loupe span {
    overflow: hidden;
    opacity: 0.75;
  }
  .loupe .before {
    display: flex;
    justify-content: flex-end;
  }
  .loupe b {
    padding: 0.12em 0.14em;
    border-radius: 0.5em;
  }
  .loupe b.on {
    background: color-mix(in oklab, var(--level) 75%, #0c0a12);
  }
  .loupe b.on.free {
    background: none;
    box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.6);
  }
  .loupe b.gap {
    width: 0.22em;
    height: 1.25em;
    margin-inline: 0.12em;
    padding: 0;
    border-radius: 0.1em 0.1em 0.2em 0.2em;
    box-shadow: inset 0 0 0 2px var(--level);
  }

  /*
   * On a phone held sideways the lines have the height beside the picture to themselves, and the
   * buttons are under the picture. The stage reaches behind them, on the same grid.
   */
  @media (orientation: landscape) and (max-height: 30rem) {
    .proof {
      --foot: calc(64px + var(--th-depth));
      --sides: minmax(200px, 38%) minmax(0, 1fr);
      grid-template: auto minmax(0, 1fr) var(--foot) / var(--sides);
      gap: 0.4rem 0.6rem;
      padding: 0.4rem 0.4rem max(0.6rem, env(safe-area-inset-bottom));
    }
    .proof > :not(:global(.sr-only)) {
      max-width: none;
    }
    .hud {
      grid-column: 1 / -1;
    }
    .stage {
      grid-area: 2 / 1 / 4 / -1;
      grid-template: minmax(0, 1fr) var(--foot) / var(--sides);
      gap: inherit;
    }
    .media,
    .media.video {
      width: 100%;
      height: auto;
      min-height: 0;
      max-height: 100%;
      align-self: center;
      aspect-ratio: 16 / 9;
    }
    .media.hosted {
      min-height: 200px;
    }
    .sheet {
      grid-area: 1 / 2 / 3 / 3;
    }
    .lines {
      align-self: safe center;
    }
    .controls {
      z-index: 1;
      grid-area: 3 / 1;
      grid-template: auto / auto minmax(0, 7rem) auto;
      justify-content: center;
      gap: 0.4rem;
      min-height: 0;
    }
    /* The column may be just 200 pixels wide, so the main button gives way. */
    .controls > :global(.lock) {
      width: 100%;
      min-width: 0;
      height: 64px;
      padding-inline: 0.25em;
      font-size: 1.5rem;
    }
    /* It goes above the other two, over the film. */
    .times.perfect {
      bottom: calc(100% + 3rem);
    }
    .controls :global(.round.lg) {
      width: 52px;
      height: 52px;
    }
    .side {
      gap: 0.25rem;
    }
    .flag > :global(.btn) {
      width: 40px;
    }
    .tip {
      right: auto;
      left: 0;
    }
    .controls .keys {
      display: none;
    }
  }
  @media (max-width: 26rem) {
    .hud {
      gap: 0.3rem;
    }
    .controls {
      gap: 0.6rem;
    }
    .controls > :global(.lock) {
      width: 6.75rem;
      padding-inline: 0.5em;
      font-size: 1.625rem;
    }
    .controls :global(.round.lg) {
      width: 60px;
      height: 60px;
    }
    .side {
      gap: 0.1rem;
    }
    .controls .keys {
      display: none;
    }
    .points {
      min-width: 2.7rem;
      font-size: 1.25rem;
    }
    .place {
      height: 22px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .place :global(.splotch),
    .now,
    .kept.landed,
    .bonus,
    .flag.ready,
    .look :global(.btn.on)::before,
    .sparkles i,
    .points b {
      animation: none;
    }
    .plus {
      animation-timing-function: step-end;
    }
  }
</style>
