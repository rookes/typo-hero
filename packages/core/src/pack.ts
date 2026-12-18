/**
 * Defining language packs, and checking that a pack's rules do what their examples say.
 */
import type { LanguagePack, Rule } from "./api/language-pack";
import { API_VERSION } from "./version";
import { DefinitionError, defineRule } from "./rules";

/**
 * Check a language pack and return it unchanged. Problems are reported straight away, in
 * plain words.
 */
export function definePack(pack: LanguagePack): LanguagePack {
  const fail = (message: string): never => {
    throw new DefinitionError(`Language pack "${pack?.id ?? "?"}": ${message}`);
  };
  if (pack.apiVersion !== API_VERSION)
    fail(`was written for interface version ${pack.apiVersion}, but this app uses ${API_VERSION}.`);
  if (typeof pack.id !== "string" || !pack.id) fail(`needs an "id", such as "english".`);
  if (typeof pack.name !== "string" || !pack.name) fail(`needs a "name", such as "English".`);
  if (typeof pack.language !== "string" || !pack.language)
    fail(`needs a "language" code, such as "en".`);
  if (!Array.isArray(pack.kinds) || !pack.kinds.length) fail(`needs at least one kind of typo.`);
  if (!Array.isArray(pack.rules) || !pack.rules.length) fail(`needs at least one rule.`);
  const kinds = new Set(pack.kinds.map((k) => k.id));
  const ids = new Set<string>();
  for (const rule of pack.rules) {
    defineRule(rule);
    if (ids.has(rule.id)) fail(`has two rules with the id "${rule.id}".`);
    ids.add(rule.id);
    if (!kinds.has(rule.kind))
      fail(`rule "${rule.id}" uses the kind "${rule.kind}", which the pack does not list.`);
  }
  return pack;
}

/** Find a rule in a pack by its id. */
export const ruleById = (pack: LanguagePack, id: string): Rule | undefined =>
  pack.rules.find((r) => r.id === id);
