# Agent maintenance

Inkline for VitePress is built, tested, documented, released, and maintained by
AI agents. They follow the owner's general rules for agent-maintained projects,
which cover who decides what, how issues and pull requests are written,
verification, parallel work, attribution, and reports to other projects. This
file adds only what is specific to this repository;
[CONTRIBUTING.md](CONTRIBUTING.md) holds what applies to everyone.

## What this plugin is

[SCOPE.md](SCOPE.md) says what the plugin is, what it is for, and what it
covers. Read it before judging a feature, a review finding, or a description of
the plugin, and keep it in step with the owner's decisions. Where a decision of
the owner's, on an issue or a pull request, differs from it, the decision wins,
and that document is what to fix.

In short: the plugin shows the site's own `.ink.png` files, linked as standard
Markdown images, in the line like characters, and publishes copies that hold
only the picture. Showing readings and translations, Obsidian syntax, and
VitePress 1 are outside it, and growing it beyond its scope is the owner's
decision.

The Obsidian plugin is a separate product in
[viell-dev/slop-inkline](https://github.com/viell-dev/slop-inkline). Its file
format specification and its styles for inks in notes are what this plugin
follows; when they change, check whether this plugin has to follow.

## Repository boundary

Everything the project needs lives in this repository. Never stage, copy, quote,
or publish content from outside it. Tests, issues, pull requests, and
screenshots use synthetic inks only.

## Code

- Write TypeScript as TypeScript: model data with types, narrow `unknown` at
  boundaries, and never use `any`. The package is ESM for Node.js, built with
  `tsc`, and imports its own files with their `.ts` extension, which the build
  rewrites.
- `src/png.ts` reads an ink's size and makes its copy, `src/copies.ts` stores
  the copies, `src/markdown.ts` holds the markdown-it rules that show inks,
  `src/shorthand.ts` the rule that turns the shorthand into images,
  `src/vite.ts` the Vite plugin, and `src/index.ts` the one export,
  `withInkline`. `scripts/release.ts` holds the release's checks of the version
  and changelog, and the Release workflow runs `ci.yml` on the commit it
  releases, so `ci.yml` holds every check the ruleset for `main` requires.
  `style.css` places an ink in the line; it follows section 1 of the Obsidian
  plugin's `styles.css`, without the rules for sizes given in an Obsidian link.
- Which chunks a copy keeps is a promise to the site's author: a copy holds no
  record and no text. A change to that list needs an independent review, as
  below.
- The plugin rests on these behaviours of VitePress, which its tests cover. When
  VitePress is updated, the tests show whether they still hold; read its source
  for any that changed.
  - `markdown.config` runs after VitePress's own Markdown plugins, so the
    plugin's image renderer comes before VitePress's, which would add a width
    and a height.
  - A `<style>` block that the Markdown renders is moved into the page's Vue
    component, where Vite resolves its URLs as it does the template's.
  - The files a render adds to `env.includes` are watched, and the page is
    rendered again when one changes.
  - VitePress renders a custom container's title with `md.renderInline`, apart
    from the page and without its path, so the core rule cannot make a copy
    there; the image renderer refuses an ink that reaches it without one rather
    than let VitePress publish the file as it is.
  - Vite imports a file that a page's HTML, a Vue component, or a script names
    as a module, which the Vite plugin's `transform` hook sees, and publishes a
    file that a style sheet's `url()` names apart from the modules; queries such
    as `?raw`, `?inline`, and `?no-inline` change what it publishes. Every file
    and chunk of the site's build reaches `generateBundle`, where an asset's
    `originalFileNames` name its source files relative to Vite's root, so the
    plugin's check of the finished bundle is what keeps inks out of what Vite
    builds from the site. `transform` stops at `?raw`, whose text that check
    cannot recognise, and the inlining rule never inlines an ink file, so that
    the check can name it. VitePress builds MPA mode's client scripts with a
    Vite configuration of its own, without the site's plugins, and Vite builds
    web workers with `worker.plugins` only; the README lists them as limits, as
    it does the public directory.
  - The shorthand's rule runs straight after markdown-it's `inline` rule, before
    VitePress's attribute rule, which comes before `linkify`, and before
    `text_join`, which VitePress replaces and which joins escaped characters
    into the text around them.
  - VitePress gives Vite its site configuration as `vitepress`, whose `srcDir`
    is the directory a folder starting with `@` names.
  - VitePress keeps one markdown renderer for the process: a test that renders
    with other options disposes it first with `disposeMdItInstance`.
  - Vite's `build.assetsInlineLimit` may be a function, and Vite's watcher
    ignores its cache directory and any `test-results/` directory, which is why
    the test sites are in `test-sites/`.

## Tests

[CONTRIBUTING.md](CONTRIBUTING.md#tests) describes the layers. Every behaviour
change comes with tests at the layer that shows it: a change to what a site
publishes in `test/build/`, and a change to how an ink looks in `test/browser/`,
run in all three browsers before pushing. Look at the screenshots Playwright
keeps for a failure, and where practical show that breaking the behaviour fails
its test.

## Delivery

`main` is protected by the rulesets in [.github/rulesets/](.github/rulesets/):
every change arrives through a pull request from a task branch, and version tags
have no `v` prefix and are immutable. The files record the live rulesets but do
not apply them; after a pull request that changes one merges, update the live
ruleset to match. [.github/labels.json](.github/labels.json) is the label list
in the same way, shared with the owner's other agent-maintained projects.

- Merge with a merge commit after checking the exact head:
  `gh pr merge --merge --match-head-commit <sha>`. Squash and rebase merges are
  disabled so that each commit keeps its own message and attribution trailer.
- Zero required approvals is deliberate: the repository has a single account,
  and review is as the next section describes.
- Delete the branch after the merge.
- Release by [RELEASING.md](RELEASING.md). Releasing routine versions within the
  plugin's scope is the maintaining agents' work; the first publication of the
  package, and anything only the owner's npm account can do, is the owner's.

## Review

- Every review, whether the author's own pass or an independent one, judges how
  the code is written as well as whether it works. Working code that adds poor
  patterns still needs changes. The conventions of VitePress, Vite, and
  markdown-it shape idioms, composition, and tests, ahead of generic defaults;
  check their current documentation and source rather than remembered
  conventions.
- The author reviews the complete diff once the checks pass, trying inputs the
  tests do not cover. Whether another agent also reviews it is the author's
  decision, by the change's sensitivity, complexity, impact, and uncertainty;
  record the choice and its reason in the pull request's verification section.
- These always get an independent review by another agent with fresh context: a
  release pull request; a change to which chunks a published copy keeps; a
  change to the release steps, to a workflow that can write to the repository or
  publish, or to the rulesets; and a change that removes, skips, or weakens a
  test or a required check.
- Never weaken a check or a safeguard to get a change merged: fix the change, or
  record why the check is wrong and fix the check in its own reviewed change.

## Labels

- Every issue and pull request has one `Type:` label, and at most one `Status:`
  label for where it stands now.
- A request that only the owner can answer goes in an issue of its own, assigned
  to the owner, with `Needs: Owner`; one that another suitable person can answer
  gets `Needs: Human` instead. The issue says what is needed, why, the
  recommendation, and which work waits for it.
- `Status: Blocked` marks work that waits on a stated condition, with links to
  the issues and pull requests it affects.

## Instruction files

Agent instructions live in `AGENTS.md` files only. Do not add `CLAUDE.md`,
`GEMINI.md`, or other harness-specific copies or import shims.
