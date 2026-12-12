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

Alpha. The latest release is `0.1.0-alpha.1`, the first: its features, options,
and behaviour may still change before a stable release.
[SCOPE.md](https://github.com/viell-dev/slop-inkline-vitepress/blob/main/SCOPE.md)
says what the plugin is for and what it covers, and
[CHANGELOG.md](https://github.com/viell-dev/slop-inkline-vitepress/blob/main/CHANGELOG.md)
what each release changed.

## Use

The plugin needs VitePress 2, from `2.0.0-alpha.21`, and Node.js 22.12 or later.

1. Install it in the site's project:

   ```sh
   npm install --save-dev vitepress-plugin-inkline-obsidian@alpha
   ```

2. Wrap the site's configuration in `withInkline`:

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

3. Import the plugin's styles in the site's theme:

   ```ts
   // .vitepress/theme/index.ts
   import DefaultTheme from "vitepress/theme";
   import "vitepress-plugin-inkline-obsidian/style.css";

   export default DefaultTheme;
   ```

4. Link inks as images, with a path relative to the page:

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

## The shorthand

Text with many inks can name them in a shorthand instead, once the site turns it
on: `;;tower` stands for `![tower](./inks/tower.ink.png)`. It is off by default,
so that text with `;;` in it reads as it is written.

```ts
// .vitepress/config.ts
export default withInkline(defineConfig({ title: "My site" }), {
  shorthand: true,
});
```

- A name is letters in any script, digits, `-`, and `_`, and ends at any other
  character: `;;ta;;ka` is two inks, and `;;tower.` is the ink `tower` and a
  full stop. An ink whose name has other characters, such as a space, needs the
  image.
- The name is the ink's alternative text, and its file is `<name>.ink.png` in
  the folder `inks` beside the page.
- The shorthand is an image in every other way: VitePress's attribute syntax
  follows it, as in `;;tower{.large}`, and a missing ink stops the build, naming
  the page and the shorthand.
- `\;;tower` is text. Code, HTML blocks, the tags of inline HTML and their
  attributes, an image's alternative text, and the address in an autolink are
  left as they are. Text between inline HTML tags is read as any text, even in
  `<code>`; write `\;;` there for the characters themselves.

The trigger and the folder are options:

```ts
export default withInkline(defineConfig({ title: "My site" }), {
  shorthand: { trigger: "::", folder: "@/inks" },
});
```

- `trigger` is what comes before a name, `;;` by default as in Inkline's insert
  trigger. It cannot be empty or hold spaces or the characters of a name.
- `folder` holds the inks, `./inks` by default. A relative folder is found from
  each page's own folder. A folder starting with `@`, as in `@/inks`, is found
  from the site's source directory, as VitePress reads `@` in its code snippets
  and includes, so one folder serves every page.

## Update and remove

Run the install command again for the latest alpha. Each release's changes are
in
[CHANGELOG.md](https://github.com/viell-dev/slop-inkline-vitepress/blob/main/CHANGELOG.md).

To remove the plugin, write any shorthand out as images first, as in
`![tower](./inks/tower.ink.png)`: without the plugin, `;;tower` is only text.
Then take `withInkline` out of the configuration and the plugin's styles out of
the theme, and run `npm uninstall vitepress-plugin-inkline-obsidian`. Images of
inks then show as VitePress shows any image, at the size of their pixels and in
the colours of the files, and the site publishes the ink files as they are,
record and text included.

## What the site publishes

An ink file holds the strokes it was drawn with, any erased ink, the whole of a
traced or imported layer, and text such as its readings and translations. The
site publishes none of that. For each ink its pages show with a Markdown image
or the shorthand, the build makes a copy that keeps only the picture, and
publishes it as a picture: `tower.ink.png` becomes `assets/tower.<hash>.png`.
The site's own files are left as they are, and the copies are kept in
VitePress's cache directory, `.vitepress/cache/`.

Show inks only with Markdown images or the shorthand. Where anything else in the
site's pages, theme, or style sheets names an ink file and Vite would publish
the file as it is, the build stops: an HTML image in a page, as in
`<img src="./inks/tower.ink.png">`, a Vue component, a script, or a style
sheet's `url()`. To set an ink's size, give its image a class, as above. The
build also checks the files Vite builds from them, and stops where a file, or a
picture written into a page, script, or style sheet, holds an ink's record: an
ink renamed without `.ink.png`, for instance, or one a style sheet writes into
itself with `?inline`. These checks are a safeguard against mistakes, with the
limits below.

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
- The checks that keep ink files out of a site cover what Vite builds from its
  pages, theme, and style sheets. They do not cover what is built or copied
  apart from that: the `public` directory, the scripts that
  [MPA mode](https://vitepress.dev/guide/mpa-mode) builds from
  `<script client>`, web workers, and what the site's configuration or code
  writes itself, such as tags added to `head` or a file a script or data loader
  reads. Keep ink files out of those.
- The checks run in the build. The development server serves the site's files as
  they are, so a style sheet that names an ink file shows it there; the build
  then stops.

## Contributing

AI agents write and maintain this plugin, and no person reviews the code.
[CONTRIBUTING.md](https://github.com/viell-dev/slop-inkline-vitepress/blob/main/CONTRIBUTING.md)
explains how to report problems, request features, and contribute.

## License

[MIT](LICENSE).
