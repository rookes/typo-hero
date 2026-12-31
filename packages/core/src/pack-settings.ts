/**
 * Every setting of a game pack that is a plain number, with its default, its range and what it
 * does, so that a tool such as the lab can offer them all without a list of its own. Ratings
 * are not here: each factor describes its own settings.
 */
import type {
  Density,
  GamePack,
  Material,
  PackSetting,
  PackSettings,
  Reading,
  Segments,
} from "./api/game-pack";
import { DENSITY, LEVEL_SHARE, MATERIAL } from "./material";
import { TYPO_SHARE } from "./engine";
import { MAX_PAUSE, MIN_PAUSE, MOST_LOAD } from "./reading";
import { SEGMENTS } from "./segments";

/**
 * A field's settings, all of them: a number added to the interface but not described below is a
 * type error.
 */
interface Described<Field> extends PackSettings {
  settings: {
    readonly [
      K in keyof Field as NonNullable<Field[K]> extends number | readonly number[] ? K : never
    ]-?: PackSetting;
  };
}

const ENDS = ["easy", "hard"] as const;
/** A share, from none to all. */
const SHARE = { min: 0, max: 1, step: 0.05 };
/** The same, for shares that differ by little. */
const FINE = { min: 0, max: 1, step: 0.01 };

/** The settings, by their field in the pack. A new field of numbers belongs here too. */
export const packSettings = {
  density: {
    name: "Typo density",
    about: "How much text there is for each typo.",
    settings: {
      lettersPerTypo: {
        about: "About one typo per this many letters.",
        value: DENSITY.lettersPerTypo,
        min: 5,
        max: 200,
        step: 1,
      },
      lettersPerExtraTypo: {
        about: "A line needs this many letters for each typo it holds.",
        value: DENSITY.lettersPerExtraTypo,
        min: 1,
        max: 40,
        step: 1,
      },
      fewestLetters: {
        about: "Lines with fewer letters never get a typo.",
        value: DENSITY.fewestLetters,
        min: 1,
        max: 20,
        step: 1,
      },
      fewestToTopUp: {
        about: "Lines with fewer letters are passed over when a stage needs more typos.",
        value: DENSITY.fewestToTopUp,
        min: 1,
        max: 30,
        step: 1,
      },
    },
  },
  segments: {
    name: "Proof's segments",
    about: "How a Proof is cut up, how many typos each segment gets, and how it is rated.",
    settings: {
      sizes: {
        about:
          "How much text a segment aims to hold, in typos' worth at density.lettersPerTypo. A scene takes them in an order of its own.",
        value: SEGMENTS.sizes,
        min: 0.4,
        max: 4,
        step: 0.1,
        names: ["first", "second", "third"],
      },
      ratings: {
        about: "The ratings a game's segments are spread over.",
        value: SEGMENTS.ratings,
        min: 1,
        max: 5,
        step: 0.1,
        names: ENDS,
      },
      lowest: {
        about:
          "The lowest rating a segment aims for, as this many times what reading its lines gives it.",
        value: SEGMENTS.lowest,
        min: 0,
        max: 3,
        step: 0.1,
      },
      crowd: {
        about: "Typos planted for each one density.lettersPerTypo gives.",
        value: SEGMENTS.crowd,
        min: 0.5,
        max: 8,
        step: 0.1,
        names: ENDS,
      },
      fewest: {
        about: "The fewest typos in a segment, where its lines have room.",
        value: SEGMENTS.fewest,
        min: 0,
        max: 6,
        step: 1,
      },
      mostInLine: {
        about: "The most typos in one line.",
        value: SEGMENTS.mostInLine,
        min: 1,
        max: 8,
        step: 1,
      },
      aim: {
        about: "How closely each typo keeps to the rating it should have. Smaller is closer.",
        value: SEGMENTS.aim,
        min: 0.05,
        max: 2,
        step: 0.05,
      },
      beside: {
        about: "The chance that a typo goes right beside another.",
        value: SEGMENTS.beside,
        ...SHARE,
      },
      near: {
        about: "How near that is, in characters.",
        value: SEGMENTS.near,
        min: 0,
        max: 8,
        step: 1,
      },
      start: {
        about: "What a segment's rating starts from.",
        value: SEGMENTS.start,
        min: 0,
        max: 3,
        step: 0.1,
      },
      typos: {
        about:
          "The mean rating of its typos that adds nothing, and the one that adds all of mostTypos.",
        value: SEGMENTS.typos,
        min: 1,
        max: 5,
        step: 0.1,
        names: ENDS,
      },
      mostTypos: {
        about: "The most its typos add to its rating.",
        value: SEGMENTS.mostTypos,
        min: 0.1,
        max: 5,
        step: 0.1,
      },
      mostBeside: {
        about: "How much harder the hardest of some typos side by side is.",
        value: SEGMENTS.mostBeside,
        min: 0,
        max: 2,
        step: 0.1,
      },
      besideNear: {
        about: "The most characters between two typos for them to be side by side.",
        value: SEGMENTS.besideNear,
        min: 0,
        max: 8,
        step: 1,
      },
      mostSpeed: {
        about:
          "The most that fast speech adds, where there is enough text to add all of mostLength, and less the less there is. It counts from halfway between reading.easy and reading.hard.",
        value: SEGMENTS.mostSpeed,
        min: 0,
        max: 3,
        step: 0.1,
      },
      mostOverlap: {
        about: "What it adds that everything is said while someone else speaks.",
        value: SEGMENTS.mostOverlap,
        min: 0,
        max: 3,
        step: 0.1,
      },
      length: {
        about:
          "How much text adds nothing, and how much adds all of mostLength, in typos' worth at density.lettersPerTypo.",
        value: SEGMENTS.length,
        min: 0,
        max: 6,
        step: 0.1,
        names: ENDS,
      },
      mostLength: {
        about: "The most that having much text adds.",
        value: SEGMENTS.mostLength,
        min: 0,
        max: 3,
        step: 0.1,
      },
      mostRarity: {
        about: "The most that rare words add.",
        value: SEGMENTS.mostRarity,
        min: 0,
        max: 3,
        step: 0.1,
      },
      nameShare: {
        about: "How much the text of a name counts for in a segment's rating.",
        value: SEGMENTS.nameShare,
        ...SHARE,
      },
      mostHearing: {
        about: "The most that speech which is hard to make out adds.",
        value: SEGMENTS.mostHearing,
        min: 0,
        max: 3,
        step: 0.1,
      },
      relief: {
        about:
          "How much shorter segments are where speech is hardest to make out, and how many fewer typos they get for their length.",
        value: SEGMENTS.relief,
        min: 0,
        max: 0.8,
        step: 0.05,
      },
    },
  },
  reading: {
    name: "Reading",
    about:
      "What reading adds to a typo's rating in Rush and Clips, and when they pause for the player.",
    settings: {
      easy: {
        about: "The reading speed, in units a second, that adds nothing.",
        value: null,
        min: 0.5,
        max: 12,
        step: 0.1,
      },
      hard: {
        about: "The speed that adds all of most. Keep it above easy.",
        value: null,
        min: 1,
        max: 16,
        step: 0.1,
      },
      most: {
        about: "The most that speed adds to a typo's rating.",
        value: MOST_LOAD,
        min: 0.1,
        max: 4,
        step: 0.1,
      },
      typoShare: {
        about: "How much of a typo's own rating above 1 counts beside its reading.",
        value: TYPO_SHARE,
        ...SHARE,
      },
      levelShare: {
        about: "How much of what the clip's words add to its rating is added to each typo's.",
        value: LEVEL_SHARE,
        ...SHARE,
      },
      minPause: {
        about:
          "The shortest pause after a line, in seconds. A line needing under half of it gets none.",
        value: MIN_PAUSE,
        min: 0,
        max: 5,
        step: 0.5,
      },
      maxPause: {
        about: "The longest pause after a line, in seconds.",
        value: MAX_PAUSE,
        min: 0,
        max: 10,
        step: 0.5,
      },
    },
  },
  material: {
    name: "Hard text",
    about: "What counts as easy and hard text, which rates a clip and Proof's segments.",
    settings: {
      variety: {
        about: "The share of different words in every hundred.",
        value: MATERIAL.variety,
        ...FINE,
        names: ENDS,
      },
      rareWords: {
        about: "The share of words that are rare in the dictionary.",
        value: MATERIAL.rareWords,
        ...FINE,
        names: ENDS,
      },
      rareFrom: {
        about: "How rare a word must be to count as rare, on the language's rarity measure.",
        value: MATERIAL.rareFrom,
        ...FINE,
        min: 0.01,
      },
      rarity: {
        about:
          "How rare the words of a few lines are on average, for Proof's segments. A word at rareFrom counts as 1.",
        value: MATERIAL.rarity,
        ...FINE,
        names: ENDS,
      },
    },
  },
} satisfies {
  density: Described<Density>;
  segments: Described<Segments>;
  reading: Described<Reading>;
  material: Described<Material>;
} & Partial<Record<keyof GamePack, PackSettings>>;
