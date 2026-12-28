/**
 * The share image: a small card with the result and a row of juice splotches per clip or
 * fruit, drawn on a canvas so it looks the same in every app it is pasted into (emoji
 * squares do not). `shareLayout` places everything and is pure, so it can be tested;
 * `drawShare` paints it in the theme's colors and fonts, and `sendImage` shares, copies or
 * saves it.
 */
import { TONE_TOKENS, type Level } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { app, type AppSetup, type SharedResults } from "./app";
import type { Mark } from "./cards";
import type { Report } from "./results";
import { hungSign, splotch } from "./splotch";

/** The card's width in CSS pixels; it is drawn at twice that for sharp screens. */
export const WIDTH = 480;
const PAD = 24;
const BAND = 52;
const BADGE = 104;
const MARK = 32;
const STEP = 34;
/** Signs are narrower than splotches, so a round of them fits on one row. */
const SIGN_STEP = 28;
const ROW_GAP = 2;
const COUNT = 44;
/** The headline's largest size, shrunk until it fits inside the badge. */
const HEADLINE = 34;

/** The fonts, by role. `family` is the theme's font for that role. */
export const fonts = {
  brand: (family: string) => `800 22px ${family}`,
  kicker: (family: string) => `700 13px ${family}`,
  headline: (family: string, size: number) => `800 ${size}px ${family}`,
  title: (family: string) => `800 24px ${family}`,
  line: (family: string) => `400 15px ${family}`,
  label: (family: string) => `700 15px ${family}`,
  small: (family: string) => `400 13px ${family}`,
};

/** Text at a spot: `y` is the baseline; `align` says which end `x` is. */
export interface Placed {
  x: number;
  y: number;
  text: string;
  font: string;
  align: "left" | "right" | "center";
}

/** One splotch, its top left corner and size. */
export interface PlacedMark {
  x: number;
  y: number;
  size: number;
  seed: number;
  level: Level | null;
  /** A neon color for a mark with no fruit. It says nothing: see `shareLayout`. */
  tone?: number;
  mark: Mark;
}

/** Where everything goes, in CSS pixels. */
export interface ShareLayout {
  width: number;
  height: number;
  /** The fruit whose color the band takes, or null for the badge's neon, or the accent. */
  level: Level | null;
  band: number;
  badge: PlacedMark;
  rule: number;
  texts: (Placed & { role: "on-level" | "text" | "muted" })[];
  marks: PlacedMark[];
}

/** Measures a text's width in a font. */
export type Measure = (text: string, font: string) => number;

/** The neon color of the band and the badge. */
const NEON = 6;

/**
 * Lay out the share card for a report. The signs of Last Word take the neon colors in turn,
 * not their tones': a shared daily must not give its answers away. `site` is the address printed at the foot, and
 * `heading` and `body` are the theme's font families.
 */
export function shareLayout(
  report: Report,
  {
    measure,
    site,
    heading,
    body,
  }: { measure: Measure; site: string; heading: string; body: string },
): ShareLayout {
  const neon = !!report.particles;
  const step = neon ? SIGN_STEP : STEP;
  const texts: ShareLayout["texts"] = [];
  const marks: PlacedMark[] = [];
  const right = WIDTH - PAD;

  // The band: the name on the left, the mode (or daily climb) on the right.
  const middle = BAND / 2 + 7;
  texts.push({
    role: "on-level",
    x: PAD,
    y: middle,
    text: m.app_name(),
    font: fonts.brand(heading),
    align: "left",
  });
  texts.push({
    role: "on-level",
    x: right,
    y: middle - 1,
    text: report.kicker.toUpperCase(),
    font: fonts.kicker(heading),
    align: "right",
  });

  // The headline on a big splotch, with the title and the counts beside it.
  const top = BAND + 18;
  const badge: PlacedMark = {
    x: PAD - 8,
    y: top - 6,
    size: BADGE,
    seed: 100 + (report.level ?? 0),
    level: report.level,
    ...(neon && { tone: NEON }),
    mark: "caught",
  };
  let size = HEADLINE;
  while (size > 16 && measure(report.headline, fonts.headline(heading, size)) > BADGE * 0.5)
    size -= 2;
  texts.push({
    role: "on-level",
    x: badge.x + BADGE / 2,
    y: badge.y + BADGE / 2 + size * 0.36,
    text: report.headline,
    font: fonts.headline(heading, size),
    align: "center",
  });
  const beside = badge.x + BADGE + 12;
  const room = right - beside;
  texts.push({
    role: "text",
    x: beside,
    y: top + 32,
    text: fit(report.title, fonts.title(heading), room, measure),
    font: fonts.title(heading),
    align: "left",
  });
  const counts = report.stats.map((s) => `${s.label} ${s.value}`);
  while (counts.length > 1 && measure(counts.join(" · "), fonts.line(body)) > room) counts.pop();
  texts.push({
    role: "muted",
    x: beside,
    y: top + 58,
    text: fit(counts.join(" · "), fonts.line(body), room, measure),
    font: fonts.line(body),
    align: "left",
  });

  // A row of splotches per clip or fruit, wrapping when there are many.
  let y = top + BADGE - 4;
  const labelWidth =
    Math.max(0, ...report.rows.map((r) => measure(r.label, fonts.label(heading)))) + 14;
  const first = PAD + labelWidth;
  const perLine = Math.max(1, Math.floor((right - COUNT - first + step - MARK) / step));
  let i = 0;
  for (const row of report.rows) {
    const lines = Math.max(1, Math.ceil(row.cards.length / perLine));
    const baseline = y + MARK / 2 + 5;
    texts.push({
      role: "text",
      x: PAD,
      y: baseline,
      text: row.label,
      font: fonts.label(heading),
      align: "left",
    });
    const caught = row.cards.filter((c) => c.mark === "caught").length;
    texts.push({
      role: "muted",
      x: right,
      y: baseline,
      text: `${caught}/${row.cards.length}`,
      font: fonts.small(body),
      align: "right",
    });
    row.cards.forEach((card, k) => {
      marks.push({
        x: first + (k % perLine) * step,
        y: y + Math.floor(k / perLine) * STEP,
        size: MARK,
        seed: i,
        level: card.level,
        ...(neon && { tone: (i % TONE_TOKENS.length) + 1 }),
        mark: card.mark,
      });
      i++;
    });
    y += lines * STEP + ROW_GAP;
  }

  // The foot: mistakes on the left, where to play on the right.
  const rule = y + 8;
  const foot = rule + 24;
  const siteWidth = measure(site, fonts.small(body));
  texts.push({
    role: "muted",
    x: PAD,
    y: foot,
    text: fit(
      [report.setting, report.note].filter(Boolean).join(" · "),
      fonts.small(body),
      right - PAD - siteWidth - 16,
      measure,
    ),
    font: fonts.small(body),
    align: "left",
  });
  texts.push({
    role: "muted",
    x: right,
    y: foot,
    text: site,
    font: fonts.small(body),
    align: "right",
  });

  return {
    width: WIDTH,
    height: foot + 16,
    level: report.level,
    band: BAND,
    badge,
    rule,
    texts,
    marks,
  };
}

/** Shorten a text with an ellipsis until it fits. */
function fit(text: string, font: string, room: number, measure: Measure): string {
  if (measure(text, font) <= room) return text;
  let cut = text;
  while (cut.length > 1 && measure(`${cut}…`, font) > room) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** The theme's colors and fonts, read from the page in one scheme. */
function themeOf(doc: Document, scheme: "light" | "dark") {
  const probe = doc.createElement("span");
  probe.style.colorScheme = scheme;
  probe.hidden = true;
  doc.body.append(probe);
  const read = (token: string) => {
    probe.style.color = `var(${token})`;
    return getComputedStyle(probe).color;
  };
  const family = (token: string) => {
    probe.style.fontFamily = `var(${token})`;
    return getComputedStyle(probe).fontFamily;
  };
  const theme = {
    bg: read("--th-bg"),
    surface: read("--th-surface"),
    text: read("--th-text"),
    muted: read("--th-muted"),
    line: read("--th-line"),
    levels: ([1, 2, 3, 4, 5] as Level[]).map((l) => read(`--th-level-${l}`)),
    onLevels: ([1, 2, 3, 4, 5] as Level[]).map((l) => read(`--th-on-level-${l}`)),
    tones: TONE_TOKENS.map((token) => read(`${token}, var(--th-accent)`)),
    accent: read("--th-accent"),
    onAccent: read("--th-on-accent"),
    heading: family("--th-font-heading"),
    body: family("--th-font"),
  };
  probe.remove();
  return theme;
}

type ThemeColors = ReturnType<typeof themeOf>;
const juiceOf = (theme: ThemeColors, level: Level | null, tone = 0) =>
  level ? theme.levels[level - 1]! : (theme.tones[tone - 1] ?? theme.accent);
const onJuiceOf = (theme: ThemeColors, level: Level | null) =>
  level ? theme.onLevels[level - 1]! : theme.onAccent;

/** The address an app is served from, given its page's: "rookes.github.io/typo-hero", say. */
export function siteOf(page: string) {
  return new URL(".", page).href.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

/** Paint the share card for a report, at twice its size. */
export async function drawShare(
  report: Report,
  doc: Document = document,
): Promise<HTMLCanvasElement> {
  // Neon shows at night.
  const theme = themeOf(doc, report.particles ? "dark" : "light");
  await Promise.all(
    [fonts.brand(theme.heading), fonts.kicker(theme.heading), fonts.line(theme.body)].map((f) =>
      doc.fonts.load(f).catch(() => []),
    ),
  );
  const canvas = doc.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const measure: Measure = (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const site = app().site ?? siteOf(doc.location.href);
  const layout = shareLayout(report, { measure, site, heading: theme.heading, body: theme.body });
  const scale = 2;
  canvas.width = layout.width * scale;
  canvas.height = layout.height * scale;
  ctx.scale(scale, scale);

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = juiceOf(theme, layout.level, layout.badge.tone);
  ctx.fillRect(0, 0, layout.width, layout.band);
  ctx.fillStyle = "rgb(0 0 0 / 0.18)";
  ctx.fillRect(0, layout.band - 3, layout.width, 3);

  for (const mark of [layout.badge, ...layout.marks]) drawMark(ctx, mark, theme);

  ctx.strokeStyle = theme.line;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD, layout.rule + 0.5);
  ctx.lineTo(layout.width - PAD, layout.rule + 0.5);
  ctx.stroke();
  ctx.globalAlpha = 1;

  for (const t of layout.texts) {
    ctx.font = t.font;
    ctx.textAlign = t.align;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle =
      t.role === "on-level"
        ? onJuiceOf(theme, layout.level)
        : t.role === "muted"
          ? theme.muted
          : theme.text;
    ctx.fillText(t.text, t.x, t.y);
  }
  return canvas;
}

/** One splotch: full when caught, half full when found, a dry dashed outline when missed. */
function drawMark(ctx: CanvasRenderingContext2D, mark: PlacedMark, theme: ThemeColors) {
  const shape = mark.tone ? hungSign(mark.size, mark.size > MARK) : splotch(mark.seed, mark.size);
  // The drops are filled but not outlined; a dry splotch has no drops.
  const path = new Path2D(shape.path);
  const body = new Path2D(shape.body);
  const juice = juiceOf(theme, mark.level, mark.tone);
  ctx.save();
  ctx.translate(mark.x, mark.y);
  if (mark.tone && mark.mark === "caught") {
    ctx.shadowColor = juice;
    ctx.shadowBlur = mark.size / 2;
  }
  ctx.lineWidth = Math.min(2.5, Math.max(1.25, mark.size / 22));
  ctx.lineJoin = "round";
  if (mark.mark === "missed") {
    ctx.fillStyle = theme.surface;
    ctx.fill(body);
    ctx.setLineDash([3, 2.5]);
    ctx.strokeStyle = theme.line;
    ctx.stroke(body);
  } else {
    if (mark.mark === "found") {
      ctx.fillStyle = theme.surface;
      ctx.fill(path);
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = juice;
      ctx.fill(path);
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, mark.size / 2, mark.size);
      ctx.clip();
    }
    ctx.fillStyle = juice;
    ctx.fill(path);
    if (mark.mark === "found") ctx.restore();
    ctx.shadowBlur = 0;
    // A darker edge: the juice's own color under a little black.
    ctx.strokeStyle = juice;
    ctx.stroke(body);
    ctx.strokeStyle = "rgb(0 0 0 / 0.42)";
    ctx.stroke(body);
    if (mark.mark === "caught") {
      ctx.fillStyle = "rgb(255 255 255 / 0.55)";
      ctx.beginPath();
      ctx.ellipse(
        shape.shine.x,
        shape.shine.y,
        shape.shine.r * 1.3,
        shape.shine.r * 0.8,
        -0.6,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A canvas as a PNG. */
export const pngOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("No image"))), "image/png"),
  );

/** Whether this device shares images through its share sheet (phones and tablets). */
export function canShareImage(blob: Blob): boolean {
  if (!matchMedia("(pointer: coarse)").matches || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File([blob], "typo-hero.png", { type: "image/png" })] });
}

/** What happened to the image. */
export type Sent = "shared" | "copied" | "saved" | "cancelled";

/**
 * Send the image on its way: the share sheet on phones, the clipboard elsewhere, and a
 * download when the clipboard is blocked.
 */
export async function sendImage(blob: Blob, name: string): Promise<Sent> {
  const file = new File([blob], `${name}.png`, { type: "image/png" });
  if (canShareImage(blob)) {
    try {
      await navigator.share({ files: [file], title: m.app_name() });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return "copied";
  } catch {
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return "saved";
  }
}

/** Whether sharing sends the results somewhere, through the app or a share sheet, not a copy. */
export const sharesAway = (blob: Blob, { share }: Pick<AppSetup, "share"> = app()) =>
  !!share || canShareImage(blob);

/** Share results the app's own way, if it has one that works, or as the device can. */
export async function sendResults(
  results: SharedResults,
  name: string,
  { share }: Pick<AppSetup, "share"> = app(),
): Promise<Sent> {
  if (share) {
    try {
      await share(results);
      return "shared";
    } catch {
      // The app could not share them, so the device does.
    }
  }
  return sendImage(results.image, name);
}
