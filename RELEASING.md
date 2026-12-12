# Releasing

A release is a version of the npm package `vitepress-plugin-inkline-obsidian`
and a GitHub release whose tag is the version, with no `v` prefix. The GitHub
release carries the package's tarball, the same bytes npm serves, with a
`SHA256SUMS` file and an attestation of its build provenance. The
[Release workflow](.github/workflows/release.yml) makes both from a commit on
`main` whose required CI passed. Published versions, tags, and files are never
replaced: a correction gets a new version. The tag ruleset in
[.github/rulesets/](.github/rulesets/) stops a version tag from being moved or
deleted.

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

On npm, a prerelease is published under its stage as its dist-tag, as in
`npm install --save-dev vitepress-plugin-inkline-obsidian@alpha`, and a stable
version under `latest`. While no stable version exists, npm may point `latest`
at a prerelease; `npm dist-tag ls vitepress-plugin-inkline-obsidian` shows where
each tag points. A stable version takes `latest` when it is published.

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
changelog section is its release notes, and opens by saying its stage. Before
the first stable release, the plugin gets a documentation site.

## Preparing a release

1. Open a pull request from a branch named `release-<version>` that:
   - sets the version with `npm version <version> --no-git-tag-version`, which
     changes `package.json` and `package-lock.json`;
   - moves the changelog's `Unreleased` entries into a section headed
     `## <version> - <date>`, with the date in `YYYY-MM-DD` form, that opens by
     saying the stage;
   - updates the README's status.

   `node scripts/release.ts check <version>` checks the version, the changelog,
   and that nothing is left under `Unreleased`. A release pull request gets an
   independent review by another agent, as [AGENTS.md](AGENTS.md#review)
   requires, and records its CI, the review, and, for a beta or rc, the evidence
   for the stage.

2. Merge it, then run the workflow on `main` without publishing, and read its
   summary and artifact:

   ```sh
   gh workflow run release.yml --ref main -f version=<version>
   ```

3. Publish:

   ```sh
   gh workflow run release.yml --ref main -f version=<version> -f publish=true
   ```

4. Check the release on GitHub and the package's page on npm, close the issues
   the release resolves, and comment on each that it is out in that version.

## What the workflow does

- **prepare** checks that the commit passed the checks the ruleset for `main`
  requires (`node scripts/release.ts ci <commit>`), checks the version, takes
  the release notes from the changelog, builds and packs the package, and
  records the tarball's SHA-256 checksum. On a pull request that changes the
  release steps, and without `publish`, the workflow ends after the next job.
- **try the package** installs the tarball and VitePress in an empty project
  with the oldest Node.js the package supports, and loads the plugin. It runs
  apart from **prepare**, so that what it installs from the registry cannot
  touch the files the release publishes.
- **publish on GitHub** attests the tarball's provenance, creates the release as
  a draft with the tarball, the checksum, and the notes, marked as a prerelease
  for a prerelease version, and publishes it, which creates the tag on the
  commit.
- **publish on npm** publishes the same tarball by trusted publishing, under the
  version's dist-tag, once trusted publishing is set up as below. npm adds a
  provenance statement that ties the package to the workflow run.
- **verify publication** downloads the release, checks the checksum, the
  attestation, the tag's commit, and the version in the tarball, and checks that
  npm serves the same tarball under the dist-tag.

## npm

The workflow publishes to npm by
[trusted publishing](https://docs.npmjs.com/trusted-publishers): npm accepts a
publish from this repository's `release.yml` running in the `npm` environment,
so the repository stores no npm token. The `npm` environment allows the `main`
branch only. The npm job runs once the repository variable
`NPM_TRUSTED_PUBLISHING` is `true`.

npm can trust a workflow only for a package that already exists, so the owner,
who holds the npm account, publishes the first version, an alpha, by hand, from
the tarball the workflow attached to its GitHub release:

```sh
gh release download <version> --repo viell-dev/slop-inkline-vitepress --dir release
cd release
sha256sum --check SHA256SUMS
gh attestation verify vitepress-plugin-inkline-obsidian-<version>.tgz --repo viell-dev/slop-inkline-vitepress
npm publish vitepress-plugin-inkline-obsidian-<version>.tgz --tag alpha --access public
```

npm asks for the account's second factor. That version has no npm provenance
statement; the GitHub release's attestation covers the same bytes.

Trusted publishing is then set up for the next release. npm drops a new trusted
publisher that is not used within two days, so set it up when that release is
ready:

1. The owner adds a trusted publisher in the package's settings on npmjs.com:
   GitHub Actions, user `viell-dev`, repository `slop-inkline-vitepress`,
   workflow file `release.yml`, environment `npm`. In the same settings, the
   owner sets publishing access to require two-factor authentication and
   disallow tokens.
2. An agent sets the repository variable `NPM_TRUSTED_PUBLISHING` to `true`, and
   publishes the release within the two days.

## Recovery

Run the workflow again with the same inputs after a failure part way. A draft
release is replaced; a published release that holds the same tarball is left as
it is, and one that holds another stops the run. npm takes each version once: a
version npm already has with the same tarball is left as it is, and one with
another stops the run.

A published version with a defect is not replaced. Release a fixed version, and
mark the faulty one on npm with
`npm deprecate vitepress-plugin-inkline-obsidian@<version> "<reason>"`, which
needs the owner's npm account.
