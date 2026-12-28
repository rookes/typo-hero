import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  plugins: [
    svelte(),
    // The shared screens' text. The lab's own is in its components (see DESIGN.md, Lab).
    paraglideVitePlugin({
      project: "../../packages/ui/project.inlang",
      outdir: "../../packages/ui/src/paraglide",
      strategy: ["baseLocale"],
      emitTsDeclarations: true,
    }),
  ],
  // The lab is published in the game's own folder, so build the game first.
  build: { target: "es2022", outDir: "../web/dist/lab", emptyOutDir: true },
});
