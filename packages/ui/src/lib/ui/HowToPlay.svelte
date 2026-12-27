<!--
  The rules in two steps, in a dialog, each with a small picture drawn like the game's own
  subtitles: a line with a typo in it, then the typo being tapped and fixed. The example is in
  the language chosen on the title screen. Keyboard hints are hidden on touch screens.
-->
<script lang="ts">
  import Eye from "@lucide/svelte/icons/eye";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Pointer from "@lucide/svelte/icons/pointer";
  import { m } from "../../paraglide/messages.js";
  import Button from "./Button.svelte";

  interface Props {
    /** The chosen language's id; its example line is shown. */
    language?: string;
  }
  let { language = "english" }: Props = $props();

  /** A subtitle line with a typo in it, and the fix, for each language. */
  const EXAMPLES: Record<
    string,
    { lang: string; before: string; typo: string; fix: string; after: string }
  > = {
    english: {
      lang: "en",
      before: "Meet me at the ",
      typo: "bakary",
      fix: "bakery",
      after: " at nine.",
    },
    cantonese: { lang: "yue", before: "我哋聽日去", typo: "海難", fix: "海灘", after: "。" },
  };
  const example = $derived(EXAMPLES[language] ?? EXAMPLES.english!);
  const line = $derived(example.before + example.typo + example.after);

  /** The modes where the player types the whole fix, named in bold in the sentence. */
  const MARK = ["\uE000", "\uE001"];
  const typing = $derived(
    m
      .how_fix_typing({ clips: MARK[0]!, hunt: MARK[1]! })
      .split(/([\uE000\uE001])/)
      .map((text) => ({
        text: text === MARK[0] ? m.mode_clips() : text === MARK[1] ? m.mode_hunt() : text,
        bold: text === MARK[0] || text === MARK[1],
      })),
  );

  let dialog: HTMLDialogElement;

  export const open = () => dialog.showModal();

  // A click on the backdrop, outside the panel, closes the dialog.
  const onclick = (event: MouseEvent) => {
    if (event.target === dialog) dialog.close();
  };
</script>

<dialog bind:this={dialog} aria-labelledby="how-heading" {onclick}>
  <div class="panel">
    <h2 id="how-heading">{m.how_heading()}</h2>
    <ol>
      <li style:--step="var(--th-level-1)" style:--on-step="var(--th-on-level-1)">
        <span class="badge"><Eye size={26} strokeWidth={2.6} aria-hidden="true" /></span>
        <div>
          <h3>{m.how_watch_title()}</h3>
          <p>{m.how_watch_body()}</p>
          <figure
            role="img"
            aria-label={m.how_watch_picture({ line, typo: example.typo, fix: example.fix })}
          >
            <div class="stage" aria-hidden="true">
              <p class="plate" lang={example.lang}>
                {example.before}<span class="wrong">{example.typo}</span>{example.after}
              </p>
            </div>
          </figure>
        </div>
      </li>
      <li style:--step="var(--th-level-5)" style:--on-step="var(--th-on-level-5)">
        <span class="badge"><Pencil size={26} strokeWidth={2.6} aria-hidden="true" /></span>
        <div>
          <h3>{m.how_fix_title()}</h3>
          <p>
            {m.how_fix_body()}
            {#each typing as part, i (i)}{#if part.bold}<strong>
                  {part.text}
                </strong>{:else}{part.text}{/if}{/each}
            <span class="keys">{m.how_fix_keys()}</span>
          </p>
          <figure
            role="img"
            aria-label={m.how_fix_picture({ typo: example.typo, fix: example.fix })}
          >
            <div class="stage" aria-hidden="true">
              <p class="plate" lang={example.lang}>
                {example.before}<span class="mended">
                  <s>{example.typo}</s><span class="fixed">
                    {example.fix}<i class="caret"></i>
                  </span><Pointer class="finger" size={26} strokeWidth={2.4} />
                </span>{example.after}
              </p>
            </div>
          </figure>
        </div>
      </li>
    </ol>
    <form method="dialog">
      <Button type="submit" size="lg">{m.how_done()}</Button>
    </form>
  </div>
</dialog>

<style>
  dialog {
    width: min(32rem, calc(100vw - 2rem));
    padding: 0;
    border: var(--th-border) solid var(--th-line);
    border-radius: calc(var(--th-radius) * 1.4);
    background: var(--th-surface);
    color: var(--th-text);
    box-shadow: var(--th-shadow);
  }
  dialog[open] {
    animation: arrive 260ms var(--th-ease);
  }
  dialog::backdrop {
    background: rgb(10 8 16 / 0.55);
    backdrop-filter: blur(4px);
  }
  @keyframes arrive {
    from {
      opacity: 0;
      transform: translateY(16px) scale(0.94);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    dialog[open] {
      animation: none;
    }
  }
  .panel {
    padding: 1.5rem 1.5rem 1rem;
  }
  h2 {
    margin: 0 0 1rem;
    font: 800 2rem/1.1 var(--th-font-heading);
  }
  ol {
    display: grid;
    gap: 1.1rem;
    margin: 0 0 1.5rem;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 1rem;
    align-items: start;
  }
  .badge {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border: var(--th-border) solid color-mix(in oklab, var(--step) 58%, black);
    border-radius: 16px;
    background: var(--step);
    color: var(--on-step);
    transform: rotate(-4deg);
  }
  li:nth-child(2) .badge {
    transform: rotate(3deg);
  }
  h3 {
    margin: 0 0 0.15rem;
    font: 700 1.25rem/1.2 var(--th-font-heading);
  }
  p {
    margin: 0;
    color: var(--th-muted);
  }
  form {
    display: flex;
    justify-content: flex-end;
  }
  figure {
    margin: 0.7rem 0 0;
  }
  /* A little stage and a subtitle plate, as in the game. */
  .stage {
    display: grid;
    place-items: end center;
    min-height: 5.5rem;
    padding: 0.9rem 0.6rem;
    border-radius: calc(var(--th-radius) * 0.7);
    background: radial-gradient(circle at 50% 120%, #3a3550, #1b1828 70%);
  }
  .plate {
    margin: 0;
    padding: 0.35rem 0.7rem;
    border-radius: calc(var(--th-radius) * 0.5);
    background: rgb(12 10 18 / 0.88);
    color: #fff;
    font: 700 1.125rem/1.35 var(--th-font-subtitle);
    text-align: center;
  }
  .wrong {
    text-decoration: underline wavy var(--th-level-4);
    text-decoration-thickness: 2px;
    text-underline-offset: 0.3em;
  }
  .mended {
    position: relative;
    display: inline-block;
  }
  .mended s {
    margin-right: 0.35em;
    color: #b9b4c8;
    text-decoration-color: var(--th-level-4);
    text-decoration-thickness: 2px;
  }
  .fixed {
    padding: 0.05em 0.35em;
    border-radius: 0.5em;
    background: var(--th-level-3);
    color: var(--th-on-level-3);
  }
  .caret {
    display: inline-block;
    width: 2px;
    height: 1em;
    margin-left: 1px;
    vertical-align: -0.12em;
    background: currentColor;
    animation: blink 1s steps(1) infinite;
  }
  .mended :global(.finger) {
    position: absolute;
    left: 28%;
    top: 90%;
    color: #fff;
    filter: drop-shadow(0 2px 2px rgb(0 0 0 / 0.5));
    animation: tap 2.4s var(--th-ease) infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0;
    }
  }
  @keyframes tap {
    0%,
    55%,
    100% {
      transform: translateY(0) scale(1);
    }
    65% {
      transform: translateY(-6px) scale(0.92);
    }
    75% {
      transform: translateY(0) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .caret,
    .mended :global(.finger) {
      animation: none;
    }
  }
</style>
