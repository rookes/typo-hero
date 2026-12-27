<!--
  The settings screen: what lasts from game to game. The language, then that language's
  difficulty, trial, reading speed and house style, then sound. Every change is kept at once.
  The app's version is at the foot, with a link to what changed.
-->
<script lang="ts">
  import ArrowLeft from "@lucide/svelte/icons/arrow-left";
  import {
    Button,
    chosenPack,
    DifficultySettings,
    languagePacks,
    Segmented,
    setSound,
    sound,
    StylePicker,
    type Settings,
  } from "@typo-hero/ui";
  import { m } from "@typo-hero/ui/messages";
  import { version } from "../../package.json";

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

  <footer>
    <a href="https://github.com/rookes/typo-hero/releases">{m.settings_version({ version })}</a>
  </footer>
</main>

<style>
  .settings {
    min-height: 100dvh;
    padding: 1rem clamp(1rem, 4vw, 3rem) 3rem;
  }
  header,
  .groups,
  footer {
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
  footer {
    margin-top: 2.5rem;
  }
  footer a {
    color: var(--th-muted);
  }
</style>
