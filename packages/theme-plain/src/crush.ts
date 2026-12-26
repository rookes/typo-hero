/**
 * Percussion as an old games console made it: a stepped wave and rough noise, at a low sample
 * rate and with few levels of loudness. Web Audio has no node for that, so each hit is worked
 * out here, one sample at a time. They are all a fraction of a second long.
 */

export interface Hit {
  /** The pitch falls from one to the other, too fast to be heard as a note. */
  from: number;
  to: number;
  /** Seconds until it is gone. */
  dur: number;
  /** How much of it is noise, from 0 to 1. */
  noise?: number;
}

/** Samples a second. The console holds each one, which is what sounds crushed. */
const RATE = 11_025;
/** Levels from the middle to the loudest, as with 4 bits. */
const LEVELS = 8;

export function crushed(c: BaseAudioContext, { from, to, dur, noise = 0.3 }: Hit): AudioBuffer {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  const steps = Math.ceil(RATE * dur);
  const held = new Float32Array(steps);
  let phase = 0.25;
  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    phase = (phase + (from * (to / from) ** t) / RATE) % 1;
    const wave = 4 * Math.abs(phase - 0.5) - 1;
    const rough = Math.random() * 2 - 1;
    const loud = (1 - t) ** 2;
    held[i] = Math.round((wave * (1 - noise) + rough * noise) * loud * LEVELS) / LEVELS;
  }
  for (let i = 0; i < data.length; i++)
    data[i] = held[Math.min(steps - 1, Math.floor((i * RATE) / c.sampleRate))]!;
  return buffer;
}
