/**
 * The Plain theme's sounds, made on the fly with Web Audio, so there are no files to load.
 * Good moments are bright and climb in pitch with a streak; mistakes are low and dull. The
 * app's controls are small taps and clicks, with no notes, since they are heard so often.
 *
 * Sound starts only after the player has tapped or pressed something (browsers require it),
 * and stays silent while the page has `data-sound="off"`.
 */

import { createNight, type Desk, type Night } from "./night";

/** The sounds, by what happened. */
export type SoundName =
  | "catch"
  | "stamp"
  | "wrong"
  | "miss"
  | "up"
  | "spike"
  | "clear"
  | "end"
  | "bloop"
  | "press"
  | "choose"
  | "start"
  | "key"
  | "erase"
  | "mark"
  | "unmark"
  | "perfect";

export interface Sounds {
  /** Play a sound. `step` raises a catch's pitch, one step of the scale per catch in a row. */
  play(name: SoundName, step?: number): void;
  /** The softer sounds of Last Word's street at night. */
  night: Night;
  /** How many sounds there have been, to tell whether an action made one. */
  readonly count: number;
}

/** A major pentatonic scale, in semitones: any run of catches sounds like a tune. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (base: number, step: number) =>
  base * 2 ** (SCALE[Math.min(Math.max(0, step), SCALE.length - 1)]! / 12);
const semitones = (base: number, s: number) => base * 2 ** (s / 12);

interface Tone {
  f: number;
  /** Glide to this pitch by the end. */
  f2?: number;
  type?: OscillatorType;
  dur?: number;
  vol?: number;
  /** Seconds until it is loudest. Taps are quicker than notes. */
  attack?: number;
  /** Start this many seconds from now. */
  at?: number;
}

interface Noise {
  dur?: number;
  vol?: number;
  /** The filter's pitch, gliding to `f2`. */
  f?: number;
  f2?: number;
  q?: number;
  type?: BiquadFilterType;
  at?: number;
}

const shared = new WeakMap<Document, Sounds>();

/**
 * The sounds for a page. There is one set per page, kept for as long as the page is open,
 * so the sound at the end of a run still plays after its screen has gone.
 */
export function soundsFor(doc: Document): Sounds {
  let sounds = shared.get(doc);
  if (!sounds) shared.set(doc, (sounds = createSounds(deskOf(doc))));
  return sounds;
}

/** The page's audio, made when first needed. There is none while sound is off. */
function deskOf(doc: Document): () => Desk | null {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  const off = () => doc.documentElement.dataset.sound === "off";

  return () => {
    if (off()) return null;
    const View = doc.defaultView as (Window & { AudioContext?: typeof AudioContext }) | null;
    if (!View?.AudioContext) return null;
    if (!context) {
      context = new View.AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
    }
    if (context.state === "suspended") void context.resume().catch(() => {});
    return { c: context, out: master! };
  };
}

/** `desk` gives the audio to play on, or null when there is none or sound is off. */
export function createSounds(desk: () => Desk | null): Sounds {
  let count = 0;
  const audio = () => {
    const d = desk();
    if (d) count++;
    return d;
  };

  function tone({ f, f2, type = "sine", dur = 0.15, vol = 0.25, attack = 0.008, at = 0 }: Tone) {
    const a = audio();
    if (!a) return;
    const t = a.c.currentTime + at;
    const osc = a.c.createOscillator();
    const gain = a.c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(a.out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise({ dur = 0.08, vol = 0.2, f = 1200, f2, q = 1, type = "bandpass", at = 0 }: Noise) {
    const a = audio();
    if (!a) return;
    const t = a.c.currentTime + at;
    const buffer = a.c.createBuffer(1, Math.ceil(a.c.sampleRate * dur), a.c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = a.c.createBufferSource();
    source.buffer = buffer;
    const filter = a.c.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f, t);
    if (f2) filter.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const gain = a.c.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(filter).connect(gain).connect(a.out);
    source.start(t);
  }

  const sounds: Record<SoundName, (step: number) => void> = {
    // A wet splat with a bright pop on top.
    catch(step) {
      const f = note(392, step);
      noise({ dur: 0.16, vol: 0.35, f: 2400, f2: 300, type: "lowpass", q: 4 });
      tone({ f, f2: f * 1.5, dur: 0.12, vol: 0.22 });
      tone({ f: f * 1.5, dur: 0.18, vol: 0.16, at: 0.07 });
    },
    // A rubber stamp: a click and a short note.
    stamp(step) {
      noise({ dur: 0.03, vol: 0.25, f: 3000, type: "highpass" });
      tone({ f: note(660, step), type: "triangle", dur: 0.07, vol: 0.18 });
    },
    // A soft, round note for playing with the fruits on the title screen, a little higher
    // for each fruit.
    bloop(step) {
      const f = note(262, step * 2);
      tone({ f: f * 0.96, f2: f, dur: 0.45, vol: 0.12 });
      tone({ f: f * 2, dur: 0.3, vol: 0.03, at: 0.02 });
    },
    // A button: a fingertip on something hollow.
    press() {
      tone({ f: 620, f2: 190, dur: 0.06, vol: 0.2, attack: 0.002 });
      noise({ dur: 0.02, vol: 0.1, f: 2600, q: 0.8 });
    },
    // A choice: lighter and drier.
    choose() {
      tone({ f: 980, f2: 480, dur: 0.035, vol: 0.09, attack: 0.002 });
      noise({ dur: 0.016, vol: 0.12, f: 4200 });
    },
    // Starting something: a rounder tap than a button's, with a light click and a bubble.
    start() {
      tone({ f: 480, f2: 210, dur: 0.1, vol: 0.32, attack: 0.002 });
      noise({ dur: 0.018, vol: 0.14, f: 3200, q: 0.8 });
      tone({ f: 430, f2: 900, dur: 0.085, vol: 0.16, at: 0.045 });
    },
    // The keypad: barely there, and never quite the same twice, as real keys are.
    key() {
      const vary = 0.92 + Math.random() * 0.16;
      tone({ f: 430 * vary, f2: 250 * vary, dur: 0.03, vol: 0.07, attack: 0.002 });
      noise({ dur: 0.014, vol: 0.08, f: 2300 * vary, q: 1.2 });
    },
    erase() {
      tone({ f: 330, f2: 170, dur: 0.035, vol: 0.09, attack: 0.002 });
      noise({ dur: 0.02, vol: 0.08, f: 1300, q: 1.2 });
    },
    // Marking a character: the softest touch there is, a drop landing, a little different each time.
    mark() {
      const vary = 0.94 + Math.random() * 0.12;
      tone({ f: 460 * vary, f2: 640 * vary, dur: 0.035, vol: 0.055, attack: 0.003 });
      noise({ dur: 0.012, vol: 0.04, f: 2600 * vary, q: 1.2 });
    },
    // Clearing a mark: the drop lifts off, softer still.
    unmark() {
      const vary = 0.94 + Math.random() * 0.12;
      tone({ f: 440 * vary, f2: 290 * vary, dur: 0.035, vol: 0.045, attack: 0.003 });
    },
    // Everything right: one warm chord, struck once, over a wash of juice.
    perfect() {
      noise({ dur: 0.5, vol: 0.14, f: 500, f2: 3200, type: "lowpass", q: 2 });
      [0, 7, 12, 16, 19].forEach((s, i) =>
        tone({ f: semitones(262, s), dur: 0.9, vol: 0.1 - i * 0.012, attack: 0.012 }),
      );
    },
    wrong() {
      tone({ f: 150, f2: 92, type: "square", dur: 0.2, vol: 0.09 });
      noise({ dur: 0.12, vol: 0.18, f: 400, type: "lowpass" });
    },
    miss() {
      tone({ f: 330, f2: 150, type: "triangle", dur: 0.4, vol: 0.2 });
    },
    up() {
      [0, 4, 7, 12].forEach((s, i) =>
        tone({ f: semitones(523, s), type: "triangle", dur: 0.14, vol: 0.18, at: i * 0.06 }),
      );
    },
    // A rumble that rises into a rush of air, then a quick climb.
    spike() {
      tone({ f: 120, f2: 38, type: "sawtooth", dur: 0.7, vol: 0.22 });
      noise({ dur: 0.9, vol: 0.2, f: 300, f2: 6000, q: 3 });
      [0, 3, 7, 12, 15].forEach((s, i) =>
        tone({ f: semitones(440, s), type: "square", dur: 0.12, vol: 0.07, at: 0.12 + i * 0.05 }),
      );
    },
    clear() {
      [0, 4, 7, 11, 14].forEach((s, i) =>
        tone({ f: semitones(523, s), dur: 0.3, vol: 0.12, at: i * 0.05 }),
      );
    },
    end() {
      [0, 7, 12, 16].forEach((s, i) =>
        tone({ f: semitones(392, s), type: "triangle", dur: 0.5, vol: 0.12, at: i * 0.08 }),
      );
    },
  };

  return {
    get count() {
      return count;
    },
    night: createNight(audio),
    play(name, step = 0) {
      try {
        sounds[name](step);
      } catch {
        // Sound is a nicety: a browser that refuses it changes nothing else.
      }
    },
  };
}
