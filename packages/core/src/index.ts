/**
 * @typo-hero/core: the language-neutral heart of Typo Hero.
 *
 * Plug-in interfaces live in ./api. Everything here runs anywhere: it uses no browser or
 * Node features.
 */
export { API_VERSION } from "./version";

// Plug-in interfaces and shared shapes.
export type * from "./api/language";
export type * from "./api/measure";
export type * from "./api/standard";
export type * from "./api/game-pack";
export type * from "./api/library";
export type * from "./api/player";
export type * from "./api/session";
export { DEFAULT_FRUITS, FRUITS, type FruitId, type FruitSet, type Level } from "./api/fruit";
export {
  THEME_TOKENS,
  TONE_TOKENS,
  type Theme,
  type ThemeToken,
  type SceneTrip,
  type ToneToken,
} from "./api/theme";
export {
  createGameEvents,
  type GameEventMap,
  type GameEventName,
  type GameEvents,
} from "./api/events";

// Building plug-ins.
export { defineGamePack, defineLanguage, defineMeasure, defineStandard, ruleById } from "./pack";
export { defineLibrary, definePlayer, defineTheme } from "./plugins";
export { defineRule, DefinitionError, RULE_FIELDS } from "./rules";
export { defineFactor, factors, likeness, rarityGap } from "./factors";
export { packSettings } from "./pack-settings";
export { addFruit, countFruit, fruitOf, NO_FRUIT, type FruitCounts } from "./harvest";
export * as R from "./rulekit";
export {
  createLexicon,
  type Lexicon,
  type LexiconOptions,
  type Collocate,
  type Collocations,
  type Misspelling,
  type SoundIndex,
  type SoundMatch,
  type VariantGroup,
} from "./lexicon";

// Language layers: loading, measures and standards.
export {
  loadGlossary,
  loadLanguage,
  loadPack,
  loadStandard,
  missingNeeds,
  segmenterFor,
  setupPack,
  wordFinder,
  type LoadedLanguage,
  type LoadOptions,
  type PackSetup,
} from "./load";
export {
  consoleWarn,
  createMeasures,
  classifySpeech,
  editDistance,
  exactIndex,
  oneEditIndex,
  rarityMeasure,
  speechOf,
  spellingMeasure,
  type EditCosts,
  type Warn,
} from "./measures";
export { SIGHT_COSTS, sightMeasure, type SightCosts, type SightOptions } from "./sight";
export { keyNeighbours } from "./keyboard";
export { scriptOf, standardRules, standardView } from "./standards";

// Text, subtitles and edits.
export * from "./text";
export {
  cleanText,
  foldChorus,
  formatOf,
  parseSubtitles,
  voicesIn,
  type Cue,
  type SubtitleFormat,
} from "./subtitles";
export * from "./edits";
export { buildCorpus, likeliestWords, longestMatch, readLine, segmentWords } from "./parse";

// The engine and sessions.
export {
  candidates,
  checkRule,
  fit,
  mixFor,
  fitScript,
  pick,
  pickChances,
  plantTypo,
  prepareTrack,
  rateChange,
  whyNoTypo,
  type NoTypo,
  readingSpeed,
  TYPO_SHARE,
  withReading,
  type PickOptions,
  type TrackContext,
} from "./engine";
export {
  accuracyOf,
  climb,
  DIFFICULTIES,
  isRareFind,
  levelOf,
  PASS,
  RARE,
  sectionsOf,
  stageAt,
  stageLevel,
  suggestDifficulty,
  trialSections,
  type Difficulty,
  type Pace,
  type ReadingPace,
  type Section,
  type SectionScore,
  type Stage,
} from "./difficulty";
export {
  DENSITY,
  LEVEL_SHARE,
  MATERIAL,
  overlapOf,
  rateMaterial,
  rateReading,
  rateSegment,
  rateTogether,
  readingLevel,
  spokenSeconds,
  type MaterialRating,
} from "./material";
export { createVariety, type LineVariety, type Variety } from "./variety";
export { createRandom, newSeed, weightedPick, type Rng } from "./random";
export { buildSession, pickClip, shuffle, type SessionOptions, type TrackCues } from "./session";
export {
  breakTimes,
  PADDING,
  createReader,
  MAX_PAUSE,
  MIN_PAUSE,
  MOST_LOAD,
  paceSpeed,
  type Reader,
  type ReadingLoad,
  type ReadingShares,
  type TimedText,
} from "./reading";
export {
  SCENE,
  SCENE_LIMITS,
  sceneAt,
  sceneBreaks,
  sceneRuns,
  sceneSpans,
  shareOut,
  type SceneBreak,
  type SceneLimits,
  type SceneOptions,
  type Span,
} from "./scenes";
export { cutScene, SEGMENTS, segmentsOf, type Cut, type SizedLine } from "./segments";
export {
  CLIMB_SCENES,
  createPlanter,
  type PlannedLine,
  type PlannedSegment,
  type PlanterOptions,
  type PlantOptions,
  type Planter,
  type RunOptions,
  type SegmentOptions,
} from "./plan";
export {
  canTellApart,
  charSpot,
  gapSpot,
  gradeMarks,
  isGap,
  joinLines,
  markRuns,
  markUnitOf,
  markTypos,
  spotsInside,
  spotsOf,
  type Answer,
  type MarkedTypo,
  type MarkGrade,
  type MarkUnit,
  type Spot,
  type SpotFinder,
  type TypoGrade,
} from "./spots";
export {
  apart,
  compose,
  overlap,
  restoredZone,
  tapAt,
  tapZone,
  wordsOf,
  type PlacedTypo,
  type WordFinder,
} from "./marks";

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
export { summarize } from "./stats";
export {
  createRush,
  type Rush,
  type RushLine,
  type RushLineState,
  type RushOptions,
  type RushResult,
  type RushTypo,
  type RunTypo,
} from "./rush";
export {
  compareEnding,
  contextStart,
  changesEnding,
  findEndings,
  canMatch,
  matchParticles,
  particlesProblem,
  readEnding,
  hearAlike,
  respellEnding,
  respellLine,
  type Ending,
  type EndingClues,
  type ParticleClue,
} from "./particles";
export {
  buildLastWord,
  createLastWord,
  LAST_WORD,
  type Blank,
  type HeardAs,
  type LastWord,
  type LastWordGuess,
  type LastWordLine,
  type LastWordOptions,
  type LastWordResult,
  type LastWordRoundOptions,
  type ParticleHistory,
} from "./last-word";
export {
  createProof,
  PROOF_SCORE,
  proofPoints,
  revealStep,
  type HeardLine,
  type Proof,
  type ProofCare,
  type ProofLine,
  type ProofResult,
  type ProofScore,
  type ProofSegment,
} from "./proof";
export {
  createHunt,
  type Hunt,
  type HuntLine,
  type HuntOptions,
  type HuntPage,
  type HuntResult,
  type HuntVerdict,
} from "./hunt";
