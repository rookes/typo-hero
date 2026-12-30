import { describe as group, expect, it } from "vitest";
import {
  applyEdit,
  canShareLine,
  changedRange,
  checkFix,
  changeOf,
  hitZone,
  isHit,
  isValid,
  judgeEdit,
  tighten,
  type Change,
} from "../src/index";

group("edits", () => {
  it("applies swaps, insertions and omissions, counting rare characters as one", () => {
    const text = "𠻹一路做";
    expect(applyEdit(text, { start: 2, end: 4, replacement: "老祖" })).toBe("𠻹一老祖");
    expect(applyEdit(text, { start: 1, end: 1, replacement: "㗎" })).toBe("𠻹㗎一路做");
    expect(applyEdit(text, { start: 0, end: 1, replacement: "" })).toBe("一路做");
  });

  it("lets no typo change the text another relies on, whichever comes first", () => {
    // 陽 added to 太 in 太多, which goes with 太.
    const added = { start: 1, end: 1, replacement: "陽", keeps: { from: 0, to: 1 } };
    const swap = (start: number) => ({ start, end: start + 1, replacement: "大" });
    expect(canShareLine(swap(0), added)).toBe(false);
    expect(canShareLine(added, swap(0))).toBe(false);
    expect(canShareLine(swap(1), added)).toBe(true);
    expect(canShareLine({ start: 0, end: 0, replacement: "你" }, added)).toBe(true);
    expect(canShareLine(swap(0), { ...added, keeps: undefined })).toBe(true);
  });

  it("hit zones cover new characters, or both sides of a gap", () => {
    expect(hitZone({ start: 2, end: 4, replacement: "ab" }, 4)).toEqual({ from: 2, to: 4 });
    expect(hitZone({ start: 2, end: 2, replacement: "x" }, 5)).toEqual({ from: 2, to: 3 });
    expect(hitZone({ start: 2, end: 3, replacement: "" }, 3)).toEqual({ from: 1, to: 3 });
    expect(hitZone({ start: 0, end: 1, replacement: "" }, 3)).toEqual({ from: 0, to: 1 });
    const drop = { start: 2, end: 3, replacement: "" };
    const shown = applyEdit("abc", drop);
    expect(isHit(drop, shown, 1)).toBe(true);
    expect(isHit(drop, shown, 0)).toBe(false);
  });

  it("checks fixes and rejects edits that change nothing", () => {
    expect(checkFix("hello there", " hello  there ")).toBe(true);
    expect(checkFix("hello", "hallo")).toBe(false);
    expect(isValid("abc", { start: 1, end: 2, replacement: "b" })).toBe(false);
    expect(isValid("abc", { start: 2, end: 5, replacement: "" })).toBe(false);
    expect(isValid("a", { start: 0, end: 1, replacement: "" })).toBe(false);
    expect(changeOf("cat sat", { start: 4, end: 4, replacement: "x" })).toEqual({
      was: "",
      now: "x",
      next: "s",
    });
    expect(changeOf("their", { start: 0, end: 5, replacement: "there" })).toEqual({
      was: "their",
      now: "there",
      next: null,
    });
  });

  it("tighten keeps only the characters that change", () => {
    expect(tighten("their", { start: 0, end: 5, replacement: "there" })).toEqual({
      start: 3,
      end: 5,
      replacement: "re",
    });
    expect(tighten("ab", { start: 0, end: 1, replacement: "aa" })).toEqual({
      start: 1,
      end: 1,
      replacement: "a",
    });
  });

  it("finds the changed part of a line", () => {
    expect(changedRange("same", "same")).toBeNull();
    expect(changedRange("I went home", "I want home")).toEqual({ from: 3, to: 4 });
    expect(changedRange("the cat", "the fat cat")).toEqual({ from: 4, to: 4 });
    expect(changedRange("佢嚟咗喇", "佢嚟喇")).toEqual({ from: 2, to: 3 });
  });

  it("judges in-place edits", () => {
    const make = (original: string, edit: Change) => ({
      original,
      shown: applyEdit(original, edit),
      edit,
    });
    const swap = make("I went home", { start: 3, end: 4, replacement: "a" }); // I want home
    expect(judgeEdit(swap, "I went home")).toEqual({ result: "catch", fixed: true });
    expect(judgeEdit(swap, "I wint home")).toEqual({ result: "catch", fixed: false });
    expect(judgeEdit(swap, "I want home", { from: 3, to: 4 })).toEqual({
      result: "catch",
      fixed: null,
    });
    expect(judgeEdit(swap, "I want hose")).toEqual({ result: "wrong-spot", fixed: null });
    expect(judgeEdit(swap, "I want home", { from: 0, to: 1 })).toEqual({
      result: "wrong-spot",
      fixed: null,
    });
    // Selecting everything is too broad to count.
    expect(judgeEdit(swap, "I want home", { from: 0, to: 11 })).toEqual({
      result: "wrong-spot",
      fixed: null,
    });
    expect(judgeEdit(swap, "I want home")).toEqual({ result: "none", fixed: null });

    const dropped = make("He came in.", { start: 3, end: 8, replacement: "" }); // He in.
    expect(judgeEdit(dropped, "He came in.")).toEqual({ result: "catch", fixed: true });
    expect(judgeEdit(dropped, "He in.", { from: 2, to: 3 })).toEqual({
      result: "catch",
      fixed: null,
    });

    const added = make("the cat", { start: 4, end: 4, replacement: "the " }); // the the cat
    expect(judgeEdit(added, "the cat")).toEqual({ result: "catch", fixed: true });

    const clean = { original: "Fine.", shown: "Fine.", edit: null };
    expect(judgeEdit(clean, "Fine!")).toEqual({ result: "false-alarm", fixed: null });
    expect(judgeEdit(clean, "Fine.", { from: 0, to: 1 })).toEqual({
      result: "false-alarm",
      fixed: null,
    });
  });
});
