/** What the lab has open: a language, a style, a story, and the settings being tried. */
import {
  applyEdit,
  createRandom,
  type GamePack,
  newSeed,
  plantTypo,
  type Standard,
} from "@typo-hero/core";
import {
  languagePacks,
  librariesFor,
  loadFonts,
  ownSource,
  standardsFor,
  startingStandard,
  trackSource,
  type Source,
} from "@typo-hero/ui";
import type { Tuning } from "./bench";
import { keep, type Kept, loadKept } from "./kept";
import { readStory } from "./pool";
import { changesOf, withChanges } from "./saved";
import type { ReadLine } from "./statistics";
import { openStory, toTyped, type Story } from "./story";

/** How many of a story's lines the Lines view starts with. */
const FIRST_LINES = 12;

class Lab {
  #kept: Kept = loadKept();
  readonly packs = languagePacks();
  pack = $state.raw<GamePack>(
    this.packs.find((p) => p.language.id === this.#kept.language) ?? this.packs[0]!,
  );
  standard = $state.raw<Standard | null>(null);
  source = $state.raw<Source | null>(null);
  /** The person's own subtitle file, offered beside the samples once they have given one. */
  own = $state.raw<Source | null>(null);

  story = $state.raw<Story | null>(null);
  /** The settings being tried. Views read `settings`, a plain copy. */
  tuning = $state<Tuning | null>(null);
  settings = $derived(this.tuning && ($state.snapshot(this.tuning) as Tuning));
  /** Why the story could not be opened, or what was wrong with saved settings. */
  problem = $state("");

  /** Every typo of the whole story, once `readAll` has found them. */
  all = $state.raw<readonly ReadLine[] | null>(null);
  /** How much of the story has been read, from 0 to 1. */
  read = $state(0);
  #reading: Story | null = null;

  right = $state("");
  typo = $state("");
  lines = $state("");

  styles = $derived(standardsFor(this.pack));
  /** The pack's sample stories. */
  samples = $state.raw<Source[]>([]);

  constructor() {
    this.choosePack(this.pack);
  }

  choosePack(pack: GamePack) {
    const { id } = pack.language;
    this.pack = pack;
    this.#kept.language = id;
    this.standard = startingStandard(pack, this.#kept.styles?.[id]);
    this.source = null;
    this.samples = [];
    this.own = null;
    this.tuning = null;
    this.right = this.#kept.typos?.[id]?.right ?? "";
    this.typo = this.#kept.typos?.[id]?.typo ?? "";
    this.lines = this.#kept.lines?.[id] ?? "";
    this.story = null;
    void this.#openSamples(pack);
  }

  /** List a pack's samples, and open the first unless a file was chosen meanwhile. */
  async #openSamples(pack: GamePack) {
    const lists = await Promise.all(
      librariesFor(pack).map(async (library) =>
        (await library.tracks()).map((track) => trackSource(library, track)),
      ),
    );
    if (pack !== this.pack) return;
    this.samples = lists.flat();
    this.source ??= this.samples[0] ?? null;
    void this.#open();
  }

  chooseStyle(id: string | null) {
    this.standard = this.styles.find((s) => s.id === id) ?? null;
    this.#kept.styles = { ...this.#kept.styles, [this.pack.language.id]: id };
    void this.#open();
  }

  chooseSource(source: Source) {
    this.source = source;
    void this.#open();
  }

  chooseFile(file: File) {
    this.own = ownSource(file, null, this.pack.language.code).source;
    this.chooseSource(this.own);
  }

  async #open() {
    const { pack, standard, source } = this;
    this.story = null;
    this.problem = "";
    if (!source) return;
    try {
      const story = await openStory(pack, standard, source);
      // Something else was chosen while this loaded.
      if (pack !== this.pack || standard !== this.standard || source !== this.source) return;
      if (!this.tuning) this.use(this.#kept.changes?.[pack.language.id], story);
      this.story = story;
      if (!this.right && !this.typo) this.plant();
      if (!this.lines) this.takeLines(FIRST_LINES);
      void loadFonts(story.cues.map((c) => c.text).join("\n"));
    } catch (error) {
      if (source === this.source)
        this.problem = error instanceof Error ? error.message : String(error);
    }
  }

  /** Find every typo of the open story, once. The views of the whole story call it. */
  async readAll() {
    const { story } = this;
    if (!story || this.#reading === story) return;
    this.#reading = story;
    this.all = null;
    const lines = await readStory(story, (done) => {
      if (this.#reading !== story) return false;
      this.read = done;
      return true;
    });
    if (lines) this.all = lines;
  }

  /** Take settings written as changes from the pack. Returns what did not fit it. */
  use(changes: unknown, story = this.story): string[] {
    if (!story) return [];
    const { tuning, problems } = withChanges(story.bench, changes);
    this.tuning = tuning;
    this.problem = problems.join(" ");
    return problems;
  }

  /** Put a typo the engine would plant, in a line of the story, in the Typo view. */
  plant() {
    const { story } = this;
    if (!story) return;
    const rng = createRandom(newSeed());
    const ctx = { ...story.ctx, pack: story.bench.pack };
    for (let tries = 0; tries < 50; tries++) {
      const cue = story.cues[Math.floor(rng() * story.cues.length)]!;
      const edit = plantTypo(cue, ctx, { target: 1 + 4 * rng(), rng });
      if (!edit) continue;
      this.right = toTyped(cue.text);
      this.typo = toTyped(applyEdit(cue.text, edit));
      return;
    }
  }

  /** Put some lines in a row from the story in the Lines view. */
  takeLines(many: number) {
    const { story } = this;
    if (!story) return;
    const from = Math.floor(Math.random() * Math.max(1, story.cues.length - many + 1));
    this.lines = story.cues
      .slice(from, from + many)
      .map((cue) => toTyped(cue.text))
      .join("\n");
  }

  /** Remember what is open. Reads every field it keeps, so an effect can call it. */
  keep() {
    const { id } = this.pack.language;
    const { right, typo, lines, story, settings } = this;
    const by = <T>(old: Record<string, T> | undefined, value: T) => ({ ...old, [id]: value });
    if (!story || !settings || story.bench.pack !== this.pack) return;
    this.#kept.typos = by(this.#kept.typos, { right, typo });
    this.#kept.lines = by(this.#kept.lines, lines);
    this.#kept.changes = by(this.#kept.changes, changesOf(story.bench, settings));
    keep(this.#kept);
  }
}

export type { Lab };
export const openLab = () => new Lab();
