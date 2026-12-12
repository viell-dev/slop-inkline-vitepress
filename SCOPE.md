# What this plugin is

This document says what Inkline for VitePress is, what it is for, and what it
covers. Read it before judging a feature, a review finding, or a description of
the plugin. Where a decision of the owner's, on an issue or a pull request,
differs from this document, the decision wins, and this document is what to fix.

## What it is

[Inkline](https://github.com/viell-dev/slop-inkline) is an Obsidian plugin for
writing symbols that no font has into notes, such as the script of a game's
invented language or of a constructed language. Each symbol is drawn once and
saved as an **ink**, a PNG file whose name ends `.ink.png`, and shows in the
line of a note like a character.

This plugin shows inks in the pages of a [VitePress](https://vitepress.dev/)
site the same way: in the line, sized by the font and in the colour of the text
around them. It is a separate product from the Obsidian plugin, with its own
repository and releases. It follows Inkline's
[file format](https://github.com/viell-dev/slop-inkline/blob/main/docs/file-format.md),
and the rules that place an ink in the line come from Inkline's styles for inks
in notes.

## What it is for

It is for publishing finished pages written with Inkline, such as a write-up
about a game's invented script, on a website built with VitePress. Such a page
explains the inks to a reader who has never seen them, in its own text: what
each symbol is, how it reads, and what it means, written beside it.

## What it covers

- **Standard Markdown images.** An image whose file name ends `.ink.png`, as in
  `![tower](./inks/tower.ink.png)`, shows as an ink. Nothing else on the page
  changes. The plugin adds no syntax of Obsidian's, such as wikilinks or
  `![[...]]` embeds: its purpose is to show inks in the line like text, not to
  bring Obsidian notes into VitePress.
- **Inks in headings keep their names.** Where VitePress shows a heading as
  text, as in its outline, its search, and the page's title, an ink in it reads
  as its alternative text, since an ink stands for text.
- **Built ahead, with no script in the browser.** The page shows the ink through
  a CSS mask filled with the text's colour, so the ink follows the text in
  quotes, links, tip boxes, either colour mode, and any theme, with no colour to
  configure.
- **Published copies hold only the picture.** An ink file holds the strokes it
  was drawn with, any erased ink, the whole of a traced or imported layer, and
  text such as readings and translations. An ink the plugin shows publishes none
  of that: for each ink shown with a Markdown image or the shorthand, the build
  makes a copy that keeps only what shows the picture, and leaves the site's
  source files as they are. A copy is a picture rather than an ink, and is
  published as one, so `tower.ink.png` is published as `tower.<hash>.png`. What
  a reader needs to know about an ink is written in the page.
- **A shorthand, off unless a site turns it on.** For text with many inks,
  `;;tower` can stand for `![tower](./inks/tower.ink.png)`, with the trigger and
  the folder the site's to choose. It becomes the standard image as the page is
  built, so it shows and publishes as the image does. It is off by default so
  that the plugin changes no page that does not ask for it.
- **VitePress 2 only.**

## What it does not cover

- **Readings and translations.** The plugin does not show them. If Inkline comes
  to show them in some way in notes, this plugin mirrors it.
- **Drawing or editing inks.** That is the Obsidian plugin's work.
- **VitePress 1.**
- **Inks from elsewhere.** It shows the site's own ink files, not images from
  other websites.
- **Ink files the site uses in other ways.** The plugin makes copies for the
  inks its images show. An ink file that the site names any other way, such as
  in an HTML image, a component, a script, or a style sheet, is the site's own
  choice, and VitePress publishes it as it does any file, even where the same
  ink is also shown with an image. The plugin neither copies it nor stops the
  build for it.

## The name

The npm package is `vitepress-plugin-inkline-obsidian`. `inkline` on npm is an
unrelated Vue 3 component library, so a name such as `vitepress-inkline` would
read as support for it, and `vitepress-plugin-obsidian` is another author's
package, so a name starting with it would read as an add-on to it.

## Weighing a request

A request belongs when it serves the purpose above: showing a site's inks in its
pages as Inkline shows them in notes. Weigh one that does by whether its benefit
justifies the code, tests, documentation, and support it adds for as long as the
plugin is maintained. Growing the plugin beyond this scope is the owner's
decision.
