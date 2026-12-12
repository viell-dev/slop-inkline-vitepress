/**
 * The release script's checks, on made-up changelogs and check runs, and on
 * the repository's own ruleset.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  distTag,
  failedChecks,
  notes,
  problems,
  requiredChecks,
} from "../../scripts/release.ts";
import { repository } from "../support/site.ts";

const changelog = `# Changelog

Intro.

## Unreleased

## 0.1.0-alpha.2 - 2026-12-20

An alpha.

### Fixed

- A fix.

## 0.1.0-alpha.1 - 2026-12-12

The first alpha.
`;

describe("a version", () => {
  test.each([
    ["1.2.3", "latest"],
    ["0.1.0-alpha.1", "alpha"],
    ["0.1.0-beta.12", "beta"],
    ["1.0.0-rc.2", "rc"],
  ])("%s is tagged %s on npm", (version, tag) => {
    expect(distTag(version)).toBe(tag);
  });

  test.each([
    "v1.2.3",
    "1.2",
    "01.2.3",
    "1.2.3-alpha",
    "1.2.3-alpha.0",
    "1.2.3-dev.1",
    "1.2.3+build",
  ])("%s is not one this project releases", (version) => {
    expect(() => distTag(version)).toThrow(/is not a version/);
  });
});

describe("the notes", () => {
  test("are the version's section, without its heading", () => {
    expect(notes(changelog, "0.1.0-alpha.2")).toBe(
      "An alpha.\n\n### Fixed\n\n- A fix.",
    );
    expect(notes(changelog, "0.1.0-alpha.1")).toBe("The first alpha.");
  });

  test("are empty for an empty section, and missing for a missing one", () => {
    expect(notes(changelog, "Unreleased")).toBe("");
    expect(notes(changelog, "0.1.0")).toBeUndefined();
    expect(notes(changelog, "0.1.0-alpha")).toBeUndefined();
  });
});

describe("a release", () => {
  test("can go ahead with the version in package.json and the changelog", () => {
    expect(problems("0.1.0-alpha.2", "0.1.0-alpha.2", changelog)).toEqual([]);
  });

  test("is stopped by every problem at once", () => {
    const pending = changelog.replace(
      "## Unreleased\n",
      "## Unreleased\n\n- Not yet released.\n",
    );
    expect(problems("0.1.0-alpha.3", "0.1.0-alpha.2", pending)).toEqual([
      "package.json gives the version 0.1.0-alpha.2.",
      'CHANGELOG.md has no section "## 0.1.0-alpha.3 - <date>" with its changes.',
      "CHANGELOG.md still lists unreleased changes; move them into the version's section.",
    ]);
    expect(problems("0.1", "0.1", changelog)[0]).toMatch(/is not a version/);
  });
});

describe("the commit's CI", () => {
  const required = [
    { context: "verify", integration_id: 15368 },
    { context: "browsers", integration_id: 15368 },
  ];
  const run = (
    name: string,
    conclusion: string | null,
    completed: string,
    app = 15368,
  ) => ({
    name,
    status: conclusion === null ? "in_progress" : "completed",
    conclusion,
    app: { id: app },
    completed_at: conclusion === null ? null : completed,
  });

  test("passes when each required check's latest run succeeded", () => {
    expect(
      failedChecks(required, [
        run("verify", "failure", "2026-12-12T10:00:00Z"),
        run("verify", "success", "2026-12-12T11:00:00Z"),
        run("browsers", "success", "2026-12-12T10:00:00Z"),
      ]),
    ).toEqual([]);
  });

  test("fails for a check that is missing, running, failed, or from another app", () => {
    expect(
      failedChecks(required, [
        run("verify", "success", "2026-12-12T10:00:00Z", 1),
        run("browsers", "success", "2026-12-12T10:00:00Z"),
        run("browsers", "failure", "2026-12-12T11:00:00Z"),
      ]),
    ).toEqual(["verify", "browsers"]);
    expect(failedChecks(required, [run("verify", null, "")])).toEqual([
      "verify",
      "browsers",
    ]);
  });

  test("requires what the ruleset for main requires", () => {
    const ruleset: unknown = JSON.parse(
      readFileSync(path.join(repository, ".github/rulesets/main.json"), "utf8"),
    );
    expect(requiredChecks(ruleset)).toContainEqual({
      context: "browsers",
      integration_id: 15368,
    });
  });
});
