/**
 * The media player: plays audio and video with the browser's own media element.
 *
 * It plays anything the browser can, from a URL; the app turns a player's own file into an
 * object URL first. The element has no controls, because the app draws its own. A track's
 * clips share one file, so loading the same URL again only seeks.
 */
import { API_VERSION, definePlayer, type MediaRef, type Player } from "@typo-hero/core";

/** Plain words for each of the browser's media error codes. */
const PROBLEMS: Record<number, string> = {
  1: "loading was stopped",
  2: "a network error interrupted it",
  3: "the file is damaged or uses a format the browser cannot decode",
  4: "the file was not found, or the browser cannot play its format",
};

const describeError = (element: HTMLMediaElement): Error =>
  new Error(
    `The media could not be played: ${PROBLEMS[element.error?.code ?? 0] ?? "something went wrong"}.`,
  );

function create(host: HTMLElement): Player {
  let element: HTMLMediaElement | null = null;
  /** The URL the element holds, once its details have loaded. */
  let loaded: string | null = null;
  /** The speed to play at, kept when the element is replaced. */
  let rate = 1;
  /** Ways to give up on the events still awaited, when the media is replaced or removed. */
  const waiting = new Set<(reason: Error) => void>();

  /** Wait for one event from the element, failing if it reports an error. */
  function next(media: HTMLMediaElement, event: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const stop = () => {
        media.removeEventListener(event, done);
        media.removeEventListener("error", failed);
        waiting.delete(cancel);
      };
      const done = () => {
        stop();
        resolve();
      };
      const failed = () => {
        stop();
        reject(describeError(media));
      };
      const cancel = (reason: Error) => {
        stop();
        reject(reason);
      };
      media.addEventListener(event, done);
      media.addEventListener("error", failed);
      waiting.add(cancel);
    });
  }

  const cancelWaiting = (reason: string) => {
    for (const cancel of [...waiting]) cancel(new Error(reason));
  };

  /** Empty the element and take it off the page. */
  function remove() {
    if (!element) return;
    element.pause();
    element.removeAttribute("src");
    element.load(); // lets the browser free the file
    element.remove();
    element = null;
    loaded = null;
  }

  /** The element for this kind of media, made anew when the kind changes. */
  function elementFor(type: "audio" | "video"): HTMLMediaElement {
    if (element?.localName === type) return element;
    remove();
    const media = host.ownerDocument.createElement(type);
    media.preload = "auto";
    media.controls = false;
    // The app draws the controls and the subtitles.
    media.setAttribute("aria-hidden", "true");
    media.preservesPitch = true;
    media.playbackRate = rate;
    if (media instanceof HTMLVideoElement) {
      media.playsInline = true;
      media.disablePictureInPicture = true;
      Object.assign(media.style, {
        display: "block",
        width: "100%",
        height: "100%",
        objectFit: "contain",
      });
    }
    host.append(media);
    return (element = media);
  }

  function loadedElement(): HTMLMediaElement {
    if (!element || element.readyState < HTMLMediaElement.HAVE_METADATA)
      throw new Error("Load media before playing or seeking it.");
    return element;
  }

  async function seek(seconds: number) {
    const media = loadedElement();
    const end = Number.isFinite(media.duration) ? media.duration : Infinity;
    const target = Math.min(Math.max(0, seconds), end);
    if (!media.seeking && media.currentTime === target) return;
    const seeked = next(media, "seeked");
    media.currentTime = target;
    await seeked;
  }

  return {
    async load(media: MediaRef, start: number) {
      if (media.kind !== "url")
        throw new Error("The media player needs a URL to an audio or video file.");
      cancelWaiting("Other media started loading.");
      const target = elementFor(media.type);
      target.pause();
      if (loaded !== media.url) {
        loaded = null;
        const ready = next(target, "loadedmetadata");
        target.src = media.url;
        await ready;
        loaded = media.url;
      }
      target.defaultPlaybackRate = rate;
      target.playbackRate = rate;
      await seek(start);
    },
    async play() {
      await loadedElement().play();
    },
    pause() {
      element?.pause();
    },
    seek,
    time: () => element?.currentTime ?? 0,
    setRate(next: number) {
      rate = next;
      if (!element) return;
      // Loading new media resets the rate, so it is set again after each load too.
      element.defaultPlaybackRate = next;
      element.playbackRate = next;
    },
    playing: () => !!element && !element.paused && !element.ended,
    destroy() {
      cancelWaiting("The player was closed.");
      remove();
    },
  };
}

export const mediaPlayer = definePlayer<HTMLElement>({
  apiVersion: API_VERSION,
  id: "media",
  canPlay: (media) => media.kind === "url",
  create,
});
export default mediaPlayer;
