import { describe, expect, it } from "vitest";
import { isNamed, loadParticles, saveParticles } from "../src/lib/particles";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("the particles named", () => {
  it("are kept for each standard", () => {
    const store = memory();
    expect(loadParticles("a", store)).toEqual({});
    saveParticles("a", { 啦: { named: 2, missed: false } }, store);
    saveParticles("b", { 喇: { named: 0, missed: true } }, store);
    expect(loadParticles("a", store)).toEqual({ 啦: { named: 2, missed: false } });
    expect(loadParticles("b", store)).toEqual({ 喇: { named: 0, missed: true } });
    expect(isNamed(loadParticles("a", store), "啦")).toBe(true);
    expect(isNamed(loadParticles("b", store), "喇")).toBe(false);
  });

  it("drop what is damaged, and do without storage", () => {
    const damaged = { standards: { a: { 啦: { named: "x" }, 喇: null, 啊: { named: 1 } } } };
    expect(loadParticles("a", memory({ "typo-hero:particles": JSON.stringify(damaged) }))).toEqual({
      啊: { named: 1, missed: false },
    });
    expect(loadParticles("a", memory({ "typo-hero:particles": "{" }))).toEqual({});
    expect(loadParticles("a", null)).toEqual({});
    expect(() => saveParticles("a", {}, null)).not.toThrow();
  });
});
