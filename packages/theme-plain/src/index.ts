/**
 * Plain, Typo Hero's first theme: warm fruit colors on a dotted backdrop, chunky buttons
 * that press like keys, and quick bursts of feedback. It follows the device's light or dark
 * setting, and its fonts ship with it, so it works offline. Chinese is drawn in Chiron Hei HK, and
 * Cyrillic in Sofia Sans.
 */
import "@fontsource-variable/bricolage-grotesque/opsz.css";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "./chinese.css";
import "./cyrillic.css";
import { API_VERSION, defineTheme } from "@typo-hero/core";
import { attachControls } from "./controls";
import { attachEffects } from "./effects";
import { attachTitle } from "./title";
import { enterScene, leaveScene } from "./trip";
import { decorations } from "./style";
import { tokenCss } from "./tokens";

export const plainTheme = defineTheme<HTMLElement>({
  apiVersion: API_VERSION,
  id: "plain",
  name: "Plain",
  css: `${tokenCss()}\n${decorations}`,
  attach: attachEffects,
  attachTitle,
  attachControls,
  enterScene,
  leaveScene,
});
export default plainTheme;
