// These tests run in Chromium (Vitest browser mode), because playback cannot be faked.
import type { MediaRef, Player } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import mediaPlayer from "../src/index";

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).href;
const tone: MediaRef = { kind: "url", url: fixture("tone.mp3"), type: "audio" };
const clip: MediaRef = { kind: "url", url: fixture("clip.webm"), type: "video" };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let host: HTMLElement;
let player: Player;

beforeEach(() => {
  host = document.createElement("div");
  host.style.width = "320px";
  host.style.height = "180px";
  document.body.append(host);
  player = mediaPlayer.create(host);
});

afterEach(() => {
  player.destroy();
  host.remove();
});

describe("the media player", () => {
  it("plays media from a URL, and not subtitles alone", () => {
    expect(mediaPlayer.canPlay(tone)).toBe(true);
    expect(mediaPlayer.canPlay({ kind: "none" })).toBe(false);
  });

  it("loads audio at the start time, ready but not playing", async () => {
    await player.load(tone, 2);
    expect(player.time()).toBeCloseTo(2, 1);
    expect(player.playing()).toBe(false);
    const audio = host.querySelector("audio");
    expect(audio).not.toBeNull();
    expect(audio!.controls).toBe(false);
  });

  it("keeps time while playing, and holds it while paused", async () => {
    await player.load(tone, 1);
    await player.play();
    expect(player.playing()).toBe(true);
    await pause(400);
    const played = player.time();
    expect(played).toBeGreaterThan(1.2);
    expect(played).toBeLessThan(2);

    player.pause();
    expect(player.playing()).toBe(false);
    const held = player.time();
    await pause(200);
    expect(player.time()).toBe(held);
  });

  it("plays at the rate asked for, keeping the pitch, across loads", async () => {
    player.setRate!(1.25);
    await player.load(tone, 0);
    const audio = host.querySelector("audio")!;
    expect(audio.playbackRate).toBe(1.25);
    expect(audio.preservesPitch).toBe(true);
    player.setRate!(1);
    expect(audio.playbackRate).toBe(1);
  });

  it("seeks while paused, and while playing carries on from there", async () => {
    await player.load(tone, 0);
    await player.seek(3);
    expect(player.time()).toBeCloseTo(3, 1);
    expect(player.playing()).toBe(false);

    await player.play();
    await player.seek(1);
    await pause(200);
    expect(player.playing()).toBe(true);
    expect(player.time()).toBeGreaterThan(1);
    expect(player.time()).toBeLessThan(1.8);
  });

  it("only seeks when the same file is loaded again", async () => {
    await player.load(tone, 0);
    const audio = host.querySelector("audio")!;
    let reloads = 0;
    audio.addEventListener("loadstart", () => reloads++);
    await player.load(tone, 4);
    expect(host.querySelector("audio")).toBe(audio);
    expect(reloads).toBe(0);
    expect(player.time()).toBeCloseTo(4, 1);
  });

  it("stops at the end of the file", async () => {
    await player.load(tone, 4.8);
    await player.play();
    await pause(600);
    expect(player.playing()).toBe(false);
    expect(player.time()).toBeCloseTo(5, 1);
  });

  it("shows video filling its area, with no controls of its own", async () => {
    await player.load(clip, 1);
    const video = host.querySelector("video")!;
    expect(video).not.toBeNull();
    expect(video.controls).toBe(false);
    expect(video.playsInline).toBe(true);
    expect(video.getBoundingClientRect().width).toBe(320);
    expect(player.time()).toBeCloseTo(1, 1);
  });

  it("swaps its element when the kind of media changes", async () => {
    await player.load(tone, 0);
    await player.load(clip, 0);
    expect(host.querySelector("audio")).toBeNull();
    expect(host.querySelectorAll("video")).toHaveLength(1);
  });

  it("explains a file it cannot play", async () => {
    const missing: MediaRef = { kind: "url", url: fixture("missing.mp3"), type: "audio" };
    await expect(player.load(missing, 0)).rejects.toThrow(/could not be played/);
    // It recovers when given a good file.
    await player.load(tone, 1);
    expect(player.time()).toBeCloseTo(1, 1);
  });

  it("refuses to play or seek before anything is loaded", async () => {
    await expect(player.play()).rejects.toThrow(/Load media/);
    await expect(player.seek(1)).rejects.toThrow(/Load media/);
    expect(player.time()).toBe(0);
    expect(player.playing()).toBe(false);
  });

  it("gives up loading, and leaves the page, when destroyed", async () => {
    const loading = player.load(tone, 0);
    player.destroy();
    await expect(loading).rejects.toThrow(/closed/);
    expect(host.children).toHaveLength(0);
  });
});
