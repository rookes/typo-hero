/**
 * Defining libraries, players and themes. Each `define…` checks the plug-in and returns it
 * unchanged, so mistakes are reported straight away, in plain words.
 */
import type { ContentLibrary } from "./api/library";
import type { PlayerPlugin } from "./api/player";
import { THEME_TOKENS, type Theme } from "./api/theme";
import { DefinitionError } from "./rules";
import { API_VERSION } from "./version";

function checkCommon(what: string, plugin: { apiVersion: number; id: string }) {
  const label = `${what} "${plugin?.id ?? "?"}"`;
  if (plugin.apiVersion !== API_VERSION)
    throw new DefinitionError(
      `${label} was written for interface version ${plugin.apiVersion}, but this app uses ${API_VERSION}.`,
    );
  if (typeof plugin.id !== "string" || !plugin.id)
    throw new DefinitionError(`${label} needs an "id".`);
  return label;
}

/** Check a content library. */
export function defineLibrary(library: ContentLibrary): ContentLibrary {
  const label = checkCommon("Library", library);
  if (!library.name) throw new DefinitionError(`${label} needs a "name".`);
  if (!library.language)
    throw new DefinitionError(`${label} needs a "language" code, such as "en".`);
  if (typeof library.tracks !== "function")
    throw new DefinitionError(`${label} needs a "tracks" function that lists its tracks.`);
  return library;
}

/** Check a player. */
export function definePlayer<Host>(player: PlayerPlugin<Host>): PlayerPlugin<Host> {
  const label = checkCommon("Player", player);
  for (const key of ["canPlay", "create"] as const)
    if (typeof player[key] !== "function")
      throw new DefinitionError(`${label} needs a "${key}" function.`);
  if (player.link != null && typeof player.link !== "function")
    throw new DefinitionError(`${label}'s "link" must be a function.`);
  return player;
}

/** Check a theme, including that its style sheet sets every design token. */
export function defineTheme<Host>(theme: Theme<Host>): Theme<Host> {
  const label = checkCommon("Theme", theme);
  if (typeof theme.attach !== "function")
    throw new DefinitionError(`${label} needs an "attach" function.`);
  for (const key of ["attachTitle", "attachControls", "enterScene", "leaveScene"] as const)
    if (theme[key] != null && typeof theme[key] !== "function")
      throw new DefinitionError(`${label}'s "${key}" must be a function.`);
  const missing = THEME_TOKENS.filter((t) => !theme.css.includes(`${t}:`));
  if (missing.length)
    throw new DefinitionError(`${label} must set these design tokens: ${missing.join(", ")}.`);
  return theme;
}
