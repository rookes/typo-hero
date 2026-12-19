/**
 * Hunt: the rules of play, with no screen attached.
 *
 * A page of lines holds two to four typos, one per line, and the player edits lines to fix
 * them against a clock. A fix earns time and a cleared page more; an edit to a correct part
 * of a line costs time. Each new page is one level harder. The app calls `tick` with the
 * seconds since the last frame, and `submit` with an edited line.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { Level } from "./api/session";
import { changedRange, checkFix, judgeEdit, type Range, type SameLine } from "./edits";
import { compose, restoredZone } from "./marks";
import type { PlannedLine, Planter } from "./plan";
import type { RunTypo } from "./rush";
import { isRareFind } from "./stats";

/** A line on the page. */
export interface HuntLine extends PlannedLine {
  /** Its place on the page, from 0. */
  number: number;
  /** The text it shows now: the original once its typo is found. */
  shown: string;
  /** Where its typo is in the shown text, if it has one. */
  zone: Range | null;
  /** Fixed (the line restored), found (changed at the typo, but not restored), or not yet. */
  result: "fixed" | "found" | null;
  /** What the player left in the line, when they found its typo. */
  typed?: string;
}

export interface HuntPage {
  /** Pages cleared before this one, so 0 for the first. */
  number: number;
  level: Level;
  lines: HuntLine[];
}

export interface HuntOptions {
  /** The first page's level. Each cleared page adds one, up to `top`. */
  level: Level;
  /** Default 5. */
  top?: Level;
  /** Seconds on the clock at the start (default 45), and the most it can hold (default 90). */
  seconds?: number;
  most?: number;
  /** Seconds earned by a fix (default 3) and a cleared page (default 8); lost by a wrong edit (default 4). */
  perFix?: number;
  perPage?: number;
  perWrong?: number;
  /** Lines on a page. Default 7. */
  pageSize?: number;
  /** Whether a typed line counts as the original. Pass the standard's `same`. */
  same?: SameLine;
  events?: GameEvents;
}

export interface HuntResult {
  startLevel: Level;
  reached: Level;
  pages: number;
  found: number;
  fixed: number;
  wrongEdits: number;
  typos: RunTypo[];
}

/** What a submit amounted to. `cleared`: it found the page's last typo. */
export type HuntVerdict = {
  result: "fixed" | "found" | "wrong" | "unchanged" | "ignored";
  cleared: boolean;
};

export type Hunt = ReturnType<typeof createHunt>;

/** Start a hunt. The planter supplies each page (see `createPlanter`). */
export function createHunt(planter: Pick<Planter, "page">, options: HuntOptions) {
  const events = options.events ?? createGameEvents();
  const same = options.same ?? checkFix;
  const { level: startLevel, top = 5, most = 90, pageSize = 7 } = options;
  const { perFix = 3, perPage = 8, perWrong = 4 } = options;

  let time = options.seconds ?? 45;
  let pages = 0;
  let found = 0;
  let fixed = 0;
  let wrongEdits = 0;
  let over = false;
  const done: RunTypo[] = [];

  const levelNow = () => Math.min(top, startLevel + pages) as Level;

  function newPage(): HuntPage {
    const level = levelNow();
    const lines = planter.page(level, pageSize).map((p, number): HuntLine => {
      if (!p.typos.length) return { ...p, number, shown: p.original, zone: null, result: null };
      const { text, zones } = compose(p.original, [{ edit: p.typos[0]!, on: true }]);
      return { ...p, number, shown: text, zone: zones[0]!, result: null };
    });
    return { number: pages, level, lines };
  }

  let page = newPage();
  const typoLines = () => page.lines.filter((l) => l.typos.length);

  function record(line: HuntLine, outcome: RunTypo["outcome"], typed?: string) {
    done.push({
      original: line.original,
      edit: line.typos[0]!,
      level: page.level,
      outcome,
      ...(typed !== undefined && { typed }),
    });
  }

  return {
    events,
    get page() {
      return page;
    },
    /** Seconds left on the clock. */
    get time() {
      return time;
    },
    get pages() {
      return pages;
    },
    get over() {
      return over || time <= 0;
    },
    /** The page's typos are all found: show the next with `nextPage`. */
    get cleared() {
      return typoLines().every((l) => l.result);
    },

    /** `seconds` have passed. Returns true once time has run out. */
    tick(seconds: number): boolean {
      if (over) return true;
      time = Math.max(0, time - seconds);
      return time <= 0;
    },

    /** The player left line `number` reading `text`. */
    submit(number: number, text: string): HuntVerdict {
      const line = page.lines[number];
      const verdict = (result: HuntVerdict["result"], cleared = false) => ({ result, cleared });
      if (over || !line || line.result) return verdict("ignored");
      if (same(line.shown, text)) return verdict("unchanged");
      // Judged as in Clips: restoring the line is a fix, and a small change at the typo finds it.
      const edit = line.typos[0] ?? null;
      const judged = judgeEdit(
        { original: line.original, shown: line.shown, edit },
        text,
        null,
        same,
      );
      if (judged.result === "none") return verdict("unchanged");
      if (judged.result !== "catch") {
        wrongEdits++;
        time = Math.max(0, time - perWrong);
        const range = changedRange(line.shown, text) ?? { from: 0, to: 1 };
        const wide = { from: range.from, to: Math.max(range.to, range.from + 1) };
        events.emit("wrong-tap", { line: number, range: wide });
        return verdict("wrong");
      }
      const restored = judged.fixed === true;
      found++;
      line.result = restored ? "fixed" : "found";
      line.shown = line.original;
      if (!restored) line.typed = text;
      record(line, restored ? "caught" : "found", restored ? undefined : text);
      if (restored && edit) {
        fixed++;
        time += perFix;
        const range = restoredZone(line.original, edit.start, edit.end - edit.start);
        const rare = isRareFind(edit.difficulty, page.level);
        events.emit("hit", { line: number, range, level: page.level, rare });
      }
      const cleared = typoLines().every((l) => l.result);
      if (cleared) {
        pages++;
        time = Math.min(most, time + perPage);
        events.emit("page-clear", { page: pages });
      }
      return verdict(line.result, cleared);
    },

    /** Move on to a new page, one level harder. */
    nextPage(): HuntPage {
      page = newPage();
      return page;
    },

    /** End the hunt. Typos left on the page count as missed. */
    finish(): HuntResult {
      if (!over) {
        over = true;
        for (const line of typoLines()) if (!line.result) record(line, "missed");
        events.emit("run-end", {});
      }
      return {
        startLevel,
        reached: page.level,
        pages,
        found,
        fixed,
        wrongEdits,
        typos: done,
      };
    },
  };
}
