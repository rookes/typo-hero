/**
 * Sentence-final particles: finding them in a line, matching what a player types to them,
 * and comparing a guess with what was said. It works from a standard's particle chart, and
 * knows nothing about any one language. See DESIGN.md, Last Word.
 */
import type { Particle, ParticleChart } from "./api/standard";
import { CLAUSE_BREAKS } from "./parse";
import type { Cue } from "./subtitles";
import { chars, isSpace } from "./text";

/** The particles that close a clause, and where they are in the line, in characters. */
export interface Ending {
  from: number;
  to: number;
  text: string;
  particles: string[];
}

const sizes = new WeakMap<ParticleChart, { longest: number; byText: Map<string, Particle> }>();
/** The chart's particles by how they are written, worked out once. */
function indexOf(chart: ParticleChart) {
  let found = sizes.get(chart);
  if (!found) {
    const byText = new Map(chart.particles.map((p) => [p.text, p]));
    const longest = Math.max(0, ...chart.particles.map((p) => chars(p.text).length));
    sizes.set(chart, (found = { byText, longest }));
  }
  return found;
}

/** What is wrong with a chart, in plain words, or null when it is fine or left out. */
export function particlesProblem(chart: ParticleChart | undefined): string | null {
  if (chart == null) return null;
  if (!Array.isArray(chart.particles) || !chart.particles.length)
    return `must list its "particles".`;
  const seen = new Set<string>();
  for (const p of chart.particles) {
    if (!p?.text || !p.syllable || !p.tone)
      return `needs a "text", a "syllable" and a "tone" for each particle, such as { text: "喇", syllable: "laa", tone: "3" }.`;
    if (seen.has(p.text)) return `lists "${p.text}" twice.`;
    seen.add(p.text);
  }
  for (const compound of chart.compounds ?? [])
    if (!readEnding(compound, chart))
      return `has the compound "${compound}", which is not made of its particles.`;
  for (const [from, to] of Object.entries(chart.respell ?? {}))
    if (!readEnding(from, chart) || !readEnding(to, chart))
      return `respells "${from}" as "${to}", which are not both made of its particles.`;
  const alike = chart.alikeAtEnd ?? [];
  if (!Array.isArray(alike) || alike.some((group) => !Array.isArray(group) || group.length < 2))
    return `needs two or more endings in each group of "alikeAtEnd", such as [["喇", "嘞"]].`;
  for (const text of alike.flat())
    if (!readEnding(text, chart))
      return `lists "${text}" in "alikeAtEnd", which is not made of its particles.`;
  for (const [tone, pitch] of Object.entries(chart.contours ?? {}))
    if (!Array.isArray(pitch) || pitch.length < 2 || pitch.some((p) => !(p >= 1 && p <= 5)))
      return `gives tone "${tone}" a pitch that is not two or more numbers from 1 to 5.`;
  return null;
}

/** Marks that open a quotation or a bracket. What comes before one goes on through it. */
const OPENS = /[\p{Ps}\p{Pi}]/u;
const ASKS = /[?？؟]/;

/** Split a run of particles into each one ("㗎喇" into 㗎 and 喇), or null if it is not one. */
export function readEnding(text: string, chart: ParticleChart): string[] | null {
  const { byText, longest } = indexOf(chart);
  const c = chars(text);
  const out: string[] = [];
  for (let i = 0; i < c.length;) {
    let n = Math.min(longest, c.length - i);
    while (n > 0 && !byText.has(c.slice(i, i + n).join(""))) n--;
    if (!n) return null;
    out.push(c.slice(i, i + n).join(""));
    i += n;
  }
  return out.length ? out : null;
}

/** An ending spelled the chart's way: 嘅 and 啫 make 㗎啫, for a chart that says so. */
export function respellEnding(particles: readonly string[], chart: ParticleChart): string[] {
  let text = particles.join("");
  for (const [from, to] of Object.entries(chart.respell ?? {})) text = text.replaceAll(from, to);
  return readEnding(text, chart) ?? [...particles];
}

/**
 * A guess as the ending that was said, where the chart counts how they close as the same: 㗎喇 for
 * 㗎嘞, or 嗄 for 啊吓. Only what comes last changes, so 喇喎 never becomes 嘞喎.
 */
export function hearAlike(
  guess: readonly string[],
  said: readonly string[],
  chart: ParticleChart,
): string[] {
  const closes = (ending: readonly string[]) => (run: readonly string[]) =>
    run.length <= ending.length &&
    run.every((p, i) => p === ending[ending.length - run.length + i]);
  for (const group of chart.alikeAtEnd ?? []) {
    const runs = group.map((text) => readEnding(text, chart)!);
    const [heard, real] = [runs.find(closes(guess)), runs.find(closes(said))];
    if (heard && real) return [...guess.slice(0, guess.length - heard.length), ...real];
  }
  return [...guess];
}

/**
 * A line with its endings spelled the chart's way. Only particles that close a clause change: 嘅呢
 * in the middle of 我嘅呢個 is two words. `breaks` is as for `findEndings`.
 */
export function respellLine(
  text: string,
  chart: ParticleChart,
  breaks: RegExp = CLAUSE_BREAKS,
): string {
  if (!Object.keys(chart.respell ?? {}).some((from) => text.includes(from))) return text;
  const respell = (clause: string): string => {
    // The longest run of particles at its end. A clause of nothing else counts here too.
    const c = chars(clause);
    for (let at = 0; at < c.length; at++) {
      const particles = readEnding(c.slice(at).join(""), chart);
      if (particles) return c.slice(0, at).join("") + respellEnding(particles, chart).join("");
    }
    return clause;
  };
  let out = "";
  let clause = "";
  for (const ch of chars(text)) {
    if (!breaks.test(ch)) clause += ch;
    else {
      out += (OPENS.test(ch) ? clause : respell(clause)) + ch;
      clause = "";
    }
  }
  return out + respell(clause);
}

/**
 * Every ending in a line: the particles that close each of its clauses. A clause of nothing
 * but particles is an interjection ("啊！"), so it has none. `breaks` matches the characters
 * that end a clause: pass the language's `clauseBreaks`. An opening quotation mark does not
 * close one: in 我嘅「推」, 嘅 joins two words. With `interjections`, those count as endings too. With
 * `stacked`, a particle that always comes last also counts between two others, as 咩 in 㗎咩吓.
 */
export function findEndings(
  text: string,
  chart: ParticleChart,
  breaks: RegExp = CLAUSE_BREAKS,
  { interjections = false, stacked = false } = {},
): Ending[] {
  const { byText, longest } = indexOf(chart);
  const compounds = [...(chart.compounds ?? [])].map(chars).sort((a, b) => b.length - a.length);
  const c = chars(text);
  const out: Ending[] = [];

  /** Whether a question mark is among the marks that come right after `to`. */
  const asksAt = (to: number): boolean => {
    for (let i = to; i < c.length && breaks.test(c[i]!) && !isSpace(c[i]); i++)
      if (ASKS.test(c[i]!)) return true;
    return false;
  };
  const isAfter = (from: number, at: number, texts: readonly string[] = []) =>
    texts.some((t) => c.slice(Math.max(from, at - chars(t).length), at).join("") === t);

  /** The particles that end at `to`, in a clause that starts at `from`. */
  const lastAt = (from: number, to: number, followed: boolean): string[] | null => {
    for (const compound of compounds) {
      const at = to - compound.length;
      if (at >= from && compound.every((ch, i) => c[at + i] === ch))
        return readEnding(compound.join(""), chart);
    }
    for (let n = Math.min(longest, to - from); n > 0; n--) {
      const p = byText.get(c.slice(to - n, to).join(""));
      if (!p || p.onlyInCompounds) continue;
      const between = stacked && followed && to - n > from && byText.has(c[to - n - 1]!);
      if (!between && ((followed && p.alwaysLast) || (p.asks && !asksAt(to)))) continue;
      if (!isAfter(from, to - n, p.notAfter)) return [p.text];
    }
    return null;
  };

  const readClause = (from: number, end: number) => {
    let to = end;
    while (from < to && isSpace(c[from])) from++;
    while (to > from && isSpace(c[to - 1])) to--;
    let at = to;
    const particles: string[] = [];
    while (at > from) {
      const found = lastAt(from, at, particles.length > 0);
      if (!found) break;
      particles.unshift(...found);
      at -= chars(found.join("")).length;
    }
    if (particles.length && (at > from || interjections))
      out.push({ from: at, to, text: c.slice(at, to).join(""), particles });
  };

  let from = 0;
  for (let i = 0; i <= c.length; i++) {
    if (i < c.length && !breaks.test(c[i]!)) continue;
    if (i === c.length || !OPENS.test(c[i]!)) readClause(from, i);
    from = i + 1;
  }
  return out;
}

let last: { text: string; chart: ParticleChart; endings: string } | null = null;

/**
 * Whether a change to a line changes, adds or takes away any particle that ends a clause, in an
 * interjection too ("啊！").
 */
export function changesEnding(
  was: string,
  now: string,
  chart: ParticleChart,
  breaks: RegExp = CLAUSE_BREAKS,
): boolean {
  const endingsOf = (text: string) =>
    findEndings(text, chart, breaks, { interjections: true, stacked: true })
      .map((ending) => ending.text)
      .join("\n");
  // Every typo a line could hold is compared with that line, so its own endings are kept.
  if (last?.text !== was || last.chart !== chart)
    last = { text: was, chart, endings: endingsOf(was) };
  return last.endings !== endingsOf(now);
}

/** The most particles one typed reading can stand for. */
const MOST_CHAINED = 4;

/**
 * The particles a player may mean by what they typed, likeliest first. "laa" gives every
 * tone of it, "laa3" only one, and "3" a whole tone. Several can be typed together, with a
 * tone on all, some or none of them: "gaalaa" gives every pair of tones, and "gaalaa3" those
 * that end in laa3. The particle itself works too, for players with an input method.
 *
 * What was typed is read as the fewest particles it can be, so "laa" is never "la" and "a";
 * a space keeps two apart. Whole readings come before ones only begun, then the commonest.
 */
export function matchParticles(typed: string, chart: ParticleChart): string[][] {
  /** Every way to read `t` as exactly `n` particles. */
  const read = (t: string, n: number, first: boolean): { particles: string[]; rank: number }[] =>
    chart.particles.flatMap((p) => {
      const spellings = [p.text, p.syllable + p.tone, ...(p.also ?? [])];
      if (n === 1) {
        // Whole, then whole but for its tone, then only begun.
        let rank = Infinity;
        for (const s of spellings) {
          if (s === t) rank = 0;
          else if (s === t + p.tone) rank = Math.min(rank, 1);
          else if (s.startsWith(t)) rank = Math.min(rank, 2);
        }
        if (first && t === p.tone) rank = Math.min(rank, 2);
        return rank < Infinity ? [{ particles: [p.text], rank }] : [];
      }
      const toneless = spellings.flatMap((s) =>
        s.length > p.tone.length && s.endsWith(p.tone) ? [s.slice(0, -p.tone.length)] : [],
      );
      return [...new Set([...spellings, ...toneless])]
        .filter((s) => s !== t && t.startsWith(s))
        .flatMap((s) => read(t.slice(s.length).trimStart(), n - 1, false))
        .map((rest) => ({ particles: [p.text, ...rest.particles], rank: rest.rank }));
    });

  const text = typed.toLowerCase().trim().replace(/\s+/g, " ");
  if (!text) return [];
  const counts = chart.counts ?? {};
  // An ending never seen is ranked by how common its particles are.
  const common = ({ particles }: { particles: string[] }) => [
    counts[particles.join("")] ?? 0,
    particles.reduce((all, p) => all * (counts[p] ?? 0), 1),
  ];
  for (let n = 1; n <= MOST_CHAINED; n++) {
    const found = read(text, n, true).map((f) => ({ ...f, common: common(f) }));
    if (!found.length) continue;
    found.sort(
      (a, b) => a.rank - b.rank || b.common[0]! - a.common[0]! || b.common[1]! - a.common[1]!,
    );
    const seen = new Set<string>();
    return found
      .map((f) => respellEnding(f.particles, chart))
      .filter((p) => !seen.has(p.join(" ")) && seen.add(p.join(" ")));
  }
  return [];
}

const starts = new WeakMap<ParticleChart, { whole: string[]; tones: Set<string> }>();

/**
 * Whether typing this much can still lead to a match: the same answer as asking
 * `matchParticles` for any, but quick enough to ask of every key on a keyboard at once.
 */
export function canMatch(typed: string, chart: ParticleChart): boolean {
  let known = starts.get(chart);
  if (!known) {
    const whole = new Set<string>();
    for (const p of chart.particles)
      for (const s of [p.text, p.syllable + p.tone, ...(p.also ?? [])]) {
        whole.add(s);
        if (s.length > p.tone.length && s.endsWith(p.tone)) whole.add(s.slice(0, -p.tone.length));
      }
    const tones = new Set(chart.particles.map((p) => p.tone));
    starts.set(chart, (known = { whole: [...whole], tones }));
  }
  const text = typed.toLowerCase().trim().replace(/\s+/g, " ");
  if (!text) return false;
  if (known.tones.has(text)) return true;
  // What can be left to read after one particle, then after two, and so on.
  let left = new Set([text]);
  for (let n = 1; n <= MOST_CHAINED && left.size; n++) {
    const next = new Set<string>();
    for (const t of left)
      for (const s of known.whole) {
        if (s.startsWith(t)) return true;
        if (t.startsWith(s)) next.add(t.slice(s.length).trimStart());
      }
    left = next;
  }
  return false;
}

/** How one particle of a guess compares with what was said. */
export interface ParticleClue {
  text: string;
  /** Right, or right only in its syllable or its tone, or neither. */
  clue: "right" | "syllable" | "tone" | "neither";
  /** The particle that was said in its place, or null when the guess has one too many. */
  said: string | null;
}

export interface EndingClues {
  right: boolean;
  particles: ParticleClue[];
  /** Whether more or fewer particles were said than guessed. */
  count: "more" | "fewer" | "same";
}

const WORTH = { right: 9, syllable: 4, tone: 2, neither: 1 } as const;

/**
 * Compare a guess with the ending that was said. When their lengths differ, the guess is
 * lined up with the ending wherever it fits best, keeping its order.
 */
export function compareEnding(
  guess: readonly string[],
  said: readonly string[],
  chart: ParticleChart,
): EndingClues {
  const { byText } = indexOf(chart);
  const clueFor = (g: string, s: string): ParticleClue["clue"] => {
    if (g === s) return "right";
    const [a, b] = [byText.get(g), byText.get(s)];
    if (a && b && a.syllable === b.syllable) return "syllable";
    return a && b && a.tone === b.tone ? "tone" : "neither";
  };
  const lineUp = (g: number, s: number): { worth: number; clues: ParticleClue[] } => {
    if (g === guess.length) return { worth: 0, clues: [] };
    const text = guess[g]!;
    // With more particles left than places, this one may be the extra.
    let best = { worth: -1, clues: [] as ParticleClue[] };
    if (guess.length - g > said.length - s) {
      const rest = lineUp(g + 1, s);
      best = {
        worth: rest.worth,
        clues: [{ text, clue: "neither", said: null }, ...rest.clues],
      };
    }
    for (let at = s; at < said.length; at++) {
      const clue = clueFor(text, said[at]!);
      const rest = lineUp(g + 1, at + 1);
      const worth = WORTH[clue] + rest.worth;
      if (worth > best.worth)
        best = { worth, clues: [{ text, clue, said: said[at]! }, ...rest.clues] };
    }
    return best;
  };
  const { clues } = lineUp(0, 0);
  const count = guess.length < said.length ? "more" : guess.length > said.length ? "fewer" : "same";
  return {
    right: count === "same" && clues.every((p) => p.clue === "right"),
    particles: clues,
    count,
  };
}

/** What counts as the scene that leads up to a line. */
const SCENE = {
  /** The most earlier lines. */
  lines: 3,
  /** The most seconds from the first of them to the line's end. */
  seconds: 12,
  /** A silence this long, in seconds, starts a new scene. */
  gap: 2,
  /** Less than this many seconds is too short to follow, so then it reaches over a silence. */
  least: 3,
};

/**
 * The position of the first line of the scene that leads up to line `index`: no earlier than
 * `first`, where the track says its scene starts.
 */
export function contextStart(cues: readonly Cue[], index: number, first = 0): number {
  const line = cues[index];
  if (!line) return index;
  let from = index;
  while (from > first && index - from < SCENE.lines) {
    const before = cues[from - 1]!;
    const short = line.end - cues[from]!.start < SCENE.least;
    if (cues[from]!.start - before.end > SCENE.gap && !short) break;
    if (line.end - before.start > SCENE.seconds) break;
    from--;
  }
  return from;
}

/** Whether there is enough before line `index` to follow it: a short line needs a lead-up. */
export const hasLeadUp = (cues: readonly Cue[], index: number, first = 0): boolean =>
  cues[index]!.end - cues[contextStart(cues, index, first)]!.start >= SCENE.least;
