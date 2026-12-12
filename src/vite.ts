/**
 * The Vite plugin that sets up the build for the copies of inks.
 */

import type { Plugin } from "vitepress";
import type { Copies } from "./copies.ts";

type InlineLimit =
  number | ((file: string, content: Buffer) => boolean | undefined) | undefined;

/**
 * Tells the copies where to go, and keeps them out of Vite's inlining of small
 * files. Vite would otherwise write an ink smaller than its limit, 4 KiB by
 * default, into each place that names it as a data URL: the page's HTML, its
 * JavaScript, and the CSS that gives it its mask, all on every page that uses
 * it. A file is loaded once and cached.
 */
export function inklineVite(copies: Copies): Plugin {
  return {
    name: "vitepress-plugin-inkline-obsidian",
    config(config) {
      const limit: InlineLimit = config.build?.assetsInlineLimit;
      return {
        build: {
          assetsInlineLimit(file, content) {
            if (copies.isCopy(file)) {
              return false;
            }
            if (typeof limit === "function") {
              return limit(file, content);
            }
            return limit === undefined ? undefined : content.length < limit;
          },
        },
      };
    },
    configResolved(config) {
      copies.configure(
        config.cacheDir,
        config.publicDir === "" ? undefined : config.publicDir,
      );
    },
  };
}
