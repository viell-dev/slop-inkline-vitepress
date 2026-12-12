/**
 * The markdown-it rules that show inks.
 *
 * A core rule finds each image whose file name ends `.ink.png`, makes the
 * ink's published copy, and adds to the page one `<style>` block with a rule
 * for each ink it uses, which gives the ink's class its mask:
 *
 *     .inkline-<hash>{--inkline-mask:url("<copy>")}
 *
 * VitePress moves a page's `<style>` blocks into its Vue component, and Vite
 * resolves the URL there as it resolves the image's own, so both name the same
 * hashed file or data URL. CSS cannot take a URL from an attribute, so this is
 * what gives the mask the right file without a script. In a heading, it also
 * writes each ink's alternative text after it, hidden, where VitePress reads
 * the heading's text.
 *
 * The image renderer writes the `<img>` itself, without the width and height
 * VitePress gives other local images: those would show the ink at the size of
 * its pixels rather than the text's.
 */

import { realpathSync } from "node:fs";
import path from "node:path";
import type { StateCore, Token } from "markdown-it";
import type { MarkdownEnv, MarkdownRenderer } from "vitepress";
import {
  type Copies,
  type Copy,
  isInkPath,
  isInside,
  relativeUrl,
} from "./copies.ts";
import {
  inklineShorthand,
  type ShorthandOptions,
  type Shorthands,
} from "./shorthand.ts";

/** What the core rule finds for an ink's image token, for its renderer. */
interface InkImage {
  /** The copy's path, relative to the page's source file. */
  readonly src: string;
  readonly copy: Copy;
}

/**
 * Adds the rules that show inks to a VitePress markdown renderer, and the
 * shorthand's rule if the site turns it on.
 */
export function inklineMarkdown(
  md: MarkdownRenderer,
  copies: Copies,
  shorthand?: Required<ShorthandOptions>,
): void {
  // The tokens of a render, which markdown-it makes afresh for each one.
  const inks = new WeakMap<Token, InkImage>();
  const shorthands: Shorthands = new WeakMap();
  if (shorthand !== undefined) {
    inklineShorthand(md, shorthand, copies, shorthands);
  }
  md.core.ruler.push("inkline", (state) => {
    findInks(state, copies, inks, shorthands);
  });

  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const ink = token === undefined ? undefined : inks.get(token);
    if (token === undefined || ink === undefined) {
      const src = token?.attrGet("src");
      if (
        token !== undefined &&
        src != null &&
        inkPathname(src) !== undefined
      ) {
        const written = shorthands.get(token);
        throw apartFromPage(
          written === undefined ? src : `${written} (${src})`,
          env as Partial<MarkdownEnv>,
        );
      }
      return image === undefined
        ? self.renderToken(tokens, idx, options)
        : image(tokens, idx, options, env, self);
    }
    token.attrSet("src", ink.src);
    token.attrJoin("class", `inkline-symbol ${ink.copy.className}`);
    const style = token.attrGet("style");
    token.attrSet(
      "style",
      `--inkline-ratio:${formatNumber(ink.copy.ratio)}${style === null ? "" : `;${style}`}`,
    );
    // As markdown-it's own image rule does. VitePress's would add the width,
    // the height, and lazy loading: the mask loads the same file whatever
    // the image's loading says, and the class sets the size.
    token.attrSet(
      "alt",
      self.renderInlineAsText(token.children ?? [], options, env),
    );
    return self.renderToken(tokens, idx, options);
  };
}

function findInks(
  state: StateCore,
  copies: Copies,
  inks: WeakMap<Token, InkImage>,
  shorthands: Shorthands,
): void {
  const env = state.env as Partial<MarkdownEnv>;
  // VitePress renders every page with its path, and a custom container's
  // title without one. Without a page, this rule prepares no ink, and the
  // image renderer refuses a local one.
  const page = env.realPath ?? env.path;
  if (page === undefined) {
    return;
  }
  const rules = new Map<string, string>();
  for (const [index, block] of state.tokens.entries()) {
    const shown = new Set<Token>();
    for (const token of block.children ?? []) {
      if (token.type !== "image") {
        continue;
      }
      const src = token.attrGet("src");
      const file = src === null ? undefined : inkFile(src, page, env, copies);
      if (file === undefined) {
        continue;
      }
      // The page is rendered again when the ink changes, in development.
      env.includes?.push(file);
      let copy: Copy;
      try {
        copy = copies.copy(file);
      } catch (error) {
        const written = shorthands.get(token);
        const ink =
          written === undefined ? String(src) : `${written} (${String(src)})`;
        throw new Error(
          `Inkline could not show the ink ${ink} in ${describe(page, env)}: ${reason(error)}`,
          { cause: error },
        );
      }
      const relative = relativeUrl(page, copy.file);
      inks.set(token, { src: relative, copy });
      shown.add(token);
      rules.set(
        copy.className,
        `.${copy.className}{--inkline-mask:url("${cssString(relative)}")}`,
      );
    }
    if (shown.size > 0 && state.tokens[index - 1]?.type === "heading_open") {
      nameInksInHeading(state, block, shown);
    }
  }
  if (rules.size > 0) {
    const style = new state.Token("html_block", "", 0);
    style.block = true;
    style.content = `<style>\n${[...rules.values()].join("\n")}\n</style>\n`;
    state.tokens.push(style);
  }
}

/**
 * Writes each ink's alternative text after it in a heading, in a hidden span.
 *
 * VitePress leaves images out wherever it takes a heading's text: the outline
 * reads the text content of the heading in the page, the search reads the
 * rendered heading without its tags, and the page's title, and its headers
 * where a site asks for them, read the heading's text tokens. The hidden text
 * stands in for the ink in all of them. The heading's id already holds the
 * image's alternative text, and the label of the heading's link, made with the
 * id before this rule runs, gets it here.
 *
 * `hidden` keeps the text out of sight, out of screen readers, which read the
 * image's own, and out of a selection, which in Firefox already holds the
 * image's. `v-pre` keeps Vue, which compiles the page as a template, from
 * reading text such as `{{ka}}` as an expression.
 */
function nameInksInHeading(
  state: StateCore,
  heading: Token,
  shown: ReadonlySet<Token>,
): void {
  const children = heading.children ?? [];
  const before = headingText(children);
  heading.children = children.flatMap((token) => {
    if (!shown.has(token)) {
      return [token];
    }
    const alt = state.md.renderer.renderInlineAsText(
      token.children ?? [],
      state.md.options,
      state.env,
    );
    if (alt === "") {
      return [token];
    }
    const open = new state.Token("inkline_alt_open", "span", 1);
    open.attrs = [
      ["class", "inkline-alt"],
      ["hidden", ""],
      ["v-pre", ""],
    ];
    const text = new state.Token("text", "", 0);
    text.content = alt;
    return [
      token,
      open,
      text,
      new state.Token("inkline_alt_close", "span", -1),
    ];
  });
  const after = headingText(heading.children);
  for (const token of heading.children) {
    const label = token.attrGet("aria-label");
    if (
      token.type === "link_open" &&
      token.attrGet("class")?.split(" ").includes("header-anchor") === true &&
      label?.includes(`“${before}”`) === true
    ) {
      token.attrSet(
        "aria-label",
        label.replace(`“${before}”`, () => `“${after}”`),
      );
    }
  }
}

/**
 * A heading's text as VitePress reads it from its tokens for the label of its
 * link: its text and code, without images.
 */
function headingText(children: readonly Token[]): string {
  return children
    .filter((token) => token.type === "text" || token.type === "code_inline")
    .map((token) => token.content)
    .join("")
    .trim();
}

/**
 * The path an image's source names if it names an ink of the site's, decoded,
 * or undefined if it names a picture or an image on another website.
 */
function inkPathname(src: string): string | undefined {
  // As VitePress's own image rule tells a local image from another site's.
  if (/^(?:[a-z]+:|\/\/)/i.test(src)) {
    return undefined;
  }
  const pathname = decode(src.replace(/[?#].*$/s, ""));
  return isInkPath(pathname) ? pathname : undefined;
}

/**
 * The ink file an image's source names, or undefined if it names no ink of
 * the site's.
 *
 * @throws If it names an ink in VitePress's public directory, which the site
 *   publishes as it is, with its drawing record and text.
 */
function inkFile(
  src: string,
  page: string,
  env: Partial<MarkdownEnv>,
  copies: Copies,
): string | undefined {
  const pathname = inkPathname(src);
  if (pathname === undefined) {
    return undefined;
  }
  if (pathname.startsWith("/")) {
    throw inPublicDir(
      src,
      page,
      env,
      copies,
      "a path from the site's root names a file in",
    );
  }
  const file = path.resolve(path.dirname(page), pathname);
  // Vite copies the public directory following its links, so a file is
  // published whole whether its path runs through the directory or a link
  // leads into it.
  if (
    copies.publicDir !== undefined &&
    (isInside(copies.publicDir, file) ||
      isInside(realPath(copies.publicDir), realPath(file)))
  ) {
    throw inPublicDir(src, page, env, copies, "the file is in");
  }
  return file;
}

function inPublicDir(
  src: string,
  page: string,
  env: Partial<MarkdownEnv>,
  copies: Copies,
  what: string,
): Error {
  const where =
    copies.publicDir === undefined
      ? "the public directory"
      : `the public directory, ${copies.publicDir}`;
  return new Error(
    `Inkline cannot show the ink ${src} in ${describe(page, env)}: ${what} ${where}, which VitePress publishes as it is, with the ink's drawing and text. Keep the ink outside the public directory and link it with a relative path, such as ./inks/name.ink.png.`,
  );
}

/**
 * The error for an ink in text that VitePress renders apart from its page, as
 * it does a custom container's title, with no page for the core rule to make
 * the ink's copy and mask for. Rendered as VitePress renders other images, it
 * would publish the ink file as it is.
 */
function apartFromPage(src: string, env: Partial<MarkdownEnv>): Error {
  const where = env.relativePath === undefined ? "" : ` in ${env.relativePath}`;
  return new Error(
    `Inkline cannot show the ink ${src}${where}: VitePress renders the text it is in apart from the page, as it does a custom container's title, where Inkline cannot make the ink's copy. Move the ink into the page's text.`,
  );
}

/** A path with its links resolved, if it exists. */
function realPath(file: string): string {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

function decode(uri: string): string {
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

/** Escapes text for a double-quoted CSS string. */
function cssString(text: string): string {
  return text.replace(/["\\\n\r\f]/g, (char) =>
    char === '"' || char === "\\"
      ? `\\${char}`
      : `\\${char.charCodeAt(0).toString(16)} `,
  );
}

function formatNumber(value: number): string {
  return String(Math.round(value * 1e6) / 1e6);
}

function describe(page: string, env: Partial<MarkdownEnv>): string {
  return env.relativePath ?? page;
}

function reason(error: unknown): string {
  if (error instanceof Error && "code" in error && error.code === "ENOENT") {
    return "the file does not exist";
  }
  return error instanceof Error ? error.message : String(error);
}
