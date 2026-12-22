---
type: added
packages: [render]
---
`dist/opf-render.min.js`, the SVG renderer as one classic script for a `<script>` tag (the global `OPFRender` with `toSvg`, `resolvePresentation` and the rest of the `/svg` entry), for a page that can load a single file and nothing else, such as a widget in a chat or a page under a strict Content Security Policy. It makes no network request and generates no code at run time (core's precompiled validators), so it validates and draws, diagrams and preset shapes included, without `unsafe-eval`. The package's `unpkg` and `jsdelivr` fields name it, and `import "@openpresentation/opf-render/opf-render.min.js"` defines the same global. About 4.6 MB, 1.2 MB gzipped; a bundled app keeps importing `/svg`.
