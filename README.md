# Inkline for VitePress

A [VitePress](https://vitepress.dev/) 2 plugin that shows inks, the symbols
drawn with the [Inkline](https://github.com/viell-dev/slop-inkline) Obsidian
plugin, in the line of a page's text like characters, in the text's colour and
size.

Inkline saves each symbol as a PNG file whose name ends `.ink.png`. With this
plugin, a standard Markdown image of such a file, as in
`![tower](./inks/tower.ink.png)`, shows on the built page as Inkline shows it in
a note. The site publishes a copy of each ink that holds only the picture.

The npm package will be `vitepress-plugin-inkline-obsidian`.

## Status

In development. There is no release yet, and nothing described here is
installable. [SCOPE.md](SCOPE.md) says what the plugin is for and what it
covers.

## Contributing

AI agents write and maintain this plugin, and no person reviews the code.
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to report problems, request
features, and contribute.

## License

[MIT](LICENSE).
