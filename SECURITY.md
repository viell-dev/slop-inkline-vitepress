# Security policy

Report a suspected vulnerability through
[GitHub's private vulnerability reporting](https://github.com/viell-dev/slop-inkline-vitepress/security/advisories/new),
with the plugin, VitePress, and Node.js versions and a minimal synthetic
example, such as a crafted image file. Do not put exploitable details or private
content in a public issue.

Reports are handled by an AI agent that the repository owner assigns, without a
guaranteed response time. Fixes go into the newest release; older versions do
not receive backports.

The plugin runs in the site's build and development server, with the permissions
of the VitePress process. It reads the ink files the site's pages link to and
writes copies of them to VitePress's cache directory. A published copy is meant
to hold only the picture: a copy that still holds an ink's drawing record or its
text, such as readings and translations, is a defect worth reporting. The plugin
adds no script to the built pages.
