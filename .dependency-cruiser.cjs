/**
 * Rules that keep the code loosely coupled. CI fails if any is broken.
 *
 * The shape: the core depends on nothing. Each plug-in (language pack, library,
 * player, theme) depends only on the core, and so do the shared screens (packages/ui). Only an
 * app puts plug-ins and screens together. Inside a language pack, the layers depend one way:
 * game, then standards, then language.
 */
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Modules must not depend on each other in a loop.",
      from: {},
      to: { circular: true },
    },
    {
      name: "core-stands-alone",
      severity: "error",
      comment: "The core must not use plug-ins or the app.",
      from: { path: "^packages/core/" },
      to: { path: "^(packages|apps)/", pathNot: "^packages/core/" },
    },
    {
      name: "core-node-builtins",
      severity: "error",
      comment: "The core runs in browsers too, so it cannot use Node's own modules.",
      from: { path: "^packages/core/src" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "no-unlisted-packages",
      severity: "error",
      comment: "Every npm package a workspace uses must be listed in its own package.json.",
      from: { path: "^(packages|apps)/[^/]+/src" },
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
    {
      name: "plugins-use-only-core",
      severity: "error",
      comment:
        "A plug-in may use the core, but never another plug-in, the shared screens or the app. The shared screens may use only the core too: the app hands them its plug-ins.",
      from: { path: "^packages/(?!core/)([^/]+)/src" },
      to: {
        path: "^(packages|apps)/",
        pathNot: ["^packages/core/", "^packages/$1/"],
      },
    },
    {
      name: "language-layer-stands-alone",
      severity: "error",
      comment:
        "In a language pack, the language layer holds facts any game pack can use, so it must not use the pack's standards or game rules.",
      from: { path: "^packages/pack-[^/]+/src/language/" },
      to: { path: "^packages/pack-[^/]+/src/(standards|game)/" },
    },
    {
      name: "standards-use-only-the-language",
      severity: "error",
      comment: "In a language pack, standards may use the language layer but not the game rules.",
      from: { path: "^packages/pack-[^/]+/src/standards/" },
      to: { path: "^packages/pack-[^/]+/src/game/" },
    },
    {
      name: "packages-never-use-the-app",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|node_modules|paraglide)/" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".js", ".svelte", ".json"],
    },
    combinedDependencies: true,
  },
};
