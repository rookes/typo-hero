/** The theme in use, and how its style sheet reaches the page. */
import { app } from "./app";

export const theme = () => app().themes[0]!;

/** Put the theme's style sheet on the page, before the app's own styles. */
export function applyTheme(doc: Document = document) {
  let sheet = doc.getElementById("theme") as HTMLStyleElement | null;
  if (!sheet) {
    sheet = doc.createElement("style");
    sheet.id = "theme";
    doc.head.prepend(sheet);
  }
  sheet.textContent = theme().css;
  doc.documentElement.dataset.theme = theme().id;
}
