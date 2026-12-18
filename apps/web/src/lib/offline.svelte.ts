/**
 * Offline play (see DESIGN.md, Offline). The service worker, built by vite-plugin-pwa,
 * saves the app's own files on the first visit. This module starts it, notes when a new
 * version is waiting, and saves media that ships with the app once a game with it ends.
 */
import type { MediaRef } from "@typo-hero/core";
import { registerSW } from "virtual:pwa-register";
import { appMediaUrl, MEDIA_CACHE } from "./media-cache";

/** True once a new version has downloaded and waits for the player to take it. */
export const offline = $state({ updateReady: false });

let update: (() => Promise<void>) | undefined;

/** Start the service worker. Only the built app has one. */
export function startOffline() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  update = registerSW({
    immediate: true,
    onNeedRefresh: () => (offline.updateReady = true),
    // takeUpdate reloads, also when the update came during the first visit.
    onNeedReload: () => {},
  });
}

/** Switch to the waiting version, and reload once it is in charge. */
export function takeUpdate() {
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), {
    once: true,
  });
  void update?.();
}

/**
 * Save media that ships with the app, so it plays offline next time. A media element asks
 * for a file in pieces, and a piece cannot be saved as the whole, so the whole file is
 * fetched once here; the service worker then cuts later pieces from it.
 */
export async function keepMedia(media: MediaRef): Promise<void> {
  if (!import.meta.env.PROD || !("caches" in window)) return;
  const url = appMediaUrl(media, location.href);
  if (!url) return;
  try {
    const cache = await caches.open(MEDIA_CACHE);
    if (!(await cache.match(url, { ignoreVary: true }))) await cache.add(url);
  } catch {
    // No connection, or no room: the media plays from the network, and is saved another time.
  }
}
