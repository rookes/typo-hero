/**
 * Standards in use: deciding whether two lines count as the same under a subtitle standard.
 * Each word is rewritten to one chosen form of its variant group, when the standard treats
 * the group's forms as the same, and the results are compared. See DESIGN.md, Standards.
 */
import type { Script, Segmenter } from "./api/language";
import type { Standard, StandardRules, StandardView } from "./api/standard";
import type { Lexicon, VariantGroup } from "./lexicon";
import { respellLine } from "./particles";
import { matchCase } from "./rulekit";
import { chars } from "./text";

/** A standard's fields together with whatever its `load` adds. */
export async function standardRules(standard: Standard | null): Promise<StandardRules> {
  if (!standard) return {};
  const extra = standard.load ? await standard.load() : {};
  const scripts = extra.scripts ?? standard.scripts;
  const particles = extra.particles ?? standard.particles;
  return {
    prefer: [...(standard.prefer ?? []), ...(extra.prefer ?? [])],
    accept: [...(standard.accept ?? []), ...(extra.accept ?? [])],
    distinguish: [...(standard.distinguish ?? []), ...(extra.distinguish ?? [])],
    variants: [...(standard.variants ?? []), ...(extra.variants ?? [])],
    ...(scripts && { scripts }),
    ...(particles && { particles }),
    normalize: extra.normalize ?? standard.normalize,
  };
}

/** The script a text is surely written in, among these, or null. */
export const scriptOf = (text: string, scripts: readonly Script[]): Script | null => {
  let best: Script | null = null;
  let most = 0.5;
  for (const script of scripts) {
    const share = script.share(text);
    if (share >= most) [best, most] = [script, share];
  }
  return best;
};

/**
 * The standard as rules and the judge use it. With no standard, forms that sound the same
 * count as the same, and forms that sound different do not, and a line reads the same in
 * any of the language's scripts. `breaks` is what ends a clause: the language's `clauseBreaks`.
 */
export function standardView(
  id: string | null,
  rules: StandardRules,
  lexicon: Lexicon,
  segment: Segmenter,
  scripts: readonly Script[] = [],
  breaks?: RegExp,
): StandardView {
  const { particles = null } = rules;
  const respell = (text: string) => (particles ? respellLine(text, particles, breaks) : text);
  // Character variants (such as straight and curly apostrophes) count as one character.
  const fold = lexicon.fold;
  const prefer = new Set((rules.prefer ?? []).map(fold));
  const accepted = new Map<string, string>();
  for (const group of rules.accept ?? [])
    for (const form of group) accepted.set(fold(form), fold(group[0]!));

  // Single characters that count as the same do so inside every word, so they are written one way
  // before anything is compared.
  const sameChar = new Map<string, string>();
  for (const group of rules.accept ?? [])
    if (group.every((form) => chars(form).length === 1))
      for (const form of group) sameChar.set(form, group[0]!);
  const asOne = (text: string) =>
    sameChar.size
      ? chars(text)
          .map((ch) => sameChar.get(ch) ?? ch)
          .join("")
      : text;

  // Scripts: a text in a script the standard accepts is read in the dictionary's script.
  const allowedScripts = rules.scripts ? new Set(rules.scripts) : null;
  const readable = scripts.filter((s) => !allowedScripts || allowedScripts.has(s.id));
  const refused = scripts.filter((s) => allowedScripts && !allowedScripts.has(s.id));
  const inLexiconScript = (text: string) => scriptOf(text, readable)?.toLexicon(text) ?? text;

  // Characters the standard tells apart although the language folds them into one: the
  // others in a character-variant group whose member it prefers (説 rejects 說), and single
  // characters it distinguishes (啦, 喇). Folding would lose them, so the characters a text
  // holds of these are kept beside its folded form, in order.
  const preferred = new Set((rules.prefer ?? []).filter((f) => chars(f).length === 1));
  const rejectedChars = new Set<string>();
  for (const form of preferred)
    for (const ch of chars(lexicon.characterVariantsOf(form)))
      if (!preferred.has(ch)) rejectedChars.add(ch);
  const keptChars = new Set(rejectedChars);
  const distinct = new Set<string>();
  for (const group of rules.distinguish ?? [])
    for (const form of group) {
      if (chars(form).length === 1) keptChars.add(form);
      else distinct.add(fold(form));
    }
  const hasRejected = (text: string) => chars(text).some((ch) => rejectedChars.has(ch));
  const signature = (text: string) =>
    keptChars.size
      ? chars(text)
          .filter((ch) => keptChars.has(ch))
          .join("")
      : "";

  // The standard's own variant groups, beside the language's.
  const ownGroups = new Map<string, VariantGroup[]>();
  for (const raw of rules.variants ?? []) {
    const group: VariantGroup = { forms: raw.map(fold), speech: "same" };
    for (const form of group.forms) ownGroups.set(form, [...(ownGroups.get(form) ?? []), group]);
  }
  /** Every variant group a folded form belongs to: the language's, then the standard's. */
  const groupsOf = (form: string): readonly VariantGroup[] => {
    const own = ownGroups.get(form);
    const language = lexicon.variantsOf(form);
    return own ? [...language, ...own] : language;
  };

  /** The forms of a group this standard allows: its preferred ones, if it names any. */
  const allowed = (group: VariantGroup) => {
    const chosen = group.forms.filter((f) => prefer.has(f));
    return chosen.length ? chosen : group.forms;
  };

  /** The form a word is compared as, before matching its case. */
  const oneForm = (form: string): string => {
    if (distinct.has(form)) return form;
    const accept = accepted.get(form);
    if (accept) return accept;
    for (const group of groupsOf(form)) {
      const ok = allowed(group);
      if (!ok.includes(form)) return form; // a mistake under this standard: keep it apart
      if (group.speech === "same") return ok[0]!;
    }
    return form;
  };
  const wordForm = (word: string): string => {
    const exact = oneForm(word);
    if (exact !== word || groupsOf(word).length || accepted.has(word)) return exact;
    const lower = word.toLowerCase();
    return lower === word ? word : matchCase(word, oneForm(lower));
  };

  const canonical = (text: string): string => {
    const read = asOne(inLexiconScript(text));
    const plain = (rules.normalize ? rules.normalize(read) : read).replace(/\s+/g, " ").trim();
    const raw = respell(plain);
    const kept = signature(raw);
    const t = fold(raw);
    const c = chars(t);
    let out = "";
    let at = 0;
    for (const piece of segment(t)) {
      out += c.slice(at, piece.start).join("") + wordForm(piece.text);
      at = piece.end;
    }
    out += c.slice(at).join("");
    return kept ? `${out}\u0000${kept}` : out;
  };

  // Every typo a line could hold is compared with that line, so its own form is kept.
  let last: { text: string; form: string } | null = null;
  const remembered = (text: string): string => {
    if (last?.text !== text) last = { text, form: canonical(text) };
    return last.form;
  };

  return {
    id,
    scripts: rules.scripts ?? null,
    particles,
    respell,
    canonical,
    same: (a, b) => a === b || remembered(a) === canonical(b),
    rejects(form) {
      const raw = asOne(form);
      if (hasRejected(raw) || scriptOf(raw, refused)) return true;
      const word = fold(raw);
      for (const f of [word, word.toLowerCase()])
        for (const group of groupsOf(f)) if (!allowed(group).includes(f)) return true;
      return false;
    },
    corrects(before, after) {
      const [rawWas, rawNow] = [asOne(before), asOne(after)];
      // A character the standard rejects, put right (說 to 説), or a word from a script it
      // refuses, written in the dictionary's script.
      if (hasRejected(rawWas) && !hasRejected(rawNow) && fold(rawWas) === fold(rawNow)) return true;
      const foreign = scriptOf(rawWas, refused);
      if (foreign && foreign.toLexicon(rawWas) === rawNow) return true;
      const [was, now] = [fold(rawWas), fold(rawNow)];
      for (const [w, n] of [
        [was, now],
        [was.toLowerCase(), now.toLowerCase()],
      ] as const)
        for (const group of groupsOf(w)) {
          const ok = allowed(group);
          if (!ok.includes(w) && ok.includes(n)) return true;
        }
      return false;
    },
    formsOf(word) {
      const out = new Set<string>();
      for (const group of groupsOf(fold(word))) for (const form of group.forms) out.add(form);
      // One character at a time written as each other member of its group (小説, 小說).
      const c = chars(word);
      c.forEach((ch, i) => {
        for (const other of chars(lexicon.characterVariantsOf(ch)))
          if (other !== ch) out.add([...c.slice(0, i), other, ...c.slice(i + 1)].join(""));
      });
      out.delete(word);
      out.delete(fold(word));
      return [...out];
    },
  };
}
