# Inkline for VitePress

A [VitePress](https://vitepress.dev/) 2 plugin that shows inks, the symbols
drawn with the [Inkline](https://github.com/viell-dev/slop-inkline) Obsidian
plugin, in the line of a page's text like characters, in the text's colour and
size.

Inkline saves each symbol as a PNG file whose name ends `.ink.png`. With this
plugin, a standard Markdown image of such a file, as in
`![tower](./inks/tower.ink.png)`, shows on the built page as Inkline shows it in
a note. The site publishes a copy of each ink that holds only the picture.

## Status

In development, with no release yet. The first release will be an alpha
published as `vitepress-plugin-inkline-obsidian`; until then, nothing here is
installable. [SCOPE.md](SCOPE.md) says what the plugin is for and what it
covers, and [CHANGELOG.md](CHANGELOG.md) what has changed.

## Use

The plugin needs VitePress 2, from `2.0.0-alpha.21`, and Node.js 22.12 or later.

1. Wrap the site's configuration in `withInkline`:

   ```ts
   // .vitepress/config.ts
   import { defineConfig } from "vitepress";
   import { withInkline } from "vitepress-plugin-inkline-obsidian";

   export default withInkline(
     defineConfig({
       title: "My site",
     }),
   );
   ```

2. Import the plugin's styles in the site's theme:

   ```ts
   // .vitepress/theme/index.ts
   import DefaultTheme from "vitepress/theme";
   import "vitepress-plugin-inkline-obsidian/style.css";

   export default DefaultTheme;
   ```

3. Link inks as images, with a path relative to the page:

   ```md
   The tower ![tower](./inks/tower.ink.png) stands beside the gate.
   ```

The image's alternative text is what a screen reader says for the ink, so give
each ink its name or reading there.

An ink is as tall as a line of text and sits on the text's baseline, in the
text's colour, in either colour mode. It grows and shrinks with the font around
it, so a larger ink is larger text: give it a class with VitePress's attribute
syntax, as in `![tower](./inks/tower.ink.png){.large}`, and the class a
`font-size`. An ink wider than the space it is in shrinks evenly to fit it.

## What the site publishes

An ink file holds the strokes it was drawn with, any erased ink, the whole of a
traced or imported layer, and text such as its readings and translations. The
site publishes none of that. For each ink its pages use, the build makes a copy
that keeps only the picture, and publishes it as a picture: `tower.ink.png`
becomes `assets/tower.<hash>.png`. The site's own files are left as they are,
and the copies are kept in VitePress's cache directory, `.vitepress/cache/`.

Each copy is published as a file of its own rather than written into the page,
whatever its size, so the browser loads it once for every page that uses it.

## Limits

- VitePress publishes the files in its `public` directory as they are, record
  and all. The build stops at an image of an ink there, whether its path starts
  from the site's root, as in `/tower.ink.png`, or is relative; keep inks
  outside `public` and link them with relative paths.
- The build stops at an ink in a custom container's title, as in
  `::: tip ![tower](./inks/tower.ink.png)`: VitePress renders the title apart
  from the page, where the plugin cannot make the ink's copy. Inks in the
  container's text show as anywhere else.
- An image on another website is left as VitePress shows any image.
- A missing ink, or a file that is not a PNG, stops the build with the page and
  the image's path.
- The search box and the page's outline show a heading's text without its inks,
  as they do for any image.

## Contributing

AI agents write and maintain this plugin, and no person reviews the code.
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to report problems, request
features, and contribute.

## License

[MIT](LICENSE).
