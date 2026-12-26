/**
 * How the Plain theme decorates the parts the screens mark with `data-part`.
 * Layout belongs to the screens; this adds backdrops, glows, the subtitle plate and type,
 * and the marks on found and missed words.
 */

/** A small seeded random source, so the splotch shapes are the same on every visit. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A juice splotch as an SVG image, for masking the color under a found word: a wide blob
 * with a ragged edge and a couple of drops beside it. Its box is 100 by 50.
 */
export function splotchSvg(seed: number): string {
  const rng = seeded(seed);
  const range = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const points: [number, number][] = [];
  const count = 22;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 2 * Math.PI;
    const k = 1 + range(-0.07, 0.07) + (i % 5 === 0 ? range(0, 0.12) : 0);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    points.push([
      50 + Math.sign(cos) * Math.abs(cos) ** 0.6 * 40 * k,
      25 + Math.sign(sin) * Math.abs(sin) ** 0.6 * 17 * k,
    ]);
  }
  const at = (i: number) => points[(i + count) % count]!;
  const f = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  let d = `M${f(at(0))}`;
  for (let i = 0; i < count; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${f([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${f(p2)}`;
  }
  const drops = [
    [range(4, 9), range(7, 13), range(2.6, 3.8)],
    [range(89, 95), range(37, 44), range(3, 4.4)],
    [range(68, 80), range(2.5, 5), range(1.8, 2.6)],
  ]
    .map(
      ([x, y, r]) => `<circle cx="${x!.toFixed(1)}" cy="${y!.toFixed(1)}" r="${r!.toFixed(1)}"/>`,
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50" preserveAspectRatio="none"><path d="${d}Z"/>${drops}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const splotches = [1, 2, 3].map(splotchSvg);

export const decorations = /* css */ `
/* The juice in play: the page's fruit (the last one caught), or a found word's own. */
@property --th-plain-juice {
  syntax: "<color>";
  inherits: true;
  initial-value: #ffbf3c;
}
:root {
  --th-plain-juice: var(--th-accent);
  --th-plain-on-juice: var(--th-on-accent);
}
${[1, 2, 3, 4, 5]
  .map(
    (n) =>
      `[data-level="${n}"] { --th-plain-juice: var(--th-level-${n}); --th-plain-on-juice: var(--th-on-level-${n}); }`,
  )
  .join("\n")}

${[1, 2, 3, 4, 5, 6]
  .map(
    (n) =>
      `[data-tone="${n}"] { --th-plain-juice: var(--th-tone-${n}); --th-plain-on-juice: #15121c; }`,
  )
  .join("\n")}

/* On the title screen the dots drift, and a tapped fruit tints them and the page. */
@property --th-plain-heat {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}
@property --th-plain-fruit {
  syntax: "<color>";
  inherits: true;
  initial-value: #ffbf3c;
}
[data-part="screen"] {
  background-color: var(--th-bg);
  background-image:
    radial-gradient(
      circle at 1px 1px,
      color-mix(
          in oklab,
          var(--th-plain-fruit) calc(var(--th-plain-heat, 0) * 70%),
          color-mix(in oklab, var(--th-text) 14%, transparent)
        )
        1.2px,
      transparent 0
    ),
    linear-gradient(
      color-mix(in oklab, var(--th-plain-fruit) calc(var(--th-plain-heat, 0) * 14%), transparent),
      color-mix(in oklab, var(--th-plain-fruit) calc(var(--th-plain-heat, 0) * 14%), transparent)
    );
  background-size: 26px 26px, auto;
  background-position: var(--th-plain-dx, 0px) var(--th-plain-dy, 0px), 0 0;
  transition: --th-plain-heat 900ms ease-out, --th-plain-fruit 500ms ease-out;
}

/* A slow glow of all five fruit colors behind the title. */
[data-part="title"] {
  position: relative;
  isolation: isolate;
}
[data-part="title"]::before {
  content: "";
  position: absolute;
  inset: -30% -12%;
  z-index: -1;
  border-radius: 50%;
  background: conic-gradient(
    var(--th-level-1), var(--th-level-2), var(--th-level-3),
    var(--th-level-4), var(--th-level-5), var(--th-level-1)
  );
  filter: blur(64px);
  opacity: 0.3;
  animation: th-plain-turn 24s linear infinite;
  pointer-events: none;
}
@keyframes th-plain-turn {
  to { transform: rotate(1turn); }
}

/*
 * Subtitles are bold and a little widely spaced, on a dark plate, so they read the same
 * over any picture. The line holds its own drawing layer, so juice can splat behind its
 * words but above its plate. Each word is one box, so it hops and shakes as a whole.
 */
:where([data-part="subtitle"]) {
  position: relative;
  isolation: isolate;
}
[data-part="subtitle"] {
  font-family: var(--th-font-subtitle);
  font-weight: 700;
  word-spacing: 0.1em;
  color: #ffffff;
  background: rgb(12 10 18 / 0.88);
  border-radius: calc(var(--th-radius) * 0.6);
}
[data-part="subtitle"] [data-i] {
  position: relative;
}
[data-part="subtitle"] [data-word] {
  position: relative;
  display: inline-block;
  word-spacing: normal;
}

/* A found word sits on a splotch of juice for as long as its line shows. */
[data-part="subtitle"] [data-word][data-mark="found"] {
  color: var(--th-plain-on-juice);
}
[data-part="subtitle"] [data-word][data-mark="found"]::before {
  content: "";
  position: absolute;
  inset: -0.3em -0.55em;
  z-index: -1;
  background: var(--th-plain-juice);
  mask: ${splotches[0]} center / 100% 100% no-repeat;
  pointer-events: none;
}
[data-part="subtitle"] [data-word][data-mark="found"]:nth-of-type(3n + 1)::before {
  mask-image: ${splotches[1]};
}
[data-part="subtitle"] [data-word][data-mark="found"]:nth-of-type(3n + 2)::before {
  mask-image: ${splotches[2]};
}
/* A missed word is left dry, in slate, with a wavy line under it. */
[data-part="subtitle"] [data-word][data-mark="missed"] {
  color: #9fb2d8;
  text-decoration: underline wavy #9fb2d8 2px;
  text-underline-offset: 0.25em;
}

/*
 * The picture area is a dark stage in both schemes, lit from above by the last fruit
 * caught. The glow flares on a catch and shakes at the frenzy; the words never move.
 */
[data-part="media"] {
  border-radius: var(--th-radius);
  background: #0c0a12;
  color: #ffffff;
  box-shadow: var(--th-shadow);
}
[data-part="media"]::before {
  content: "";
  position: absolute;
  inset: -20%;
  background: radial-gradient(
    ellipse at 50% 30%,
    color-mix(in oklab, var(--th-plain-juice) 34%, transparent),
    transparent 60%
  );
  pointer-events: none;
}

/*
 * Last Word is a street at night. Each particle is a neon sign in its tone's color, and the
 * haze over the street takes the color of the sign lit last.
 */
[data-scene="last-word"] [data-part="screen"] {
  background-color: #0f0c1a;
  background-image:
    radial-gradient(60rem 26rem at 50% -8rem, color-mix(in oklab, var(--th-plain-juice) 26%, transparent), transparent 70%),
    radial-gradient(30rem 40rem at -10rem 70%, color-mix(in oklab, var(--th-tone-6) 13%, transparent), transparent 70%),
    radial-gradient(30rem 40rem at calc(100% + 10rem) 60%, color-mix(in oklab, var(--th-tone-4) 13%, transparent), transparent 70%);
  background-size: auto;
  background-position: 0 0;
}
/* The plate is as dark as the night, so it gets an edge. */
[data-scene="last-word"] [data-part="subtitle"] {
  background: #17131f;
  box-shadow: inset 0 0 0 2px rgb(255 255 255 / 0.12);
}
[data-part="sign"][data-lit="on"] [data-tone] {
  color: color-mix(in oklab, var(--th-plain-juice) 72%, white);
  text-shadow:
    0 0 0.06em var(--th-plain-juice),
    0 0 0.3em var(--th-plain-juice),
    0 0 0.8em color-mix(in oklab, var(--th-plain-juice) 60%, transparent);
}
[data-part="sign"][data-lit="on"] [data-tone] svg {
  filter: drop-shadow(0 0 0.16em var(--th-plain-juice));
}

@media (prefers-reduced-motion: reduce) {
  [data-part="title"]::before { animation: none; }
}
`;
