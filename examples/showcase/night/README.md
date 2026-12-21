# Showcase: `night`

[`night.opf.json`](./night.opf.json) is the showcase deck of the `night` theme: "Osterly Valley skyglow survey 2026", 14 slides. The deck names `theme: "night"` and a layout per slide, and nothing else about design: no per-slide `design`, no colors, no font sizes. What it looks like is what the theme and the layout records draw.

The organization, the people and every figure are invented for this deck: a volunteer survey reports how dark the night sky is over a valley, where the light comes from and what three councils agreed to change.

Layouts used: `cover`, `agenda-beside`, `statement`, `section-picture`, `numbers`, `chart-beside`, `metrics-beside`, `image`, `chart`, `pillars`, `hero`, `list-beside`, `image-beside`, `closing`.

```bash
opf validate examples/showcase/night/night.opf.json --fail-on warning
opf convert examples/showcase/night/night.opf.json night.pptx
```

## Photographs

The files in [`photos/`](https://github.com/OpenPresentation/opf/tree/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/) are byte-identical copies of photographs in [`packages/photos`](../../../packages/photos/README.md), each CC0 or public domain. A deck reads only files beside it, so the deck carries its own copies; the source page, the original file and the license evidence of each are in `packages/photos/photos.manifest.json` under the same file name.

| File | Author | Source | License |
| --- | --- | --- | --- |
| [`city-beyond-forest.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/city-beyond-forest.jpg) | WinterE229 WinterforceMedia | Wikimedia Commons | `CC0-1.0` |
| [`city-lights-from-orbit.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/city-lights-from-orbit.jpg) | NASA (JSC) | NASA Image and Video Library | `public-domain` |
| [`dune-sundown.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/dune-sundown.jpg) | Orgio89 | Wikimedia Commons | `CC0-1.0` |
| [`flower-on-dark.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/flower-on-dark.jpg) | Tfbybyhf | Wikimedia Commons | `CC0-1.0` |
| [`forest-road-dusk.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/forest-road-dusk.jpg) | Satyam Shukla 28 | Wikimedia Commons | `CC0-1.0` |
| [`river-lights-from-orbit.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/showcase/night/photos/river-lights-from-orbit.jpg) | NASA (JSC) | NASA Image and Video Library | `public-domain` |
