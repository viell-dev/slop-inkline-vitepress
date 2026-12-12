# Changelog

Changes that a site's author would notice, newest first. Versions follow
[Semantic Versioning](https://semver.org/).

## Unreleased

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
  publish as it is, and an ink in a custom container's title.
- The development server shows an ink again when its file changes.
