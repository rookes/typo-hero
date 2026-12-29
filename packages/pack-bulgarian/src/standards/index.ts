/**
 * Bulgarian subtitle standards. A standard says which forms of a word count as correct. With
 * none, every accepted form that sounds the same counts (г-н and господин alike).
 */
import { API_VERSION, defineStandard, type Standard } from "@typo-hero/core";

/**
 * After Netflix's Bulgarian Timed Text Style Guide, which writes titles short.
 * https://partnerhelp.netflixstudios.com/hc/en-us/articles/115002941367-Bulgarian-Timed-Text-Style-Guide
 */
export const netflixBulgarian: Standard = defineStandard({
  apiVersion: API_VERSION,
  id: "bulgarian-netflix",
  name: "Short titles",
  language: "bulgarian",
  about: "Г-н, г-жа, д-р: writing the title in full counts as a mistake.",
  prefer: ["г-н", "г-жа", "г-ца", "д-р"],
});

export const bulgarianStandards = [netflixBulgarian];
