/**
 * What the npm package holds, as `npm pack` would make it, and that a site
 * can load it by its exports.
 */

import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { repository } from "../support/site.ts";

interface Packed {
  readonly files: readonly { readonly path: string }[];
}

test("the package holds the built plugin, its styles, and its documents", () => {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const output = execFileSync(npm, ["pack", "--dry-run", "--json"], {
    cwd: repository,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  const [packed] = JSON.parse(output) as Packed[];
  const files = (packed?.files ?? []).map((file) => file.path).sort();
  const modules = ["copies", "index", "markdown", "png", "shorthand", "vite"];
  expect(files).toEqual(
    [
      "LICENSE",
      "README.md",
      "package.json",
      "style.css",
      ...modules.flatMap((name) => [`dist/${name}.js`, `dist/${name}.d.ts`]),
    ].sort(),
  );
});

test("the package's entry point gives withInkline", async () => {
  const plugin: unknown = await import("vitepress-plugin-inkline-obsidian");
  expect(plugin).toHaveProperty("withInkline", expect.any(Function));
});
