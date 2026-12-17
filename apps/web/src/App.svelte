<script lang="ts">
  import { API_VERSION } from "@typo-hero/core";
</script>

<main>
  <h1>Typo Hero</h1>
  <p>Catch the typos in subtitles as they play.</p>
  <p class="small">Plug-in interface version {API_VERSION}</p>
</main>

<style>
  main {
    max-width: 40rem;
    margin: 0 auto;
    padding: 1.5rem;
    font-family: system-ui, sans-serif;
  }
  .small {
    color: #555;
    font-size: 0.875rem;
  }
</style>
