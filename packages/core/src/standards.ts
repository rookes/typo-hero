/**
 * Standards in use: deciding whether two lines count as the same under a subtitle standard.
 * Each word is rewritten to one chosen form of its variant group, when the standard treats
 * the group's forms as the same, and the results are compared. See DESIGN.md, Standards.
 */
import type { Segmenter } from "./api/language";
import type { Standard, StandardRules, StandardView } from "./api/standard";
import type { Lexicon, VariantGroup } from "./lexicon";
import { matchCase } from "./rulekit";
import { chars } from "./text";

/** A standard's fields together with whatever its `load` adds. */
export async function standardRules(standard: Standard | null): Promise<StandardRules> {
  if (!standard) return {};
  const extra = standard.load ? await standard.load() : {};
  return {
    prefer: [...(standard.prefer ?? []), ...(extra.prefer ?? [])],
    accept: [...(standard.accept ?? []), ...(extra.accept ?? [])],
    normalize: extra.normalize ?? standard.normalize,
  };
}

/**
 * The standard as rules and the judge use it. With no standard, forms that sound the same
 * count as the same, and forms that sound different do not.
 */
export function standardView(
  id: string | null,
  rules: StandardRules,
  lexicon: Lexicon,
  segment: Segmenter,
): StandardView {
  // Character variants (such as straight and curly apostrophes) count as one character.
  const fold = lexicon.fold;
  const prefer = new Set((rules.prefer ?? []).map(fold));
  const accepted = new Map<string, string>();
  for (const group of rules.accept ?? [])
    for (const form of group) accepted.set(fold(form), fold(group[0]!));

  /** The forms of a group this standard allows: its preferred ones, if it names any. */
  const allowed = (group: VariantGroup) => {
    const chosen = group.forms.filter((f) => prefer.has(f));
    return chosen.length ? chosen : group.forms;
  };

  /** The form a word is compared as, before matching its case. */
  const oneForm = (form: string): string => {
    const accept = accepted.get(form);
    if (accept) return accept;
    for (const group of lexicon.variantsOf(form)) {
      const ok = allowed(group);
      if (!ok.includes(form)) return form; // a mistake under this standard: keep it apart
      if (group.speech === "same") return ok[0]!;
    }
    return form;
  };
  const wordForm = (word: string): string => {
    const exact = oneForm(word);
    if (exact !== word || lexicon.variantsOf(word).length || accepted.has(word)) return exact;
    const lower = word.toLowerCase();
    return lower === word ? word : matchCase(word, oneForm(lower));
  };

  const canonical = (text: string): string => {
    const t = fold(rules.normalize ? rules.normalize(text) : text)
      .replace(/\s+/g, " ")
      .trim();
    const c = chars(t);
    let out = "";
    let at = 0;
    for (const piece of segment(t)) {
      out += c.slice(at, piece.start).join("") + wordForm(piece.text);
      at = piece.end;
    }
    return out + c.slice(at).join("");
  };

  return {
    id,
    canonical,
    same: (a, b) => a === b || canonical(a) === canonical(b),
    rejects(raw) {
      const form = fold(raw);
      for (const f of [form, form.toLowerCase()])
        for (const group of lexicon.variantsOf(f)) if (!allowed(group).includes(f)) return true;
      return false;
    },
    corrects(rawWas, rawNow) {
      const [was, now] = [fold(rawWas), fold(rawNow)];
      for (const [w, n] of [
        [was, now],
        [was.toLowerCase(), now.toLowerCase()],
      ] as const)
        for (const group of lexicon.variantsOf(w)) {
          const ok = allowed(group);
          if (!ok.includes(w) && ok.includes(n)) return true;
        }
      return false;
    },
  };
}
