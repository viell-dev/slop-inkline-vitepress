/**
 * The checks and notes of a release, for the Release workflow and for an agent
 * preparing one. RELEASING.md describes the process.
 *
 *     node scripts/release.ts check <version>     the version can be released
 *     node scripts/release.ts notes <version>     its section of the changelog
 *     node scripts/release.ts dist-tag <version>  its dist-tag on npm
 *     node scripts/release.ts ci <commit>         the commit's required CI passed
 *
 * `notes Unreleased` prints the changes not yet released. `ci` reads the
 * repository from `GITHUB_REPOSITORY` and a token from `GH_TOKEN`.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/**
 * The versions this project releases: SemVer, with a prerelease only as
 * `alpha.N`, `beta.N`, or `rc.N`.
 */
const versionPattern =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(alpha|beta|rc)\.[1-9]\d*)?$/;

/** The npm dist-tag of a version: its stage, or `latest` for a stable one. */
export function distTag(version: string): string {
  const match = versionPattern.exec(version);
  if (match === null) {
    throw new Error(
      `${version} is not a version this project releases: x.y.z, or x.y.z-alpha.N, -beta.N, or -rc.N.`,
    );
  }
  return match[1] ?? "latest";
}

/**
 * A section of the changelog, by the version in its heading, without the
 * heading: `## 0.1.0-alpha.1 - 2026-12-12` or `## Unreleased`.
 */
export function notes(changelog: string, version: string): string | undefined {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex(
    (line) => line === `## ${version}` || line.startsWith(`## ${version} - `),
  );
  if (start === -1) {
    return undefined;
  }
  const end = lines.findIndex(
    (line, index) => index > start && line.startsWith("## "),
  );
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}

/**
 * The problems that stop a version's release, from the package's version and
 * its changelog: none if it can be released.
 */
export function problems(
  version: string,
  packageVersion: string,
  changelog: string,
): string[] {
  const found: string[] = [];
  try {
    distTag(version);
  } catch (error) {
    found.push((error as Error).message);
  }
  if (packageVersion !== version) {
    found.push(`package.json gives the version ${packageVersion}.`);
  }
  const section = notes(changelog, version);
  if (section === undefined || section === "") {
    found.push(
      `CHANGELOG.md has no section "## ${version} - <date>" with its changes.`,
    );
  }
  const unreleased = notes(changelog, "Unreleased");
  if (unreleased !== undefined && unreleased !== "") {
    found.push(
      "CHANGELOG.md still lists unreleased changes; move them into the version's section.",
    );
  }
  return found;
}

interface CheckRun {
  readonly name: string;
  readonly status: string;
  readonly conclusion: string | null;
  readonly app: { readonly id: number } | null;
  readonly completed_at: string | null;
}

interface RequiredCheck {
  readonly context: string;
  readonly integration_id?: number;
}

/** The checks the ruleset for `main` requires, from its file. */
export function requiredChecks(ruleset: unknown): RequiredCheck[] {
  const rules = (ruleset as { rules?: unknown }).rules;
  if (!Array.isArray(rules)) {
    throw new Error("The ruleset for main has no rules.");
  }
  for (const rule of rules as { type?: unknown; parameters?: unknown }[]) {
    if (rule.type === "required_status_checks") {
      const checks = (rule.parameters as { required_status_checks?: unknown })
        .required_status_checks;
      if (Array.isArray(checks)) {
        return checks as RequiredCheck[];
      }
    }
  }
  throw new Error("The ruleset for main requires no checks.");
}

/**
 * The required checks a commit has not passed. A check counts by its latest
 * run from the app the ruleset names.
 */
export function failedChecks(
  required: readonly RequiredCheck[],
  runs: readonly CheckRun[],
): string[] {
  return required
    .filter((check) => {
      const latest = runs
        .filter(
          (run) =>
            run.name === check.context &&
            (check.integration_id === undefined ||
              run.app?.id === check.integration_id),
        )
        .sort((a, b) =>
          (b.completed_at ?? "").localeCompare(a.completed_at ?? ""),
        )[0];
      return latest?.status !== "completed" || latest.conclusion !== "success";
    })
    .map((check) => check.context);
}

async function checkRuns(commit: string): Promise<CheckRun[]> {
  const repository = process.env.GITHUB_REPOSITORY;
  const token = process.env.GH_TOKEN;
  if (repository === undefined || token === undefined) {
    throw new Error("Set GITHUB_REPOSITORY and GH_TOKEN to read the CI.");
  }
  const response = await fetch(
    `https://api.github.com/repos/${repository}/commits/${commit}/check-runs?per_page=100`,
    {
      headers: {
        accept: "application/vnd.github+json",
        authorization: `Bearer ${token}`,
        "x-github-api-version": "2022-11-28",
      },
    },
  );
  if (!response.ok) {
    throw new Error(
      `GitHub answered ${String(response.status)} for the commit's check runs.`,
    );
  }
  const body = (await response.json()) as {
    total_count: number;
    check_runs: CheckRun[];
  };
  if (body.total_count > body.check_runs.length) {
    throw new Error(
      `The commit has ${String(body.total_count)} check runs, more than one page.`,
    );
  }
  return body.check_runs;
}

function read(file: string): string {
  return readFileSync(path.join(root, file), "utf8");
}

async function main(command: string | undefined, argument: string | undefined) {
  if (argument === undefined) {
    throw new Error(
      "Usage: node scripts/release.ts check|notes|dist-tag <version>, or ci <commit>.",
    );
  }
  switch (command) {
    case "check": {
      const { version } = JSON.parse(read("package.json")) as {
        version: string;
      };
      const found = problems(argument, version, read("CHANGELOG.md"));
      if (found.length > 0) {
        throw new Error(
          `${argument} cannot be released:\n- ${found.join("\n- ")}`,
        );
      }
      console.log(`${argument} can be released.`);
      return;
    }
    case "notes": {
      const section = notes(read("CHANGELOG.md"), argument);
      if (section === undefined || section === "") {
        throw new Error(`CHANGELOG.md has no changes under ${argument}.`);
      }
      console.log(section);
      return;
    }
    case "dist-tag":
      console.log(distTag(argument));
      return;
    case "ci": {
      const required = requiredChecks(
        JSON.parse(read(".github/rulesets/main.json")),
      );
      const failed = failedChecks(required, await checkRuns(argument));
      if (failed.length > 0) {
        throw new Error(
          `${argument} has not passed the required checks: ${failed.join(", ")}.`,
        );
      }
      console.log(
        `${argument} passed ${String(required.length)} required checks.`,
      );
      return;
    }
    default:
      throw new Error(`Unknown command ${String(command)}.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv[2], process.argv[3]).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
