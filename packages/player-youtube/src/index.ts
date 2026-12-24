/**
 * The YouTube player: plays a video on YouTube through YouTube's own iframe player.
 *
 * It plays any track whose media is `{ kind: "hosted", site: "youtube", id }`. The iframe
 * shows no controls, takes no taps or keys (the app draws and handles them all), and
 * YouTube's own captions are turned off, since the game shows the subtitles. It needs a
 * connection. YouTube reports the time a few times a second, so between reports the player
 * counts on from the last one, for subtitles that change on time.
 */
import { API_VERSION, definePlayer, type MediaRef, type Player } from "@typo-hero/core";
import { loadApi, PROBLEMS, State, type YouTubePlayer } from "./youtube";

/** The site name a hosted track gives for YouTube. */
export const SITE = "youtube";

/** How long to wait for YouTube before giving up, in milliseconds. */
const WAIT = {
  load: 15_000,
  /** How long a play may sit idle before the browser is taken to be refusing it. */
  play: 3_000,
  /** How long a play may buffer, which is slow rather than refused. */
  buffering: 20_000,
  seek: 4_000,
};

/** The most the player counts on past YouTube's last report, in seconds. */
const MOST_AHEAD = 1;

const isYouTube = (media: MediaRef): media is Extract<MediaRef, { kind: "hosted" }> =>
  media.kind === "hosted" && media.site === SITE;

function create(host: HTMLElement): Player {
  const page = host.ownerDocument.defaultView ?? window;
  // The iframe sits in a layer that is inert: no taps, no keys, no focus.
  const layer = host.ownerDocument.createElement("div");
  layer.inert = true;
  Object.assign(layer.style, { position: "absolute", inset: "0", pointerEvents: "none" });
  const target = host.ownerDocument.createElement("div");
  layer.append(target);
  host.append(layer);

  let yt: YouTubePlayer | null = null;
  let ready: Promise<YouTubePlayer> | null = null;
  /** The video cued or playing. */
  let video: string | null = null;
  /** False from cueing a video until it first plays: until then, YouTube's time means nothing. */
  let started = false;
  /** The time to start from, before the video has started. */
  let pending = 0;
  let rate = 1;
  let state: number = State.unstarted;
  let failure: Error | null = null;
  let closed = false;
  /** YouTube's last reported time, and when it changed, to count on from. */
  let report = { time: 0, at: 0 };
  /** False from a pause until the first look at the time once it plays again. */
  let moving = false;
  /** The last time given, so time never runs backwards while playing. */
  let given = 0;

  const failed = (code: number) =>
    new Error(`The video could not be played: ${PROBLEMS[code] ?? "YouTube reported a problem"}.`);

  /**
   * Wait until `done` is true, checking often; fail on an error, or on giving up. While
   * `patient` is true the wait is longer, for slow progress such as buffering.
   */
  function until(
    done: () => boolean,
    ms: number,
    giveUp?: string,
    patient: () => boolean = () => false,
  ): Promise<void> {
    const start = performance.now();
    return new Promise((resolve, reject) => {
      const check = () => {
        if (closed) return reject(new Error("The player was closed."));
        if (failure) return reject(failure);
        if (done()) return resolve();
        const limit = patient() ? WAIT.buffering : ms;
        if (performance.now() - start > limit)
          return giveUp ? reject(new Error(giveUp)) : resolve();
        setTimeout(check, 40);
      };
      check();
    });
  }

  /** Keep YouTube's own captions and controls out of the picture. */
  function quiet(player: YouTubePlayer) {
    try {
      player.unloadModule?.("captions");
      player.unloadModule?.("cc");
    } catch {
      // Older players have no captions module to unload.
    }
    const frame = player.getIframe?.();
    if (frame) {
      frame.tabIndex = -1;
      frame.style.pointerEvents = "none";
      frame.setAttribute("aria-hidden", "true");
    }
  }

  /** YouTube's player, made the first time it is needed. */
  function ensure(): Promise<YouTubePlayer> {
    ready ??= loadApi(page).then(
      (api) =>
        new Promise<YouTubePlayer>((resolve, reject) => {
          const made = new api.Player(target, {
            host: "https://www.youtube-nocookie.com",
            width: "100%",
            height: "100%",
            playerVars: {
              autoplay: 0,
              controls: 0,
              disablekb: 1,
              fs: 0,
              iv_load_policy: 3,
              playsinline: 1,
              rel: 0,
              cc_load_policy: 0,
              origin: page.location.origin,
            },
            events: {
              onReady: () => {
                quiet(made);
                resolve((yt = made));
              },
              onStateChange: (event) => {
                state = event.data;
                if (state === State.playing) quiet(made);
              },
              onError: (event) => {
                failure = failed(event.data);
                reject(failure);
              },
            },
          });
          setTimeout(() => reject(new Error("YouTube's player did not start.")), WAIT.load);
        }),
    );
    return ready;
  }

  function cue(player: YouTubePlayer, id: string, start: number) {
    failure = null;
    // YouTube answers the API at once but finishes cueing later, and reports it with an
    // event. Playing before then is refused, so only the event counts.
    state = State.unstarted;
    started = false;
    pending = Math.max(0, start);
    given = pending;
    player.cueVideoById({ videoId: id, startSeconds: pending });
  }

  async function seek(seconds: number) {
    const player = yt;
    if (!player || !video) throw new Error("Load a video before playing or seeking it.");
    const to = Math.max(0, seconds);
    if (!started) {
      // Seeking a cued video would start it playing, so cue it again from the new time.
      cue(player, video, to);
      await until(() => state === State.cued, WAIT.load);
      return;
    }
    const wasPlaying = player.getPlayerState() === State.playing;
    player.seekTo(to, true);
    given = to;
    report = { time: to, at: performance.now() };
    await until(() => Math.abs(player.getCurrentTime() - to) < 0.5, WAIT.seek);
    if (!wasPlaying && player.getPlayerState() !== State.paused) player.pauseVideo();
  }

  return {
    async load(media: MediaRef, start: number) {
      if (!isYouTube(media)) throw new Error("The YouTube player needs a YouTube video.");
      const player = await ensure();
      if (video !== media.id) {
        video = media.id;
        cue(player, media.id, start);
        await until(() => state === State.cued, WAIT.load);
      } else await seek(start);
      player.setPlaybackRate(rate);
    },
    async play() {
      const player = yt;
      if (!player || !video) throw new Error("Load a video before playing or seeking it.");
      if (player.getPlayerState() === State.playing) return;
      // An error from an earlier attempt must not stop this one.
      failure = null;
      player.playVideo();
      await until(
        () => player.getPlayerState() === State.playing,
        WAIT.play,
        "YouTube did not start the video. Tap to play.",
        () => player.getPlayerState() === State.buffering,
      );
      if (!started) {
        started = true;
        report = { time: player.getCurrentTime(), at: performance.now() };
      }
      player.setPlaybackRate(rate);
    },
    pause() {
      moving = false;
      yt?.pauseVideo();
    },
    seek,
    time() {
      if (!yt || !started) return pending;
      const now = performance.now();
      const reported = yt.getCurrentTime();
      if (reported !== report.time) report = { time: reported, at: now };
      if (yt.getPlayerState() !== State.playing) {
        moving = false;
        return (given = reported);
      }
      // Starting again: the last report is as old as the pause, so count on from now.
      if (!moving) report = { time: reported, at: now };
      moving = true;
      const ahead = Math.min(((now - report.at) / 1000) * rate, MOST_AHEAD);
      return (given = Math.max(given, report.time + ahead));
    },
    playing: () => !!yt && started && yt.getPlayerState() === State.playing,
    setRate(next: number) {
      rate = next;
      yt?.setPlaybackRate(next);
    },
    destroy() {
      closed = true;
      try {
        yt?.destroy();
      } catch {
        // The iframe is going anyway.
      }
      yt = null;
      layer.remove();
    },
  };
}

export const youtubePlayer = definePlayer<HTMLElement>({
  apiVersion: API_VERSION,
  id: "youtube",
  canPlay: isYouTube,
  create,
  link: (media, seconds) =>
    isYouTube(media) ? `https://youtu.be/${media.id}?t=${Math.max(0, Math.floor(seconds))}` : null,
});
export default youtubePlayer;
