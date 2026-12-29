/**
 * The ten fruits, each drawn as layers from back to front in a box of 48 by 48. The light comes from
 * the upper left. A layer says what it is painted with, and `ui/Fruit.svelte` mixes the paints from
 * the theme's color for the fruit.
 */
import type { FruitId } from "@typo-hero/core";
import { arc, blob, brush, half, inside, oval, type Dab, type Point } from "./brush";

/**
 * `ink` is the fruit's outline and `leaf-ink` that of its stem and leaves. `skin` is the fruit, lit
 * from one side. On it, `shadow` is the side away from the light, `shade` and `deep` are markings,
 * `glow` is light thrown back, `shine` the light itself, and `blush` a second color. `leaf`,
 * `leaf-shade`, `vein` and `bark` are for what it hung by.
 */
export type Paint =
  | "ink"
  | "skin"
  | "shadow"
  | "shade"
  | "deep"
  | "glow"
  | "shine"
  | "blush"
  | "leaf-ink"
  | "leaf"
  | "leaf-shade"
  | "vein"
  | "bark";
export interface Layer {
  paint: Paint;
  d: string;
  /** It is painted on the skin, and stops at its edge. */
  on?: true;
  /** It is an outline: this wide in all, and moved this far, which makes it thicker in the shade. */
  line?: { width: number; x: number; y: number };
}

// ---- The style, the same for all of them (see docs/draw-a-fruit.md) ----

/** How wide an outline is in the light, and in the shade: a fruit's, and its stem's and leaves'. */
export const OUTLINE = { thin: 1.3, thick: 3.1 };
export const FINE = { thin: 1, thick: 1.9 };
/** Where the shade is, from the light at the upper left. */
const AWAY: Point = [0.6, 0.8];
/** How deep the shadow is at its deepest. */
const SHADOW = 3.4;
/** How wide the window of light is, on a fruit that fills the box. */
const WINDOW = 2.9;
/** How far in from the outline's outer edge the light thrown back is. */
const EDGE = 4.6;

const layer = (paint: Paint, ...d: string[]): Layer => ({ paint, d: d.join("") });

/** Something painted on the skin, which stops at its edge. */
const onSkin = (paint: Paint, ...d: string[]): Layer => ({ ...layer(paint, ...d), on: true });

/** An outline for any shape, which goes behind it. */
const outline = (
  paint: "ink" | "leaf-ink",
  { thin, thick }: { thin: number; thick: number },
  ...d: string[]
): Layer => {
  const move = (thick - thin) / 2;
  return {
    ...layer(paint, ...d),
    line: { width: thin + thick, x: move * AWAY[0], y: move * AWAY[1] },
  };
};

const moved = (points: readonly Point[], by: number): Point[] =>
  points.map(([x, y]) => [x - AWAY[0] * by, y - AWAY[1] * by]);

/** The side of a fruit that the light does not reach. The points are the outline's, as in `skin`. */
function shadow(points: readonly Point[], by = SHADOW): Layer {
  const lit = inside(points, OUTLINE.thin, OUTLINE.thick);
  return onSkin("shadow", blob(points), blob(moved(lit, by)));
}

/** A fruit's skin in its outline. The points are the outline's own outer edge. */
function skin(points: readonly Point[]): Layer[] {
  const d = blob(inside(points, OUTLINE.thin, OUTLINE.thick));
  return [outline("ink", OUTLINE, d), layer("skin", d)];
}

/** The light: a window with a spot under it, and a little thrown back on the far side. */
const light = (window: string, spot: Point, back: string, size = 1): Layer[] => [
  onSkin("glow", back),
  layer("shine", window, blob(oval(spot, [0.95 * size, 1.2 * size], 8))),
];

/** The light on a round fruit. */
function lights([x, y]: Point, [wide, tall]: Point, size = 1): Layer[] {
  const spot = (184 * Math.PI) / 180;
  return light(
    arc([x, y], [wide * 0.68, tall * 0.68], [197, 258], WINDOW * size),
    [x + Math.cos(spot) * wide * 0.68, y + Math.sin(spot) * tall * 0.68],
    arc([x - 0.4, y - 0.5], [wide - EDGE, tall - EDGE], [12, 88], 1.6 * size),
    size,
  );
}

/** A leaf, along its middle from the stem to its tip. */
function leaf(...middle: Dab[]): Layer[] {
  const rib = middle.map(([x, y], i): Dab => [x, y, 1.2 * (1 - i / (middle.length - 1))]);
  const d = brush(middle);
  return [
    outline("leaf-ink", FINE, d),
    layer("leaf", d),
    layer("leaf-shade", half(middle)),
    layer("vein", brush(rib)),
  ];
}

/** A stem, from the fruit up. */
function twig(...dabs: Dab[]): Layer[] {
  const d = brush(dabs);
  return [outline("leaf-ink", FINE, d), layer("bark", d), layer("leaf-shade", half(dabs))];
}

/** Places spread evenly over a ball, as seeds are on a strawberry. `z` is how far each faces us. */
function spread(count: number, turn = 0): [x: number, y: number, z: number][] {
  return Array.from({ length: count }, (_, i): [number, number, number] => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const angle = i * Math.PI * (3 - Math.sqrt(5)) + turn;
    // The ball leans toward us, so its rows do not lie flat.
    const [x, z, lean] = [Math.cos(angle) * r, Math.sin(angle) * r, 0.5];
    return [x, y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean)];
  });
}

// ---- The default five ----

function cherry(): Layer[] {
  const HEART: Point[] = [
    ...([
      [0, -0.84],
      [0.45, -0.98],
      [0.9, -0.6],
      [1, 0.05],
      [0.74, 0.7],
    ] as const),
    ...([
      [0, 1],
      [-0.74, 0.7],
      [-1, 0.05],
      [-0.9, -0.6],
      [-0.45, -0.98],
    ] as const),
  ];
  const one = (x: number, y: number, r: number): Layer[] => {
    const body = HEART.map(([a, b]): Point => [x + a * r, y + b * r]);
    return [
      ...skin(body),
      shadow(body, SHADOW * 0.8),
      onSkin("deep", blob(oval([x, y - r * 0.86], [r * 0.46, r * 0.3], 10))),
      ...lights([x, y + 1.2], [r, r], 0.8),
    ];
  };
  return [
    ...one(35.4, 33.6, 10.9),
    ...twig([35.6, 25, 1.9], [34.6, 17, 1.9], [32.4, 10, 2.1], [29.4, 4.6, 2.8]),
    ...one(13, 35.2, 11.9),
    ...twig([13.4, 25.8, 1.9], [15.6, 18, 1.9], [21, 10.8, 2.1], [29, 4.4, 2.8]),
    ...leaf([30, 4.6, 0], [34, 3.4, 5.4], [39, 4.2, 6.4], [43.4, 6.8, 3.6], [46.4, 10, 0]),
  ];
}

function plum(): Layer[] {
  const body: Point[] = [
    ...([
      [26, 11.2],
      [32.5, 10.4],
      [39.4, 15],
      [42.6, 24],
      [41, 34.4],
    ] as const),
    ...([
      [34.4, 43.2],
      [24, 46.2],
      [13.4, 43],
      [6.8, 34.4],
      [5.6, 24],
      [9.6, 15.2],
      [17.6, 10.4],
    ] as const),
  ];
  return [
    ...skin(body),
    // The crease, with the skin turning into it on one side and out of it on the other.
    onSkin(
      "shade",
      brush([
        [26, 12.4, 0],
        [30, 18, 4],
        [32, 27, 5.4],
        [30, 37, 3.6],
        [25, 45, 0],
      ]),
    ),
    onSkin(
      "deep",
      brush([
        [26, 11.6, 2],
        [28.4, 18, 1.5],
        [29.6, 27, 1.2],
        [28.2, 36, 0.8],
        [24.4, 44, 0],
      ]),
    ),
    shadow(body),
    ...lights([23, 28.4], [18.6, 18]),
    ...twig([26, 12.6, 1.9], [26.4, 8, 1.9], [29, 3.2, 2.8]),
    ...leaf([26, 9, 0], [21.6, 5.6, 5.6], [16, 4.4, 6.6], [11, 5.6, 3.8], [7.4, 8.4, 0]),
  ];
}

function lemon(): Layer[] {
  const body: Point[] = [
    ...([
      [43.6, 12.8],
      [43, 17.4],
      [42.6, 25],
      [38, 33.8],
      [29.6, 40.4],
      [20, 42.8],
    ] as const),
    ...([
      [12.8, 43],
      [7.4, 44.8],
      [2.6, 44.4],
      [1.4, 40],
      [2.8, 34.8],
      [4.2, 28.6],
    ] as const),
    ...([
      [7.4, 21.4],
      [14.6, 14],
      [24, 10.4],
      [32.4, 11],
      [38, 12.4],
    ] as const),
  ];
  const pores: Point[] = [
    ...([
      [21, 34],
      [28, 33.4],
      [33.6, 28],
      [25.6, 27.6],
      [36.6, 21],
      [14, 35.4],
      [30.4, 21.6],
    ] as const),
  ];
  return [
    ...skin(body),
    onSkin("shade", ...pores.map((p) => blob(oval(p, [0.95, 0.7], 6)))),
    shadow(body),
    ...light(
      brush([
        [10.2, 25.6, 0],
        [12.6, 21.4, 2.4],
        [16.4, 17.8, WINDOW],
        [20.6, 15.8, 2],
        [25.4, 14.8, 0],
      ]),
      [9.4, 29],
      brush([
        [17, 38.6, 0],
        [25.6, 37, 1.5],
        [33.2, 31.8, 1.6],
        [37.6, 25, 0],
      ]),
    ),
    ...twig([42.4, 14.4, 2], [44.2, 10.6, 2.4]),
    ...leaf([42.6, 11.6, 0], [39, 8.6, 4.8], [34, 5.6, 6], [29, 4.2, 3.6], [25, 4.4, 0]),
  ];
}

function orange(): Layer[] {
  const [middle, size]: [Point, Point] = [
    [24, 27.4],
    [20.2, 19.4],
  ];
  const pores = spread(120, 0.4)
    .filter(([x, y, z]) => z > 0.25 && x - y > 0.1)
    .map(([x, y, z]) =>
      blob(oval([23.6 + x * 16.8, 26.8 - y * 16], [0.35 + 0.4 * z, 0.35 + 0.3 * z], 5)),
    );
  return [
    ...skin(oval(middle, size)),
    onSkin("shade", ...pores),
    // The hollow at the stem, and its star.
    onSkin("shade", blob(oval([24.4, 12.4], [6.4, 2.8], 8))),
    shadow(oval(middle, size)),
    ...lights(middle, size, 1.1),
    layer("leaf-ink", blob(oval([24.4, 11.8], [3.9, 2], 10, (i) => (i % 2 ? 0.62 : 1.1)))),
    ...twig([24.4, 11.8, 2], [24.2, 8.4, 2], [23.4, 5.4, 2.8]),
    ...leaf([25, 10.4, 0], [29.4, 6.2, 5.8], [35, 4, 7], [40.6, 4, 4.2], [45, 5.8, 0]),
  ];
}

function watermelon(): Layer[] {
  const [middle, size]: [Point, Point] = [
    [24, 28],
    [23.4, 18.8],
  ];
  /** A stripe down the rind, from the stem to where it goes out of sight. */
  const stripe = (around: number, i: number): string => {
    const dabs: Dab[] = [];
    const lean = 0.42;
    for (let down = 0.12; down < 2.7; down += 0.17) {
      // Its edges calm down where the rind turns away, or they would crowd together there.
      const facing =
        Math.cos(down) * Math.sin(lean) + Math.sin(down) * Math.cos(around) * Math.cos(lean);
      const calm = Math.min(Math.max(facing * 1.8, 0), 1);
      const angle = around + 0.045 * calm * Math.sin(down * 7 + i * 2.1);
      const x = Math.sin(down) * Math.sin(angle);
      const near = Math.sin(down) * Math.cos(angle);
      const y = Math.cos(down) * Math.cos(lean) - near * Math.sin(lean);
      // It narrows to the stem, and where the rind turns away.
      const width = 5.2 * Math.sin(down) ** 0.8 * Math.sqrt(Math.max(1 - x * x, 0.06));
      const rough = 0.6 + calm * (0.4 + 0.3 * Math.sin(down * 10 + i * 1.7));
      const dab: Dab = [24 + x * 22, 28 - y * 17.4, width * rough];
      const before = dabs.at(-1);
      // Once it turns to the back it is done, and it runs on past the edge, which cuts it off.
      if (before && down > 1 && dab[1] < before[1] + 1.1) break;
      dabs.push(dab);
    }
    const [[x, y], [endX, endY, width]] = [dabs.at(-2)!, dabs.at(-1)!];
    const on = 6 / Math.hypot(endX - x, endY - y);
    return brush([...dabs, [endX + (endX - x) * on, endY + (endY - y) * on, width]]);
  };
  return [
    ...skin(oval(middle, size)),
    onSkin("deep", ...[-1.42, -0.88, -0.32, 0.24, 0.8, 1.36].map(stripe)),
    shadow(oval(middle, size)),
    ...lights(middle, size, 1.15),
    ...twig(
      [24, 13.4, 3],
      [23.6, 9.6, 2],
      [25.4, 5.6, 1.8],
      [29.6, 4, 1.7],
      [32, 6, 1.2],
      [30.4, 7.6, 0],
    ),
  ];
}

// ---- Hong Kong's five ----

function kumquat(): Layer[] {
  const [middle, size]: [Point, Point] = [
    [24.4, 29.4],
    [16.2, 17.8],
  ];
  const pores = spread(110, 1)
    .filter(([x, y, z]) => z > 0.3 && x - y > 0.15)
    .map(([x, y, z]) =>
      blob(oval([24 + x * 12.6, 28.8 - y * 14.2], [0.3 + 0.4 * z, 0.3 + 0.35 * z], 5)),
    );
  return [
    ...leaf([24, 12.4, 0], [19, 8.4, 5.8], [12.6, 5.4, 7], [7, 4, 4.4], [2.6, 4, 0]),
    ...skin(oval(middle, size)),
    onSkin("shade", ...pores),
    onSkin("shade", blob(oval([24.6, 14.6], [5, 2.2], 8))),
    shadow(oval(middle, size)),
    ...lights(middle, size, 1.05),
    ...leaf([25, 12.4, 0], [29, 7.6, 5.4], [34.6, 4.4, 6.8], [40, 3.2, 4.2], [44.4, 3.8, 0]),
    ...twig([24.6, 14.4, 2.6], [24.6, 11, 2.2], [24, 8, 2.8]),
  ];
}

function lychee(): Layer[] {
  const [middle, size]: [Point, Point] = [
    [24, 28.4],
    [18.8, 18],
  ];
  const bumps = spread(120).filter(([, , z]) => z > 0.05);
  /** A bump: round to us in the middle, and narrow toward the edge, across the way it faces. */
  const bump = ([x, y, z]: readonly number[], grow: number, off = 0): string => {
    const turn = Math.atan2(-y!, x!);
    const [near, wide] = [2.1 * grow * Math.max(z!, 0.3), 2.1 * grow];
    return blob(
      oval([0, 0], [near, wide], 6).map(([a, b]): Point => [
        24 + x! * 17.4 + a * Math.cos(turn) - b * Math.sin(turn) + off,
        28.4 - y! * 16.6 + a * Math.sin(turn) + b * Math.cos(turn) + off,
      ]),
    );
  };
  return [
    ...skin(oval(middle, size, 48, (i) => (i % 2 ? 1.02 : 0.98))),
    // Dark between the bumps, which stand out of it, each with its own light.
    onSkin("shade", blob(oval(middle, size))),
    onSkin("shade", ...bumps.map((b) => bump(b, 1.02, 0.5))),
    onSkin("skin", ...bumps.map((b) => bump(b, 0.9))),
    onSkin("glow", ...bumps.filter(([x, y]) => x - y < 0.9).map((b) => bump(b, 0.42, -0.55))),
    shadow(oval(middle, size)),
    ...lights(middle, size, 0.85),
    ...twig([24.2, 12, 3], [24, 8.4, 1.9], [26.4, 3.6, 2.8]),
    ...leaf([25.4, 7.4, 0], [30, 5.6, 5], [35, 5.8, 6], [39.6, 7.8, 3.6], [43, 10.8, 0]),
  ];
}

function mangosteen(): Layer[] {
  const [middle, size]: [Point, Point] = [
    [24, 29.2],
    [20.4, 17.6],
  ];
  /** One of the four thick, round leaves of its cap, lit along its upper edge. */
  const petal = (points: Point[], fold: Dab[], light: Dab[]): Layer[] => [
    outline("leaf-ink", FINE, blob(inside(points, FINE.thin, FINE.thick))),
    layer("leaf", blob(inside(points, FINE.thin, FINE.thick))),
    layer("leaf-shade", brush(fold)),
    layer("vein", brush(light)),
  ];
  return [
    ...skin(oval(middle, size)),
    // The shadow the cap throws.
    onSkin(
      "deep",
      brush([
        [3, 15, 0],
        [10, 18.6, 9],
        [18, 21.8, 11.4],
        [26, 23.2, 11.4],
        [34, 20, 10],
        [45, 15, 0],
      ]),
    ),
    shadow(oval(middle, size)),
    // The cap covers the usual place of the light, so it falls lower.
    ...light(
      arc(middle, [14.4, 12], [194, 146], WINDOW),
      [14.6, 38.8],
      arc([23.6, 28.7], [20.4 - EDGE, 17.6 - EDGE], [12, 88], 1.6),
    ),
    ...petal(
      [
        [24, 12.6],
        [16.6, 19.6],
        [9, 19.6],
        [5.4, 14.6],
        [9.4, 9.4],
        [17.6, 8],
      ],
      [
        [8, 17.4, 0],
        [14, 18, 2.4],
        [20, 14.6, 0],
      ],
      [
        [8, 13.2, 0],
        [12, 10.8, 1.3],
        [18, 10, 0],
      ],
    ),
    ...petal(
      [
        [24, 12.6],
        [30.4, 8],
        [38.6, 9.4],
        [42.6, 14.6],
        [39, 19.6],
        [31.4, 19.6],
      ],
      [
        [28, 15, 0],
        [35, 18, 2.6],
        [40.8, 15, 0],
      ],
      [
        [31, 10, 0],
        [35.6, 10.6, 1.3],
        [39, 12.8, 0],
      ],
    ),
    ...petal(
      [
        [24, 10.4],
        [30.4, 14],
        [32, 20.4],
        [28.4, 26],
        [20.4, 26.2],
        [16.4, 20.6],
        [17.8, 14],
      ],
      [
        [29.6, 15, 0],
        [29.6, 20.4, 2.8],
        [25, 24.6, 0],
      ],
      [
        [19.8, 16, 0],
        [18.8, 20, 1.5],
        [21, 23.6, 0],
      ],
    ),
    ...twig([24, 13, 5.2], [23.8, 8, 3.6], [23.4, 3.6, 4.8]),
  ];
}

function mango(): Layer[] {
  const body: Point[] = [
    ...([
      [27, 6.8],
      [35.6, 7.2],
      [42.6, 12.4],
      [45.4, 21],
      [43, 30.6],
      [36, 39],
    ] as const),
    ...([
      [26, 44.6],
      [16, 46],
      [9.8, 43.2],
      [6.4, 37.2],
      [3.6, 30.6],
      [3, 22.4],
    ] as const),
    ...([
      [7, 14.4],
      [15, 8.8],
    ] as const),
  ];
  return [
    ...skin(body),
    onSkin("blush", blob(body)),
    shadow(body),
    ...light(
      brush([
        [8.2, 24.6, 0],
        [9.4, 20, 2.4],
        [12.6, 15.8, WINDOW],
        [16.8, 13, 2],
        [21.6, 11.6, 0],
      ]),
      [8.4, 28.2],
      brush([
        [17, 41.4, 0],
        [25.6, 39.8, 1.5],
        [33.6, 34.4, 1.6],
        [38.8, 27, 0],
      ]),
    ),
    ...twig([28.4, 8.8, 2.4], [28.2, 5.4, 2], [27, 2.4, 2.8]),
    ...leaf([28.8, 6.6, 0], [33.4, 3.8, 5], [38.8, 3.4, 6], [43.6, 5.4, 4], [47, 9, 0]),
  ];
}

function durian(): Layer[] {
  const [cx, cy]: Point = [23.6, 27];
  const [across, down]: Point = [17.9, 16.1];
  /** A thorn, by the middle of its foot, its tip, and half its width. Its flanks flare a little into the skin. */
  const thorn = ([x, y]: Point, [tipX, tipY]: Point, w: number) => {
    const length = Math.hypot(tipX - x, tipY - y);
    const [alongX, alongY] = [(tipX - x) / length, (tipY - y) / length];
    /** A place on it: so far along, and so far to its left. */
    const on = (along: number, left: number): Point => [
      x + alongX * along * length + alongY * left * w,
      y + alongY * along * length - alongX * left * w,
    ];
    const say = (along: number, left: number) =>
      on(along, left)
        .map((c) => +c.toFixed(2))
        .join(" ");
    // The light comes from the upper left, so the flank that faces away from it is dark.
    const dark = alongX * 0.8 - alongY * 0.6 > 0 ? -1 : 1;
    /** From the tip down one flank, and back up inside it. */
    const side = (left: number, inner: number) =>
      `M${say(1, 0)}Q${say(0.45, left * 0.42)} ${say(0, left)}Q${say(0.22, left * inner)} ${say(1, 0)}Z`;
    const line = (left: number, width: number) =>
      brush([
        [...on(1.06, 0), 0],
        [...on(0.72, left * 0.2), width],
        [...on(0.36, left * 0.54), width * 0.8],
        [...on(0, left), 0],
      ]);
    /** The half of it on one side of its ridge, on a round foot. */
    const face = (left: number) =>
      `M${say(1, 0)}Q${say(0.45, left * 0.42)} ${say(0, left)}Q${say(-0.3, left * 0.5)} ${say(-0.34, 0)}` +
      `Q${say(0.3, left * -0.16)} ${say(1, 0)}Z`;
    return {
      whole: `M${say(0, 1)}Q${say(0.45, 0.42)} ${say(1, 0)}Q${say(0.45, -0.42)} ${say(0, -1)}Z`,
      dark: side(dark, -0.12),
      light: side(-dark, 0.12),
      faces: { dark: face(dark), light: face(-dark) },
      /** What it throws on the skin beside it. */
      shadow: `M${say(1.05, 0)}Q${say(0.6, dark * 1.05)} ${say(0, dark)}Q${say(0.45, dark * 0.42)} ${say(1.05, 0)}Z`,
      lines: line(dark, 1) + line(-dark, 0.45),
    };
  };

  /** The thorns seen from the side, all around. */
  const SPIKES = 15;
  const rim = Array.from({ length: SPIKES }, (_, i) => {
    const turn = ((i + 0.4) / SPIKES) * 2 * Math.PI;
    const lean = turn + 0.05 * Math.sin(i * 2.3);
    const reach = 1.2 + 0.03 * Math.sin(i * 3.7);
    const at = (angle: number, r: number): Point => [
      cx + Math.cos(angle) * across * r,
      cy + Math.sin(angle) * down * r,
    ];
    return thorn(at(turn, 0.88), at(lean, reach), 3.6);
  });

  /**
   * The thorns that face us, in rings around the stem, which leans toward us. Each stands between
   * two of the ring above, and points a little away from the stem.
   */
  const LEAN = 0.62;
  const see = ([x, y, z]: readonly [number, number, number]) => ({
    x: cx + x * across,
    y: cy - (y * Math.cos(LEAN) - z * Math.sin(LEAN)) * down,
    near: y * Math.sin(LEAN) + z * Math.cos(LEAN),
  });
  const rings = [2.35, 1.93, 1.51, 1.09, 0.67].map((from, ring) => {
    const count = Math.round((Math.sin(from) * 2 * Math.PI) / 0.5);
    return Array.from({ length: count }, (_, i) => {
      const angle = ((i + (ring % 2) / 2) / count) * 2 * Math.PI + 0.06 * Math.sin(i * 2.7 + ring);
      const [sin, cos] = [Math.sin(from), Math.cos(from)];
      const [side, front] = [Math.sin(angle), Math.cos(angle)];
      const foot = see([sin * side, cos, sin * front]);
      const out = 1.17 + 0.03 * Math.sin(i * 1.9 + ring);
      const tip = see([
        (sin * out + cos * 0.2) * side,
        cos * out - sin * 0.2,
        (sin * out + cos * 0.2) * front,
      ]);
      return { foot, tip };
    })
      .filter(({ foot, tip }) => {
        const reach = Math.hypot((tip.x - cx) / across, (tip.y - cy) / down);
        // One under the light would only blur both.
        const lit = [
          [0.46, 0.5],
          [0.74, 0.04],
        ].some(([x, y]) => Math.hypot(foot.x - cx + across * x!, foot.y - cy + down * y!) < 5);
        return foot.near > 0.2 && reach < 1.02 && !lit;
      })
      .map(({ foot, tip }) => {
        const [a, b]: [Point, Point] = [
          [foot.x, foot.y],
          [tip.x, tip.y],
        ];
        return thorn(a, b, 2.9 + 0.6 * foot.near);
      });
  });
  const whole = [blob(oval([cx, cy], [across * 0.94, down * 0.94])), ...rim.map((t) => t.whole)];
  return [
    ...twig([23.8, 12, 4.6], [23.6, 7, 3.6], [23, 3.4, 4.6]),
    outline("ink", OUTLINE, ...whole),
    layer("skin", ...whole),
    layer("shade", ...rim.map((t) => t.dark)),
    layer("glow", ...rim.map((t) => t.light)),
    ...rings
      .filter((ring) => ring.length)
      .flatMap((ring) => [
        layer("shade", ...ring.map((t) => t.shadow)),
        layer("glow", ...ring.map((t) => t.faces.light)),
        layer("shade", ...ring.map((t) => t.faces.dark)),
        layer("deep", ...ring.map((t) => t.lines)),
      ]),
    // The shadow reaches out over the thorns around it.
    onSkin(
      "shadow",
      blob(oval([cx, cy], [across * 1.6, down * 1.6])),
      blob(moved(oval([cx, cy], [across * 1.12, down * 1.12]), SHADOW * 1.2)),
    ),
    ...lights([cx, cy], [across * 1.08, down * 1.08]),
  ];
}

const DRAW: Record<FruitId, () => Layer[]> = {
  ...{ cherry, plum, lemon, orange, watermelon },
  ...{ kumquat, lychee, mangosteen, mango, durian },
};
const drawn = new Map<FruitId, readonly Layer[]>();

/** A fruit's drawing. Each is worked out once, when it is first needed. */
export function fruitArt(fruit: FruitId): readonly Layer[] {
  const art = drawn.get(fruit) ?? DRAW[fruit]();
  drawn.set(fruit, art);
  return art;
}
