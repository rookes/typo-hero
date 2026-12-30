/**
 * The YouTube player: plays a video on YouTube through YouTube's own iframe player.
 *
 * It plays any track whose media is `{ kind: "hosted", site: "youtube", id }`. The iframe
 * shows no controls, takes no taps or keys (the app draws and handles them all), and
 * YouTube's own captions are turned off, since the game shows the subtitles. It needs a
 * connection. YouTube reports the time a few times a second, so between reports the player
 * counts on from the last one, for subtitles that change on time.
 *
 * YouTube only fetches a video once it plays. So loading one plays it muted, which browsers
 * allow without a tap, until its first moment shows, then stops it and goes back to the start.
 * Now and then YouTube sits still with the part to play already there, so the player watches
 * for that and loads the video again from the same place.
 *
 * YouTube may show an ad first, or part-way, and does not say so. What the player can see is
 * that it asked for the video and the video's time stands still. It then brings the iframe to
 * the front and lets it take taps, so an ad can be seen and skipped, until the video moves.
 */
import { API_VERSION, definePlayer, type MediaRef, type Player } from "@typo-hero/core";
import { LASTING, loadApi, PROBLEMS, State, type YouTubePlayer } from "./youtube";

/** The site name a hosted track gives for YouTube. */
export const SITE = "youtube";

/** How long to wait for YouTube before giving up, in milliseconds. */
const WAIT = {
  load: 15_000,
  /** How long a play may bring no sign of life. */
  play: 3_000,
  /** How long a video may take once asked to play: many seconds to load, and longer for ads. */
  buffering: 120_000,
  seek: 4_000,
  /** The same while paused, when YouTube may not say it has moved until it plays. */
  still: 400,
  /** How long to fetch a video before calling it ready anyway, to be fetched as it plays. */
  fetch: 40_000,
};

/** When a video asked to play counts as held up, by loading or an ad, in milliseconds. */
const HELD = { after: 1_500, check: 100 };

/** When a video that stands still is stuck, and not only loading. */
const STUCK = {
  /** This many seconds of what comes next have loaded, which is more than it needs to go on. */
  loaded: 2,
  /** It has stood still this long since, in milliseconds. Each new try waits twice as long. */
  after: 4_000,
  /** The same while YouTube calls it unstarted, which it may also do during an ad. */
  unstarted: 40_000,
  check: 250,
};

/** The most the player counts on past YouTube's last report, in seconds. */
const MOST_AHEAD = 1;

/** The states of a video that plays or is about to. */
const MOVING: readonly number[] = [State.playing, State.buffering, State.unstarted];

const isYouTube = (media: MediaRef): media is Extract<MediaRef, { kind: "hosted" }> =>
  media.kind === "hosted" && media.site === SITE;

function create(host: HTMLElement): Player {
  const page = host.ownerDocument.defaultView ?? window;
  // The iframe sits in a layer that is inert, unless it is in front: no taps, no keys, no focus.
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
  /** False from cueing a video until it first moves: until then, YouTube's time means nothing. */
  let started = false;
  /** The time to start from, before the video has started. */
  let pending = 0;
  let rate = 1;
  let state: number = State.unstarted;
  let failure: Error | null = null;
  /** The failure is one that trying again will not solve. */
  let lasting = false;
  /** True when the browser refused the latest play. */
  let blocked = false;
  /** The time the video is cued at, or null before cueing finishes. */
  let cuedAt: number | null = null;
  let closed = false;
  /** The game wants it to play, whether or not it does yet. */
  let wanted = false;
  /** Where a seek is going, until YouTube reports the new time. */
  let heading: number | null = null;
  /** The video is being played for a moment, to fetch it. */
  let fetching = false;
  /** Looks at whether the video moves, while it is asked to play. */
  let look: ReturnType<typeof setInterval> | undefined;
  /** YouTube's time when last looked at, and when the video was last seen to move. */
  let seen = { time: 0, at: 0 };
  /** The video is held up, so the iframe is in front of the app and takes taps. */
  let front = false;
  /** Looks for a video that is stuck, while it does not play. */
  let watch: ReturnType<typeof setInterval> | undefined;
  let patience = STUCK.after;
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

  /** Keep YouTube's own captions out of the picture. */
  function quiet(player: YouTubePlayer) {
    try {
      player.unloadModule?.("captions");
      player.unloadModule?.("cc");
    } catch {
      // Older players have no captions module to unload.
    }
  }

  /** Let the iframe take taps and keys, in front of what the app draws, or not. */
  function bringForward(player: YouTubePlayer, on: boolean) {
    front = on;
    layer.inert = !on;
    layer.style.pointerEvents = on ? "auto" : "none";
    host.toggleAttribute("data-front", on);
    const frame = player.getIframe?.();
    if (!frame) return;
    // A tap on an ad leaves the focus there, and the app would hear no more keys.
    if (!on) frame.blur();
    frame.tabIndex = on ? 0 : -1;
    frame.style.pointerEvents = on ? "auto" : "none";
    frame.setAttribute("aria-hidden", String(!on));
  }

  /** From asking the video to play until it need not: see whether it moves. */
  function follow(player: YouTubePlayer) {
    clearInterval(look);
    seen = { time: player.getCurrentTime(), at: performance.now() };
    look = setInterval(() => {
      if (closed) return clearInterval(look);
      const now = performance.now();
      const time = player.getCurrentTime();
      if (state === State.playing && time !== seen.time) {
        seen = { time, at: now };
        begun(player);
      }
      // A tap on an ad may pause it. While fetching, only another tap there can go on.
      const going = MOVING.includes(state) || (fetching && state === State.paused);
      const held = going && now - seen.at > HELD.after;
      if (held !== front) bringForward(player, held);
    }, HELD.check);
  }

  /** The video need not play any more. */
  function unfollow() {
    clearInterval(look);
    if (yt && front) bringForward(yt, false);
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
                bringForward(made, false);
                resolve((yt = made));
              },
              onStateChange: (event) => {
                state = event.data;
                watchLoading(made);
                if (state !== State.playing) {
                  // Time stands still from here, whether or not anyone asks for it.
                  moving = false;
                  return;
                }
                heading = null;
                patience = STUCK.after;
                // From here its time moves, unless this is an ad.
                seen = { time: made.getCurrentTime(), at: front ? seen.at : performance.now() };
                // Loading a video again puts it back to normal speed.
                made.setPlaybackRate(rate);
                quiet(made);
              },
              onAutoplayBlocked: () => (blocked = true),
              onError: (event) => {
                failure = failed(event.data);
                wanted = false;
                unfollow();
                lasting = LASTING.includes(event.data);
                reject(failure);
              },
            },
          });
          setTimeout(() => reject(new Error("YouTube's player did not start.")), WAIT.load);
        }),
    );
    return ready;
  }

  /** Meant to play, but loading. YouTube calls a video it has just loaded again unstarted. */
  const loading = () =>
    wanted && started && (state === State.buffering || state === State.unstarted);

  /** The video plays, and not an ad before it or part-way. */
  const playing = () => !!yt && started && !front && yt.getPlayerState() === State.playing;

  /** While the video loads, see that it is not stuck, and load it again when it is. */
  function watchLoading(player: YouTubePlayer) {
    clearInterval(watch);
    if (!loading()) return;
    let last = -1;
    let moved = performance.now();
    watch = setInterval(() => {
      if (closed || !loading() || !video) return clearInterval(watch);
      const now = performance.now();
      const loaded = (player.getVideoLoadedFraction?.() ?? 0) * (player.getDuration?.() ?? 0);
      const at = heading ?? player.getCurrentTime();
      // More is coming, or there is nothing to play yet: a slow connection, which needs time.
      if (loaded !== last || loaded < at + STUCK.loaded) {
        last = loaded;
        moved = now;
      } else if (
        now - moved >
        (state === State.unstarted ? Math.max(patience, STUCK.unstarted) : patience)
      ) {
        moved = now;
        patience *= 2;
        heading = at;
        player.loadVideoById({ videoId: video, startSeconds: at });
      }
    }, STUCK.check);
  }

  /** The video moves for the first time, perhaps long after it was asked to. */
  function begun(player: YouTubePlayer) {
    if (started) return;
    started = true;
    report = { time: player.getCurrentTime(), at: performance.now() };
  }

  async function cue(player: YouTubePlayer, id: string, start: number) {
    failure = null;
    // YouTube answers the API at once but finishes cueing later, and reports it with an
    // event. Playing before then is refused, so only the event counts.
    state = State.unstarted;
    started = false;
    cuedAt = null;
    heading = null;
    pending = Math.max(0, start);
    given = pending;
    player.cueVideoById({ videoId: id, startSeconds: pending });
    await until(() => state === State.cued, WAIT.load);
    cuedAt = pending;
  }

  /**
   * Fetch the cued video by playing its first moment, muted. When the browser refuses even
   * that, or it takes too long, the video stays cued and is fetched once it plays.
   */
  async function fetchAhead(player: YouTubePlayer, start: number) {
    const mine = video;
    blocked = false;
    fetching = true;
    player.mute();
    player.playVideo();
    follow(player);
    try {
      await until(() => playing() || blocked || video !== mine, WAIT.fetch);
    } catch (problem) {
      if (closed || lasting) throw problem;
      failure = null;
    } finally {
      if (video === mine) {
        fetching = false;
        unfollow();
      }
    }
    if (video !== mine) return;
    const fetched = playing();
    player.pauseVideo();
    if (!fetched) return;
    await until(() => player.getPlayerState() !== State.playing, WAIT.seek);
    await seek(start);
  }

  async function seek(seconds: number) {
    const player = yt;
    if (!player || !video) throw new Error("Load a video before playing or seeking it.");
    const to = Math.max(0, seconds);
    if (!started) {
      // Already there. Cueing it again would throw away what has loaded so far.
      if (cuedAt === to && !failure) return;
      // Seeking a cued video would start it playing, so cue it again from the new time.
      return cue(player, video, to);
    }
    const wasPlaying = player.getPlayerState() === State.playing;
    // Stopped just there: moving again would only throw away what has loaded.
    if (!wasPlaying && Math.abs(player.getCurrentTime() - to) < 0.01) return;
    player.seekTo(to, true);
    heading = to;
    given = to;
    report = { time: to, at: performance.now() };
    // Nothing loads while the video is paused, so a part that has not loaded cannot show yet.
    const limit = wasPlaying ? WAIT.seek : WAIT.still;
    await until(() => Math.abs(player.getCurrentTime() - to) < 0.5, limit);
    if (!wasPlaying && player.getPlayerState() !== State.paused) player.pauseVideo();
  }

  return {
    async load(media: MediaRef, start: number) {
      if (!isYouTube(media)) throw new Error("The YouTube player needs a YouTube video.");
      const player = await ensure();
      if (video !== media.id) {
        video = media.id;
        await cue(player, media.id, start);
        await fetchAhead(player, Math.max(0, start));
      } else await seek(start);
      player.setPlaybackRate(rate);
    },
    async play() {
      const player = yt;
      if (!player || !video) throw new Error("Load a video before playing or seeking it.");
      wanted = true;
      if (playing()) return;
      // An error from an earlier attempt must not stop this one.
      failure = null;
      blocked = false;
      player.unMute();
      player.playVideo();
      follow(player);
      // While it loads a video YouTube says "unstarted", not only "buffering". That looks the
      // same as a refusal by the browser, which has an event of its own.
      const slow = () => loading() || MOVING.includes(player.getPlayerState());
      const problem = "YouTube did not start the video. Tap to play.";
      try {
        await until(() => playing() || blocked, WAIT.play, problem, slow);
      } catch (error) {
        // Given up on, so it must not start by itself later.
        wanted = false;
        unfollow();
        if (!closed) player.pauseVideo();
        throw error;
      }
      if (!playing()) {
        wanted = false;
        unfollow();
        throw new Error(problem);
      }
      player.setPlaybackRate(rate);
    },
    pause() {
      moving = false;
      wanted = false;
      unfollow();
      yt?.pauseVideo();
    },
    seek,
    time() {
      if (!yt || !started) return pending;
      const now = performance.now();
      const reported = yt.getCurrentTime();
      if (heading !== null) {
        // Still on its way: YouTube goes on giving the time it left.
        if (Math.abs(reported - heading) >= 0.5) return (given = heading);
        heading = null;
      }
      if (reported !== report.time) report = { time: reported, at: now };
      // YouTube may say "playing" during an ad too, while the video itself stands still.
      if (front || yt.getPlayerState() !== State.playing) {
        moving = false;
        return (given = reported);
      }
      // Starting again: the last report is as old as the pause, so count on from now.
      if (!moving) report = { time: reported, at: now };
      moving = true;
      const ahead = Math.min(((now - report.at) / 1000) * rate, MOST_AHEAD);
      return (given = Math.max(given, report.time + ahead));
    },
    // Loading, or behind an ad, after which it goes on by itself.
    waiting: () => loading() || (wanted && started && front && state === State.playing),
    playing,
    setRate(next: number) {
      rate = next;
      yt?.setPlaybackRate(next);
    },
    destroy() {
      closed = true;
      clearInterval(watch);
      clearInterval(look);
      host.removeAttribute("data-front");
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
