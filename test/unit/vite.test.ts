/**
 * The Vite plugin's rule for inlining small files: never the copies, and the
 * site's own setting, as Vite would apply it, for every other file. And its
 * refusal of an ink file named directly, as a module or as a file to publish.
 */

import path from "node:path";
import { describe, expect, test } from "vitest";
import type { UserConfig } from "vitepress";
import { Copies } from "../../src/copies.ts";
import { inklineVite } from "../../src/vite.ts";

type Limit = (file: string, content: Buffer) => boolean | undefined;

const cacheDir = path.resolve("cache");
const copy = path.join(cacheDir, "inkline", "0123456789abcdef", "tower.png");
const small = Buffer.alloc(100);
const large = Buffer.alloc(10_000);
const lfsPointer = Buffer.from(
  "version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n",
);

/** The inlining rule the plugin gives Vite for a site's own setting. */
function inlineRule(assetsInlineLimit?: number | Limit): Limit {
  const copies = new Copies();
  copies.configure({ cacheDir });
  const plugin = inklineVite(copies);
  const hook = plugin.config as (config: UserConfig["vite"]) => {
    build: { assetsInlineLimit: Limit };
  };
  return hook({
    build: assetsInlineLimit === undefined ? {} : { assetsInlineLimit },
  }).build.assetsInlineLimit;
}

describe("the inlining rule", () => {
  test("never inlines a copy, whatever the site's setting", () => {
    expect(inlineRule()(copy, small)).toBe(false);
    expect(inlineRule(100_000)(copy, small)).toBe(false);
    expect(inlineRule(() => true)(copy, small)).toBe(false);
  });

  test("leaves Vite's default to Vite when the site sets none", () => {
    expect(inlineRule()("plain.png", small)).toBeUndefined();
  });

  test("applies a number as Vite does, leaving out Git LFS pointers", () => {
    const rule = inlineRule(8192);
    expect(rule("plain.png", small)).toBe(true);
    expect(rule("plain.png", large)).toBe(false);
    expect(rule("plain.png", lfsPointer)).toBe(false);
  });

  test("passes other files to the site's own function", () => {
    const seen: string[] = [];
    const rule = inlineRule((file) => {
      seen.push(file);
      return file === "yes.png" ? true : undefined;
    });
    expect(rule("yes.png", large)).toBe(true);
    expect(rule("other.png", small)).toBeUndefined();
    expect(seen).toEqual(["yes.png", "other.png"]);
  });
});

describe("an ink file imported directly", () => {
  const copies = new Copies();
  copies.configure({ cacheDir, sourceDir: path.resolve("site") });
  const transform = inklineVite(copies).transform as (
    code: string,
    id: string,
  ) => unknown;

  test("stops the build, naming the ink from the site's source directory", () => {
    expect(() =>
      transform("", `${path.resolve("site/inks/tower.ink.png")}?import`),
    ).toThrow(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: a page's HTML, a Vue component, a script, or a style sheet names the ink file itself",
    );
    expect(() => transform("", path.resolve("site/Gate.INK.PNG"))).toThrow(
      /publish the ink Gate\.INK\.PNG/,
    );
  });

  test("stops the build at an ink file Vite would publish, as a style sheet names one", () => {
    expect(() =>
      inlineRule(100_000)(path.resolve("inks/tower.ink.png"), small),
    ).toThrow(/a style sheet names the ink file itself/);
  });

  test("leaves the copies and every other file alone", () => {
    expect(transform("", copy)).toBeUndefined();
    expect(transform("", path.resolve("site/plain.png?url"))).toBeUndefined();
    expect(transform("", path.resolve("site/index.md"))).toBeUndefined();
  });
});
