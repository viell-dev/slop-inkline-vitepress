/**
 * The markdown rules, in VitePress's own markdown renderer, with its built-in
 * plugins: the attributes syntax, the image rule that adds sizes, and the
 * plugin that moves `<style>` blocks into the page's Vue component. The
 * shorthand's rule is among them when a test turns it on.
 */

import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  createMarkdownRenderer,
  disposeMdItInstance,
  type MarkdownEnv,
  type MarkdownRenderer,
} from "vitepress";
import { Copies } from "../../src/copies.ts";
import { withInkline } from "../../src/index.ts";
import { inklineMarkdown } from "../../src/markdown.ts";
import {
  type ShorthandOptions,
  shorthandOptions,
} from "../../src/shorthand.ts";
import { chunkTypes, makeInk } from "../support/inks.ts";

let root: string;
let copies: Copies;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "inkline-markdown-"));
  mkdirSync(path.join(root, "inks"));
  mkdirSync(path.join(root, "guide"));
  const tower = makeInk({
    width: 288,
    rects: [{ x: 16, y: 32, width: 64, height: 112 }],
    reading: "TA",
  });
  writeFileSync(path.join(root, "inks", "tower.ink.png"), tower);
  writeFileSync(path.join(root, "inks", "Gate Two.INK.PNG"), tower);
  writeFileSync(path.join(root, "inks", "C# 50%.ink.png"), tower);
  writeFileSync(path.join(root, "inks", ".ink.png"), tower);
  writeFileSync(path.join(root, "inks", "It's.ink.png"), tower);
  writeFileSync(path.join(root, "inks", "broken.ink.png"), "not a PNG");
  writeFileSync(
    path.join(root, "inks", "plain.png"),
    makeInk({ width: 8, rects: [] }),
  );
  writeFileSync(path.join(root, "inks", "塔.ink.png"), tower);
  mkdirSync(path.join(root, "public"));
  writeFileSync(path.join(root, "public", "tower.ink.png"), tower);
  // A link in the public directory to a folder outside it, whose files Vite
  // publishes as the public directory's, and a link outside it into it.
  symlinkSync(
    path.join(root, "inks"),
    path.join(root, "public", "shared"),
    "junction",
  );
  symlinkSync(
    path.join(root, "public"),
    path.join(root, "published"),
    "junction",
  );
  copies = new Copies();
  copies.configure({
    cacheDir: path.join(root, "cache"),
    publicDir: path.join(root, "public"),
    sourceDir: root,
  });
});

afterAll(() => {
  disposeMdItInstance();
  rmSync(root, { recursive: true, force: true });
});

// VitePress keeps one renderer for the process, made with the first options
// it is given, so a test with other options has it made again.
let renderer: { key: string; md: MarkdownRenderer } | undefined;

async function render(
  source: string,
  page = "index.md",
  shorthand?: ShorthandOptions,
): Promise<{ html: string; env: MarkdownEnv }> {
  const key = JSON.stringify(shorthand ?? null);
  if (renderer?.key !== key) {
    disposeMdItInstance();
    const md = await createMarkdownRenderer(root, {
      config: (md) => {
        inklineMarkdown(
          md,
          copies,
          shorthand === undefined ? undefined : shorthandOptions(shorthand),
        );
      },
    });
    renderer = { key, md };
  }
  const md = renderer.md;
  const env: MarkdownEnv = {
    path: path.join(root, page),
    relativePath: page,
    cleanUrls: false,
    includes: [],
  };
  const html = await md.renderAsync(source, env);
  return { html, env };
}

describe("an image of an ink", () => {
  test("shows as an ink, pointed at its published copy", async () => {
    const { html, env } = await render(
      "The ![tower](./inks/tower.ink.png) rises.",
    );
    const img = /<img [^>]*>/.exec(html)?.[0] ?? "";
    expect(img).toMatch(/^<img src="\.\.?\/[^"]*\/tower\.png"/);
    expect(img).toMatch(/ alt="tower"/);
    expect(img).toMatch(/ class="inkline-symbol inkline-[0-9a-f]{12}"/);
    expect(img).toMatch(/ style="--inkline-ratio:1\.5"/);
    expect(img).not.toMatch(/ (width|height|loading)=/);
    expect(env.includes).toEqual([path.join(root, "inks", "tower.ink.png")]);
  });

  test("gets a style block, moved into the page's component", async () => {
    const { html, env } = await render(
      "![tower](./inks/tower.ink.png) and ![tower](inks/tower.ink.png)",
    );
    expect(html).not.toContain("<style");
    const styles = env.sfcBlocks?.styles ?? [];
    expect(styles).toHaveLength(1);
    const className = /class="inkline-symbol (inkline-[0-9a-f]+)"/.exec(
      html,
    )?.[1];
    const src = /src="([^"]+)"/.exec(html)?.[1];
    expect(styles[0]?.content).toBe(
      `<style>\n.${String(className)}{--inkline-mask:url("${String(src)}")}\n</style>`,
    );
  });

  test("links a copy that holds only the picture", async () => {
    const { html } = await render("![tower](./inks/tower.ink.png)");
    const src = /src="([^"]+)"/.exec(html)?.[1] ?? "";
    const copy = readFileSync(path.resolve(root, src));
    expect(chunkTypes(copy)).toEqual(["IHDR", "IDAT", "IEND"]);
    expect(path.relative(root, path.resolve(root, src))).toMatch(
      /^cache[\\/]inkline[\\/][0-9a-f]{16}[\\/]tower\.png$/,
    );
  });

  test("resolves the path from the page's directory", async () => {
    const { html } = await render(
      "![tower](../inks/tower.ink.png)",
      "guide/page.md",
    );
    const src = /src="([^"]+)"/.exec(html)?.[1] ?? "";
    expect(src.startsWith("../cache/inkline/")).toBe(true);
  });

  test("takes an encoded name, and any letter case in its ending", async () => {
    const { html } = await render("![gate](<./inks/Gate Two.INK.PNG>)");
    expect(html).toMatch(/src="[^"]*\/Gate Two\.png"/);
  });

  test("publishes a name that reads as a path, not as a URL", async () => {
    const { html } = await render(
      "![c](./inks/C%23%2050%25.ink.png) ![none](./inks/.ink.png) ![it](./inks/It's.ink.png)",
    );
    expect(html).toMatch(/src="[^"]*\/C_ 50_\.png"/);
    expect(html).toMatch(/src="[^"]*\/ink\.png"/);
    expect(html).toMatch(/src="[^"]*\/It_s\.png"/);
  });

  test("keeps attributes given with VitePress's attribute syntax", async () => {
    const { html } = await render(
      '![tower](./inks/tower.ink.png){.large #first style="color:red"}',
    );
    expect(html).toMatch(/ class="large inkline-symbol inkline-[0-9a-f]+"/);
    expect(html).toMatch(/ id="first"/);
    expect(html).toMatch(/ style="--inkline-ratio:1\.5;color:red"/);
  });

  test("leaves other images as VitePress shows them", async () => {
    const { html, env } = await render(
      "![plain](./inks/plain.png) ![far](https://example.com/far.ink.png)",
    );
    expect(html).not.toContain("inkline");
    expect(html).toMatch(
      /<img src="\.\/inks\/plain\.png" alt="plain" width="8"/,
    );
    expect(env.sfcBlocks?.styles).toEqual([]);
  });

  test("names the page and the image when the ink is missing", async () => {
    await expect(
      render("![gone](./inks/gone.ink.png)", "guide/page.md"),
    ).rejects.toThrow(
      "Inkline could not show the ink ./inks/gone.ink.png in guide/page.md: the file does not exist",
    );
  });

  test("names the page and the image when the ink is not a PNG", async () => {
    await expect(render("![broken](./inks/broken.ink.png)")).rejects.toThrow(
      "Inkline could not show the ink ./inks/broken.ink.png in index.md: it is not a PNG file",
    );
  });

  test("refuses an ink linked from the site's root", async () => {
    await expect(render("![tower](/inks/tower.ink.png)")).rejects.toThrow(
      /a path from the site's root names a file in the public directory.*publishes as it is.*relative path/,
    );
  });

  test("refuses an ink in the public directory by a relative path", async () => {
    await expect(render("![tower](./public/tower.ink.png)")).rejects.toThrow(
      "Inkline cannot show the ink ./public/tower.ink.png in index.md: the file is in the public directory",
    );
    await expect(
      render("![tower](../public/inks/tower.ink.png)", "guide/page.md"),
    ).rejects.toThrow(
      /in guide\/page\.md: the file is in the public directory/,
    );
  });

  test("refuses an ink reached through a link into or out of the public directory", async () => {
    await expect(
      render("![tower](./public/shared/tower.ink.png)"),
    ).rejects.toThrow(
      "Inkline cannot show the ink ./public/shared/tower.ink.png in index.md: the file is in the public directory",
    );
    await expect(render("![tower](./published/tower.ink.png)")).rejects.toThrow(
      "Inkline cannot show the ink ./published/tower.ink.png in index.md: the file is in the public directory",
    );
  });

  test("refuses an ink in a custom container's title, which VitePress renders apart", async () => {
    await expect(
      render("::: tip ![tower](./inks/tower.ink.png)\n\nText.\n\n:::"),
    ).rejects.toThrow(
      "Inkline cannot show the ink ./inks/tower.ink.png in index.md: VitePress renders the text it is in apart from the page",
    );
    const { html } = await render(
      "::: tip ![plain](./inks/plain.png)\n\n![tower](./inks/tower.ink.png)\n\n:::",
    );
    expect(html).toMatch(/custom-block-title"><img src="\.\/inks\/plain\.png"/);
    expect(html).toMatch(/class="inkline-symbol /);
  });
});

describe("an ink in a heading", () => {
  test("has its alternative text after it, hidden, unlike an ink in text", async () => {
    const { html } = await render(
      "## A ![tower](./inks/tower.ink.png) heading\n\nThe ![tower](./inks/tower.ink.png) rises.\n\n## No ![](./inks/tower.ink.png) text",
    );
    expect(html).toMatch(
      /<h2 [^>]*>A <img [^>]*alt="tower"[^>]*><span class="inkline-alt" aria-hidden="true">tower<\/span> heading <a /,
    );
    expect(html).toMatch(/<p>The <img [^>]*> rises\.<\/p>/);
    expect(html).toMatch(/<h2 [^>]*>No <img [^>]*alt=""[^>]*> text <a /);
    expect(html.match(/inkline-alt/g)).toHaveLength(1);
  });

  test("keeps its id, and names the ink in its link's label", async () => {
    const { html } = await render(
      "## A ![tower](./inks/tower.ink.png) heading\n\n## ![$& <b>](./inks/tower.ink.png)",
    );
    expect(html).toContain('<h2 id="a-tower-heading" tabindex="-1">A <img ');
    expect(html).toContain('aria-label="Permalink to “A tower heading”"');
    expect(html).toContain(
      '<span class="inkline-alt" aria-hidden="true">$&amp; &lt;b&gt;</span>',
    );
    expect(html).toContain('aria-label="Permalink to “$&amp; &lt;b&gt;”"');
  });

  test("names the ink in the page's title", async () => {
    const { env } = await render(
      "# The ![tower](./inks/tower.ink.png) `script`",
    );
    expect(env.title).toBe("The tower script");
  });

  test("names an ink written in the shorthand as the long form", async () => {
    const short = await render("## The ;;tower", "index.md", {});
    const long = await render("## The ![tower](./inks/tower.ink.png)");
    expect(short.html).toContain('aria-hidden="true">tower</span>');
    expect(short.html).toBe(long.html);
  });
});

describe("the shorthand", () => {
  const on: ShorthandOptions = {};

  test("is off unless the site turns it on", async () => {
    const { html } = await render("The ;;tower rises.");
    expect(html).toBe("<p>The ;;tower rises.</p>\n");
  });

  test("shows an ink as the long form does", async () => {
    const short = await render("The ;;tower rises.", "index.md", on);
    const long = await render(
      "The ![tower](./inks/tower.ink.png) rises.",
      "index.md",
    );
    expect(short.html).toMatch(/^<p>The <img [^>]*> rises\.<\/p>$/m);
    expect(short.html).toBe(long.html);
    expect(short.env.sfcBlocks?.styles).toEqual(long.env.sfcBlocks?.styles);
    expect(short.env.includes).toEqual(long.env.includes);
  });

  test("ends a name at any character but a letter, a digit, - or _", async () => {
    const { html } = await render("(;;tower;;塔), ;;tower.", "index.md", on);
    expect(html).toMatch(
      /^<p>\(<img [^>]*alt="tower"[^>]*><img [^>]*alt="塔"[^>]*>\), <img [^>]*alt="tower"[^>]*>\.<\/p>$/m,
    );
    expect(html).toMatch(/src="[^"]*\/塔\.png"/);
  });

  test("works where the long form does", async () => {
    const { html } = await render(
      "*;;tower* [;;tower](./other.md)\n\n| ;;tower |\n| --- |\n| ;;tower |",
      "index.md",
      on,
    );
    expect(html.match(/<img /g)).toHaveLength(4);
  });

  test("takes attributes given with VitePress's attribute syntax", async () => {
    const { html } = await render(";;tower{.large}", "index.md", on);
    expect(html).toMatch(/ class="large inkline-symbol inkline-[0-9a-f]+"/);
  });

  test("leaves escapes, code, alternative text, and HTML alone", async () => {
    const { html } = await render(
      [
        '\\;;tower `;;tower` <span title=";;tower">x</span>',
        "![;;tower](./inks/plain.png) <https://example.com/;;tower>",
        "",
        "```",
        ";;tower",
        "```",
      ].join("\n"),
      "index.md",
      on,
    );
    expect(html).not.toContain("inkline");
    expect(html).toContain("<p>;;tower <code>;;tower</code>");
    expect(html).toContain('alt=";;tower"');
    expect(html).toContain(">https://example.com/;;tower</a>");
  });

  test("finds a relative folder from the page's own folder", async () => {
    const { html } = await render(";;tower", "guide/page.md", {
      folder: "../inks",
    });
    expect(html).toMatch(/src="\.\.\/cache\/inkline\/[^"]*\/tower\.png"/);
  });

  test("finds a folder starting with @ from the site's source directory", async () => {
    const nested = await render(";;tower", "guide/page.md", {
      folder: "@/inks",
    });
    const top = await render(";;tower", "index.md", { folder: "@inks" });
    expect(nested.html).toMatch(/src="\.\.\/cache\/inkline\//);
    expect(top.html).toMatch(/src="\.\/cache\/inkline\//);
  });

  test("takes another trigger", async () => {
    const { html } = await render(";;tower ::tower", "index.md", {
      trigger: "::",
    });
    expect(html).toMatch(/^<p>;;tower <img [^>]*><\/p>$/m);
  });

  test("stops in a custom container's title, as the long form does", async () => {
    await expect(
      render("::: tip The ;;tower\n\nText.\n\n:::", "index.md", on),
    ).rejects.toThrow(
      "Inkline cannot show the ink ;;tower (./inks/tower.ink.png) in index.md: VitePress renders the text it is in apart from the page",
    );
  });

  test("names the shorthand, its file, and the page when the ink is missing", async () => {
    await expect(
      render("The ;;gone ink.", "guide/page.md", { folder: "@/inks" }),
    ).rejects.toThrow(
      "Inkline could not show the ink ;;gone (../inks/gone.ink.png) in guide/page.md: the file does not exist",
    );
  });

  test.each([
    [{ trigger: "" }, /trigger "" could be read/],
    [{ trigger: "ink:" }, /trigger "ink:" could be read/],
    [{ trigger: "; " }, /trigger "; " could be read/],
    [{ trigger: "_" }, /trigger "_" could be read/],
    [{ folder: "/inks" }, /folder "\/inks" is not relative/],
    [{ folder: "C:/inks" }, /folder "C:\/inks" is not relative/],
    [{ folder: "https://example.com/inks" }, /is not relative/],
  ])("refuses options it cannot work with: %o", (options, message) => {
    expect(() => withInkline({}, { shorthand: options })).toThrow(message);
  });
});
