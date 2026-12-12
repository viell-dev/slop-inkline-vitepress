/**
 * Serves a fresh copy of the fixture site in VitePress's development server,
 * to look at by hand: `npm run fixture`. Its copy is in `test-sites/manual`,
 * where its pages and inks can be edited while it runs.
 */

import { spawn } from "node:child_process";
import path from "node:path";
import setup from "./global-setup.ts";
import { prepareSite, repository } from "./site.ts";

setup();
const root = prepareSite("manual");
const server = spawn(
  process.execPath,
  [
    path.join(repository, "node_modules/vitepress/bin/vitepress.js"),
    "dev",
    root,
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
server.on("exit", (code) => process.exit(code ?? 1));
