/**
 * How the Plain theme decorates the parts the screens mark with `data-part`.
 * Layout belongs to the screens; this adds only backdrops, glows and the subtitle plate.
 */
export const decorations = /* css */ `
[data-part="screen"] {
  background-color: var(--th-bg);
  background-image: radial-gradient(
    circle at 1px 1px,
    color-mix(in oklab, var(--th-text) 14%, transparent) 1.2px,
    transparent 0
  );
  background-size: 26px 26px;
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
 * Subtitles sit on a dark plate, so they read the same over any picture. The line holds its
 * own drawing layer, so juice can splat behind its words but above its plate; its letters
 * can hop and shiver without changing how the line wraps.
 */
:where([data-part="subtitle"]) {
  position: relative;
  isolation: isolate;
}
[data-part="subtitle"] [data-i] {
  position: relative;
}
[data-part="subtitle"] {
  font-family: var(--th-font-subtitle);
  color: #ffffff;
  background: rgb(12 10 18 / 0.88);
  border-radius: calc(var(--th-radius) * 0.6);
}

/* The picture area is dark in both schemes, like a screen. */
[data-part="media"] {
  border-radius: var(--th-radius);
  background: light-dark(#2a2338, #0c0a12);
  color: #ffffff;
}

@media (prefers-reduced-motion: reduce) {
  [data-part="title"]::before { animation: none; }
}
`;
