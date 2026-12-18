import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative paths let the same build run locally and under /typo-hero/ on GitHub Pages.
  base: "./",
  plugins: [
    svelte(),
    // Compiles the app text in messages/ into functions (see DESIGN.md, App text).
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./src/paraglide",
      strategy: ["baseLocale"],
      emitTsDeclarations: true,
    }),
  ],
  build: { target: "es2022" },
});
