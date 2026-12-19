import { describe, expect, it } from "vitest";
import timerPlayer, { createTimerPlayer } from "../src/index";

/** A timer player on a clock the test moves by hand, in milliseconds. */
function setup() {
  let ms = 1000;
  const plugin = createTimerPlayer({ now: () => ms });
  const player = plugin.create(null);
  return { player, wait: (seconds: number) => (ms += seconds * 1000) };
}

describe("the timer player", () => {
  it("plays subtitles alone, and nothing with media", () => {
    expect(timerPlayer.canPlay({ kind: "none" })).toBe(true);
    expect(timerPlayer.canPlay({ kind: "url", url: "clip.mp3", type: "audio" })).toBe(false);
  });

  it("refuses to load media", async () => {
    const { player } = setup();
    await expect(player.load({ kind: "url", url: "clip.mp3", type: "audio" }, 0)).rejects.toThrow(
      /no media/,
    );
  });

  it("loads at the start time, and waits there until played", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 12.5);
    wait(3);
    expect(player.time()).toBe(12.5);
    expect(player.playing()).toBe(false);
  });

  it("plays faster when asked, from the moment it is asked", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 10);
    await player.play();
    wait(2);
    player.setRate!(1.5);
    wait(2);
    expect(player.time()).toBe(15);
    player.pause();
    wait(5);
    expect(player.time()).toBe(15);
  });

  it("keeps time while playing, and holds it while paused", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 10);
    await player.play();
    wait(2);
    expect(player.time()).toBe(12);
    expect(player.playing()).toBe(true);
    player.pause();
    wait(5);
    expect(player.time()).toBe(12);
    expect(player.playing()).toBe(false);
    await player.play();
    wait(1);
    expect(player.time()).toBe(13);
  });

  it("ignores a second play, so time is not lost", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 0);
    await player.play();
    wait(2);
    await player.play();
    wait(1);
    expect(player.time()).toBe(3);
  });

  it("seeks while playing and carries on from there", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 0);
    await player.play();
    wait(4);
    await player.seek(30);
    wait(1);
    expect(player.time()).toBe(31);
    expect(player.playing()).toBe(true);
  });

  it("seeks while paused and stays paused", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 0);
    await player.seek(8);
    wait(2);
    expect(player.time()).toBe(8);
    expect(player.playing()).toBe(false);
  });

  it("never goes before the start", async () => {
    const { player } = setup();
    await player.load({ kind: "none" }, -3);
    expect(player.time()).toBe(0);
    await player.seek(-1);
    expect(player.time()).toBe(0);
  });

  it("stops when destroyed", async () => {
    const { player, wait } = setup();
    await player.load({ kind: "none" }, 5);
    await player.play();
    wait(1);
    player.destroy();
    expect(player.playing()).toBe(false);
  });
});
