/**
 * The sound of the app's own controls, on every screen: a soft tap for a button, a tick for a
 * choice, a quiet key for the keypad and a rounder tap with a bubble for one that starts something.
 *
 * A control whose action makes a sound of its own, such as Check in Last Word, gets no tap on
 * top of it.
 */
import { soundsFor, type SoundName } from "./sounds";

/** What a button marked with `data-press` sounds like. Null is silence. */
const PRESS: Record<string, SoundName | null> = {
  ...{ start: "start", key: "key", erase: "erase" },
  // The fruits on the title screen play a note as they are touched.
  none: null,
};

/** Give the controls inside `host` their sounds. Returns a function that stops them. */
export function attachControls(host: HTMLElement): () => void {
  const doc = host.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => undefined;
  const sounds = soundsFor(doc);
  /** How many sounds there had been before the click now being handled. */
  let before = 0;

  const pressed = (event: Event): SoundName | null => {
    const control = (event.target as Element | null)?.closest?.<HTMLElement>("button, a, summary");
    if (!control || !host.contains(control)) return null;
    const how = PRESS[control.dataset.press ?? ""];
    return how === undefined ? "press" : how;
  };

  // The window hears a click first on its way down to the button. Starting something can keep
  // the page busy, so its sound goes ahead of the work.
  let own: SoundName | null = null;
  const down = (event: Event) => {
    before = sounds.count;
    // Looked up now, since the click may take the button off the page.
    own = pressed(event);
    if (own === "start") sounds.play(own);
  };
  // It hears it last on the way back up, once the button has done its work.
  const up = () => {
    if (own && own !== "start" && sounds.count === before) sounds.play(own);
    own = null;
  };
  const choose = (event: Event) => {
    const field = event.target;
    if (!(field instanceof HTMLInputElement) || !host.contains(field)) return;
    if (["radio", "checkbox", "range"].includes(field.type)) sounds.play("choose");
  };

  view.addEventListener("click", down, true);
  view.addEventListener("click", up);
  view.addEventListener("input", choose);
  return () => {
    view.removeEventListener("click", down, true);
    view.removeEventListener("click", up);
    view.removeEventListener("input", choose);
  };
}
