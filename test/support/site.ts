/**
 * The fixture site: a VitePress site in `test/site` that uses the plugin as a
 * site would, by its package name. A test prepares a working copy of it under
 * `test-results/`, inside the repository so that the copy finds VitePress and
 * the plugin itself in `node_modules`, writes the synthetic inks into it, and
 * builds or serves it with VitePress's own command.
 */

import { spawn } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { type InkSpec, makeInk } from "./inks.ts";

export const repository = fileURLToPath(new URL("../..", import.meta.url));
const vitepress = path.join(
  repository,
  "node_modules/vitepress/bin/vitepress.js",
);

/** The site's inks, by their path in the site. Each one's ink ends on row 144, its baseline. */
export const inks = {
  "inks/tower.ink.png": {
    width: 96,
    rects: [{ x: 16, y: 48, width: 64, height: 96 }],
    reading: "TA",
    translation: "tower",
  },
  "inks/Gate Two.ink.png": {
    width: 144,
    rects: [{ x: 16, y: 48, width: 112, height: 96 }],
    reading: "KA",
  },
  "inks/wide.ink.png": {
    width: 4096,
    rects: [{ x: 0, y: 48, width: 4096, height: 96 }],
  },
  "inks/moon.ink.png": {
    width: 192,
    rects: [{ x: 32, y: 48, width: 128, height: 96 }],
    translation: "moon",
  },
} satisfies Record<string, InkSpec>;

/** Prepares a fresh working copy of the fixture site, and returns its path. */
export function prepareSite(name: string): string {
  const root = path.join(repository, "test-sites", name);
  rmSync(root, { recursive: true, force: true });
  mkdirSync(path.dirname(root), { recursive: true });
  cpSync(path.join(repository, "test/site"), root, { recursive: true });
  for (const [file, spec] of Object.entries(inks)) {
    writeInk(root, file, spec);
  }
  // A small picture that is not an ink, which Vite still inlines.
  writeFileSync(
    path.join(root, "plain.png"),
    makeInk({ width: 8, height: 8, rects: [] }),
  );
  return root;
}

export function writeInk(root: string, file: string, spec: InkSpec): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), makeInk(spec));
}

export interface Run {
  readonly code: number | null;
  readonly output: string;
}

/** Runs VitePress's command on a site and waits for it to finish. */
export function vitepressCommand(...args: string[]): Promise<Run> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [vitepress, ...args], {
      cwd: repository,
      env: { ...process.env, NO_COLOR: "1" },
    });
    let output = "";
    child.stdout.on("data", (data: Buffer) => (output += data.toString()));
    child.stderr.on("data", (data: Buffer) => (output += data.toString()));
    child.on("error", reject);
    child.on("close", (code) => {
      resolve({ code, output });
    });
  });
}
