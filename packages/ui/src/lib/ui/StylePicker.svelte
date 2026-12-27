<!-- Picks the house style for one language, or none, and keeps the choice. -->
<script lang="ts">
  import type { GamePack } from "@typo-hero/core";
  import { m } from "../../paraglide/messages.js";
  import { standardsFor, startingStandard } from "../prepare";
  import { withStandard, type Settings } from "../settings";
  import Segmented from "./Segmented.svelte";

  let { settings = $bindable(), pack }: { settings: Settings; pack: GamePack } = $props();

  const NONE = "";
  const language = $derived(pack.language.id);
  const styles = $derived(standardsFor(pack));
</script>

{#if styles.length}
  <Segmented
    label={m.setup_style()}
    name="style"
    bind:value={
      () => startingStandard(pack, settings.standards[language])?.id ?? NONE,
      (id) => (settings = withStandard(settings, language, id || null))
    }
    options={[
      { value: NONE, label: m.setup_style_none() },
      ...styles.map((s) => ({ value: s.id, label: s.name })),
    ]}
  />
{/if}
