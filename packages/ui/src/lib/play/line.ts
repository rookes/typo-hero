/**
 * The subtitle line. While playing it shows the line as one span per character (`data-i`),
 * with each word's characters inside a `data-word` span, so themes can find each letter and
 * move each word. When play stops it becomes a plain-text editable field,
 * so any keyboard or input method can change it.
 *
 * It is plain TypeScript, not Svelte, because it needs exact control of the text and the
 * cursor. Anything else inside the element, such as a theme's drawings, is left alone.
 */
import { chars, type Range, type WordFinder, wordsOf } from "@typo-hero/core";
import { runsOf } from "./words";

/** The UTF-16 offset of character `index` (a code point) in a text. */
const offsetOf = (text: string, index: number) => chars(text).slice(0, index).join("").length;
/** The character index (code point) of a UTF-16 offset in a text. */
const indexOf = (text: string, offset: number) => chars(text.slice(0, offset)).length;

export class SubtitleLine {
  /** The text the line held when editing began, for undo and to tell what changed. */
  private before = "";
  private text = "";
  private holdUntil = 0;

  /** `words` finds each word, as the language does; by default, the runs between spaces. */
  constructor(
    readonly element: HTMLElement,
    private readonly words: WordFinder = wordsOf,
  ) {
    element.dataset.part = "subtitle";
    element.setAttribute("spellcheck", "false"); // the browser must not point out typos
    element.setAttribute("autocorrect", "off");
    element.setAttribute("autocapitalize", "off");
    element.translate = false;
  }

  get editing(): boolean {
    return this.element.isContentEditable;
  }

  /** The text shown now. */
  get shown(): string {
    return this.text;
  }

  /**
   * Keep the letters as they are for a moment, so a theme's feedback can play on them.
   * `show` waits until then, unless forced.
   */
  hold(ms: number) {
    this.holdUntil = performance.now() + ms;
  }

  /** Show a line (or nothing) as letters. Leaves editing. */
  show(text: string, force = false) {
    if (this.editing) this.stopEditing();
    else if (text === this.text) return;
    else if (!force && performance.now() < this.holdUntil) return;
    this.text = text;
    this.clearText();
    const doc = this.element.ownerDocument;
    const letters = doc.createDocumentFragment();
    const all = chars(text);
    for (const run of runsOf(text, [], this.words)) {
      let parent: ParentNode = letters;
      if (run.word) {
        const word = doc.createElement("span");
        word.dataset.word = "";
        letters.append(word);
        parent = word;
      }
      for (let i = run.from; i < run.to; i++) {
        const span = doc.createElement("span");
        span.dataset.i = String(i);
        span.textContent = all[i]!;
        parent.append(span);
      }
    }
    this.element.prepend(letters);
    this.element.toggleAttribute("data-empty", !text);
  }

  /**
   * Make the line editable, with character `select` selected so typing replaces it, or the
   * cursor at the end.
   */
  edit(text: string, select: number | null, label: string) {
    this.text = text;
    this.before = text;
    this.clearText();
    this.element.prepend(this.element.ownerDocument.createTextNode(text));
    this.element.toggleAttribute("data-empty", !text);
    this.element.setAttribute("contenteditable", "plaintext-only");
    this.element.setAttribute("role", "textbox");
    this.element.setAttribute("aria-label", label);
    this.element.focus({ preventScroll: true });
    const length = chars(text).length;
    if (select !== null && select < length) this.select({ from: select, to: select + 1 });
    else this.select({ from: length, to: length });
  }

  /** The text now, and the selected characters (null when nothing is selected). */
  read(): { text: string; marked: Range | null } {
    const text = this.editing ? this.currentText() : this.text;
    return { text, marked: this.editing ? this.selection(text) : null };
  }

  /** Whether the text was changed since editing began. */
  get changed(): boolean {
    return this.editing && this.currentText() !== this.before;
  }

  /** Put back the text as it was when editing began. Returns false if nothing had changed. */
  undo(): boolean {
    if (!this.changed) return false;
    this.edit(this.before, null, this.element.getAttribute("aria-label") ?? "");
    return true;
  }

  /** Stop editing and show the text as it now reads, as letters. Returns that text. */
  finish(): string {
    const text = this.read().text;
    if (this.editing) this.stopEditing();
    return text;
  }

  // ---- Details -----------------------------------------------------------------------------

  private stopEditing() {
    const text = this.currentText();
    this.element.removeAttribute("contenteditable");
    this.element.removeAttribute("role");
    this.element.removeAttribute("aria-label");
    this.text = "\u0000";
    this.show(text, true);
  }

  /** Remove the letters or text, keeping anything else (such as a theme's drawings). */
  private clearText() {
    for (const node of [...this.element.childNodes])
      if (
        node.nodeType === Node.TEXT_NODE ||
        (node as HTMLElement).dataset?.i !== undefined ||
        (node as HTMLElement).dataset?.word !== undefined
      )
        node.remove();
  }

  private currentText(): string {
    let text = "";
    for (const node of this.element.childNodes)
      if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? "";
      else if (node.nodeName === "BR") text += "\n";
    return text;
  }

  private textNode(): Text | null {
    for (const node of this.element.childNodes)
      if (node.nodeType === Node.TEXT_NODE) return node as Text;
    return null;
  }

  private select(range: Range) {
    const node = this.textNode();
    const selection = this.element.ownerDocument.getSelection();
    if (!node || !selection) return;
    const text = node.data;
    const r = this.element.ownerDocument.createRange();
    r.setStart(node, offsetOf(text, range.from));
    r.setEnd(node, offsetOf(text, range.to));
    selection.removeAllRanges();
    selection.addRange(r);
  }

  private selection(text: string): Range | null {
    const selection = this.element.ownerDocument.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!this.element.contains(range.startContainer)) return null;
    // Typing may have split the text into several nodes; count from the element's start.
    const before = this.element.ownerDocument.createRange();
    before.setStart(this.element, 0);
    before.setEnd(range.startContainer, range.startOffset);
    const from = indexOf(text, before.toString().length);
    const to = from + chars(range.toString()).length;
    return to > from ? { from, to } : null;
  }
}
