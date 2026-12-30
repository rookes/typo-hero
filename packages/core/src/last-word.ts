/**
 * Last Word: name the particles that end a line, by ear. This holds the rules of play, with
 * no screen attached.
 *
 * `buildLastWord` picks a round of lines, and `createLastWord` plays it. There is no clock:
 * the app replays a line as often as the player likes, then calls `guess`. After the last
 * guess, or a right one, it calls `next`. See DESIGN.md, Last Word.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { ParticleChart } from "./api/standard";
import {
  compareEnding,
  contextStart,
  findEndings,
  hasLeadUp,
  hearAlike,
  respellEnding,
  type Ending,
  type EndingClues,
} from "./particles";
import { weightedPick, type Rng } from "./random";
import { sceneAt, sceneSpans } from "./scenes";
import type { Cue } from "./subtitles";

/** The mode's settings. */
export const LAST_WORD = {
  /** Lines in a round. */
  lines: 10,
  /** The most times one ending comes up in a round, while there are others. */
  repeats: 2,
  /** Guesses for each line. */
  guesses: 3,
  /** How often a particle is chosen: never named, missed last time, or known. */
  weights: { unnamed: 4, missed: 3, named: 1 },
} as const;

/** How a player has done with each particle, by how it is written. The app keeps it. */
export type ParticleHistory = Record<
  string,
  {
    /** Times it was named on a first guess. */
    named: number;
    /** True when it was not, the last time it came up. */
    missed: boolean;
  }
>;

/** A line to play. */
export interface LastWordLine {
  /** Its position in the round, from 0. */
  number: number;
  /** Its position in the subtitles, and that of the first line to play before it. */
  index: number;
  context: number;
  /** The first line of its scene: as far back as the player can reach. */
  scene: number;
  /** The last line to play once it is finished: itself, or where its scene ends. */
  until: number;
  /** The soonest its media may play from, in seconds: where its scene is cut in, or 0. */
  earliest: number;
  start: number;
  end: number;
  original: string;
  endings: Ending[];
}

export interface LastWordRoundOptions {
  rng: Rng;
  /** What ends a clause: the language's `clauseBreaks`. */
  breaks?: RegExp;
  /** How the player has done so far. */
  history?: ParticleHistory;
  /** Where the track's scenes start, if it lists them (see `Track.scenes`). */
  scenes?: readonly { start: number }[];
  /** The only lines to choose from, by when each starts, if the track says (see `Track.askAt`). */
  askAt?: readonly number[];
  /**
   * True to leave no line of a scene unheard: each line of the round then starts from the one
   * before it, and the last in a scene plays on to its end (see `Track.playWhole`). Default false.
   */
  playWhole?: boolean;
  /** Lines in the round. Default 10. */
  lines?: number;
}

/**
 * Pick a round. Each line is chosen by its particle first, so the commonest ones do not
 * crowd out the rest, and the round is then put in the order of the story. It is shorter
 * when the subtitles have too few lines that end in a particle. A short line with nothing
 * before it is hard to follow, so it is left for when there is nothing else. A track that lists its scenes
 * gives the last such line of each scene first. One that says which lines to ask about gives
 * those alone.
 */
export function buildLastWord(
  cues: readonly Cue[],
  chart: ParticleChart,
  options: LastWordRoundOptions,
): LastWordLine[] {
  const { rng, history = {}, lines: wanted = LAST_WORD.lines } = options;
  const { unnamed, missed, named } = LAST_WORD.weights;
  const asked = options.askAt && new Set(options.askAt.map((time) => nearest(cues, time)));
  const left = new Map(
    cues.flatMap((cue, index) => {
      if (asked && !asked.has(index)) return [];
      const endings = findEndings(cue.text, chart, options.breaks);
      return endings.length ? [[index, endings] as const] : [];
    }),
  );
  const spans = sceneSpans(cues, options.scenes);
  const roomy = [...left.keys()].filter((i) => hasLeadUp(cues, i, spans[i]!.first));
  const isRoomy = new Set(roomy);
  /** The last line to choose from in each scene, by the scene's first line. */
  const closing = new Map(options.scenes ? roomy.map((index) => [spans[index]!.first, index]) : []);
  const closers = new Set(closing.values());
  const uses = new Map<string, number>();
  const texts = new Set<string>();
  const chosen: [number, Ending[]][] = [];

  while (chosen.length < wanted && left.size) {
    // The scenes' last lines first. Among them, new endings in new lines; then a line already
    // used; then whatever is left.
    const led = [...left].filter(([index]) => isRoomy.has(index));
    const every = led.length ? led : [...left];
    const last = every.filter(([index]) => closers.has(index));
    const all = last.length ? last : every;
    const spare = all.filter(([, ends]) =>
      ends.every((e) => (uses.get(e.text) ?? 0) < LAST_WORD.repeats),
    );
    const fresh = spare.filter(([index]) => !texts.has(cues[index]!.text));
    const from = fresh.length ? fresh : spare.length ? spare : all;

    const byParticle = new Map<string, [number, Ending[]][]>();
    for (const line of from)
      for (const p of new Set(line[1].flatMap((e) => e.particles)))
        byParticle.set(p, [...(byParticle.get(p) ?? []), line]);
    const weight = (p: string) => {
      const past = history[p];
      const base = past?.missed ? missed : past?.named ? named : unnamed;
      const already = chosen.filter(([, ends]) => ends.some((e) => e.particles.includes(p)));
      return base / (1 + already.length);
    };
    const particle = weightedPick([...byParticle.keys()], weight, rng)!;
    const line = weightedPick(byParticle.get(particle)!, () => 1, rng)!;
    left.delete(line[0]);
    texts.add(cues[line[0]]!.text);
    for (const e of line[1]) uses.set(e.text, (uses.get(e.text) ?? 0) + 1);
    chosen.push(line);
  }

  return chosen
    .sort(([a], [b]) => a - b)
    .map(([index, endings], number, round) => {
      const { first, last } = spans[index]!;
      const lead = contextStart(cues, index, first);
      const before = round[number - 1]?.[0] ?? -1;
      const closes = (round[number + 1]?.[0] ?? Infinity) > last;
      return {
        number,
        index,
        context: options.playWhole ? Math.min(lead, Math.max(first, before + 1)) : lead,
        scene: first,
        until: options.playWhole && closes ? last : index,
        earliest: sceneAt(options.scenes, cues[index]!.start)?.start ?? 0,
        start: cues[index]!.start,
        end: cues[index]!.end,
        original: cues[index]!.text,
        endings,
      };
    });
}

/** The position of the line that starts nearest to a time, in seconds. */
const nearest = (cues: readonly Cue[], time: number): number =>
  cues.reduce(
    (best, cue, i) => (Math.abs(cue.start - time) < Math.abs(cues[best]!.start - time) ? i : best),
    0,
  );

/** One ending the player fills in. */
export interface Blank {
  ending: Ending;
  /** Named on the first guess, on a later one, or not at all; null while it is open. */
  result: "first" | "later" | "missed" | null;
  /** Each guess, with its clues, oldest first. */
  guesses: { particles: string[]; clues: EndingClues }[];
}

/**
 * What a guess came to. `right` and `wrong`: every open blank, or not. `incomplete`: a blank
 * is empty. `repeated`: the same guess as last time. The last two use up no guess.
 */
export interface LastWordGuess {
  result: "right" | "wrong" | "incomplete" | "repeated" | "ignored";
  /** The line is finished: every blank is named, or no guesses are left. */
  done: boolean;
}

/** A particle that was heard as another, on a first guess, and how often. */
export interface HeardAs {
  said: string;
  heard: string;
  count: number;
}

export interface LastWordResult {
  /** The lines that were finished, with each blank's guesses. */
  lines: { line: LastWordLine; blanks: Blank[] }[];
  /** Endings named on the first guess, named later, and missed. */
  first: number;
  later: number;
  missed: number;
  /** The mix-ups, most frequent first. */
  heardAs: HeardAs[];
  /** The history it was given, brought up to date. */
  history: ParticleHistory;
}

export interface LastWordOptions {
  history?: ParticleHistory;
  /** Guesses for each line. Default 3. */
  guesses?: number;
  events?: GameEvents;
}

export type LastWord = ReturnType<typeof createLastWord>;

/** Play a round. */
export function createLastWord(
  lines: readonly LastWordLine[],
  chart: ParticleChart,
  options: LastWordOptions = {},
) {
  const events = options.events ?? createGameEvents();
  const most = options.guesses ?? LAST_WORD.guesses;
  const blanksOf = (line: LastWordLine | undefined): Blank[] =>
    (line?.endings ?? []).map((ending) => ({ ending, result: null, guesses: [] }));

  let at = 0;
  let used = 0;
  let blanks = blanksOf(lines[0]);
  let over = lines.length === 0;
  const finished: LastWordResult["lines"] = [];

  const done = () => blanks.every((b) => b.result);
  function close() {
    for (const blank of blanks) blank.result ??= "missed";
    finished.push({ line: lines[at]!, blanks });
  }

  return {
    events,
    lines,
    /** The line being played, and its blanks. */
    get line(): LastWordLine | null {
      return over ? null : lines[at]!;
    },
    get blanks(): readonly Blank[] {
      return blanks;
    },
    get guessesLeft() {
      return most - used;
    },
    get done() {
      return done();
    },
    get over() {
      return over;
    },
    /** The lines finished so far. */
    get finished(): readonly LastWordResult["lines"][number][] {
      return finished;
    },

    /** Guess every open blank: one list of particles for each blank, in order. */
    guess(picks: readonly (readonly string[])[]): LastWordGuess {
      if (over || done()) return { result: "ignored", done: done() };
      const guesses = blanks.map(({ ending }, i) =>
        hearAlike(respellEnding(picks[i] ?? [], chart), ending.particles, chart),
      );
      const open = blanks.flatMap((blank, i) => (blank.result ? [] : [{ blank, i }]));
      if (open.some(({ i }) => !guesses[i]?.length)) return { result: "incomplete", done: false };
      const same = ({ blank, i }: (typeof open)[number]) =>
        blank.guesses.at(-1)?.particles.join(" ") === guesses[i]!.join(" ");
      if (open.every(same)) return { result: "repeated", done: false };

      used++;
      for (const { blank, i } of open) {
        const particles = [...guesses[i]!];
        const clues = compareEnding(particles, blank.ending.particles, chart);
        blank.guesses.push({ particles, clues });
        if (clues.right) blank.result = used === 1 ? "first" : "later";
        const where = { line: lines[at]!.number, blank: i };
        if (clues.right) events.emit("named", { ...where, first: used === 1 });
        else events.emit("misheard", where);
      }
      const right = done();
      if (right || used >= most) close();
      return { result: right ? "right" : "wrong", done: done() };
    },

    /** Give up on the line and show its endings. Open blanks count as missed. */
    reveal() {
      if (!over && !done()) close();
    },

    /** Go on to the next line, once this one is finished. Returns null after the last. */
    next(): LastWordLine | null {
      if (over || !done()) return over ? null : lines[at]!;
      at++;
      used = 0;
      over = at >= lines.length;
      blanks = blanksOf(lines[at]);
      return over ? null : lines[at]!;
    },

    /** End the round. A line that was not finished does not count. */
    finish(): LastWordResult {
      if (!over) over = true;
      events.emit("run-end", {});
      const all = finished.flatMap((f) => f.blanks);
      const count = (result: Blank["result"]) => all.filter((b) => b.result === result).length;
      return {
        lines: finished,
        first: count("first"),
        later: count("later"),
        missed: count("missed"),
        ...review(all, options.history ?? {}),
      };
    },
  };
}

/** What first guesses say about each particle: the mix-ups, and the history they add to. */
function review(blanks: readonly Blank[], before: ParticleHistory) {
  const history: ParticleHistory = { ...before };
  const pairs = new Map<string, HeardAs>();
  for (const { ending, guesses } of blanks) {
    const clues = guesses[0]?.clues.particles ?? [];
    // Count each named particle off, so one named once of the two said counts once.
    const named = clues.filter((c) => c.clue === "right").map((c) => c.text);
    for (const particle of ending.particles) {
      const i = named.indexOf(particle);
      if (i >= 0) named.splice(i, 1);
      const past = history[particle]?.named ?? 0;
      history[particle] = { named: past + (i >= 0 ? 1 : 0), missed: i < 0 };
    }
    for (const { text: heard, clue, said } of clues) {
      if (clue === "right" || !said) continue;
      const key = `${said} ${heard}`;
      const pair = pairs.get(key) ?? { said, heard, count: 0 };
      pairs.set(key, { ...pair, count: pair.count + 1 });
    }
  }
  return { history, heardAs: [...pairs.values()].sort((a, b) => b.count - a.count) };
}
