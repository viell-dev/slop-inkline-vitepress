/**
 * The checks and notes of a release, for the Release workflow and for an agent
 * preparing one. RELEASING.md describes the process.
 *
 *     node scripts/release.ts check <version>       the version can be released
 *     node scripts/release.ts notes <version>       its section of the changelog
 *     node scripts/release.ts dist-tag <version>    its dist-tag on npm
 *     node scripts/release.ts prerelease <version>  true for a prerelease
 *
 * `notes Unreleased` prints the changes not yet released.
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

/** A version's stage, as `alpha`, or undefined for a stable version. */
export function stage(version: string): string | undefined {
  const match = versionPattern.exec(version);
  if (match === null) {
    throw new Error(
      `${version} is not a version this project releases: x.y.z, or x.y.z-alpha.N, -beta.N, or -rc.N.`,
    );
  }
  return match[1];
}

/**
 * The npm dist-tag a version is published under. `latest` is the newest
 * version until the first stable one, so every version before it takes
 * `latest`. From then on, `latest` is the newest stable version, and a
 * prerelease takes its stage. The changelog has a section for each release.
 */
export function distTag(version: string, changelog: string): string {
  const own = stage(version);
  return own === undefined || !hasStableRelease(changelog) ? "latest" : own;
}

function hasStableRelease(changelog: string): boolean {
  return sections(changelog).some(({ title }) => {
    const version = /^(\S+) - /.exec(title)?.[1];
    return (
      version !== undefined &&
      versionPattern.test(version) &&
      stage(version) === undefined
    );
  });
}

/** A section of the changelog: its heading's text, and what follows it. */
interface Section {
  readonly title: string;
  readonly body: string;
}

/** The changelog's `## ` sections, in order. */
function sections(changelog: string): Section[] {
  const found: { title: string; lines: string[] }[] = [];
  for (const line of changelog.split(/\r?\n/)) {
    const title = /^##\s+(.*?)\s*$/.exec(line)?.[1];
    if (title === undefined) {
      found.at(-1)?.lines.push(line);
    } else {
      found.push({ title, lines: [] });
    }
  }
  return found.map(({ title, lines }) => ({
    title,
    body: lines.join("\n").trim(),
  }));
}

/**
 * The sections of a version, `## 0.1.0-alpha.1 - 2026-12-12`, or of
 * `## Unreleased`.
 */
function sectionsOf(changelog: string, version: string): Section[] {
  return sections(changelog).filter(
    ({ title }) => title === version || title.startsWith(`${version} - `),
  );
}

/** A section of the changelog, by its version, without the heading. */
export function notes(changelog: string, version: string): string | undefined {
  return sectionsOf(changelog, version)[0]?.body;
}

/** A real date, as YYYY-MM-DD. */
function isDate(text: string): boolean {
  const time = Date.parse(`${text}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    !Number.isNaN(time) &&
    new Date(time).toISOString().startsWith(text)
  );
}

/**
 * The problems that stop a version's release, from the package's version and
 * its changelog: none if it can be released. Whether the section says its
 * stage is for the release's review.
 */
export function problems(
  version: string,
  packageVersion: string,
  changelog: string,
): string[] {
  const found: string[] = [];
  try {
    stage(version);
  } catch (error) {
    found.push(error instanceof Error ? error.message : String(error));
  }
  if (packageVersion !== version) {
    found.push(`package.json gives the version ${packageVersion}.`);
  }
  const own = sectionsOf(changelog, version);
  const [section] = own;
  if (own.length > 1) {
    found.push(
      `CHANGELOG.md has ${String(own.length)} sections for ${version}.`,
    );
  } else if (
    section === undefined ||
    section.body === "" ||
    !section.title.startsWith(`${version} - `) ||
    !isDate(section.title.slice(`${version} - `.length))
  ) {
    found.push(
      `CHANGELOG.md has no section "## ${version} - YYYY-MM-DD" with its changes.`,
    );
  }
  if (sectionsOf(changelog, "Unreleased").some(({ body }) => body !== "")) {
    found.push(
      "CHANGELOG.md still lists unreleased changes; move them into the version's section.",
    );
  }
  return found;
}

function read(file: string): string {
  return readFileSync(path.join(root, file), "utf8");
}

function main(command: string | undefined, argument: string | undefined) {
  if (argument === undefined) {
    throw new Error(
      "Usage: node scripts/release.ts check|notes|dist-tag|prerelease <version>.",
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
      console.log(distTag(argument, read("CHANGELOG.md")));
      return;
    case "prerelease":
      console.log(String(stage(argument) !== undefined));
      return;
    default:
      throw new Error(`Unknown command ${String(command)}.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv[2], process.argv[3]);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
