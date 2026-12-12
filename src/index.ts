/**
 * Inkline for VitePress: shows inks, the symbols drawn with the Inkline
 * Obsidian plugin, in the line of a page's text like characters.
 */

import type { UserConfig } from "vitepress";
import { Copies } from "./copies.ts";
import { inklineMarkdown } from "./markdown.ts";
import { type ShorthandOptions, shorthandOptions } from "./shorthand.ts";
import { inklineVite } from "./vite.ts";

export type { ShorthandOptions } from "./shorthand.ts";

/** What a site can change about Inkline. */
export interface InklineOptions {
  /**
   * Turns on the shorthand for inks: `;;gate` for
   * `![gate](./inks/gate.ink.png)`. Off by default. `true` turns it on as it
   * is; an object also changes its trigger or folder.
   */
  readonly shorthand?: boolean | ShorthandOptions;
}

/**
 * Adds Inkline to a VitePress site's configuration, so that a Markdown image
 * whose file name ends `.ink.png` shows as an ink, and the site publishes a
 * copy of it that holds only the picture.
 *
 * The site's theme also imports the plugin's styles:
 * `import "vitepress-plugin-inkline-obsidian/style.css"`.
 *
 * @example
 * ```ts
 * // .vitepress/config.ts
 * import { defineConfig } from "vitepress";
 * import { withInkline } from "vitepress-plugin-inkline-obsidian";
 *
 * export default withInkline(defineConfig({ title: "My site" }));
 * ```
 *
 * @throws If the shorthand's options cannot work: see {@link ShorthandOptions}.
 */
export function withInkline<ThemeConfig>(
  config: UserConfig<ThemeConfig>,
  options: InklineOptions = {},
): UserConfig<ThemeConfig> {
  const copies = new Copies();
  const shorthand =
    options.shorthand === undefined || options.shorthand === false
      ? undefined
      : shorthandOptions(options.shorthand === true ? {} : options.shorthand);
  const markdown = config.markdown;
  return {
    ...config,
    markdown: {
      ...markdown,
      async config(md) {
        await markdown?.config?.(md);
        inklineMarkdown(md, copies, shorthand);
      },
    },
    vite: {
      ...config.vite,
      plugins: [...(config.vite?.plugins ?? []), inklineVite(copies)],
    },
  };
}
