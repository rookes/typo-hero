// These tests run in Chromium (Vitest browser mode), against a stand-in for YouTube's API
// (fake-youtube.js), so they need no connection.
import "./fake-youtube.js";
import type { MediaRef, Player } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import youtubePlayer from "../src/index";

interface FakePlayer {
  video: string | null;
  rate: number;
  muted: boolean;
  unloaded: string[];
  frame: HTMLIFrameElement;
  set(state: number): void;
  showAd(): void;
}
const fake = (
  window as unknown as {
    fakeYouTube: {
      players: FakePlayer[];
      refusePlay: boolean;
      ignorePlay: boolean;
      slowStart: number;
      cues: number;
      failNextPlay: number;
      lateSeek: boolean;
      stuck: boolean;
      loaded: number;
      loads: number;
      ads: number;
      adState: number;
    };
  }
).fakeYouTube;

const video = (id: string): MediaRef => ({ kind: "hosted", site: "youtube", id });
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let host: HTMLElement;
let player: Player;

beforeEach(() => {
  fake.refusePlay = false;
  fake.ignorePlay = false;
  fake.slowStart = 30;
  fake.failNextPlay = 0;
  fake.lateSeek = false;
  fake.stuck = false;
  fake.loaded = 20;
  fake.loads = 0;
  fake.ads = 0;
  fake.adState = -1;
  host = document.createElement("div");
  Object.assign(host.style, { position: "relative", width: "320px", height: "180px" });
  document.body.append(host);
  player = youtubePlayer.create(host);
});

afterEach(() => {
  player.destroy();
  host.remove();
});

describe("the YouTube player", () => {
  it("plays YouTube videos only", () => {
    expect(youtubePlayer.canPlay(video("abc"))).toBe(true);
    expect(youtubePlayer.canPlay({ kind: "hosted", site: "vimeo", id: "1" })).toBe(false);
    expect(youtubePlayer.canPlay({ kind: "url", url: "a.mp3", type: "audio" })).toBe(false);
    expect(youtubePlayer.canPlay({ kind: "none" })).toBe(false);
  });

  it("cues a video at the start time, ready but not playing", async () => {
    await player.load(video("abc"), 12);
    expect(player.time()).toBe(12);
    expect(player.playing()).toBe(false);
    expect(fake.players.at(-1)!.video).toBe("abc");
  });

  it("is ready only once the video has loaded, silently, and then starts at once", async () => {
    fake.slowStart = 600;
    const asked = performance.now();
    const loading = player.load(video("abc"), 12);
    await pause(300);
    const yt = fake.players.at(-1)!;
    expect(yt.muted).toBe(true);
    await loading;
    expect(performance.now() - asked).toBeGreaterThan(550);
    expect(player.playing()).toBe(false);
    expect(player.time()).toBe(12);
    const pressed = performance.now();
    await player.play();
    expect(performance.now() - pressed).toBeLessThan(300);
    expect(yt.muted).toBe(false);
  });

  it("is ready all the same when the browser will not play even a muted video", async () => {
    fake.refusePlay = true;
    await player.load(video("abc"), 12);
    expect(player.playing()).toBe(false);
    expect(player.time()).toBe(12);
  });

  it("keeps YouTube's iframe from taking taps, keys and captions", async () => {
    await player.load(video("abc"), 0);
    await player.play();
    const yt = fake.players.at(-1)!;
    expect(yt.unloaded).toContain("captions");
    expect(yt.frame.tabIndex).toBe(-1);
    expect(getComputedStyle(yt.frame).pointerEvents).toBe("none");
    expect((host.firstElementChild as HTMLElement).inert).toBe(true);
  });

  it("counts on smoothly between YouTube's time reports, and holds while paused", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    expect(player.playing()).toBe(true);
    const seen: number[] = [];
    for (let i = 0; i < 8; i++) {
      seen.push(player.time());
      await pause(30);
    }
    // YouTube reports every quarter second here; the player's time moves in between.
    expect(new Set(seen).size).toBeGreaterThan(4);
    expect(seen.every((t, i) => i === 0 || t >= seen[i - 1]!)).toBe(true);
    expect(seen.at(-1)!).toBeGreaterThan(5.1);
    expect(seen.at(-1)!).toBeLessThan(5.8);

    player.pause();
    expect(player.playing()).toBe(false);
    const held = player.time();
    await pause(150);
    expect(player.time()).toBe(held);
  });

  it("goes on from where it stopped after a pause, without jumping ahead", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    await pause(400);
    player.pause();
    const held = player.time();
    await pause(900);
    await player.play();
    expect(player.time() - held).toBeLessThan(0.3);
  });

  it("seeks while paused without starting to play", async () => {
    await player.load(video("abc"), 0);
    await player.play();
    player.pause();
    await player.seek(30);
    expect(player.time()).toBe(30);
    expect(player.playing()).toBe(false);
    // Loading the same video again only seeks.
    await player.load(video("abc"), 40);
    expect(player.time()).toBe(40);
    expect(fake.players).toHaveLength(1);
  });

  it("seeks a video that has not loaded by cueing it again, so it does not start", async () => {
    fake.refusePlay = true;
    await player.load(video("abc"), 0);
    await player.seek(8);
    expect(player.time()).toBe(8);
    expect(player.playing()).toBe(false);
  });

  it("says it is waiting while a video stops part-way to load more, and then goes on", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    expect(player.waiting!()).toBe(false);
    const yt = fake.players.at(-1)!;
    yt.set(3);
    expect(player.playing()).toBe(false);
    expect(player.waiting!()).toBe(true);
    const held = player.time();
    await pause(200);
    expect(player.time()).toBe(held);
    yt.set(1);
    expect(player.playing()).toBe(true);
    expect(player.waiting!()).toBe(false);
    // Once told to pause it waits for nothing, even if it was loading.
    yt.set(3);
    player.pause();
    expect(player.waiting!()).toBe(false);
  });

  it("does not count a stop to load more as time played, even if no one asked meanwhile", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    await pause(100);
    const before = player.time();
    const yt = fake.players.at(-1)!;
    yt.set(3);
    await pause(900);
    yt.set(1);
    expect(player.time() - before).toBeLessThan(0.3);
  });

  it("goes to a part that has not loaded without waiting for YouTube to say so", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    player.pause();
    fake.lateSeek = true;
    const asked = performance.now();
    await player.seek(300);
    // YouTube loads nothing while paused, so each moment spent here is a moment lost.
    expect(performance.now() - asked).toBeLessThan(700);
    expect(player.time()).toBe(300);
    await player.play();
    expect(player.time()).toBeGreaterThanOrEqual(300);
    expect(player.time()).toBeLessThan(301);
  });

  it("loads a video again when it is stuck, from the same place and at the same speed", async () => {
    await player.load(video("abc"), 5);
    player.setRate!(0.75);
    await player.play();
    player.pause();
    await player.seek(50);
    fake.stuck = true;
    const asked = performance.now();
    await player.play();
    expect(performance.now() - asked).toBeLessThan(6_000);
    expect(player.playing()).toBe(true);
    expect(player.time()).toBeGreaterThanOrEqual(50);
    expect(player.time()).toBeLessThan(51);
    expect(fake.players.at(-1)!.rate).toBe(0.75);
  }, 10_000);

  it("leaves a video alone that is only slow, so nothing it has loaded is lost", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    player.pause();
    await player.seek(50);
    fake.stuck = true;
    fake.loaded = 1;
    const playing = player.play();
    await pause(5_500);
    expect(player.playing()).toBe(false);
    expect(player.waiting!()).toBe(true);
    fake.players.at(-1)!.set(1);
    await playing;
    expect(player.playing()).toBe(true);
  }, 10_000);

  // YouTube does not say what an ad looks like from outside, so either state must do.
  describe.each([
    ["unstarted", -1],
    ["playing", 1],
  ])("during an ad that YouTube calls %s", (_, adState) => {
    const yt = () => fake.players.at(-1)!;
    const layer = () => host.firstElementChild as HTMLElement;
    const skip = () => yt().frame.contentDocument!.querySelector("button")!;
    beforeEach(() => (fake.adState = adState));

    /** The iframe is in front and takes taps, so Skip can be pressed; or it is not. */
    function expectFront(front: boolean) {
      expect(host.hasAttribute("data-front")).toBe(front);
      expect(layer().inert).toBe(!front);
      expect(getComputedStyle(layer()).pointerEvents).toBe(front ? "auto" : "none");
      expect(getComputedStyle(yt().frame).pointerEvents).toBe(front ? "auto" : "none");
      expect(yt().frame.getAttribute("aria-hidden")).toBe(String(!front));
    }

    it("comes to the front while it loads, and is ready once the ad is skipped", async () => {
      fake.ads = 1;
      let ready = false;
      const loading = player.load(video("abc"), 12).then(() => (ready = true));
      await vi.waitFor(() => expectFront(true), 3_000);
      expect(ready).toBe(false);
      skip().click();
      await loading;
      expectFront(false);
      expect(player.playing()).toBe(false);
      expect(player.time()).toBe(12);
    });

    it("waits part-way without starting the video over, and goes on from there", async () => {
      await player.load(video("abc"), 5);
      await player.play();
      await pause(400);
      yt().showAd();
      await vi.waitFor(() => expectFront(true), 3_000);
      expect(player.playing()).toBe(false);
      expect(player.waiting!()).toBe(true);
      const held = player.time();
      await pause(5_000);
      expect(player.time() - held).toBeLessThan(0.1);
      expect(fake.loads).toBe(0);
      skip().click();
      await vi.waitFor(() => expectFront(false), 1_000);
      expect(player.playing()).toBe(true);
      expect(player.waiting!()).toBe(false);
    }, 10_000);

    it("steps back when the game pauses it", async () => {
      await player.load(video("abc"), 5);
      await player.play();
      yt().showAd();
      await vi.waitFor(() => expectFront(true), 3_000);
      player.pause();
      expectFront(false);
      await pause(1_800);
      expectFront(false);
    });
  });

  it("stays behind while a video plays", async () => {
    await player.load(video("abc"), 5);
    await player.play();
    for (let i = 0; i < 20; i++) {
      expect(host.hasAttribute("data-front")).toBe(false);
      await pause(100);
    }
  });

  it("plays at the rate asked for, across loads", async () => {
    player.setRate!(1.25);
    await player.load(video("abc"), 0);
    expect(fake.players.at(-1)!.rate).toBe(1.25);
    await player.load(video("def"), 0);
    expect(fake.players.at(-1)!.rate).toBe(1.25);
  });

  it("links to a moment of a video, and to nothing else", () => {
    expect(youtubePlayer.link!(video("abc"), 83.6)).toBe("https://youtu.be/abc?t=83");
    expect(youtubePlayer.link!({ kind: "none" }, 5)).toBeNull();
  });

  it("says plainly when a video cannot be played", async () => {
    await expect(player.load(video("missing"), 0)).rejects.toThrow(/removed or made private/);
  });

  it("fails to play within a few seconds when YouTube will not start, so the app asks for a tap", async () => {
    await player.load(video("abc"), 0);
    fake.ignorePlay = true;
    await expect(player.play()).rejects.toThrow(/Tap to play/);
  }, 6_000);

  it("asks for a tap at once when the browser refuses to play, and then plays", async () => {
    await player.load(video("abc"), 12);
    fake.refusePlay = true;
    const asked = performance.now();
    await expect(player.play()).rejects.toThrow(/Tap to play/);
    expect(performance.now() - asked).toBeLessThan(1000);
    fake.refusePlay = false;
    await player.play();
    expect(player.playing()).toBe(true);
    expect(player.time()).toBeGreaterThanOrEqual(12);
  });

  it("waits for a video that is slow to load, which YouTube calls unstarted", async () => {
    fake.slowStart = 3_600;
    await player.load(video("abc"), 12);
    await player.play();
    expect(player.playing()).toBe(true);
    expect(player.time()).toBeLessThan(13);
  }, 6_000);

  it("keeps what has loaded when asked to play from the same place again", async () => {
    await player.load(video("abc"), 12);
    const first = player.play();
    const cues = fake.cues;
    await player.seek(12);
    const again = performance.now();
    await player.play();
    await first;
    expect(fake.cues).toBe(cues);
    expect(performance.now() - again).toBeLessThan(700);
    expect(player.playing()).toBe(true);
  });

  it("plays straight after loading, though YouTube says cued before it is", async () => {
    // YouTube answers "cued" at once and finishes cueing later; a play in between is refused.
    await player.load(video("abc"), 20);
    await player.play();
    expect(player.playing()).toBe(true);
    expect(player.time()).toBeGreaterThanOrEqual(20);
    // The same after a seek that has to cue the video again.
    await player.load(video("def"), 0);
    await player.seek(9);
    await player.play();
    expect(player.playing()).toBe(true);
  });

  it("tries again after an error, which must not block every later play", async () => {
    await player.load(video("abc"), 0);
    fake.failNextPlay = 2;
    await expect(player.play()).rejects.toThrow(/address is wrong/);
    await player.play();
    expect(player.playing()).toBe(true);
  });

  it("leaves the host empty when destroyed", async () => {
    await player.load(video("abc"), 0);
    player.destroy();
    expect(host.childElementCount).toBe(0);
  });
});
