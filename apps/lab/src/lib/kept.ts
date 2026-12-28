/**
 * What the lab remembers on this device. The game is served from the same address, so the lab
 * keeps everything under a name of its own and never touches the game's.
 */
export interface Kept {
  /** The language last worked on, by id. */
  language?: string;
  /** By language: the style's id, or null for none. */
  styles?: Record<string, string | null>;
  /** By language: what differs from the pack (see ./saved). */
  changes?: Record<string, unknown>;
  /** By language: the lines in the Lines view. */
  lines?: Record<string, string>;
  /** By language: the typo in the Typo view. */
  typos?: Record<string, { right: string; typo: string }>;
}

const NAME = "typo-hero-lab";

export function loadKept(): Kept {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(NAME) ?? "{}");
    if (typeof data !== "object" || data == null || Array.isArray(data)) return {};
    // Each field is an object by language; anything else is dropped.
    const { language, ...rest } = data as Record<string, unknown>;
    const fields = Object.entries(rest).filter(([, v]) => typeof v === "object" && v != null);
    return { ...(typeof language === "string" && { language }), ...Object.fromEntries(fields) };
  } catch {
    return {};
  }
}

export function keep(kept: Kept): void {
  try {
    localStorage.setItem(NAME, JSON.stringify(kept));
  } catch {
    // Nothing is kept when storage is full or off; the lab works the same.
  }
}
