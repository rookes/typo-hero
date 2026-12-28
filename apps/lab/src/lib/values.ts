/**
 * The pack's settings that are plain numbers, such as its reading speeds. The core lists and
 * describes them (`packSettings`), so whatever it adds there shows up here by itself.
 */
import { type GamePack, packSettings, type PackSettings } from "@typo-hero/core";

/** Numbers by name. Some settings are a few numbers, such as an easy and a hard end. */
export type Values = Record<string, number | number[]>;

/** The parts of a pack that hold such settings, by the pack's own field names. */
export const FIELDS: Readonly<Record<string, PackSettings>> = packSettings;

const copy = (value: number | readonly number[]) =>
  typeof value === "number" ? value : [...value];

/** A field of a pack as it is written, with everything in it. */
export const fieldOf = (pack: GamePack, field: string): Readonly<Record<string, unknown>> | null =>
  (pack[field as keyof GamePack] as Record<string, unknown> | undefined) ?? null;

/**
 * A field's settings as the pack has them, in the order listed, defaults and all. Null when the
 * pack leaves out one that has no default, so it does without the whole field.
 */
export function valuesOf(pack: GamePack, field: string): Values | null {
  const given = fieldOf(pack, field);
  const values: Values = {};
  for (const [key, { value }] of Object.entries(FIELDS[field]!.settings)) {
    const found = (given?.[key] ?? value) as number | readonly number[] | null;
    if (found == null) return null;
    values[key] = copy(found);
  }
  return values;
}

export const sameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** The settings that differ from others of the same field, or null when none does. */
export function differing(values: Values, from: Readonly<Record<string, unknown>>): Values | null {
  const changed = Object.entries(values).filter(([key, value]) => !sameValue(value, from[key]));
  return changed.length ? Object.fromEntries(changed) : null;
}

/** The settings that are not at their defaults, as a pack would write them. */
export const written = (values: Values, field: string): Values =>
  differing(
    values,
    Object.fromEntries(Object.entries(FIELDS[field]!.settings).map(([key, s]) => [key, s.value])),
  ) ?? {};

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Whether a value has the shape of another: a number, or as many numbers. */
export const fits = (value: unknown, like: number | number[] | undefined): value is number =>
  Array.isArray(like)
    ? Array.isArray(value) && value.length === like.length && value.every(isNumber)
    : like !== undefined && isNumber(value);
