<!--
  The app: one screen at a time. It opens on the title screen, then goes through setup, play
  and results. The gallery (#/gallery) shows every control and effect, for reviews.
-->
<script lang="ts">
  import { keepMedia } from "./lib/offline.svelte";
  import { prepare, type Choices, type Prepared, type Source } from "./lib/prepare";
  import { loadSettings, saveSettings } from "./lib/settings";
  import Gallery from "./screens/Gallery.svelte";
  import Play from "./screens/Play.svelte";
  import Results from "./screens/Results.svelte";
  import Setup from "./screens/Setup.svelte";
  import Title from "./screens/Title.svelte";

  type Screen = "title" | "setup" | "play" | "results";

  let route = $state(location.hash);
  let screen = $state<Screen>("title");
  let settings = $state(loadSettings());
  let prepared = $state.raw<Prepared | null>(null);
  /** Frees the player's own media file, when one is in use. */
  let release: (() => void) | undefined;

  $effect(() => {
    const follow = () => (route = location.hash);
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  });

  $effect(() => saveSettings(settings));

  // The page takes the level's color: the one being chosen, or the one being played.
  $effect(() => {
    const root = document.documentElement;
    if (route === "#/gallery") return;
    if (screen === "title") delete root.dataset.level;
    else root.dataset.level = String(screen === "setup" ? settings.level : prepared?.choices.level);
  });

  const go = (hash: string) => (location.hash = hash);

  function show(next: Screen) {
    screen = next;
    scrollTo(0, 0);
  }

  /** Build a game and start playing it. How long the build takes is measured for tests. */
  async function start(source: Source, choices: Choices, freeMedia?: () => void) {
    performance.mark("prepare-start");
    const ready = await prepare(source, choices);
    performance.measure("prepare", "prepare-start");
    if (freeMedia !== release) release?.();
    release = freeMedia;
    prepared = ready;
    show("play");
  }

  /** The same story and choices again, with a new seed. */
  async function again() {
    if (!prepared) return;
    const { seed: _, ...choices } = prepared.choices;
    await start(prepared.source, choices, release);
  }

  /** A game ended: show the results, and keep its media for offline play if it can be. */
  function finished() {
    show("results");
    if (prepared) void keepMedia(prepared.source.media);
  }

  function toSetup() {
    release?.();
    release = undefined;
    prepared = null;
    show("setup");
  }
</script>

{#if route === "#/gallery"}
  <Gallery onback={() => go("")} />
{:else if screen === "setup"}
  <Setup bind:settings onback={() => show("title")} onstart={start} />
{:else if screen === "play" && prepared}
  {#key prepared}
    <Play {prepared} ondone={finished} onback={toSetup} />
  {/key}
{:else if screen === "results" && prepared}
  <Results {prepared} onagain={again} onsettings={toSetup} />
{:else}
  <Title onplay={() => show("setup")} />
{/if}
