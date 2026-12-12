/**
 * The shorthand for inks: `;;gate` for `![gate](./inks/gate.ink.png)`. It is
 * off unless the site turns it on, so that the plugin adds no syntax a site
 * did not ask for.
 *
 * A core rule turns each shorthand in a run of text into the image token the
 * long form makes, so that the two behave alike from there on. It runs
 * straight after markdown-it parses the inline text, before the rule that
 * reads attributes such as `{.large}` after an image, and before escaped
 * characters are joined into the text around them: `\;;gate` leaves its first
 * `;` a token of its own, and the rest is no shorthand. Code, HTML, an image's
 * alternative text, and an autolink's address are not text it reads.
 */

import path from "node:path";
import type { StateCore, Token } from "markdown-it";
import type { MarkdownEnv, MarkdownRenderer } from "vitepress";
import { type Copies, notInstalled, relativeUrl } from "./copies.ts";

/** How a site writes the shorthand. */
export interface ShorthandOptions {
  /**
   * What comes before an ink's name: `;;` by default, as in Inkline's
   * default insert trigger.
   */
  readonly trigger?: string;
  /**
   * The folder that holds the inks: `./inks` by default. A relative folder is
   * found from each page's own folder. One that starts with `@` is found from
   * the site's source directory, as VitePress reads `@` in its snippets and
   * includes, so `@/inks` is one folder for every page.
   */
  readonly folder?: string;
}

/** The shorthand an image token came from, for the messages about it. */
export type Shorthands = WeakMap<Token, string>;

/**
 * The characters of a name: letters with their marks, digits, `-`, and `_`, in
 * any script. A name ends at any other character, so `;;ta;;ka` is two inks.
 */
const nameCharacter = /[\p{L}\p{M}\p{Nd}_-]/u;

/**
 * Checks a site's shorthand options and fills in the defaults.
 *
 * @throws If the trigger could be read as part of a name, or the folder is not
 *   relative to a page or the site's source directory.
 */
export function shorthandOptions(
  options: ShorthandOptions,
): Required<ShorthandOptions> {
  const trigger = options.trigger ?? ";;";
  const folder = options.folder ?? "./inks";
  if (trigger === "" || /\s/u.test(trigger) || nameCharacter.test(trigger)) {
    throw new Error(
      `Inkline's shorthand trigger ${JSON.stringify(trigger)} could be read as part of a name or the text around it. Use characters other than letters, digits, "-", "_", and spaces.`,
    );
  }
  if (/^(?:[a-z]+:|[\\/])/i.test(folder)) {
    throw new Error(
      `Inkline's shorthand folder ${JSON.stringify(folder)} is not relative. Start it with "./" for a folder beside each page, or "@/" for a folder in the site's source directory.`,
    );
  }
  return { trigger, folder };
}

/** Adds the shorthand's rule to a VitePress markdown renderer. */
export function inklineShorthand(
  md: MarkdownRenderer,
  options: Required<ShorthandOptions>,
  copies: Copies,
  shorthands: Shorthands,
): void {
  const pattern = new RegExp(
    `${escapeRegExp(options.trigger)}(${nameCharacter.source}+)`,
    "gu",
  );
  md.core.ruler.after("inline", "inkline_shorthand", (state) => {
    const env = state.env as Partial<MarkdownEnv>;
    const page = env.realPath ?? env.path;
    const expand = (token: Token): Token[] => {
      if (!token.content.includes(options.trigger)) {
        return [token];
      }
      const parts: Token[] = [];
      let last = 0;
      for (const match of token.content.matchAll(pattern)) {
        const name = match[1] ?? "";
        if (match.index > last) {
          parts.push(
            text(state, token, token.content.slice(last, match.index)),
          );
        }
        const image = new state.Token("image", "img", 0);
        image.level = token.level;
        image.attrs = [
          ["src", inkSrc(options.folder, name, page, copies)],
          ["alt", ""],
        ];
        image.children = [text(state, token, name)];
        image.content = name;
        shorthands.set(image, match[0]);
        parts.push(image);
        last = match.index + match[0].length;
      }
      if (last === 0) {
        return [token];
      }
      if (last < token.content.length) {
        parts.push(text(state, token, token.content.slice(last)));
      }
      return parts;
    };
    for (const block of state.tokens) {
      if (block.type !== "inline" || block.children === null) {
        continue;
      }
      let autolink = false;
      block.children = block.children.flatMap((token) => {
        if (token.type === "link_open" || token.type === "link_close") {
          autolink = token.type === "link_open" && token.markup === "autolink";
        }
        return token.type === "text" && !autolink ? expand(token) : [token];
      });
    }
  });
}

/** A text token with part of another's text, at its level. */
function text(state: StateCore, from: Token, content: string): Token {
  const token = new state.Token("text", "", 0);
  token.level = from.level;
  token.content = content;
  return token;
}

/**
 * The long form's path for an ink, relative to the page. Text that VitePress
 * renders apart from a page, such as a custom container's title, has no page:
 * there the path keeps the folder as written, and the image renderer stops the
 * build, as it does for the long form.
 */
function inkSrc(
  folder: string,
  name: string,
  page: string | undefined,
  copies: Copies,
): string {
  if (page === undefined) {
    return `${folder.replace(/[\\/]+$/, "")}/${name}.ink.png`;
  }
  let file: string;
  if (folder.startsWith("@")) {
    if (copies.sourceDir === undefined) {
      throw notInstalled();
    }
    // As VitePress reads `@` and `@/` in its snippets and includes.
    const rest = folder.slice(/^@[\\/]/.test(folder) ? 2 : 1);
    file = path.resolve(copies.sourceDir, rest, `${name}.ink.png`);
  } else {
    file = path.resolve(path.dirname(page), folder, `${name}.ink.png`);
  }
  return relativeUrl(page, file);
}

function escapeRegExp(text: string): string {
  return text.replace(/[\\^$.*+?()[\]{}|/]/gu, "\\$&");
}
