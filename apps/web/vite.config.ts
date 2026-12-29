import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { minimal2023Preset } from "@vite-pwa/assets-generator/config";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { MEDIA_CACHE } from "./src/lib/media-cache.ts";
import { versionFile } from "./version.ts";

/** The page color, behind the icon and while the installed app opens. */
const background = { light: "#fbf6ee", dark: "#15121c" };

export default defineConfig({
  // Relative paths let the same build run locally and under /typo-hero/ on GitHub Pages.
  base: "./",
  plugins: [
    svelte(),
    versionFile(),
    // Compiles the app text, in packages/ui/messages, into functions (see DESIGN.md, App text).
    paraglideVitePlugin({
      project: "../../packages/ui/project.inlang",
      outdir: "../../packages/ui/src/paraglide",
      strategy: ["baseLocale"],
      emitTsDeclarations: true,
    }),
    // Makes the app installable and playable offline (see DESIGN.md, Offline).
    VitePWA({
      // A new version waits until the player takes it from the title screen.
      registerType: "prompt",
      injectRegister: false,
      // The icons, in every size, are drawn from one picture.
      pwaAssets: {
        image: "public/icon.svg",
        preset: {
          ...minimal2023Preset,
          maskable: {
            ...minimal2023Preset.maskable,
            resizeOptions: { background: background.light },
          },
          apple: { ...minimal2023Preset.apple, resizeOptions: { background: background.light } },
        },
        injectThemeColor: false,
      },
      manifest: {
        id: "./",
        name: "Typo Hero",
        short_name: "Typo Hero",
        description: "Spot the typos in subtitles before they slip away.",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: background.light,
        theme_color: background.light,
      },
      workbox: {
        // The app, its pack data, fonts and sample subtitles. Media is saved separately.
        globPatterns: ["**/*.{html,js,css,woff2,srt,vtt,ass,ssa,ico,png,svg}"],
        // The Chinese font is large, and only pages with Chinese load it: it is saved then.
        // So is the dictionary players look words up in, which many never open.
        globIgnores: ["**/chiron-hei-hk-*.woff2", "**/glossary-*.js"],
        // This counts files unpacked. Compressed, as they are sent, language data keeps to the
        // budgets in tools/data-size.test.ts.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        // The lab is a page of its own in the game's folder (see apps/lab), and needs a connection.
        navigateFallbackDenylist: [/\/lab(\/|$)/],
        cleanupOutdatedCaches: true,
        // The first visit is served offline at once, without a reload.
        clientsClaim: true,
        runtimeCaching: [
          {
            // Fonts left out of the first save, saved once a page has used them.
            urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === "font",
            handler: "CacheFirst",
            options: { cacheName: "typo-hero-fonts", cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\/glossary-[^/]*\.js$/.test(url.pathname),
            handler: "CacheFirst",
            // One for each language that has one; older ones go.
            options: { cacheName: "typo-hero-glossary", expiration: { maxEntries: 2 } },
          },
          {
            // Media saved by the app (src/lib/offline.svelte.ts), served in the pieces a
            // media element asks for. Pieces fetched from the network are not saved.
            urlPattern: ({ request, sameOrigin }) =>
              sameOrigin && (request.destination === "audio" || request.destination === "video"),
            handler: "CacheFirst",
            options: {
              cacheName: MEDIA_CACHE,
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
              // The saved copy was fetched with other headers than a media element sends.
              matchOptions: { ignoreVary: true },
            },
          },
        ],
      },
    }),
  ],
  build: { target: "es2022" },
});
