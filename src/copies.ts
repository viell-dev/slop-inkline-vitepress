/**
 * The copies of inks that a site publishes.
 *
 * A page's image of an ink is pointed at a copy that holds only its picture,
 * kept in VitePress's cache directory. Vite then treats the copy as it treats
 * any image a page links to: it gives the copy a hashed name in the build,
 * `tower.png` becoming `tower.<hash>.png`, and serves it in development. The
 * site's own files stay as they are.
 *
 * Each copy is stored under the hash of its contents, so a changed ink gets a
 * new copy rather than replacing one a page may still use, and two builds that
 * run at once, as VitePress's client and server builds do, write the same
 * bytes to the same place.
 */

import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { stripInk } from "./png.ts";

/** A copy of an ink, ready for a page to link to. */
export interface Copy {
  /** The copy's absolute path. */
  readonly file: string;
  /** The picture's width over its height. */
  readonly ratio: number;
  /** The class that gives an image of this copy its mask. */
  readonly className: string;
}

const inkExtension = /\.ink\.png$/i;

/** Whether a file is inside a directory, at any depth. */
export function isInside(directory: string, file: string): boolean {
  const relative = path.relative(directory, file);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/** Whether a path names an ink, by Inkline's rule: it ends `.ink.png`. */
export function isInkPath(file: string): boolean {
  return inkExtension.test(file);
}

/**
 * A file's path relative to a page, as Vue and Vite resolve the files a page
 * links to: it starts `./` or `../`.
 */
export function relativeUrl(page: string, file: string): string {
  const relative = path
    .relative(path.dirname(page), file)
    .split(path.sep)
    .join("/");
  return relative.startsWith("../") ? relative : `./${relative}`;
}

/** The error for a site whose configuration lacks the Vite plugin. */
export function notInstalled(): Error {
  return new Error(
    "Inkline's Vite plugin is not installed. Wrap the site's configuration in withInkline().",
  );
}

/** The directories of the site that the Vite plugin reads from its build. */
export interface SiteDirectories {
  /** Vite's cache directory, where the copies go. */
  readonly cacheDir: string;
  /** VitePress's public directory, if the site has one. */
  readonly publicDir?: string | undefined;
  /** VitePress's source directory, if the build is VitePress's. */
  readonly sourceDir?: string | undefined;
}

/**
 * Where the copies go, and what the build needs to know about them. The Vite
 * plugin sets the directories once Vite has resolved its configuration, before
 * any page is rendered.
 */
export class Copies {
  #directory: string | undefined;
  #publicDir: string | undefined;
  #sourceDir: string | undefined;

  /** Sets the directories from Vite's resolved configuration. */
  configure(directories: SiteDirectories): void {
    this.#directory = path.join(directories.cacheDir, "inkline");
    this.#publicDir = directories.publicDir;
    this.#sourceDir = directories.sourceDir;
  }

  /** The directory of VitePress's public files, if the site has one. */
  get publicDir(): string | undefined {
    return this.#publicDir;
  }

  /** The directory of the site's pages, which `@` names in a path. */
  get sourceDir(): string | undefined {
    return this.#sourceDir;
  }

  /** Whether a file is one of the copies, as Vite names it. */
  isCopy(file: string): boolean {
    return (
      this.#directory !== undefined &&
      isInside(this.#directory, path.resolve(file))
    );
  }

  /**
   * Makes the copy of an ink, or finds the one already made.
   *
   * @throws If the plugin's Vite plugin is not installed, if the ink cannot be
   *   read, or if it is not a PNG the copy can be made from.
   */
  copy(ink: string): Copy {
    if (this.#directory === undefined) {
      throw notInstalled();
    }
    const picture = stripInk(readFileSync(ink));
    const hash = createHash("sha256").update(picture.png).digest("hex");
    const name = copyName(ink);
    const file = path.join(this.#directory, hash.slice(0, 16), `${name}.png`);
    if (!existsSync(file)) {
      write(file, picture.png);
    }
    return {
      file,
      ratio: picture.width / picture.height,
      className: `inkline-${createHash("sha256").update(`${hash}/${name}`).digest("hex").slice(0, 12)}`,
    };
  }
}

/**
 * The name a copy is published under: the ink's, without `.ink`. Vue and Vite
 * read a page's links to files as URLs, where `#` starts a fragment, `?` a
 * query, and `%` an escape, and Vue writes each into a script as a string in
 * single quotes, where `'` or a line break ends it and `\` escapes, so those
 * become `_`.
 */
function copyName(ink: string): string {
  const name = path
    .basename(ink)
    .replace(inkExtension, "")
    .replace(/[#?%'\\\r\n]/g, "_");
  return name === "" ? "ink" : name;
}

/**
 * Writes a file whole or not at all, so that a build reading it never sees
 * part of it. Another build may write the same bytes to the same file at the
 * same time; either one's file is right.
 */
function write(file: string, data: Uint8Array): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid.toString()}-${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(temporary, data);
  try {
    renameSync(temporary, file);
  } catch (error) {
    rmSync(temporary, { force: true });
    // Windows refuses to replace a file another process has open. That file
    // already has these bytes, as its name is their hash.
    if (!existsSync(file)) {
      throw error;
    }
  }
}
