# Showcase: `studio`

[`studio.opf.json`](./studio.opf.json) is the showcase deck of the `studio` theme: "Larkmoor Tool Library: year three in review", 14 slides. The deck names `theme: "studio"` and a layout per slide, and nothing else about design: no per-slide `design`, no colors, no font sizes. What it looks like is what the theme and the layout records draw.

The organization, the people and every figure are invented for this deck: a member-run tool library reports its third year to its members: loans, what members said, the three services, the room it moved into and the plan for year four.

Layouts used: `cover-split`, `agenda-beside`, `statement`, `section-picture`, `numbers`, `chart-beside`, `list-beside`, `pillars`, `image`, `hero`, `timeline`, `table`, `closing`.

```bash
opf validate examples/showcase/studio/studio.opf.json --fail-on warning
opf convert examples/showcase/studio/studio.opf.json studio.pptx
```

## Photographs

The files in [`photos/`](./photos/) are byte-identical copies of photographs in [`packages/photos`](../../../packages/photos/README.md), each CC0 or public domain. A deck reads only files beside it, so the deck carries its own copies; the source page, the original file and the license evidence of each are in `packages/photos/photos.manifest.json` under the same file name.

| File | Author | Source | License |
| --- | --- | --- | --- |
| [`chisel-marks.jpg`](./photos/chisel-marks.jpg) | NPS Photo | Wikimedia Commons | `public-domain` |
| [`empty-studio.jpg`](./photos/empty-studio.jpg) | AlexDS05 | Wikimedia Commons | `CC0-1.0` |
| [`hand-planes.jpg`](./photos/hand-planes.jpg) | Лапоть | Wikimedia Commons | `CC0-1.0` |
| [`harbor-town-aerial.jpg`](./photos/harbor-town-aerial.jpg) | WMrapids | Wikimedia Commons | `CC0-1.0` |
| [`wharf-shed.jpg`](./photos/wharf-shed.jpg) | Um Vs Camera | Wikimedia Commons | `CC0-1.0` |
| [`worn-stone-stairs.jpg`](./photos/worn-stone-stairs.jpg) | Poliphilo | Wikimedia Commons | `CC0-1.0` |
