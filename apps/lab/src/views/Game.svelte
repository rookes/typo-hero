<!-- A game played from the lab, on the game's own screens, then its results. -->
<script lang="ts">
  import type { HuntResult, ProofResult, RushResult } from "@typo-hero/core";
  import {
    clipsReport,
    huntReport,
    HuntScreen,
    PlayScreen,
    prepare,
    type Prepared,
    proofReport,
    ProofScreen,
    type Report,
    ResultsScreen,
    rushReport,
    RushScreen,
    theme,
  } from "@typo-hero/ui";

  let { prepared = $bindable(), onclose }: { prepared: Prepared; onclose: () => void } = $props();

  let host = $state<HTMLElement>();
  let report = $state.raw<Report | null>(null);

  // The theme's sounds belong to the game, not to the lab's own controls.
  $effect(() => (host ? theme().attachControls?.(host) : undefined));

  // The page takes a fruit's color, as in the app: the results' here, the screens' in play.
  $effect.pre(() => {
    const page = document.documentElement;
    const clear = () => {
      delete page.dataset.level;
      delete page.dataset.tone;
    };
    clear();
    if (report?.level) page.dataset.level = String(report.level);
    void prepared;
    return clear;
  });

  function finished(result?: ProofResult | RushResult | HuntResult) {
    const { clip, choices, pack } = prepared;
    const setting = { clip, difficulty: choices.difficulty };
    if (prepared.mode === "clips") report = clipsReport(prepared.game, pack, setting);
    else if (prepared.mode === "proof") report = proofReport(result as ProofResult, pack, null);
    else if (prepared.mode === "hunt") report = huntReport(result as HuntResult, pack, setting);
    else report = rushReport(result as RushResult, pack, setting);
    scrollTo(0, 0);
  }

  async function again() {
    const { seed: _, ...choices } = prepared.choices;
    prepared = await prepare(prepared.source, choices);
    report = null;
    scrollTo(0, 0);
  }
</script>

<div bind:this={host}>
  {#if report}
    <ResultsScreen
      {report}
      {prepared}
      againLabel="Play again"
      onagain={again}
      onnew={onclose}
      onhome={onclose}
    />
  {:else}
    {#key prepared}
      {#if prepared.mode === "clips"}
        <PlayScreen {prepared} ondone={() => finished()} onback={onclose} onhome={onclose} />
      {:else if prepared.mode === "proof"}
        <ProofScreen {prepared} ondone={finished} onback={onclose} onhome={onclose} />
      {:else if prepared.mode === "rush"}
        <RushScreen {prepared} ondone={finished} onback={onclose} onhome={onclose} />
      {:else if prepared.mode === "hunt"}
        <HuntScreen {prepared} ondone={finished} onback={onclose} onhome={onclose} />
      {/if}
    {/key}
  {/if}
</div>
