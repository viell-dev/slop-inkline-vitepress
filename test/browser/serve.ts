/**
 * Builds the fixture site and serves the result with `vitepress preview`, for
 * the browser tests. Playwright starts it and stops it.
 */

import { spawn } from "node:child_process";
import path from "node:path";
import setup from "../support/global-setup.ts";
import { prepareSite, repository, vitepressCommand } from "../support/site.ts";

setup();
const root = prepareSite("browser-site");
const run = await vitepressCommand("build", root);
if (run.code !== 0) {
  console.error(run.output);
  process.exit(1);
}
const preview = spawn(
  process.execPath,
  [
    path.join(repository, "node_modules/vitepress/bin/vitepress.js"),
    "preview",
    root,
    "--port",
    "4173",
  ],
  { stdio: "inherit" },
);
preview.on("exit", (code) => process.exit(code ?? 1));
