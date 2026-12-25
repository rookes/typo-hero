<!--
  The settings screen: what lasts from game to game. The language, then that language's
  difficulty, trial, reading speed and house style, then sound. Every change is kept at once.
-->
<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import { m } from "../paraglide/messages.js";
  import { chosenPack, languagePacks } from "../lib/prepare";
  import type { Settings } from "../lib/settings";
  import { setSound, sound } from "../lib/sound.svelte";
  import Button from "../lib/ui/Button.svelte";
  import DifficultySettings from "../lib/ui/DifficultySettings.svelte";
  import Segmented from "../lib/ui/Segmented.svelte";
  import StylePicker from "../lib/ui/StylePicker.svelte";

  interface Props {
    settings: Settings;
    onback: () => void;
    /** Play the trial, then come back here. */
    ontrial: () => void;
  }
  let { settings = $bindable(), onback, ontrial }: Props = $props();

  const languages = languagePacks();
  const pack = $derived(chosenPack(settings.language));
</script>

<main class="settings" data-part="screen">
  <header>
    <Button variant="quiet" icon={ArrowLeft} label={m.settings_back()} onclick={onback} />
    <h1>{m.settings_title()}</h1>
  </header>

  <div class="groups">
    {#if languages.length > 1}
      <div>
        <Segmented
          label={m.title_language()}
          name="language"
          bind:value={
            () => pack?.language.id ?? "", (language) => (settings = { ...settings, language })
          }
          options={languages.map((p) => ({ value: p.language.id, label: p.language.name }))}
        />
        <p>{m.settings_language_note()}</p>
      </div>
    {/if}
    {#if pack}
      <DifficultySettings bind:settings {pack} {ontrial} explain />
      <StylePicker bind:settings {pack} />
    {/if}
    <Segmented
      label={m.settings_sound()}
      name="sound"
      bind:value={() => (sound.on ? "on" : "off"), (choice) => setSound(choice === "on")}
      options={[
        { value: "on", label: m.settings_sound_on() },
        { value: "off", label: m.settings_sound_off() },
      ]}
    />
  </div>
</main>

<style>
  .settings {
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 4vw, 3rem) 3rem;
  }
  header,
  .groups {
    max-width: 44rem;
    margin-inline: auto;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  h1 {
    margin: 0;
    font: 800 clamp(2.25rem, 8vw, 3.25rem) / 1 var(--th-font-heading);
    letter-spacing: -0.02em;
  }
  .groups {
    display: grid;
    gap: 2rem;
  }
  p {
    margin: 0.5rem 0 0;
    color: var(--th-muted);
  }
</style>
