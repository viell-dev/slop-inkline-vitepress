# Changelog

Changes that a site's author would notice, newest first. Versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

## 0.1.0-alpha.1 - 2026-12-12

The first release, an alpha: its features, options, and behaviour may still
change before a stable release.

### Added

- A Markdown image whose file name ends `.ink.png` shows as an ink: in the line
  like a character, as tall as a line and on the text's baseline, in the text's
  colour, in either colour mode and in forced colours modes. It is sized by the
  font around it and shrinks evenly to fit a space narrower than it.
- The build publishes a copy of each ink its pages use that holds only the
  picture, as `assets/<name>.<hash>.png`, and never writes one into a page as a
  data URL. The site's own files are left as they are.
- The build stops, naming the page and the image, for a missing ink, a file that
  is not a PNG, an ink in VitePress's public directory, which VitePress would
  publish as it is, and an ink in a custom container's title. It also stops
  where a page's HTML, a Vue component, a script, or a style sheet names an ink
  file itself, which Vite would publish as it is, and where a file Vite builds
  from the site holds an ink's record, naming the ink or the file. The README
  lists what these checks cannot see, such as the public directory and MPA
  mode's client scripts.
- The development server shows an ink again when its file changes.
- A shorthand for inks, off unless the site turns it on with
  `withInkline(config, { shorthand: true })`: `;;tower` in a page's text shows
  the ink `./inks/tower.ink.png` as the image `![tower](./inks/tower.ink.png)`
  does. The site can change its trigger and the folder of its inks.
