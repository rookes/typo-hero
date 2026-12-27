<!--
  What became of a reported line: it was sent, or is to be pasted, or copied by hand where the
  browser refuses. It also opens the subtitles' own file where it is on the web.
-->
<script lang="ts">
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import { m } from "../../paraglide/messages.js";
  import type { Reported } from "../report-line";

  interface Props {
    reported: Reported | null;
    /** The player is still working the line out, and its file would give it away. */
    early?: boolean;
  }
  let { reported, early = false }: Props = $props();
  const said = { sent: m.report_sent, copied: m.report_copied, blocked: m.report_blocked };
  const open = $derived(early ? m.report_open_early : m.report_open);
</script>

<div role="status">
  {#if reported}
    <p>
      {said[reported.how]()}
      {#if reported.file}
        <a href={reported.file} target="_blank" rel="noreferrer">
          {open({ site: new URL(reported.file).hostname })}
          <ExternalLink size={15} aria-hidden="true" />
        </a>
      {/if}
    </p>
    {#if reported.how === "blocked"}<pre>{reported.text}</pre>{/if}
  {/if}
</div>

<style>
  p,
  pre {
    margin: 0.35rem 0 0;
    color: var(--th-muted);
    font: 0.9375rem/1.4 var(--th-font);
  }
  pre {
    padding: 0.5rem 0.75rem;
    border-radius: calc(var(--th-radius) * 0.4);
    background: var(--th-surface);
    color: var(--th-text);
    text-align: start;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    user-select: all;
  }
  a {
    display: inline-block;
    padding: 0.2rem 0;
    color: var(--th-text);
    font-weight: 700;
  }
  a :global(svg) {
    vertical-align: -0.1em;
  }
</style>
