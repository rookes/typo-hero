import { describe, expect, it } from "vitest";
import { spray, SPRAY, type Speck } from "../../src/lib/play/spray";

const typo = { left: 40, right: 70, top: 500, bottom: 530 };
const to = { x: 200, y: 300 };
/** The same every time, and spread evenly enough. */
let drawn = 0;
const random = () => (++drawn * 0.61803398875) % 1;
const at = spray({ from: [typo], to, bursts: 620, width: 100, random });
const far = ({ to: { x, y } }: Speck) => Math.hypot(x - to.x, y - to.y);
const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

describe("a spray of juice", () => {
  it("starts at the typos and is drawn into the middle", () => {
    expect(at(0)).toEqual([]);
    for (const { to } of at(20)) {
      expect(to.x).toBeGreaterThan(typo.left - SPRAY.thrown[1]);
      expect(to.x).toBeLessThan(typo.right + SPRAY.thrown[1]);
    }
    expect(mean(at(600).map(far))).toBeLessThan(mean(at(200).map(far)) * 0.6);
  });

  it("is many fine specks", () => {
    const specks = at(300);
    expect(specks.length).toBeGreaterThan(100);
    for (const { size, opacity } of specks) {
      expect(size).toBeLessThanOrEqual(SPRAY.size[1]);
      expect(opacity).toBeGreaterThan(0);
      expect(opacity).toBeLessThanOrEqual(1);
    }
  });

  it("bursts out once it gets there, and is gone", () => {
    expect(mean(at(1000).map(far))).toBeGreaterThan(30);
    expect(at(620 + SPRAY.burst.takes[1])).toEqual([]);
  });

  it("is nothing without typos", () => {
    expect(spray({ from: [], to, bursts: 620, width: 100 })(300)).toEqual([]);
  });
});
