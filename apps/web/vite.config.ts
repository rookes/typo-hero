import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths let the same build run locally and under /typo-hero/ on GitHub Pages.
  base: "./",
  plugins: [svelte()],
  build: { target: "es2022" },
});
