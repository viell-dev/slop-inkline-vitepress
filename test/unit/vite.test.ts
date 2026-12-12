/**
 * The Vite plugin's rule for inlining small files: never the copies or an ink
 * file, and the site's own setting, as Vite would apply it, for every other
 * file. And its refusals of an ink file: as a module, and in the finished
 * bundle, as a file or a data URL.
 */

import path from "node:path";
import { describe, expect, test } from "vitest";
import type { UserConfig } from "vitepress";
import { Copies } from "../../src/copies.ts";
import { stripInk } from "../../src/png.ts";
import { inklineVite } from "../../src/vite.ts";
import { makeInk } from "../support/inks.ts";

type Limit = (file: string, content: Buffer) => boolean | undefined;

const cacheDir = path.resolve("cache");
const copy = path.join(cacheDir, "inkline", "0123456789abcdef", "tower.png");
const small = Buffer.alloc(100);
const large = Buffer.alloc(10_000);
const lfsPointer = Buffer.from(
  "version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n",
);

/** A plugin context whose `error` throws, as Vite's does. */
const context = {
  error(message: string): never {
    throw new Error(message);
  },
};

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

  test("never inlines an ink file, so that the bundle check names it", () => {
    const ink = path.resolve("inks/tower.ink.png");
    expect(inlineRule()(ink, small)).toBe(false);
    expect(inlineRule(100_000)(ink, small)).toBe(false);
    expect(inlineRule(() => true)(ink, small)).toBe(false);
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

describe("an ink file imported as a module", () => {
  const copies = new Copies();
  copies.configure({ cacheDir, sourceDir: path.resolve("site") });
  const transform = (
    inklineVite(copies).transform as (
      this: typeof context,
      code: string,
      id: string,
    ) => unknown
  ).bind(context);

  test("stops the build, naming the ink from the site's source directory", () => {
    expect(() =>
      transform("", `${path.resolve("site/inks/tower.ink.png")}?raw`),
    ).toThrow(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
    expect(() => transform("", path.resolve("site/Gate.INK.PNG"))).toThrow(
      /publish the ink Gate\.INK\.PNG:/,
    );
  });

  test("names an ink in the public directory by its URL", () => {
    expect(() => transform("", "/p.ink.png")).toThrow(
      /publish the ink \/p\.ink\.png:/,
    );
  });

  test("leaves the copies, even one named as an ink, and other files alone", () => {
    const named = path.join(
      cacheDir,
      "inkline",
      "0123456789abcdef",
      "x.ink.png",
    );
    expect(transform("", copy)).toBeUndefined();
    expect(transform("", named)).toBeUndefined();
    expect(transform("", path.resolve("site/plain.png?url"))).toBeUndefined();
    expect(transform("", path.resolve("site/index.md"))).toBeUndefined();
  });
});

describe("the finished bundle", () => {
  const ink = makeInk({ width: 8, rects: [], reading: "TA" });
  const picture = stripInk(ink).png;
  const dataUrl = (png: Uint8Array, type = "image/png") =>
    `data:${type};base64,${Buffer.from(png).toString("base64")}`;
  interface Output {
    readonly fileName: string;
    readonly originalFileNames?: readonly string[];
    readonly source?: string | Uint8Array;
    readonly code?: string;
  }
  const check = (outputs: readonly Output[]) => {
    const copies = new Copies();
    copies.configure({ cacheDir });
    const hook = inklineVite(copies).generateBundle as {
      handler: (
        this: typeof context,
        options: unknown,
        bundle: Record<string, Output>,
      ) => void;
    };
    hook.handler.call(
      context,
      {},
      Object.fromEntries(outputs.map((output) => [output.fileName, output])),
    );
  };

  test("may hold copies and other pictures, as files and as data URLs", () => {
    expect(() => {
      check([
        {
          fileName: "assets/tower.png",
          originalFileNames: ["cache/inkline/0123/tower.png"],
          source: picture,
        },
        // The copy of x.ink.ink.png, which Vite names from the site's root.
        {
          fileName: "assets/x.ink.png",
          originalFileNames: ["cache/inkline/0123/x.ink.png"],
          source: picture,
        },
        {
          fileName: "assets/style.css",
          originalFileNames: [],
          source: `.a{background:url(${dataUrl(picture)})}`,
        },
        { fileName: "assets/app.js", code: `"${dataUrl(picture)}"` },
      ]);
    }).not.toThrow();
  });

  test("stops the build at an ink file, naming it", () => {
    expect(() => {
      check([
        {
          fileName: "assets/tower.abc.png",
          originalFileNames: ["inks/tower.ink.png"],
          source: ink,
        },
      ]);
    }).toThrow(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("stops the build at an ink's record, in a data URL or a renamed file", () => {
    expect(() => {
      check([
        {
          fileName: "assets/style.css",
          originalFileNames: [],
          source: `.a{background:url(${dataUrl(ink)})}`,
        },
      ]);
    }).toThrow(
      "Inkline cannot let VitePress publish assets/style.css: it holds the record of an ink's drawing, and may hold the ink's text",
    );
    expect(() => {
      check([{ fileName: "assets/app.js", code: `"${dataUrl(ink)}"` }]);
    }).toThrow(/publish assets\/app\.js: it holds the record/);
    expect(() => {
      check([
        {
          fileName: "assets/renamed.png",
          originalFileNames: ["renamed.png"],
          source: ink,
        },
      ]);
    }).toThrow(/publish assets\/renamed\.png: it holds the record/);
  });

  test("finds an ink's record in a data URL of any type", () => {
    // Vite gives a data URL the type of the file's name, so an ink renamed to
    // a.jpg is written as image/jpeg.
    for (const type of [
      "image/jpeg",
      "image/PNG",
      "application/octet-stream",
    ]) {
      expect(() => {
        check([{ fileName: "assets/app.js", code: `"${dataUrl(ink, type)}"` }]);
      }, type).toThrow(/publish assets\/app\.js: it holds the record/);
    }
  });
});
