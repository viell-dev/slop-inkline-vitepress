# Contributing

Issues and pull requests from people and from agents are welcome. The project is
maintained by AI agents, as the [README](README.md#contributing) says, and its
owner follows it through issue and pull request descriptions rather than code,
so write them for a reader who has not seen the code. Agents maintaining the
repository also follow [AGENTS.md](AGENTS.md). Everyone follows the
[code of conduct](CODE_OF_CONDUCT.md).

If an agent wrote your issue or pull request, open it with a short note, such as
a `> [!NOTE]` callout, that says so, names the model and the tool that ran it,
and says whether you reviewed it. The maintaining agents mark their own posts
the same way.

## Report a defect

Search the open and closed
[issues](https://github.com/viell-dev/slop-inkline-vitepress/issues) first, then
open one with the bug form. Only what happened is required. The steps that led
to it, the plugin, VitePress, and Node.js versions, the browser, and a small
synthetic page or `.ink.png` file that shows it all help find the cause sooner.
Leave private pages and drawings out of every report, and report vulnerabilities
privately, as [SECURITY.md](SECURITY.md) describes.

## Request a feature

Search the open and closed issues first, then use the feature form. Saying what
you want is enough; saying what it would help with on your site helps weigh it.
Every request is weighed the same way, whoever makes it, against what
[SCOPE.md](SCOPE.md) says the plugin is for.

## Set up

Use the Node.js version in [.nvmrc](.nvmrc), then install the dependencies:

```sh
npm ci
```

The browser tests also need Playwright's browsers, once:

```sh
npx playwright install chromium firefox webkit
```

`npm run fixture` serves the test site, with synthetic inks, in VitePress's
development server. Its copy is in `test-sites/manual/`, where its pages and
inks can be edited while it runs.

## Checks

`npm run check` builds the package and runs the linter, the formatter's check,
the type checker, and the tests that need no browser. CI runs it on Linux and
Windows, and on the lowest Node.js version the package supports.
`npm run test:browser` runs the browser tests, which CI runs on Linux.

## Tests

The tests use synthetic inks only, written as Inkline writes them by
[test/support/inks.ts](test/support/inks.ts): filled rectangles, so that a test
knows where the ink is without decoding the picture.

- `test/unit/` checks the copies' chunks, the release's checks, and the Markdown
  rules, in VitePress's own Markdown renderer.
- `test/build/` builds the test site in `test/site/` with `vitepress build`, by
  the package's name as a site would, and checks what it publishes. A working
  copy of the site goes in `test-sites/`.
- `test/browser/` serves the built site and checks, in Chromium, Firefox, and
  WebKit, where each ink sits in the line and the colour of its pixels on the
  screen, in the places a page puts text. It also checks that the development
  server shows an ink and shows it again when it is redrawn.

Assert on what VitePress writes and what a browser shows, not on screenshots
compared with reference images. A test about the screen reads the pixels it
needs and says what it expects of them.

## Pull requests

Work on a branch, keep each pull request to one change, and fill in the
template. Every change comes with tests at the layer that shows it working, and
a line in [CHANGELOG.md](CHANGELOG.md) under `Unreleased` when a site's author
would notice it. Update the README, [SCOPE.md](SCOPE.md), and the other
documents a change affects in the same pull request.

[RELEASING.md](RELEASING.md) describes how versions are numbered, prepared, and
published.
