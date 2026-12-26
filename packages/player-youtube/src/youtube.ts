/**
 * The parts of YouTube's iframe player API this player uses, and loading it once per page.
 * See https://developers.google.com/youtube/iframe_api_reference.
 */

/** Where YouTube serves the API's script. Tests serve a stand-in at this address. */
export const API_URL = "https://www.youtube.com/iframe_api";

/** The player's states, as `getPlayerState` reports them. */
export const State = {
  unstarted: -1,
  ended: 0,
  playing: 1,
  paused: 2,
  buffering: 3,
  cued: 5,
} as const;

export interface YouTubePlayer {
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  /** Load a video afresh, and play it. */
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  /** How far the video has loaded around the current time, as a share of its length. */
  getVideoLoadedFraction?(): number;
  getDuration?(): number;
  setPlaybackRate(rate: number): void;
  unloadModule?(name: string): void;
  setOption?(module: string, option: string, value: unknown): void;
  getIframe?(): HTMLIFrameElement;
  destroy(): void;
}

export interface PlayerOptions {
  host?: string;
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: (event: { target: YouTubePlayer }) => void;
    onStateChange?: (event: { data: number; target: YouTubePlayer }) => void;
    onError?: (event: { data: number; target: YouTubePlayer }) => void;
    /** The browser refused to play without a tap. */
    onAutoplayBlocked?: () => void;
  };
}

export interface YouTubeApi {
  Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer;
}

type ApiWindow = Window & {
  YT?: Partial<YouTubeApi>;
  onYouTubeIframeAPIReady?: () => void;
};

let loading: Promise<YouTubeApi> | null = null;

/** YouTube's API, loading its script the first time it is asked for. */
export function loadApi(page: Window): Promise<YouTubeApi> {
  const win = page as ApiWindow;
  if (win.YT?.Player) return Promise.resolve(win.YT as YouTubeApi);
  loading ??= new Promise<YouTubeApi>((resolve, reject) => {
    const before = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(win.YT as YouTubeApi);
    };
    const script = page.document.createElement("script");
    script.src = API_URL;
    script.async = true;
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error(OFFLINE));
    };
    page.document.head.append(script);
  });
  return loading;
}

export const OFFLINE =
  "YouTube could not be reached. Videos from YouTube need an internet connection.";

/** The problems that trying again will not solve: the video is gone, or may not be shown here. */
export const LASTING = [100, 101, 150];

/** Plain words for each of the player's error codes. */
export const PROBLEMS: Record<number, string> = {
  2: "the video's address is wrong",
  5: "the browser cannot play it",
  100: "it was removed or made private",
  101: "its owner does not allow it to be played on other sites",
  150: "its owner does not allow it to be played on other sites",
};
