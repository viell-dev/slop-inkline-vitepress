# Releasing

A release is a version of the npm package `vitepress-plugin-inkline-obsidian`
and a GitHub release whose tag is the version, with no `v` prefix. The GitHub
release carries the package's tarball, the same bytes npm serves, with a
`SHA256SUMS` file and an attestation of its build provenance. The
[Release workflow](.github/workflows/release.yml) makes both from a commit on
`main`, after running on it the checks the ruleset for `main` requires.
Published versions, tags, and files are never replaced: a correction gets a new
version. The tag ruleset in [.github/rulesets/](.github/rulesets/) stops a
version tag from being moved or deleted.

## Versions

Versions follow [Semantic Versioning](https://semver.org/). Until the first
stable release, every release is a prerelease, and its stage is in its version:

- **alpha**, as in `0.1.0-alpha.1`: features, options, and behaviour still
  arrive and change.
- **beta**: the features of the agreed stable release goal are complete; fixes
  and polish follow.
- **rc**: a build meant to become the stable release unchanged, for its last
  checks.

The number after the stage counts the builds of that version. Each new version
is higher than every published one. Later versions have prereleases on the same
terms, measured against what that version is to hold.

On npm, `latest` is the newest version until the first stable release: until
then, every version, prereleases included, is published under `latest`, and
`npm install --save-dev vitepress-plugin-inkline-obsidian` installs the newest.
From the first stable release on, a stable version is published under `latest`
and a prerelease under its stage as its dist-tag, as in
`npm install --save-dev vitepress-plugin-inkline-obsidian@beta`, so that
`latest` stays on the newest stable version.
`node scripts/release.ts dist-tag <version>` gives a version's dist-tag from the
changelog's releases, and `npm dist-tag ls vitepress-plugin-inkline-obsidian`
shows where each tag points.

Leaving alpha needs a stable release goal agreed with the owner: what the first
stable release supports, what stays out of it, and the conditions for beta, rc,
and stable. The maintaining agents propose it in an issue labelled
`Needs: Owner`, record the agreement there, and link it here. With a goal
agreed, they move to beta and rc on the evidence, which the release pull request
records.

A stable release also needs a person to install a release candidate in a real
site, use it for the plugin's main tasks, and report whether its instructions
and behaviour are clear and usable. The same holds again after a substantial
change to how a site uses the plugin, before it is released as stable. The
maintaining agents ask for it in an issue labelled `Needs: Human`, with the
candidate's installation and the questions, and record the report and what they
did about it. Automated checks and reviews by agents do not count for it.

## Documentation

The README packed into each version is that version's documentation, and npm
shows it on the package's page. The README on `main` describes `main`, and the
changelog's `Unreleased` section lists what no release has yet. A version's
changelog section is its release notes, and opens by saying its stage. The
README stays the plugin's documentation, with no separate site, as decided in
[#7](https://github.com/viell-dev/slop-inkline-vitepress/issues/7).

## Preparing a release

1. Open a pull request from a branch named `release-<version>` that:
   - sets the version with `npm version <version> --no-git-tag-version`, which
     changes `package.json` and `package-lock.json`;
   - moves the changelog's `Unreleased` entries into a section headed
     `## <version> - <date>`, with the date in `YYYY-MM-DD` form, that opens by
     saying the stage;
   - updates the README's status.

   `node scripts/release.ts check <version>` checks the version in
   `package.json`, that the changelog has one section for it, headed with a real
   date, and that nothing is left under `Unreleased`. The review checks the
   rest, such as the section saying the stage. A release pull request gets an
   independent review by another agent, as [AGENTS.md](AGENTS.md#review)
   requires, and records its CI, the review, and, for a beta or rc, the evidence
   for the stage.

2. Merge it, then run the workflow on `main` without publishing, and read its
   notes and artifact. Note the commit it ran on, the merged release commit:

   ```sh
   gh workflow run release.yml --ref main -f version=<version>
   ```

3. Publish that commit. The run stops if `main` has moved on since:

   ```sh
   gh workflow run release.yml --ref main -f version=<version> -f commit=<commit> -f publish=true
   ```

4. Check that every job passed, including **verify publication**, look at the
   release on GitHub and the package's page on npm, close the issues the release
   resolves, and comment on each that it is out in that version.

## What the workflow does

- **ci** runs the [CI workflow](.github/workflows/ci.yml), which holds the
  checks the ruleset for `main` requires, on the commit.
- **prepare** checks the version, takes the release notes from the changelog,
  builds and packs the package, records the tarball's SHA-256 checksum, and runs
  the npm job's publish command with `--dry-run`. On a pull request that changes
  the release steps, and without `publish`, the workflow ends after the next
  job.
- **try the package** installs the tarball and VitePress in an empty project
  with the oldest Node.js the package supports, and loads the plugin.
- **publish on GitHub** attests the tarball's provenance, creates the release as
  a draft with the tarball, the checksum, and the notes, marked as a prerelease
  for a prerelease version, and publishes it, which creates the tag on the
  commit.
- **publish on npm** publishes the same tarball by trusted publishing, under the
  version's dist-tag, once trusted publishing is set up as below. npm adds a
  provenance statement that ties the package to the workflow run.
- **verify publication** downloads the release and checks the tarball against
  **prepare**'s checksum, the attestation, the tag's commit, and the package's
  name and version, and checks that npm serves the same tarball under the
  dist-tag. Before npm has the version, it says so in its log and leaves npm
  unchecked.

The later jobs take **prepare**'s artifact by its ID and check the tarball
against the checksum in **prepare**'s outputs before they use it, so that a job
that installs packages from the registry cannot put other files in its place.

## npm

The workflow publishes to npm by
[trusted publishing](https://docs.npmjs.com/trusted-publishers): npm accepts a
publish from this repository's `release.yml` running in the `npm` environment,
so the repository stores no npm token. The `npm` environment allows the `main`
branch only. The npm job runs once the repository variable
`NPM_TRUSTED_PUBLISHING` is `true`.

The trusted publisher is set up in the package's settings on npmjs.com: GitHub
Actions, user `viell-dev`, repository `slop-inkline-vitepress`, workflow file
`release.yml`, environment `npm`. Its allowed actions include `npm publish`,
since the workflow publishes directly; npm allows only `npm stage publish`
unless told otherwise. Publishing access requires two-factor authentication and
disallows tokens. The trusted publisher does not have npm's separate **Allow npm
dist-tag** permission, which managing dist-tags by trusted publishing needs,
with npm 11.21.0 or later. So the workflow sets no tag but the one it publishes
under, and each version is published under the one dist-tag it should have.

npm can trust a workflow only for a package that already exists, so the owner
published the first version, `0.1.0-alpha.1`, by hand from the tarball the
workflow attached to its GitHub release. That version has no npm provenance
statement; the GitHub release's attestation covers the same bytes.

A new trusted publisher expires unless it makes its first successful publish
within two days. An expired trusted publisher can be neither used nor edited:
the owner deletes it and adds it again.

## Recovery

After a failure part way, re-run the run's failed jobs, which reuse its build
while its artifact lasts, 14 days. A new run with the same inputs builds the
package again. Either way, a draft release is replaced; a published release that
holds the same tarball is left as it is, and one that holds another stops the
run. npm takes each version once: a version npm already has with the same
tarball is left as it is, and one with another stops the run.

Finish a failed release before releasing a newer version. npm moves a dist-tag
to whatever version is published under it, even an older one, so once a newer
version is out, do not run an older one's release again: it stays a GitHub
release only.

A published version with a defect is not replaced. Release a fixed version, and
mark the faulty one on npm with
`npm deprecate vitepress-plugin-inkline-obsidian@<version> "<reason>"`, which
needs the owner's npm account.
