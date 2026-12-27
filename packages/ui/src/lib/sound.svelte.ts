/**
 * Whether the game makes sounds. The theme plays them; the app only remembers the choice
 * on the device and marks the page with `data-sound="off"` when sound is off.
 */
const KEY = "typo-hero:sound";

function stored(): boolean {
  try {
    return globalThis.localStorage?.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}

export const sound = $state({ on: stored() });

/** Mark the page with the choice. */
export function applySound(doc: Document = document) {
  if (sound.on) delete doc.documentElement.dataset.sound;
  else doc.documentElement.dataset.sound = "off";
}

/** Turn sound on or off, and remember it. */
export function setSound(on: boolean) {
  sound.on = on;
  applySound();
  try {
    globalThis.localStorage?.setItem(KEY, on ? "on" : "off");
  } catch {
    // Storage refused: the choice lasts for this visit only.
  }
}
