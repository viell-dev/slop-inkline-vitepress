/**
 * The Vite plugin that sets up the build for the copies of inks.
 */

import path from "node:path";
import type { Plugin } from "vitepress";
import { type Copies, isInkPath } from "./copies.ts";

type InlineLimit =
  number | ((file: string, content: Buffer) => boolean | undefined) | undefined;

const gitLfsPrefix = Buffer.from("version https://git-lfs.github.com");

function isGitLfsPointer(content: Buffer): boolean {
  return (
    content.length >= gitLfsPrefix.length &&
    gitLfsPrefix.equals(content.subarray(0, gitLfsPrefix.length))
  );
}

/**
 * The error for an ink file that a page's HTML image, a Vue component, a
 * script, or a style sheet names itself, rather than through a Markdown image,
 * which the markdown rules point at the ink's copy.
 */
function namedInk(file: string, copies: Copies): Error {
  const name = path
    .relative(copies.sourceDir ?? process.cwd(), file)
    .split(path.sep)
    .join("/");
  return new Error(
    `Inkline cannot let VitePress publish the ink ${name}: a page's HTML, a Vue component, a script, or a style sheet names the ink file itself, which Vite would publish as it is, with the ink's drawing and text. Show the ink with a Markdown image, such as ![name](./inks/name.ink.png), or the shorthand.`,
  );
}

/**
 * Tells the copies where to go and where the site's pages are, and keeps the
 * copies out of Vite's inlining of small files. Vite would otherwise write an
 * ink smaller than its limit, 4 KiB by default, into each place that names it
 * as a data URL: the page's HTML, its JavaScript, and the CSS that gives it its
 * mask, all on every page that uses it. A file is loaded once and cached.
 *
 * It also stops the build at an ink file that anything else names: as a
 * module, which only a direct import makes, and as a file Vite publishes,
 * which a style sheet's `url()` names apart from the modules. Vite asks the
 * inlining rule about every file it publishes.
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
            if (isInkPath(file)) {
              throw namedInk(file, copies);
            }
            if (typeof limit === "function") {
              return limit(file, content);
            }
            // Vite's own rule for a number, which never inlines a Git LFS
            // pointer left in place of a file that was not downloaded.
            return limit === undefined
              ? undefined
              : content.length < limit && !isGitLfsPointer(content);
          },
        },
      };
    },
    configResolved(config) {
      copies.configure({
        cacheDir: config.cacheDir,
        publicDir: config.publicDir === "" ? undefined : config.publicDir,
        // VitePress gives Vite its own resolved configuration.
        sourceDir: config.vitepress?.srcDir,
      });
    },
    transform(_code, id) {
      const file = id.replace(/[?#].*$/s, "");
      if (isInkPath(file)) {
        throw namedInk(file, copies);
      }
      return undefined;
    },
  };
}
