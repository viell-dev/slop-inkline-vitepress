/**
 * Builds the package before the tests, as the fixture site uses it by its
 * package name, from `dist/`, as a site would.
 */

import { execFileSync } from "node:child_process";
import path from "node:path";
import { repository } from "./site.ts";

export default function setup(): void {
  execFileSync(
    process.execPath,
    [
      path.join(repository, "node_modules/typescript/bin/tsc"),
      "-p",
      "tsconfig.build.json",
    ],
    { cwd: repository, stdio: "inherit" },
  );
}
