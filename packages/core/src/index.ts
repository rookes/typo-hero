/**
 * @typo-hero/core: the language-neutral heart of Typo Hero.
 *
 * Plug-in interfaces live in ./api. Everything here runs anywhere: it uses no browser or
 * Node features.
 */
export { API_VERSION } from "./version";

// Plug-in interfaces and shared shapes.
export type * from "./api/language-pack";
export type * from "./api/library";
export type * from "./api/player";
export type * from "./api/session";
export { THEME_TOKENS, type Theme } from "./api/theme";
export {
  createGameEvents,
  type GameEventMap,
  type GameEventName,
  type GameEvents,
} from "./api/events";

// Building plug-ins.
export { definePack, ruleById } from "./pack";
export { defineLibrary, definePlayer, defineTheme } from "./plugins";
export { defineRule, DefinitionError, RULE_FIELDS } from "./rules";
export * as R from "./rulekit";
export {
  createLexicon,
  type Lexicon,
  type LexiconOptions,
  type SoundIndex,
  type SoundMatch,
} from "./lexicon";

// Text, subtitles and edits.
export * from "./text";
export { cleanText, formatOf, parseSubtitles, type Cue, type SubtitleFormat } from "./subtitles";
export * from "./edits";
export { buildCorpus, longestMatch, readLine, segmentWords } from "./parse";

// The engine and sessions.
export {
  candidates,
  checkRule,
  fit,
  loadLexicon,
  pick,
  plantTypo,
  prepareTrack,
  readingSpeed,
  type PickOptions,
  type TrackContext,
} from "./engine";
export { createRandom, newSeed, weightedPick, type Rng } from "./random";
export { buildSession, pickClip, type SessionOptions, type TrackCues } from "./session";

// Playing and results.
export {
  createGame,
  GRACE,
  type Game,
  type GameOptions,
  type Mode,
  type PlayClip,
  type StopState,
  type SubmitResult,
} from "./game";
export { isRareFind, summarize } from "./stats";
