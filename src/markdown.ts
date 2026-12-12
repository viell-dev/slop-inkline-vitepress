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
 * what gives the mask the right file without a script.
 *
 * The image renderer writes the `<img>` itself, without the width and height
 * VitePress gives other local images: those would show the ink at the size of
 * its pixels rather than the text's.
 */

import path from "node:path";
import type { StateCore, Token } from "markdown-it";
import type { MarkdownEnv, MarkdownRenderer } from "vitepress";
import { type Copies, type Copy, isInkPath } from "./copies.ts";

/** What the core rule finds for an ink's image token, for its renderer. */
interface InkImage {
  /** The copy's path, relative to the page's source file. */
  readonly src: string;
  readonly copy: Copy;
}

/** Adds the rules that show inks to a VitePress markdown renderer. */
export function inklineMarkdown(md: MarkdownRenderer, copies: Copies): void {
  // The tokens of a render, which markdown-it makes afresh for each one.
  const inks = new WeakMap<Token, InkImage>();
  md.core.ruler.push("inkline", (state) => {
    findInks(state, copies, inks);
  });

  const image = md.renderer.rules.image;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const ink = token === undefined ? undefined : inks.get(token);
    if (token === undefined || ink === undefined) {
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
): void {
  const env = state.env as Partial<MarkdownEnv>;
  // VitePress renders every page with its path. A renderer without one, as a
  // plugin of another kind might use, gets the images as they are.
  const page = env.realPath ?? env.path;
  if (page === undefined) {
    return;
  }
  const rules = new Map<string, string>();
  for (const block of state.tokens) {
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
        throw new Error(
          `Inkline could not show the ink ${String(src)} in ${describe(page, env)}: ${reason(error)}`,
          { cause: error },
        );
      }
      const relative = relativeUrl(page, copy.file);
      inks.set(token, { src: relative, copy });
      rules.set(
        copy.className,
        `.${copy.className}{--inkline-mask:url("${cssString(relative)}")}`,
      );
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
 * The ink an image's source names, or undefined if it names no ink file of
 * the site's, as with a picture or an image on another website.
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
  // As VitePress's own image rule tells a local image from another site's.
  if (/^(?:[a-z]+:|\/\/)/i.test(src)) {
    return undefined;
  }
  const pathname = decode(src.replace(/[?#].*$/s, ""));
  if (!isInkPath(pathname)) {
    return undefined;
  }
  if (pathname.startsWith("/")) {
    const where =
      copies.publicDir === undefined
        ? "the public directory"
        : `the public directory, ${copies.publicDir}`;
    throw new Error(
      `Inkline cannot show the ink ${src} in ${describe(page, env)}: a path from the site's root names a file in ${where}, which VitePress publishes as it is, with the ink's drawing and text. Keep the ink outside the public directory and link it with a relative path, such as ./inks/name.ink.png.`,
    );
  }
  return path.resolve(path.dirname(page), pathname);
}

/** A copy's path relative to a page, as Vue and Vite resolve imports. */
function relativeUrl(page: string, file: string): string {
  const relative = path
    .relative(path.dirname(page), file)
    .split(path.sep)
    .join("/");
  return relative.startsWith("../") ? relative : `./${relative}`;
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
