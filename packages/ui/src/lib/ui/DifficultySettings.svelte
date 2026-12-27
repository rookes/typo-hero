<!--
  The player's difficulty in one language: the choices, the trial that suggests one, and the
  reading speed. The setup and settings screens both show it, and it changes the saved
  settings themselves.
-->
<script lang="ts">
  import Target from "@lucide/svelte/icons/target";
  import type { GamePack } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { difficultyOf, readingPace, withPace } from "../difficulty";
  import { withDifficulty, withReadingSpeed, type Settings } from "../settings";
  import Button from "./Button.svelte";
  import DifficultyPicker from "./DifficultyPicker.svelte";
  import PacePicker from "./PacePicker.svelte";

  interface Props {
    settings: Settings;
    /** The language's pack. */
    pack: GamePack;
    /** Play the trial, to find a difficulty. */
    ontrial: () => void;
    /** The game's lines follow the difficulty's pace. Not in Hunt, which has a clock. */
    paced?: boolean;
    /** Say what the trial is. */
    explain?: boolean;
  }
  let { settings = $bindable(), pack, ontrial, paced = true, explain = false }: Props = $props();

  const language = $derived(pack.language.id);
  const difficulty = $derived(settings.difficulties[language] ?? "");
  /** The reading speed in use, or null for a difficulty that has none. */
  const speed = $derived.by(() => {
    const found = difficultyOf(difficulty);
    return found && readingPace(withPace(found, settings.paces[language]));
  });
</script>

<div class="difficulty">
  <DifficultyPicker
    {...paced ? {} : { note: m.difficulty_hunt_note() }}
    bind:value={() => difficulty, (id) => (settings = withDifficulty(settings, language, id))}
  />
  <div>
    <Button variant={explain ? "secondary" : "quiet"} icon={Target} onclick={ontrial}>
      {m.trial_offer()}
    </Button>
    {#if explain}<p>{m.settings_trial_note()}</p>{/if}
  </div>
  {#if paced && pack.reading && speed !== null}
    <PacePicker
      {pack}
      bind:value={() => speed, (pace) => (settings = withReadingSpeed(settings, language, pace))}
    />
  {/if}
</div>

<style>
  .difficulty {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
  }
  p {
    margin: 0.25rem 0 0.75rem;
    color: var(--th-muted);
  }
</style>
