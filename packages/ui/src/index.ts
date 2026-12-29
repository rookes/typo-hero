/**
 * The screens and helpers any Typo Hero app is built from. Call `setUpApp` first, then
 * `applyTheme` and `applySound`, and load `@typo-hero/ui/base.css`. The app text is in
 * `@typo-hero/ui/messages`.
 */
export {
  app,
  setUpApp,
  type AppSetup,
  type LineLinks,
  type LineReport,
  type SharedResults,
  type WrongLine,
} from "./lib/app";
export type { LineTimes, Mark, ResultCard, SourceLine, TypoCard } from "./lib/cards";

// Getting a game ready.
export * from "./lib/prepare";
export * from "./lib/daily";
export { difficultyOf, withPace } from "./lib/difficulty";
export { fruitAt, useFruits } from "./lib/fruits";
export { LEVELS, levelName } from "./lib/levels";

// What is kept on the device.
export * from "./lib/settings";
export { loadFruit, saveFruit } from "./lib/fruit-kept";
export { isNamed, loadParticles, saveParticles } from "./lib/particles";

// How the page looks and sounds.
export { applyTheme, theme } from "./lib/theme";
export { applySound, setSound, sound } from "./lib/sound.svelte";
export { enterScene, LAST_WORD_SCENE, leaveScene, sightsOf } from "./lib/scene";

// After a game.
export {
  clipsReport,
  huntReport,
  lastWordReport,
  proofReport,
  rushReport,
  type Report,
} from "./lib/results";
export type { Reported } from "./lib/report-line";

// Whole screens.
export { default as HuntScreen } from "./screens/Hunt.svelte";
export { default as LastWordScreen } from "./screens/LastWord.svelte";
export { default as PlayScreen } from "./screens/Play.svelte";
export { default as ProofScreen } from "./screens/Proof.svelte";
export { default as ResultsScreen } from "./screens/Results.svelte";
export { default as RushScreen } from "./screens/Rush.svelte";
export { default as TrialScreen } from "./screens/Trial.svelte";

// Parts for an app's own screens.
export { default as Button } from "./lib/ui/Button.svelte";
export { default as CatchPlate } from "./lib/ui/CatchPlate.svelte";
export { default as ClipRating } from "./lib/ui/ClipRating.svelte";
export { default as DifficultyPicker } from "./lib/ui/DifficultyPicker.svelte";
export { default as DifficultySettings } from "./lib/ui/DifficultySettings.svelte";
export { default as Field } from "./lib/ui/Field.svelte";
export { default as Fruit } from "./lib/ui/Fruit.svelte";
export { default as FruitBasket } from "./lib/ui/FruitBasket.svelte";
export { default as GameMenu } from "./lib/ui/GameMenu.svelte";
export { default as HowToPlay } from "./lib/ui/HowToPlay.svelte";
export { default as LineText } from "./lib/ui/LineText.svelte";
export { default as ProofLine } from "./lib/ui/ProofLine.svelte";
export { default as ParticleChartView } from "./lib/ui/ParticleChart.svelte";
export { default as ProgressDots } from "./lib/ui/ProgressDots.svelte";
export { default as Segmented } from "./lib/ui/Segmented.svelte";
export { default as Sign } from "./lib/ui/Sign.svelte";
export { default as SoundToggle } from "./lib/ui/SoundToggle.svelte";
export { default as StylePicker } from "./lib/ui/StylePicker.svelte";
export { default as Wordmark } from "./lib/ui/Wordmark.svelte";
