/** The release script's checks, on made-up changelogs. */

import { describe, expect, test } from "vitest";
import { distTag, notes, problems } from "../../scripts/release.ts";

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
      'CHANGELOG.md has no section "## 0.1.0-alpha.3 - YYYY-MM-DD" with its changes.',
      "CHANGELOG.md still lists unreleased changes; move them into the version's section.",
    ]);
    expect(problems("0.1", "0.1", changelog)[0]).toMatch(/is not a version/);
  });

  test.each([
    ["no date", "## 0.1.0-alpha.2\n"],
    ["a date that is not one", "## 0.1.0-alpha.2 - 2026-02-30\n"],
    ["a date in another form", "## 0.1.0-alpha.2 - 20 December 2026\n"],
  ])("is stopped by a heading with %s", (_, heading) => {
    const changed = changelog.replace(
      "## 0.1.0-alpha.2 - 2026-12-20\n",
      heading,
    );
    expect(problems("0.1.0-alpha.2", "0.1.0-alpha.2", changed)).toEqual([
      'CHANGELOG.md has no section "## 0.1.0-alpha.2 - YYYY-MM-DD" with its changes.',
    ]);
  });

  test("is stopped by a second section for the version", () => {
    const twice = `${changelog}\n## 0.1.0-alpha.2 - 2026-12-21\n\nAgain.\n`;
    expect(problems("0.1.0-alpha.2", "0.1.0-alpha.2", twice)).toEqual([
      "CHANGELOG.md has 2 sections for 0.1.0-alpha.2.",
    ]);
  });

  test("is stopped by unreleased changes under a heading with spaces after it", () => {
    const pending = changelog.replace(
      "## Unreleased\n",
      "## Unreleased  \n\n- Not yet released.\n",
    );
    expect(problems("0.1.0-alpha.2", "0.1.0-alpha.2", pending)).toEqual([
      "CHANGELOG.md still lists unreleased changes; move them into the version's section.",
    ]);
  });
});
