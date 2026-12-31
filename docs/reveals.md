# Reveals

Show a slide a part at a time while you present: one click for each point, block, or part of a chart.

```json
{ "title": "Why now", "list": ["Costs fell by half", "Two rivals left", "Buyers ask for it"], "reveal": "items" }
```

The title is there from the start. Each click brings the next point. The slide is written once: there are no copies of it to keep in step.

## What comes with each click

| `reveal` on the slide | Each click shows |
| --- | --- |
| `"items"` | The next point of its lists or event of its timelines, with the points nested under it |
| `"blocks"` | The next block |
| `"series"` | The next series of its charts |
| `"categories"` | The next category of its charts |

Everything else on the slide is there from the start, a chart's axes and legend too. What belongs to a series or category waits for it: its labels, its row in the list beside a ring, a bracket that compares its values, and a shape that points at one of them.

Column, bar, line, area, radar, scatter and combo charts can come by series. Column, bar, pie and doughnut charts can come by category. `opf validate` warns when a slide has nothing to show in the way you ask (`opf/reveal-empty`).

## The effect

```json
{ "reveal": { "by": "items", "effect": "wipe" } }
```

| `effect` | The part |
| --- | --- |
| `"fade"` | Fades in. The default |
| `"appear"` | Is there at once |
| `"wipe"` | Is uncovered in the reading direction |

A viewer whose device asks for less motion sees each part appear without an effect.

## One block at a time, in your order

A block can set its own click with `step`. Blocks with the same `step` come together. `0` is there from the start.

```json
{
  "title": "Three offers",
  "blocks": [
    { "text": "Basic", "reveal": { "step": 1 } },
    { "text": "Our pick", "reveal": { "step": 2, "effect": "wipe" } },
    { "text": "Everything", "reveal": { "step": 1 } }
  ]
}
```

- `"reveal": "items"` on a block brings that block's points one at a time; the other blocks stay. `blocks`, `series` and `categories` work the same way.
- `by` and `step` go together: `{ "by": "series", "step": 2 }` starts the chart at the second click.
- Without `step`, a block takes the next click in the order the slide is written.
- Numbers that no block uses are skipped, so no click ever does nothing. A block inside a group never comes before the group.

## Where it plays

| Where | What you get |
| --- | --- |
| Slideshow, speaker view, `.html` web pages | A click for each part. The speaker view shows what comes next |
| PowerPoint | PowerPoint's own animations, on the same clicks. You can change them there |
| Video, and slides that move on by themselves | The parts share the slide's time evenly. A slide that waits for its clip shows the clip at once |
| PDF, pictures, thumbnails, `<opf-deck>`, print | The finished slide |
| LibreOffice (`.odp`) | LibreOffice's own animations, on the same clicks. A chart that arrives by parts is saved as shapes |
| Keynote (`.keyx`) | Nothing waits: the format has no animations |
| Slidev, reveal.js | The tool's own clicks (`v-click`, `fragment`) |
| Marp | Marp's own fragments, which appear without a fade. A slide whose order Marp cannot show is there at once, and `marp/reveal-at-once` says so |

[What each file format keeps](export-formats.md) has the same for equations, comments and locks.

## Back from PowerPoint and other programs

Opening a PowerPoint file reads its entrance animations as `reveal`, also from files that OPF did not write. A deck that OPF saved gives back what you wrote, unless someone changed the animations in between.

The same goes for LibreOffice files, and for the clicks in decks written by hand for Marp (`*` and `1)` lists), Slidev (`v-click`, `v-clicks`, `v-after`) and reveal.js (`fragment`).

OPF has three effects. Fly In, Zoom and the others become the nearest one, and the import says so (`animation-adapted`). Emphasis, exit and motion path animations are left out.

## In code

```js
import { slideReveal } from '@openpresentation/opf';

slideReveal(deck, 0).steps.length; // the clicks slide 1 takes
```

In the [slideshow](https://github.com/OpenPresentation/opf/blob/main/packages/render/README.md#the-slideshow) `session.step` and `session.steps` say how far the slide is, and a `stepchange` event follows every click.
