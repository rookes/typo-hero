<!--
  A change on its own, such as one of a segment's typos: what was there in gray, then what is right.
  Text that should not have been there has nothing after it, so it is struck out.
-->
<script lang="ts">
  import type { Fix, Mark } from "../cards";
  import { visible } from "./visible";

  interface Props {
    fix: Fix;
    mark: Mark;
    lang?: string;
    /** More about it, for a pointer that rests on it. */
    title?: string;
  }
  let { fix, mark, lang, title }: Props = $props();
</script>

<span class={["fix", mark]} {lang} {title}>
  {#if fix.was}<del class:only={!fix.now}>{visible(fix.was)}</del>{/if}
  {#if fix.now}<ins>{visible(fix.now)}</ins>{/if}
</span>

<style>
  .fix {
    display: inline-flex;
    gap: 0.4em;
    max-width: 100%;
    padding: 0.05rem 0.55rem;
    border: 1.5px solid var(--sq);
    border-radius: 0.8rem;
    font: 0.9375rem var(--th-font-subtitle);
    overflow-wrap: anywhere;
  }
  .caught {
    background: color-mix(in oklab, var(--sq) 22%, var(--th-surface));
  }
  .missed {
    border-style: dashed;
    border-color: color-mix(in oklab, var(--sq) 60%, var(--th-text));
  }
  del {
    color: var(--th-muted);
    text-decoration: none;
  }
  del.only {
    text-decoration: line-through;
  }
  ins {
    text-decoration: none;
  }
</style>
