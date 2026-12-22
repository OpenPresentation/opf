# Full-resolution output comparison

`pnpm compare:output` draws 49 slides at full size (one pixel per slide unit) in six engines and names what differs. It adds to the exact quarter-scale PNG goldens, which stay as they are: the goldens say that the Node PNG changed, this says what changed, where, and whether a browser or the PDF draws a slide differently.

It is report-only. The nightly job `output-comparison` runs it, and no pull request or release waits for it.

## What is compared

| Stage | What it is |
| --- | --- |
| `layout` | The prepared SVG: page size, text lines and baselines, chart marks |
| `node-png` | The PNG export in Node (resvg) |
| `chromium`, `firefox`, `webkit` | The SVG in the three browsers of the pinned Playwright image. WebKit is Playwright's build on Linux, not Safari |
| `browser-png` | The PNG export in the browser (Chromium) |
| `pdf` | The vector PDF, drawn by PDFium |
| `pptx` | The default PowerPoint export, per slide. The opt-in exports `reader: "keynote"` and `bodyText: "native"` are stages of their own |

Every engine gets the same SVG with its fonts embedded, on white, at a device scale of 1. It is first compared with its own approved output, then with another engine of the same run: the browsers and the browser PNG with Chromium, Chromium and the PDF with the Node PNG. The first stage that differs is the one to look at.

The slides are in `scripts/output-compare/cases.json`: page sizes, tight text, mixed scripts, markers, small caps, emoji, tables, chart labels, transparent effects, nested images, cropping and gradients, with at least one plain control slide each. A run's `report.json` records each slide's deck, number, size and fonts, and the engine versions.

## What a difference is called

Each slide is drawn twice, whole and with its text hidden, so the ink of every text is known whatever is behind it. Text is matched by its path in the deck. There is no overall similarity score. Each kind has its own limit (`LIMITS` in `analyze.mjs`), and a kind names what was seen: missing text, a changed line count, clipping, moved chart marks, a displaced baseline, another start or end, another color, other letter shapes, another drawing, another page size. Changed pixels that antialiasing explains are counted and never reported between engines.

## Running it

The approved output holds for the pinned Playwright image only (the `container` of the job in `nightly.yml`). Build the workspace, then run inside that image:

```sh
pnpm compare:output                      # compare the whole set
pnpm compare:output --cases emoji        # one category or some case ids
pnpm compare:output --prove              # seed faults and check that each is found
pnpm compare:output --repeat             # draw the controls twice and compare exactly
```

Exit code 0 means nothing new, 1 something new, 2 that it could not run. The run directory holds the pictures, `report.json`, `summary.md` and a labeled sheet for every new difference in `sheets/`. Pictures and sheets are never committed.

For before and after pictures of a change, run it on the base commit first and pass that run directory:

```sh
pnpm compare:output --out /tmp/before    # in a worktree of the base commit
pnpm compare:output --before /tmp/before # on the change
```

For Safari, `--pages DIR` writes the slides as HTML pages. Take a picture of each page on a Mac at a device scale of 1, name them `<case>.png` and `<case>.textless.png`, and compare with `--import safari=DIR`.

## When something is new

1. Look at its sheet and find the cause. Every new difference gets one of the three answers below.
2. A mistake is fixed.
3. An intended change of a drawing is shown to the owner before it merges, with the sheets. Then `pnpm compare:output --update` in the pinned image approves the new output in the same pull request.
4. A lasting difference between two engines goes into `expected.json` with the engine, the slides, the kinds and the reason. A change from an engine's own approved output cannot be excused there. An entry that no longer happens is reported, to be removed.

A new `pptx` difference in the default export means that PowerPoint output changed: follow [native-testing.md](native-testing.md) on the same revision before merging. This tool never opens PowerPoint or Keynote.

## Seeded faults

`--prove` removes a label, lowers a chart's axis lines, cuts a line off, removes a line and lowers a headline. Each fault is put into the drawing, then into each engine alone, and has to be found as the right kind at the stage it was put in. `pnpm check:output-compare` proves the drawing and the Node PNG in `pnpm test`.

## Making a check required

A check that has stayed quiet is promoted on its own, under the [CI contract](ci-cd.md): one engine or one kind, never the whole comparison.
