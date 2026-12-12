# Changelog

Changes that a site's author would notice, newest first. Versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

### Changed

- npm's `latest` tag is the newest version until the first stable release, so
  `npm install --save-dev vitepress-plugin-inkline-obsidian` installs the plugin
  without `@alpha`, and the same command with `@latest` updates it.

## 0.1.0-alpha.2 - 2026-12-12

An alpha: its features, options, and behaviour may still change before a stable
release.

### Added

- In a heading, an ink's alternative text stands in for the ink where VitePress
  shows the heading as text: the outline, the search box, the page's title, and
  the label of the heading's link. Before, these showed the heading without the
  ink, as they do for any image.

## 0.1.0-alpha.1 - 2026-12-12

The first release, an alpha: its features, options, and behaviour may still
change before a stable release.

### Added

- A Markdown image whose file name ends `.ink.png` shows as an ink: in the line
  like a character, as tall as a line and on the text's baseline, in the text's
  colour, in either colour mode and in forced colours modes. It is sized by the
  font around it and shrinks evenly to fit a space narrower than it.
- For each ink shown with a Markdown image or the shorthand, the build publishes
  a copy that holds only the picture, as `assets/<name>.<hash>.png`, and never
  writes one into a page as a data URL. The site's own files are left as they
  are. An ink file the site names any other way is published as it is, even
  where the same ink is also shown with an image.
- The build stops, naming the page and the image, for a missing ink, a file that
  is not a PNG, an ink in VitePress's public directory, which VitePress would
  publish as it is, and an ink in a custom container's title.
- The development server shows an ink again when its file changes.
- A shorthand for inks, off unless the site turns it on with
  `withInkline(config, { shorthand: true })`: `;;tower` in a page's text shows
  the ink `./inks/tower.ink.png` as the image `![tower](./inks/tower.ink.png)`
  does. The site can change its trigger and the folder of its inks.
