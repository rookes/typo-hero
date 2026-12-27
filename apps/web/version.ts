/**
 * Writes `version.json` beside the app: the release it was built from, for anything that needs
 * to know which version is live, such as another app built from the same packages.
 */
import { execFileSync } from "node:child_process";
import type { Plugin } from "vite";
import app from "./package.json" with { type: "json" };

/** The commit being built. CI says which; elsewhere git knows, where there is one. */
function commit(): string | null {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

export function versionFile(): Plugin {
  return {
    name: "typo-hero:version-file",
    apply: "build",
    generateBundle() {
      const source = `${JSON.stringify({ version: app.version, commit: commit() }, null, 2)}\n`;
      this.emitFile({ type: "asset", fileName: "version.json", source });
    },
  };
}
