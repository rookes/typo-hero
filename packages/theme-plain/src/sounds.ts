/**
 * The Plain theme's sounds, made on the fly with Web Audio, so there are no files to load.
 * Good moments are bright and climb in pitch with a streak; mistakes are low and dull.
 *
 * Sound starts only after the player has tapped or pressed something (browsers require it),
 * and stays silent while the page has `data-sound="off"`.
 */

/** The sounds, by what happened. */
export type SoundName =
  | "catch"
  | "stamp"
  | "wrong"
  | "miss"
  | "up"
  | "up-faster"
  | "spike"
  | "clear"
  | "end"
  | "bloop"
  | "neon";

export interface Sounds {
  /** Play a sound. `step` raises a catch's pitch, one step of the scale per catch in a row. */
  play(name: SoundName, step?: number): void;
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
  if (!sounds) shared.set(doc, (sounds = createSounds(doc)));
  return sounds;
}

function createSounds(doc: Document): Sounds {
  let context: AudioContext | null = null;
  let master: GainNode | null = null;
  const off = () => doc.documentElement.dataset.sound === "off";

  function audio(): { c: AudioContext; out: GainNode } | null {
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
  }

  function tone({ f, f2, type = "sine", dur = 0.15, vol = 0.25, at = 0 }: Tone) {
    const a = audio();
    if (!a) return;
    const t = a.c.currentTime + at;
    const osc = a.c.createOscillator();
    const gain = a.c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.008);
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
    // A neon tube catching: two clicks of the starter, a note, and the hum of the transformer.
    neon(step) {
      const f = note(392, step);
      noise({ dur: 0.02, vol: 0.2, f: 4200, type: "highpass" });
      noise({ dur: 0.02, vol: 0.24, f: 3600, type: "highpass", at: 0.11 });
      tone({ f, f2: f * 1.01, type: "triangle", dur: 0.3, vol: 0.16, at: 0.16 });
      tone({ f: f * 2, dur: 0.4, vol: 0.06, at: 0.18 });
      tone({ f: 100, type: "sawtooth", dur: 0.45, vol: 0.035, at: 0.14 });
    },
    // A soft, round note for playing with the fruits on the title screen, a little higher
    // for each fruit.
    bloop(step) {
      const f = note(262, step * 2);
      tone({ f: f * 0.96, f2: f, dur: 0.45, vol: 0.12 });
      tone({ f: f * 2, dur: 0.3, vol: 0.03, at: 0.02 });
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
    "up-faster"() {
      sounds.up(0);
      noise({ dur: 0.4, vol: 0.14, f: 500, f2: 5000, q: 2 });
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
    play(name, step = 0) {
      if (off()) return;
      try {
        sounds[name](step);
      } catch {
        // Sound is a nicety: a browser that refuses it changes nothing else.
      }
    },
  };
}
