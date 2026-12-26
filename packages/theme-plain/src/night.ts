/**
 * The sounds of Last Word's street at night. Notes are kept for a particle's own tone, for
 * the way in and for the end of a round: struck glass, a low hum and a little echo, all in D
 * major pentatonic so any two of them agree. What happens in between is played on soft drums,
 * so the only tune in a round is the one the player is listening for.
 */

/** Where the sounds go. `out` is the page's own volume. */
export interface Desk {
  c: BaseAudioContext;
  out: AudioNode;
}

export interface Night {
  /** A particle goes into a blank: a hum that moves as each one's tone does, low to high. */
  pick(contours: readonly (readonly number[])[]): void;
  /** Named at once: a drum and a clap, with a light tap more for each one in a row. */
  lit(step: number): void;
  /** Named later: one muted drum. */
  glow(): void;
  /** A wrong guess: two dull knocks. */
  knock(): void;
  /** The walk in. `at` is when each sign passes, and `lights` when the last one comes on. */
  arrive(passing: readonly { at: number; side: number }[], lights: number): void;
  /** The way out: a door closing on the street. */
  leave(): void;
  /** The end of a round. */
  close(): void;
}

const D3 = 146.83;
const D5 = D3 * 4;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
const semitones = (base: number, s: number) => base * 2 ** (s / 12);
/** A note of the scale, by its place above `base`. */
const degree = (base: number, i: number) =>
  semitones(base, SCALE[Math.min(Math.max(0, i), SCALE.length - 1)]!);
/** The lowest a hummed tone goes: high enough for a phone's small speaker. */
const VOICE = D3 * 3;
/** The five heights of a tone's pitch, spread over most of an octave. */
const PITCH = [0, 2, 4, 7, 9];

interface Bus {
  c: BaseAudioContext;
  dry: AudioNode;
  echo: AudioNode;
}

/** A short echo, made from fading noise: a narrow street, not a hall. */
function impulse(c: BaseAudioContext): AudioBuffer {
  const seconds = 1.5;
  const length = Math.ceil(c.sampleRate * seconds);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let soft = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Each echo is duller than the last, as walls take the high notes first.
      soft += (Math.random() * 2 - 1 - soft) * (0.5 - 0.42 * t);
      data[i] = soft * (1 - t) ** 3.2;
    }
  }
  return buffer;
}

/** Plain noise, for as long as asked. */
function hiss(c: BaseAudioContext, seconds: number): AudioBuffer {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

const buses = new WeakMap<BaseAudioContext, Bus>();

function busOf({ c, out }: Desk): Bus {
  let bus = buses.get(c);
  if (!bus) {
    // Chords add up, so the loudest moments are held back gently.
    const hold = c.createDynamicsCompressor();
    hold.threshold.value = -16;
    hold.ratio.value = 3;
    hold.attack.value = 0.006;
    hold.release.value = 0.2;
    hold.connect(out);
    const echo = c.createConvolver();
    echo.buffer = impulse(c);
    echo.connect(hold);
    buses.set(c, (bus = { c, dry: hold, echo }));
  }
  return bus;
}

interface Voice {
  /** Seconds from now. */
  at?: number;
  vol?: number;
  dur?: number;
  /** -1 for the left, 1 for the right. */
  pan?: number;
  /** How much goes to the echo. */
  echo?: number;
}

/** `desk` gives the audio to play on, or null when there is none or sound is off. */
export function createNight(desk: () => Desk | null): Night {
  /** Join a voice to the page: its own volume, its place, and its share of the echo. */
  function place(bus: Bus, pan: number, echo: number): GainNode {
    const gain = bus.c.createGain();
    const panner = bus.c.createStereoPanner();
    panner.pan.value = pan;
    const send = bus.c.createGain();
    send.gain.value = echo;
    gain.connect(panner);
    panner.connect(bus.dry);
    panner.connect(send).connect(bus.echo);
    return gain;
  }

  /** Struck glass: a pure note, with a bright edge that fades first. */
  function glass(
    bus: Bus,
    f: number,
    { at = 0, vol = 0.2, dur = 1.1, pan = 0, echo = 0.5 }: Voice,
  ) {
    const { c } = bus;
    const t = c.currentTime + at;
    const gain = place(bus, pan, echo);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.004);
    gain.gain.setTargetAtTime(0, t + 0.004, dur / 4.5);

    const body = c.createOscillator();
    body.frequency.value = f;
    // A second note bends the first for a moment, which is what makes it ring.
    const edge = c.createOscillator();
    edge.frequency.value = f * 3.01;
    const depth = c.createGain();
    depth.gain.setValueAtTime(f * 1.1, t);
    depth.gain.setTargetAtTime(0, t, 0.05);
    edge.connect(depth).connect(body.frequency);
    const above = c.createOscillator();
    above.frequency.value = f * 2;
    const quieter = c.createGain();
    quieter.gain.setValueAtTime(0.22, t);
    quieter.gain.setTargetAtTime(0, t, dur / 9);
    above.connect(quieter).connect(gain);
    body.connect(gain);
    for (const o of [body, edge, above]) {
      o.start(t);
      o.stop(t + dur * 1.6);
    }
  }

  /** A low, warm note that swells and sinks. */
  function hum(bus: Bus, f: number, { at = 0, vol = 0.08, dur = 1.4, pan = 0, echo = 0.4 }: Voice) {
    const { c } = bus;
    const t = c.currentTime + at;
    const gain = place(bus, pan, echo);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + dur * 0.4);
    gain.gain.linearRampToValueAtTime(0, t + dur);
    const soft = c.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.setValueAtTime(f * 2, t);
    soft.frequency.linearRampToValueAtTime(f * 5, t + dur * 0.45);
    soft.frequency.linearRampToValueAtTime(f * 2, t + dur);
    soft.connect(gain);
    for (const cents of [-6, 6]) {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = f;
      o.detune.value = cents;
      o.connect(soft);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  /** A drum: a pure tone that drops too fast to be heard as a note. */
  function drum(
    bus: Bus,
    from: number,
    to: number,
    { at = 0, vol = 0.4, dur = 0.18, pan = 0, echo = 0.12 }: Voice,
  ) {
    const { c } = bus;
    const t = c.currentTime + at;
    const gain = place(bus, pan, echo);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.002);
    gain.gain.setTargetAtTime(0, t + 0.002, dur / 5);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.6);
    o.connect(gain);
    o.start(t);
    o.stop(t + dur * 1.6);
  }

  /** A burst of noise around `f`: the snap of a clap, or the tick of a cymbal. */
  function snap(
    bus: Bus,
    f: number,
    { at = 0, vol = 0.2, dur = 0.05, pan = 0, echo = 0.12 }: Voice,
  ) {
    const { c } = bus;
    const t = c.currentTime + at;
    const source = c.createBufferSource();
    source.buffer = hiss(c, dur);
    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.9;
    band.frequency.value = f;
    const gain = place(bus, pan, echo);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    source.connect(band).connect(gain);
    source.start(t);
  }

  /** Moving air. */
  function air(bus: Bus, from: number, to: number, { at = 0, vol = 0.05, dur = 1.5 }: Voice) {
    const { c } = bus;
    const t = c.currentTime + at;
    const source = c.createBufferSource();
    source.buffer = hiss(c, dur);
    const band = c.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.7;
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + dur);
    const gain = place(bus, 0, 0.5);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + dur * 0.65);
    gain.gain.linearRampToValueAtTime(0, t + dur);
    source.connect(band).connect(gain);
    source.start(t);
  }

  /** Play on the page's audio, if there is any. */
  const on = (draw: (bus: Bus) => void) => {
    try {
      const d = desk();
      if (d) draw(busOf(d));
    } catch {
      // Sound is a nicety: a browser that refuses it changes nothing else.
    }
  };

  return {
    pick: (contours) =>
      on((bus) => {
        const { c } = bus;
        const each = 0.2;
        contours.forEach((contour, k) => {
          const t = c.currentTime + k * (each + 0.02);
          const gain = place(bus, 0, 0.35);
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.3, t + 0.02);
          gain.gain.setValueAtTime(0.3, t + each * 0.55);
          gain.gain.linearRampToValueAtTime(0, t + each + 0.06);
          const o = c.createOscillator();
          const soft = c.createBiquadFilter();
          soft.type = "lowpass";
          soft.frequency.value = 2200;
          o.type = "triangle";
          contour.forEach((height, i) => {
            const f = semitones(VOICE, PITCH[Math.round(height) - 1] ?? 4);
            const when = t + (i / Math.max(1, contour.length - 1)) * each;
            if (i) o.frequency.exponentialRampToValueAtTime(f, when);
            else o.frequency.setValueAtTime(f, when);
          });
          o.connect(soft).connect(gain);
          o.start(t);
          o.stop(t + each + 0.1);
        });
      }),

    lit: (step) =>
      on((bus) => {
        drum(bus, 420, 75, { vol: 0.6, dur: 0.22 });
        // A clap is a few hands, not quite together.
        const clap = 0.1;
        [0, 0.011, 0.023].forEach((late, i) =>
          snap(bus, 1700, { at: clap + late, vol: 0.3, dur: i < 2 ? 0.012 : 0.11, echo: 0.3 }),
        );
        for (let i = 0; i < Math.min(step, 3); i++)
          snap(bus, 6000, {
            at: clap + 0.09 + i * 0.065,
            vol: 0.2 - i * 0.04,
            dur: 0.03,
            pan: i % 2 ? 0.4 : -0.4,
          });
      }),

    glow: () =>
      on((bus) => {
        drum(bus, 520, 190, { vol: 0.28, dur: 0.16 });
        snap(bus, 1100, { vol: 0.16, dur: 0.05 });
      }),

    knock: () =>
      on((bus) => {
        // A knock on wood: a low body, and an overtone that a phone's small speaker can carry.
        [330, 262].forEach((f, i) => {
          const { c } = bus;
          const t = c.currentTime + i * 0.1;
          const gain = place(bus, 0, 0.25);
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(0.5 - i * 0.12, t + 0.003);
          gain.gain.setTargetAtTime(0, t + 0.003, 0.035);
          for (const [times, share] of [
            [1, 1],
            [2.76, 0.22],
          ] as const) {
            const o = c.createOscillator();
            o.frequency.setValueAtTime(f * times * 1.25, t);
            o.frequency.exponentialRampToValueAtTime(f * times, t + 0.02);
            const part = c.createGain();
            part.gain.value = share;
            o.connect(part).connect(gain);
            o.start(t);
            o.stop(t + 0.3);
          }
        });
      }),

    arrive: (passing, lights) =>
      on((bus) => {
        air(bus, 300, 1600, { vol: 0.12, dur: lights + 0.3 });
        // D, A and E: open, and a little expectant.
        [0, 7, 14].forEach((s, i) =>
          hum(bus, semitones(D3, s), {
            at: i * 0.18,
            vol: 0.075 - i * 0.015,
            dur: lights + 1.1 - i * 0.18,
            pan: (i - 1) * 0.4,
          }),
        );
        passing.forEach(({ at, side }, i) =>
          glass(bus, degree(D5, [2, 5, 3, 6, 4, 7][i % 6]!), {
            at,
            vol: 0.075,
            dur: 0.6,
            pan: side * 0.75,
            echo: 1,
          }),
        );
        [0, 3, 5, 7].forEach((up, i) =>
          glass(bus, degree(D5, up), {
            at: lights + i * 0.07,
            vol: 0.2 - i * 0.035,
            dur: 1.8,
            pan: (i - 1.5) * 0.25,
            echo: 0.8,
          }),
        );
      }),

    leave: () =>
      on((bus) => {
        air(bus, 1400, 400, { vol: 0.1, dur: 0.3 });
        drum(bus, 440, 80, { at: 0.16, vol: 0.5, dur: 0.26, echo: 0.25 });
        snap(bus, 900, { at: 0.16, vol: 0.24, dur: 0.06, echo: 0.25 });
      }),

    close: () =>
      on((bus) => {
        [0, 3, 5, 6, 8].forEach((up, i) =>
          glass(bus, degree(D5 / 2, up), {
            at: i * 0.13,
            vol: 0.18 - i * 0.015,
            dur: 1.9,
            pan: (i - 2) * 0.2,
            echo: 0.7,
          }),
        );
        hum(bus, D3 / 2, { vol: 0.12, dur: 2.2 });
        hum(bus, semitones(D3, 7), { vol: 0.05, dur: 2.2, at: 0.1 });
      }),
  };
}
