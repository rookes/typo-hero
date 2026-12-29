/**
 * A spray of juice, as particles: fine specks fly off some boxes and swirl into one point, where
 * they burst as something takes their place. Each is worked out from the time alone, so whoever
 * draws it can hurry it, hold it or skip ahead.
 */
import type { Box } from "./marking";

interface Place {
  x: number;
  y: number;
}

/** How it goes, in milliseconds and pixels. */
export const SPRAY = {
  specks: 170,
  /** How far apart the first and the last set off, and how long each is on its way. */
  spread: 260,
  trip: [440, 640],
  /** How far they are thrown before they are drawn in. */
  thrown: [14, 70],
  size: [0.7, 2.1],
  /** How far back a speck's streak reaches. */
  streak: 38,
  burst: { specks: 60, takes: [320, 620], reach: [0.45, 1.05] },
} as const;

/** One speck at a moment: a streak that ends where it is. */
export interface Speck {
  from: Place;
  to: Place;
  size: number;
  opacity: number;
  /** Some catch the light. */
  bright: boolean;
}

interface Aim {
  from: readonly Box[];
  to: Place;
  /** When it bursts, and how wide what it turns into is. */
  bursts: number;
  width: number;
  random?: () => number;
}

/** Where all the specks are, by the time since the first set off. */
export function spray({ from, to, bursts, width, random = Math.random }: Aim) {
  const between = ([lo, hi]: readonly [number, number]) => lo + random() * (hi - lo);
  type Path = (part: number) => Place;
  const drawnIn = Array.from({ length: from.length ? SPRAY.specks : 0 }, (_, i) => {
    const box = from[i % from.length]!;
    const start = {
      x: between([box.left, box.right]),
      y: between([box.top, box.bottom]),
    };
    const angle = random() * 2 * Math.PI;
    const thrown = between(SPRAY.thrown);
    const swirl = between([0.25, 1.1]);
    const path: Path = (part) => {
      const out = thrown * (1 - (1 - part) ** 3);
      const x = start.x + Math.cos(angle) * out - to.x;
      const y = start.y + Math.sin(angle) * out - to.y;
      // Slowly at first, then all at once, turning as it goes.
      const left = 1 - part ** 2.6;
      const turn = swirl * (1 - left);
      return {
        x: to.x + (x * Math.cos(turn) - y * Math.sin(turn)) * left,
        y: to.y + (x * Math.sin(turn) + y * Math.cos(turn)) * left,
      };
    };
    const starts = random() * SPRAY.spread;
    const opacity = (part: number) => Math.min(1, part * 8, (1 - part) * 6);
    return { path, starts, takes: between(SPRAY.trip), size: between(SPRAY.size), opacity };
  });
  const { burst } = SPRAY;
  const thrownOut = Array.from({ length: from.length ? burst.specks : 0 }, () => {
    const angle = random() * 2 * Math.PI;
    const reach = between(burst.reach) * width;
    const path: Path = (part) => {
      const out = reach * (0.2 + 0.8 * (1 - (1 - part) ** 3));
      // It falls a little, as drops do.
      return {
        x: to.x + Math.cos(angle) * out,
        y: to.y + Math.sin(angle) * out + 0.16 * width * part ** 2,
      };
    };
    const opacity = (part: number) => 1 - part ** 2;
    return {
      path,
      starts: bursts,
      takes: between(burst.takes),
      size: between(SPRAY.size),
      opacity,
    };
  });
  const all = [...drawnIn, ...thrownOut].map((speck) => ({ ...speck, bright: random() < 0.3 }));

  return (time: number): Speck[] =>
    all.flatMap(({ starts, takes, size, path, opacity, bright }) => {
      const part = (time - starts) / takes;
      if (part <= 0 || part >= 1) return [];
      const before = Math.max(0, part - SPRAY.streak / takes);
      return [{ from: path(before), to: path(part), size, opacity: opacity(part), bright }];
    });
}
