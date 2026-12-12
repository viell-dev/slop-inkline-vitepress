/**
 * The Vite plugin that sets up the build for the copies of inks, and stops it
 * where anything else would publish an ink file.
 */

import path from "node:path";
import type { Plugin } from "vitepress";
import { type Copies, isInkPath, isInside } from "./copies.ts";
import { holdsRecord } from "./png.ts";

type InlineLimit =
  number | ((file: string, content: Buffer) => boolean | undefined) | undefined;

/** What the bundle check reads of a published file or chunk. */
interface Output {
  readonly fileName: string;
  readonly originalFileNames?: readonly string[];
  readonly source?: string | Uint8Array;
  readonly code?: string;
}

const gitLfsPrefix = Buffer.from("version https://git-lfs.github.com");

function isGitLfsPointer(content: Buffer): boolean {
  return (
    content.length >= gitLfsPrefix.length &&
    gitLfsPrefix.equals(content.subarray(0, gitLfsPrefix.length))
  );
}

/**
 * A PNG written into text in base64, as in a data URL, whatever type the data
 * URL gives: Vite takes the type from the file's name. A PNG starts
 * `iVBORw0KGgo` in base64.
 */
const pngBase64 = /iVBORw0KGgo[A-Za-z0-9+/]*={0,2}/g;

/** Whether text holds an ink's record in a PNG written into it in base64. */
function textHoldsRecord(text: string): boolean {
  for (const match of text.matchAll(pngBase64)) {
    if (holdsRecord(Buffer.from(match[0], "base64"))) {
      return true;
    }
  }
  return false;
}

const remedy =
  "Show the ink with a Markdown image, such as ![name](./inks/name.ink.png), or the shorthand.";

/** The error for an ink file that something other than an image names. */
function namedInk(name: string): string {
  return `Inkline cannot let VitePress publish the ink ${name}: something other than a Markdown image or the shorthand names the ink file, such as an HTML image in a page, a Vue component, a script, or a style sheet, and Vite would publish it as it is, with the ink's drawing and text. ${remedy}`;
}

/**
 * Why the build cannot publish a file or chunk: it is an ink file of the
 * site's, or it holds an ink's record, as a PNG of its own or as a data URL.
 */
function publishedInk(
  output: Output,
  isSiteInk: (name: string) => boolean,
): string | undefined {
  const ink = output.originalFileNames?.find(isSiteInk);
  if (ink !== undefined) {
    return namedInk(ink);
  }
  const content = output.code ?? output.source ?? "";
  const holdsInk =
    content instanceof Uint8Array
      ? holdsRecord(content)
      : textHoldsRecord(content);
  return holdsInk
    ? `Inkline cannot let VitePress publish ${output.fileName}: it holds the record of an ink's drawing, and may hold the ink's text, as an ink file renamed without .ink.png would, or one that a style sheet writes into itself with url() and ?inline. ${remedy}`
    : undefined;
}

/**
 * Tells the copies where to go and where the site's pages are, and keeps the
 * copies out of Vite's inlining of small files. Vite would otherwise write an
 * ink smaller than its limit, 4 KiB by default, into each place that names it
 * as a data URL: the page's HTML, its JavaScript, and the CSS that gives it its
 * mask, all on every page that uses it. A file is loaded once and cached.
 *
 * Anything but a Markdown image or the shorthand that names an ink file would
 * have Vite publish the file as it is, and Vite reaches files by several
 * routes. The check of the finished bundle covers them all within this
 * build: no file in it, and no PNG written into one, may come from an ink file
 * or hold an ink's record. It cannot see what is built apart from it, as
 * VitePress builds the client scripts of MPA mode and Vite builds web workers,
 * or the public directory, which the README lists as limits. Ahead of it, the
 * `transform` hook stops at an ink file imported as a module, which is how an
 * HTML image, a Vue component, or a script names one, and which `?raw` makes
 * into text the bundle check would not recognise. The inlining rule never
 * inlines an ink file, so that one a style sheet names is published under its
 * own name, which the bundle check reports.
 */
export function inklineVite(copies: Copies): Plugin {
  // Vite names the file a published asset came from relative to its root.
  let root = process.cwd();
  const isSiteInk = (name: string) =>
    isInkPath(name) && !copies.isCopy(path.resolve(root, name));
  return {
    name: "vitepress-plugin-inkline-obsidian",
    config(config) {
      const limit: InlineLimit = config.build?.assetsInlineLimit;
      return {
        build: {
          assetsInlineLimit(file, content) {
            if (copies.isCopy(file) || isInkPath(file)) {
              return false;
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
      root = config.root;
      copies.configure({
        cacheDir: config.cacheDir,
        publicDir: config.publicDir === "" ? undefined : config.publicDir,
        // VitePress gives Vite its own resolved configuration.
        sourceDir: config.vitepress?.srcDir,
      });
    },
    transform(_code, id) {
      const file = id.replace(/[?#].*$/s, "");
      if (isInkPath(file) && !copies.isCopy(file)) {
        // A file in the public directory comes as its URL, such as /p.ink.png.
        const pages = copies.sourceDir ?? root;
        const name = isInside(pages, file)
          ? path.relative(pages, file).split(path.sep).join("/")
          : file;
        this.error(namedInk(name));
      }
      return undefined;
    },
    generateBundle: {
      // After Vite's own plugins have added the style sheets.
      order: "post",
      handler(_options, bundle) {
        for (const output of Object.values(bundle)) {
          const problem = publishedInk(output, isSiteInk);
          if (problem !== undefined) {
            this.error(problem);
          }
        }
      },
    },
  };
}
