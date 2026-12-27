<!-- A speaker button that turns the game's sounds on and off. -->
<script lang="ts">
  import Volume from "@lucide/svelte/icons/volume-2";
  import VolumeOff from "@lucide/svelte/icons/volume-x";
  import { m } from "../../paraglide/messages.js";
  import { setSound, sound } from "../sound.svelte";
  import Button from "./Button.svelte";

  let { variant = "secondary" }: { variant?: "secondary" | "quiet" } = $props();
</script>

<Button
  {variant}
  icon={sound.on ? Volume : VolumeOff}
  label={sound.on ? m.sound_off() : m.sound_on()}
  onclick={() => setSound(!sound.on)}
/>
