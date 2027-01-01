# Slide-kind galleries

One deck per slide kind (design defaults program, DD-13). Each deck draws the same content in two to four treatments, one per slide, so the treatments can be compared side by side: a different layout of the default catalog, or the same layout with different content shapes. Every slide's `notes` name its treatment.

All seventeen decks are about one invented business, Kestrel Row Roasters, a small coffee roastery; the business, the people and every figure are invented. The decks name `theme: "studio"` and a layout per slide, and nothing else about design, so what they look like is what the theme and the layout records draw today.

| Kind | Deck | Treatments (layout per slide) |
| --- | --- | --- |
| title | [`title.opf.json`](./title.opf.json) | `cover-split`, `cover`, `cover` |
| agenda | [`agenda.opf.json`](./agenda.opf.json) | `agenda`, `agenda-beside`, `agenda` |
| statement | [`statement.opf.json`](./statement.opf.json) | `statement`, `statement`, `hero` |
| metrics | [`metrics.opf.json`](./metrics.opf.json) | `metrics`, `numbers`, `metrics-beside`, `statement` |
| chart | [`chart.opf.json`](./chart.opf.json) | `chart-beside`, `chart`, `chart` |
| list | [`list.opf.json`](./list.opf.json) | `list-beside`, `list`, `list` |
| cards | [`cards.opf.json`](./cards.opf.json) | `pillars`, `three-column`, `pillars` |
| picture-text | [`picture-text.opf.json`](./picture-text.opf.json) | `image-beside`, `image-beside`, `hero` |
| process | [`process.opf.json`](./process.opf.json) | `chevrons`, `process`, `vertical-process` |
| timeline | [`timeline.opf.json`](./timeline.opf.json) | `timeline`, `timeline`, `timeline` |
| diagram | [`diagram.opf.json`](./diagram.opf.json) | `matrix`, `cycle`, `pyramid` |
| closing | [`closing.opf.json`](./closing.opf.json) | `closing`, `closing` |
| references | [`references.opf.json`](./references.opf.json) | `list`, `table`, `statement` |
| questions | [`questions.opf.json`](./questions.opf.json) | `faq`, `statement`, `closing` |
| conclusion | [`conclusion.opf.json`](./conclusion.opf.json) | `list-beside`, `statement`, `closing`, `closing` |
| roadmap | [`roadmap.opf.json`](./roadmap.opf.json) | `timeline`, `board`, `table` |
| progress | [`progress.opf.json`](./progress.opf.json) | `metrics`, `metrics`, `metrics`, `chart` |

```bash
opf validate examples/kinds/chart.opf.json --fail-on warning
opf convert examples/kinds/chart.opf.json chart.pptx
```

The decks are in the examples catalog of `@openpresentation/opf` (`opf create --example`) and the MCP server's `list_examples`, slugs `kind-<name>`, category `kinds`, the slide kind as the group; the photographs they name ship with them (about 1.1 MB). When the photo package is published, the decks can name its files instead of copies.

Each deck embeds the records it references (`opf embed -i`), so it validates and renders without a registered catalog. After a change to a theme or layout record, run `opf embed -i` on the decks again to take the current records.

## Photographs

The files in [`photos/`](https://github.com/OpenPresentation/opf/tree/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/) are byte-identical copies of photographs in [`packages/photos`](../../packages/photos/README.md), each CC0 or public domain. A deck reads only files beside it, so the decks carry their own copies; the source page, the original file and the license evidence of each are in `packages/photos/photos.manifest.json` under the same file name.

| File | Author | Source | License |
| --- | --- | --- | --- |
| [`coffee-beans-dark.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/coffee-beans-dark.jpg) | Michelle Grewe from 'Murica | Wikimedia Commons | `CC0-1.0` |
| [`coffee-beans-on-white.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/coffee-beans-on-white.jpg) | Raysonho @ Open Grid Scheduler / Grid Engine | Wikimedia Commons | `CC0-1.0` |
| [`hillside-lane.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/hillside-lane.jpg) | Bgag | Wikimedia Commons | `CC0-1.0` |
| [`leaf-veins.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/leaf-veins.jpg) | SpessiG | Wikimedia Commons | `CC0-1.0` |
| [`old-laboratory.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/old-laboratory.jpg) | NPS Photo | Wikimedia Commons | `public-domain` |
| [`stove-embers.jpg`](https://github.com/OpenPresentation/opf/blob/c705937b24cc3bfc5117cd671cfdc1606470b71e/examples/kinds/photos/stove-embers.jpg) | Stefano Tübingen | Wikimedia Commons | `CC0-1.0` |
