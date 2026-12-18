<!--
  The app: one screen at a time. It opens on the title screen.
  The gallery (#/gallery) shows every control and effect, for reviews.
-->
<script lang="ts">
  import Gallery from "./screens/Gallery.svelte";
  import Title from "./screens/Title.svelte";

  let route = $state(location.hash);

  $effect(() => {
    const follow = () => (route = location.hash);
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  });

  const go = (hash: string) => (location.hash = hash);
</script>

{#if route === "#/gallery"}
  <Gallery onback={() => go("")} />
{:else}
  <!-- Until the setup screen arrives, Play opens the gallery. -->
  <Title onplay={() => go("#/gallery")} />
{/if}
