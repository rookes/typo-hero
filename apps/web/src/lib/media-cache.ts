/**
 * Which media is saved for offline play, and where. Shared by the app and the build
 * (vite.config.ts), which tells the service worker to serve this cache.
 */
import type { MediaRef } from "@typo-hero/core";

/** The cache that holds media saved for offline play. */
export const MEDIA_CACHE = "typo-hero-media";

/**
 * The address of media that ships with the app, or null for any other media. Only media
 * from the app's own site is saved: the player's own files (object URLs) never are, and
 * other sites' media cannot be read to save it.
 */
export function appMediaUrl(media: MediaRef, page: string): string | null {
  if (media.kind !== "url") return null;
  const url = new URL(media.url, page);
  const home = new URL(page);
  if (url.protocol !== home.protocol || url.host !== home.host) return null;
  return url.href;
}
