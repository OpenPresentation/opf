---
type: added
packages: [render]
---
`dist/opf-render.min.js`, the SVG renderer as one classic script for a `<script>` tag (the global `OPFRender` with `toSvg`, `resolvePresentation` and the rest of the `/svg` entry), for a page that can load a single file and nothing else, such as a widget in a chat or a page under a strict Content Security Policy. It makes no network request and generates no code at run time (core's precompiled validators), so it validates and draws without `unsafe-eval`. The package's `unpkg` and `jsdelivr` fields name it, and it is also exported as `@openpresentation/opf-render/opf-render.min.js`. About 3.6 MB, 0.9 MB gzipped; a bundled app keeps importing `/svg`.
