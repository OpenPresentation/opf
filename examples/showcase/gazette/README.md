# Showcase: `gazette`

[`gazette.opf.json`](./gazette.opf.json) is the showcase deck of the `gazette` theme: "Fenwick Grain Trust: harvest report 2026", 14 slides. The deck names `theme: "gazette"` and a layout per slide, and nothing else about design: no per-slide `design`, no colors, no font sizes. What it looks like is what the theme and the layout records draw.

The organization, the people and every figure are invented for this deck: a small trust that grows a heritage wheat reports its harvest: the years so far, the yield against modern wheat, how the grain is handled and who buys it.

Layouts used: `cover-split`, `statement`, `section-picture`, `timeline`, `numbers`, `chart-beside`, `process`, `hero`, `metrics-beside`, `image`, `pillars`, `image-beside`, `closing`.

```bash
opf validate examples/showcase/gazette/gazette.opf.json --fail-on warning
opf convert examples/showcase/gazette/gazette.opf.json gazette.pptx
```

## Photographs

The files in [`photos/`](https://github.com/OpenPresentation/opf/tree/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/) are byte-identical copies of photographs in [`packages/photos`](../../../packages/photos/README.md), each CC0 or public domain. A deck reads only files beside it, so the deck carries its own copies; the source page, the original file and the license evidence of each are in `packages/photos/photos.manifest.json` under the same file name.

| File | Author | Source | License |
| --- | --- | --- | --- |
| [`clay-jar.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/clay-jar.jpg) | The Metropolitan Museum of Art (photograph of a museum object) | The Met Open Access | `CC0-1.0` |
| [`field-after-harvest.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/field-after-harvest.jpg) | Gerda Arendt | Wikimedia Commons | `CC0-1.0` |
| [`storm-over-meadow.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/storm-over-meadow.jpg) | USFWS Mountain Prairie | Wikimedia Commons | `public-domain` |
| [`stubble-close-up.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/stubble-close-up.jpg) | USDAgov | Wikimedia Commons | `public-domain` |
| [`wheat-hills.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/wheat-hills.jpg) | U.S. Department of Agriculture, Agricultural Research Service (photographer not named; ARS image K1441-5) | Wikimedia Commons | `public-domain` |
| [`woven-basket.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/gazette/photos/woven-basket.jpg) | The Metropolitan Museum of Art (photograph of a museum object) | The Met Open Access | `CC0-1.0` |
