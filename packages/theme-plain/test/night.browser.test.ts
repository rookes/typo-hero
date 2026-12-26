// The sounds of the street at night, rendered faster than real time and measured.
import { describe, expect, it } from "vitest";
import { createNight, type Night } from "../src/night";

const RATE = 22_050;
/** The audio has been running a while when a sound plays, as it has on a page. */
const LEAD = 0.25;

/** Render what one call plays, at the page's own volume. */
async function render(play: (night: Night) => void, seconds = 5) {
  const c = new OfflineAudioContext(2, RATE * (LEAD + seconds), RATE);
  const out = c.createGain();
  out.gain.value = 0.5;
  out.connect(c.destination);
  const night = createNight(() => ({ c, out }));
  night.pick([]);
  void c.suspend(LEAD).then(() => {
    play(night);
    void c.resume();
  });
  const buffer = await c.startRendering();
  const [left, right] = [0, 1].map((side) =>
    buffer.getChannelData(side).subarray(Math.floor(LEAD * RATE)),
  ) as [Float32Array, Float32Array];
  /** The loudest moment, and the overall strength of a stretch of it, in seconds. */
  const peak = (from: number, to: number) => {
    let most = 0;
    for (let i = Math.floor(from * RATE); i < Math.min(left.length, to * RATE); i++)
      most = Math.max(most, Math.abs(left[i]!), Math.abs(right[i]!));
    return most;
  };
  /** The pitch of a stretch, by counting how often the wave crosses the middle. */
  const pitch = (from: number, to: number) => {
    let crossings = 0;
    for (let i = Math.floor(from * RATE) + 1; i < to * RATE; i++)
      if (left[i - 1]! < 0 && left[i]! >= 0) crossings++;
    return crossings / (to - from);
  };
  return { peak, pitch };
}

const SOUNDS: Record<string, { play: (night: Night) => void; over: number }> = {
  pick: { play: (n) => n.pick([[2, 5]]), over: 1.8 },
  lit: { play: (n) => n.lit(0), over: 3.2 },
  "lit, after many in a row": { play: (n) => n.lit(12), over: 3.2 },
  glow: { play: (n) => n.glow(), over: 2.8 },
  knock: { play: (n) => n.knock(), over: 1.8 },
  arrive: { play: (n) => n.arrive(1.7), over: 5.8 },
  "arrive, with reduced motion": { play: (n) => n.arrive(0.22), over: 4 },
  leave: { play: (n) => n.leave(), over: 2.8 },
  close: { play: (n) => n.close(), over: 4.6 },
};

describe("the sounds of the street", () => {
  for (const [name, { play, over }] of Object.entries(SOUNDS))
    it(`${name}: can be heard, never harsh, and fades away`, async () => {
      const { peak } = await render(play, over + 0.5);
      const loudest = peak(0, over);
      expect(loudest).toBeGreaterThan(0.04);
      // Well under the point where it would crackle, and no louder than speech.
      expect(loudest).toBeLessThan(0.35);
      expect(peak(over, over + 0.5)).toBeLessThan(0.004);
    });

  it("answers are quieter and shorter than the chord of the way in", async () => {
    const chord = await render((n) => n.arrive(0), 2);
    for (const play of [SOUNDS.lit!.play, SOUNDS.glow!.play, SOUNDS.leave!.play]) {
      const { peak } = await render(play, 2);
      expect(peak(0, 2)).toBeLessThan(chord.peak(0, 2) * 0.75);
      expect(peak(0.7, 2)).toBeLessThan(chord.peak(0.7, 2) * 0.4);
    }
  });

  it("the chord of the way in waits for the sign to light", async () => {
    const { peak } = await render(SOUNDS.arrive!.play, 3);
    expect(peak(1.7, 2.2)).toBeGreaterThan(peak(0, 1.65) * 1.5);
  });

  it("starts without a click", async () => {
    for (const play of [SOUNDS.lit!.play, SOUNDS.pick!.play, SOUNDS.arrive!.play])
      expect((await render(play, 1)).peak(0, 0.0005)).toBeLessThan(0.03);
  });

  it("hums a tone the way its pitch moves", async () => {
    const ends = async (contour: number[]) => {
      const { pitch } = await render((n) => n.pick([contour]), 1);
      return [pitch(0.01, 0.07), pitch(0.13, 0.19)] as const;
    };
    const rising = await ends([2, 5]);
    expect(rising[1]).toBeGreaterThan(rising[0] * 1.2);
    const falling = await ends([2, 1]);
    expect(falling[1]).toBeLessThan(falling[0]);
    const high = await ends([5, 5]);
    const low = await ends([2, 2]);
    expect(high[0]).toBeGreaterThan(low[0] * 1.2);
  });

  it("plays nothing without audio, such as with sound off", () => {
    const night = createNight(() => null);
    expect(() => {
      night.lit(0);
      night.arrive(1);
    }).not.toThrow();
  });
});
