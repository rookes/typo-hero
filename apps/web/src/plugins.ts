/**
 * The one place plug-ins are put together. To add a plug-in, install its package and list
 * it here; nothing else in the app names a plug-in.
 */
import type { ContentLibrary, GamePack, PlayerPlugin, Standard, Theme } from "@typo-hero/core";
import { bulgarianSamples } from "@typo-hero/library-bulgarian-samples";
import { cantoCaptionsSamples } from "@typo-hero/library-cantocaptions-samples";
import { englishSamples } from "@typo-hero/library-english-samples";
import bulgarian, { bulgarianStandards } from "@typo-hero/pack-bulgarian";
import cantonese, { cantoneseStandards } from "@typo-hero/pack-cantonese";
import english, { englishStandards } from "@typo-hero/pack-english";
import { mediaPlayer } from "@typo-hero/player-media";
import { timerPlayer } from "@typo-hero/player-timer";
import { youtubePlayer } from "@typo-hero/player-youtube";
import { plainTheme } from "@typo-hero/theme-plain";

/**
 * Language packs. A library's subtitles are played with the pack for their language. The
 * title screen offers those with samples, in this order.
 */
export const packs: GamePack[] = [english, bulgarian, cantonese];

/** House styles; the setup screen offers those for the chosen pack's language. */
export const standards: Standard[] = [
  ...englishStandards,
  ...bulgarianStandards,
  ...cantoneseStandards,
];

/** Content libraries, shown as cards on the setup screen. */
export const libraries: ContentLibrary[] = [englishSamples, bulgarianSamples, cantoCaptionsSamples];

/** Players, asked in this order whether they can play a track's media. */
export const players: PlayerPlugin<HTMLElement>[] = [mediaPlayer, youtubePlayer, timerPlayer];

/** Themes. The app uses the first; more will be offered once there is a choice. */
export const themes: Theme<HTMLElement>[] = [plainTheme];
