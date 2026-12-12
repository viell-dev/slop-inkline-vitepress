/**
 * Builds the fixture site with VitePress's own command and checks what it
 * publishes.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { stripInk } from "../../src/png.ts";
import { chunkTypes, imageData, makeInk } from "../support/inks.ts";
import {
  copyName,
  inks,
  prepareSite,
  vitepressCommand,
  writeInk,
} from "../support/site.ts";

/** Every file under a directory, by its path relative to it with `/`. */
function files(
  directory: string,
  skip: (relative: string) => boolean = () => false,
): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(directory, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    )
    .filter((relative) => !skip(relative))
    .sort();
}

function hashes(root: string): Record<string, string> {
  const generated = (relative: string) =>
    relative.startsWith(".vitepress/cache/") ||
    relative.startsWith(".vitepress/dist/");
  return Object.fromEntries(
    files(root, generated).map((relative) => [
      relative,
      createHash("sha256")
        .update(readFileSync(path.join(root, relative)))
        .digest("hex"),
    ]),
  );
}

/**
 * Every PNG a built site publishes, by where it is: its PNG files, and the PNG
 * data URLs in its pages, scripts, and style sheets.
 */
function publishedPngs(dist: string): [string, Buffer][] {
  const found: [string, Buffer][] = [];
  for (const file of files(dist)) {
    if (file.endsWith(".png")) {
      found.push([file, readFileSync(path.join(dist, file))]);
    } else if (/\.(?:html|js|css)$/.test(file)) {
      const text = readFileSync(path.join(dist, file), "utf8");
      for (const match of text.matchAll(
        /data:image\/png;base64,([A-Za-z0-9+/=]+)/g,
      )) {
        found.push([
          `${file} data URL ${String(match.index)}`,
          Buffer.from(match[1] ?? "", "base64"),
        ]);
      }
    }
  }
  return found;
}

type Img = Readonly<Partial<Record<string, string>>>;

/** The attributes of each `<img>` in a page. */
function images(html: string): Img[] {
  return [...html.matchAll(/<img ([^>]*)>/g)].map((match) =>
    Object.fromEntries(
      [...(match[1] ?? "").matchAll(/([\w-]+)="([^"]*)"/g)].map(
        (attribute): [string, string] => [
          attribute[1] ?? "",
          attribute[2] ?? "",
        ],
      ),
    ),
  );
}

async function build(name: string, ...args: string[]) {
  const root = prepareSite(name);
  const before = hashes(root);
  const run = await vitepressCommand("build", root, ...args);
  return { root, before, run, dist: path.join(root, ".vitepress/dist") };
}

describe("a built site", () => {
  let site: Awaited<ReturnType<typeof build>>;
  let index: string;
  let css: string;

  beforeAll(async () => {
    site = await build("build-site");
    expect(site.run.code, site.run.output).toBe(0);
    index = readFileSync(path.join(site.dist, "index.html"), "utf8");
    const styles = files(path.join(site.dist, "assets")).filter((file) =>
      file.endsWith(".css"),
    );
    css = styles
      .map((file) => readFileSync(path.join(site.dist, "assets", file), "utf8"))
      .join("\n");
  });

  test("publishes a copy of each ink its pages use, named as a picture", () => {
    const pictures = files(site.dist).filter((file) => file.endsWith(".png"));
    expect(
      pictures.map((file) => file.replace(/\.[\w-]{8}\.png$/, ".png")),
    ).toEqual([
      "assets/Gate Two.png",
      "assets/Ka_a _2.png",
      "assets/moon.png",
      "assets/tower.png",
      "assets/wide.png",
    ]);
  });

  test("publishes no ink, record, or text about an ink", () => {
    expect(files(site.dist).filter((file) => /\.ink\./i.test(file))).toEqual(
      [],
    );
    for (const [source, spec] of Object.entries(inks)) {
      const name = copyName(source);
      const published = files(path.join(site.dist, "assets")).filter(
        (file) => file.startsWith(`${name}.`) && file.endsWith(".png"),
      );
      expect(published).toHaveLength(1);
      const copy = readFileSync(
        path.join(site.dist, "assets", published[0] ?? ""),
      );
      expect(chunkTypes(copy)).toEqual(["IHDR", "IDAT", "IEND"]);
      expect(imageData(copy)).toEqual(imageData(makeInk(spec)));
      expect(copy).toEqual(Buffer.from(stripInk(makeInk(spec)).png));
    }
    for (const file of files(site.dist)) {
      const text = readFileSync(path.join(site.dist, file), "latin1");
      expect(text, file).not.toContain("inKL");
      expect(text, file).not.toContain("Inkline reading");
    }
    // Every PNG the site publishes, as a file or written into a page, a
    // script, or a style sheet, holds no record and no text.
    const pngs = publishedPngs(site.dist);
    expect(pngs.filter(([where]) => where.includes(" data URL "))).not.toEqual(
      [],
    );
    for (const [where, png] of pngs) {
      expect(
        chunkTypes(png).filter((type) =>
          ["inKL", "tEXt", "zTXt", "iTXt"].includes(type),
        ),
        where,
      ).toEqual([]);
    }
  });

  test("leaves the site's source files as they are", () => {
    expect(hashes(site.root)).toEqual(site.before);
  });

  test("shows each ink as an image of its copy, sized by the text", () => {
    const towers = images(index).filter((img) => img.alt === "tower");
    expect(towers.length).toBeGreaterThanOrEqual(6);
    for (const img of towers) {
      expect(img.src).toMatch(/^\/assets\/tower\.[\w-]{8}\.png$/);
      expect(img.class).toMatch(/(^| )inkline-symbol inkline-[0-9a-f]{12}$/);
      expect(img.style).toBe("--inkline-ratio:0.5;");
      expect(Object.keys(img)).not.toContain("width");
      expect(Object.keys(img)).not.toContain("height");
      expect(Object.keys(img)).not.toContain("loading");
    }
    const gate = images(index).find((img) => img.alt === "gate");
    expect(gate?.src).toMatch(/^\/assets\/Gate%20Two\.[\w-]{8}\.png$/);
    expect(gate?.style).toBe("--inkline-ratio:0.75;");
  });

  test("gives each ink's class its mask, from the same file as its image", () => {
    for (const img of images(index).filter((img) =>
      img.class?.includes("inkline-symbol"),
    )) {
      const className = img.class?.split(" ").at(-1) ?? "";
      expect(css).toContain(
        `.${className}{--inkline-mask:url(${img.src ?? ""})}`,
      );
    }
  });

  test("keeps the copies out of Vite's inlining, and inlines other small files", () => {
    const plain = images(index).find((img) => img.alt === "plain");
    expect(plain?.src).toMatch(/^data:image\/png;base64,/);
    const dataUrls = files(site.dist)
      .filter((file) => /\.(html|js|css)$/.test(file))
      .flatMap(
        (file) =>
          readFileSync(path.join(site.dist, file), "utf8").match(
            /data:image\/png;base64,[\w+/=]+/g,
          ) ?? [],
      );
    expect(dataUrls.length).toBeGreaterThan(0);
    expect(new Set(dataUrls)).toEqual(new Set([plain?.src]));
  });

  test("keeps attributes given with VitePress's attribute syntax", () => {
    const large = images(index).find((img) => img.id === "large-tower");
    expect(large?.class).toMatch(/^large inkline-symbol inkline-[0-9a-f]{12}$/);
  });

  test("shows inks on a page in another directory", () => {
    const second = readFileSync(
      path.join(site.dist, "guide/second.html"),
      "utf8",
    );
    const moon = images(second).find((img) => img.id === "moon");
    expect(moon?.src).toMatch(/^\/assets\/moon\.[\w-]{8}\.png$/);
    expect(moon?.style).toBe("--inkline-ratio:1;");
  });

  test("shows an ink written in the shorthand as the long form", () => {
    const second = readFileSync(
      path.join(site.dist, "guide/second.html"),
      "utf8",
    );
    const moon = images(second).find((img) => img.id === "moon");
    const short = images(second).find((img) => img.id === "short-moon");
    expect(moon).toBeDefined();
    expect({ ...short, id: "moon" }).toEqual(moon);
    expect(images(second).filter((img) => img.alt === "tower")).toHaveLength(2);
  });

  test("leaves the mask rules out of the search index", () => {
    const chunks = path.join(site.dist, "assets/chunks");
    const search = files(chunks).filter((file) =>
      file.includes("localSearchIndex"),
    );
    expect(search).not.toEqual([]);
    for (const file of search) {
      const text = readFileSync(path.join(chunks, file), "utf8");
      expect(text).not.toContain("inkline-mask");
      expect(text).toContain('["quote",');
    }
  });
});

describe("a site built", () => {
  test("under a base path links the copies under it", async () => {
    const site = await build("build-base", "--base", "/sub/");
    expect(site.run.code, site.run.output).toBe(0);
    const index = readFileSync(path.join(site.dist, "index.html"), "utf8");
    const tower = images(index).find((img) => img.alt === "tower");
    expect(tower?.src).toMatch(/^\/sub\/assets\/tower\.[\w-]{8}\.png$/);
    const css = files(path.join(site.dist, "assets"))
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(path.join(site.dist, "assets", file), "utf8"))
      .join("\n");
    expect(css).toContain(`{--inkline-mask:url(${tower?.src ?? ""})}`);
  });

  test("as separate pages without a client app shows the inks", async () => {
    const site = await build("build-mpa", "--mpa");
    expect(site.run.code, site.run.output).toBe(0);
    const index = readFileSync(path.join(site.dist, "index.html"), "utf8");
    const tower = images(index).find((img) => img.alt === "tower");
    expect(tower?.class).toMatch(/inkline-symbol/);
    const css = files(path.join(site.dist, "assets"))
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(path.join(site.dist, "assets", file), "utf8"))
      .join("\n");
    expect(css).toContain(`{--inkline-mask:url(${tower?.src ?? ""})}`);
  });

  test("with an ink whose copy is named as an ink publishes the copy", async () => {
    const root = prepareSite("build-double-extension");
    // A picture of its own, as Vite publishes identical files once.
    writeInk(root, "inks/x.ink.ink.png", {
      width: 48,
      rects: [{ x: 8, y: 48, width: 32, height: 96 }],
      reading: "X",
    });
    writeFileSync(
      path.join(root, "double.md"),
      "# Double\n\n![x](./inks/x.ink.ink.png)\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code, run.output).toBe(0);
    const dist = path.join(root, ".vitepress/dist");
    const double = readFileSync(path.join(dist, "double.html"), "utf8");
    const x = images(double).find((img) => img.alt === "x");
    expect(x?.src).toMatch(/^\/assets\/x\.ink\.[\w-]{8}\.png$/);
    const copy = readFileSync(path.join(dist, x?.src ?? ""));
    expect(chunkTypes(copy)).toEqual(["IHDR", "IDAT", "IEND"]);
  });
});

describe("the build stops", () => {
  test("for a missing ink, naming the page and the image", async () => {
    const root = prepareSite("build-missing");
    writeFileSync(
      path.join(root, "guide/missing.md"),
      "# Missing\n\n![gone](../inks/gone.ink.png)\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline could not show the ink ../inks/gone.ink.png in guide/missing.md: the file does not exist",
    );
  });

  test("for a missing ink in the shorthand, naming the page and the shorthand", async () => {
    const root = prepareSite("build-missing-shorthand");
    writeFileSync(
      path.join(root, "guide/missing.md"),
      "# Missing\n\nThe ;;gone ink.\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline could not show the ink ;;gone (../inks/gone.ink.png) in guide/missing.md: the file does not exist",
    );
  });

  test("for an ink in a custom container's title, which VitePress renders apart", async () => {
    const root = prepareSite("build-title");
    writeFileSync(
      path.join(root, "title.md"),
      "# Title\n\n::: tip ![tower](./inks/tower.ink.png)\n\nText.\n\n:::\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot show the ink ./inks/tower.ink.png in title.md: VitePress renders the text it is in apart from the page",
    );
  });

  test("for an ink file a page's HTML imports, which Vite would publish whole", async () => {
    const root = prepareSite("build-html");
    writeFileSync(
      path.join(root, "html.md"),
      '# HTML\n\n<img src="./inks/tower.ink.png" alt="tower" width="72">\n',
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("for an ink file a style sheet names, which Vite would publish whole", async () => {
    const root = prepareSite("build-css");
    writeFileSync(
      path.join(root, "css.md"),
      "# CSS\n\n<style>\n.tower { background: url(./inks/tower.ink.png); }\n</style>\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("for an ink file a style sheet names with ?no-inline", async () => {
    const root = prepareSite("build-css-no-inline");
    writeFileSync(
      path.join(root, "css.md"),
      "# CSS\n\n<style>\n.tower { background: url(./inks/tower.ink.png?no-inline); }\n</style>\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("for an ink a style sheet writes into itself with ?inline", async () => {
    const root = prepareSite("build-css-inline");
    writeFileSync(
      path.join(root, "css.md"),
      "# CSS\n\n<style>\n.tower { background: url(./inks/tower.ink.png?inline); }\n</style>\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toMatch(
      /Inkline cannot let VitePress publish assets\/\S+\.(?:css|js): it holds the record of an ink's drawing/,
    );
  });

  test("for an ink file a script imports as text", async () => {
    const root = prepareSite("build-raw");
    writeFileSync(
      path.join(root, "raw.md"),
      '# Raw\n\n<script setup>\nimport tower from "./inks/tower.ink.png?raw";\n</script>\n\n{{ tower.length }}\n',
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("for an ink file a script names with new URL()", async () => {
    const root = prepareSite("build-new-url");
    writeFileSync(
      path.join(root, "url.md"),
      '# URL\n\n<script setup>\nconst tower = new URL("./inks/tower.ink.png", import.meta.url).href;\n</script>\n\n{{ tower }}\n',
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot let VitePress publish the ink inks/tower.ink.png: something other than a Markdown image or the shorthand names the ink file",
    );
  });

  test("for an ink renamed to another type, which Vite writes into the page", async () => {
    const root = prepareSite("build-renamed");
    // Small enough that Vite writes it into the page as image/jpeg.
    writeInk(root, "renamed.jpg", { width: 8, rects: [], reading: "X" });
    writeFileSync(
      path.join(root, "renamed.md"),
      "# Renamed\n\n![x](./renamed.jpg)\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toMatch(
      /Inkline cannot let VitePress publish \S+: it holds the record of an ink's drawing/,
    );
  });

  test("for an ink in the public directory by a relative path", async () => {
    const root = prepareSite("build-public-relative");
    writeInk(root, "public/tower.ink.png", inks["inks/tower.ink.png"]);
    writeFileSync(
      path.join(root, "guide/public.md"),
      "# Public\n\n![tower](../public/tower.ink.png)\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot show the ink ../public/tower.ink.png in guide/public.md: the file is in the public directory",
    );
  });

  test("for an ink linked from the site's root, which names the public directory", async () => {
    const root = prepareSite("build-public");
    writeInk(root, "public/tower.ink.png", inks["inks/tower.ink.png"]);
    writeFileSync(
      path.join(root, "public.md"),
      "# Public\n\n![tower](/tower.ink.png)\n",
    );
    const run = await vitepressCommand("build", root);
    expect(run.code).not.toBe(0);
    expect(run.output).toContain(
      "Inkline cannot show the ink /tower.ink.png in public.md",
    );
  });
});
