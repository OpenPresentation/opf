# First deck: from `opf create` to PowerPoint or Keynote

A seven-slide deck you can run in ten minutes. `opf create` writes the starter: seven slides on the default theme (`studio`) whose words say what goes where. You replace the words, draw the slides and export a PPTX. This folder's `deck.opf.json` is that starter filled in for a made-up company, with one picture added (`assets/roastery.svg`, drawn for this example and MIT-licensed like the rest of the repository).

| Slide | `id` | Layout | The starter's words ask for |
| --- | --- | --- | --- |
| 1 | `cover` | `cover` | A title of two to five words and one line on who the deck is for |
| 2 | `agenda` | `agenda-beside` | Three parts of the talk, each a label and a short note |
| 3 | `idea` | `hero` | One idea as a sentence, a short explanation and three supporting points |
| 4 | `numbers` | `numbers` | Three numbers, each a `metric` with a label and a note |
| 5 | `chart` | `chart-beside` | A column `chart` and the one thing to take from it |
| 6 | `statement` | `statement` | The sentence the audience should repeat |
| 7 | `closing` | `closing` | The one thing you ask for, and how to reach you |

Each slide names a layout and nothing else. The deck sets no colors, sizes, header or footer: the theme and the layout records decide the grounds (a deep cover and closing, a sand statement slide), the type and the chart colors. Keep it that way while you learn the format; a deck that looks right from `"theme"` and `"layout"` alone also exports cleanly.

## 1. Install

You need Node 22 or later (Node 24 is recommended).

```sh
npm install -g @openpresentation/cli @openpresentation/opf-render @openpresentation/opf-pptx
opf --version
```

That is enough for PPTX, PDF and SVG. PNG needs a few more packages. Ask the CLI which ones, and pass it the deck:

```sh
opf doctor deck.opf.json --format text
```

With a deck, doctor reports two things: whether each format is `ready`, and whether the fonts for the scripts the deck's text uses are installed (the line `Script fonts this deck needs`). Without a deck it reports general readiness only and says nothing about scripts, so a deck in Arabic, Hebrew, Thai or Chinese could still lack a font. This deck is Latin, which the bundled fonts cover, so you should see every format `ready`, `Script fonts this deck needs: all installed.` and `Every format is ready for this deck.` When a format or a script font is missing, doctor names the packages and prints the one install line to run. If it says the script fonts were `not checked` it gives the reason (for example, `@openpresentation/opf-render` is not installed); fix that and run doctor again. With `--format json` (the default) the same answer is `scriptFonts: { checked, missing, reason? }`.

To run the filled-in deck, get this folder from the repository (`docs/first-deck/`: `deck.opf.json` and `assets/roastery.svg`) and run the commands of steps 3 to 6 inside it. The image path in the deck is relative (`assets/roastery.svg`), so keep the two together. To start from the empty starter instead, go on with step 2 in a new folder.

## 2. Create the starter

```sh
opf create deck.opf.json --title "Harbor Light Coffee: Q4 update"
```

This writes the seven slides of the table above. `--title` names the deck and its cover slide; without it the cover says `Your title in two to five words`. The command refuses to replace an existing `deck.opf.json` unless you add `--force`, so in this folder, which already has the filled-in deck, skip this step or write to another name.

## 3. Validate

```sh
opf validate deck.opf.json --format text
```

Expected: `0 findings (0 errors, 0 warnings, 0 info)`. Validation checks the file and the layout estimate. It does not draw the slides, so look at the PNGs next.

## 4. Draw PNGs

```sh
opf convert deck.opf.json slides/deck.png
```

This writes `slides/deck-1.png` to `slides/deck-7.png`, one per slide. Open them and read every slide. This is OPF's own preview, not PowerPoint's.

## 5. Export PPTX

```sh
opf convert deck.opf.json deck.pptx
```

Add `--fail-on warning` to either `convert` command to make a warning stop the build.

## 6. Open it in PowerPoint or Keynote

- **PowerPoint:** double-click `deck.pptx`, or File > Open.
- **Keynote:** drag `deck.pptx` onto the Keynote icon, or File > Open. Keynote converts the file into its own format on open.

Compare each slide with its PNG. Line breaks should match. If the app asks about missing fonts, see "Fonts" below.

## 7. Replace the words and run it again

Edit `deck.opf.json`, then repeat steps 3 to 5. OPF stays the source of truth; the PPTX is an output. To patch from a script instead of an editor, see `opf edit --help`.

- **Words.** Every `title`, `subtitle`, `text` and list item of the starter is an instruction: write your own in its place, at about the same length. The starter holds 18 to 36 words a slide, which is what a designed slide carries.
- **Numbers and the chart.** The three `metric` values and the chart's `data` rows are stand-ins. Replace the values, labels and notes, and rewrite the chart's `alt` so it says what the new data shows.
- **A picture.** Slides 1, 2 and 3 have a `media` region that the starter leaves empty. One block fills it; this folder's deck does so on slide 3:

  ```json
  { "region": "media", "image": { "src": "assets/roastery.svg", "alt": "A sun rising over a harbor above a coffee cup." } }
  ```

  The text moves to one side and the picture fills the other to the slide's edges. On the cover you can also change the layout to `cover-split`, which stands the title in the middle of the solid side.
- **Slides.** Delete a slide you do not need, or copy one and give the copy a new `id`. `opf catalog layouts` lists the other layouts.

## Known limits

- **Text editing in PowerPoint and Keynote does not reflow.** The export writes one text box for each wrapped line, so the app breaks lines where the preview did. Typing inside a box works. Adding or lengthening text does not push words into the next line: it runs past the box or overlaps the line below. In this deck, slide 6's statement is two boxes. A title that wraps is several line boxes, not the Title placeholder. For bigger text changes, edit `deck.opf.json` and export again. An opt-in mode writes real paragraphs: `opf convert deck.opf.json deck.pptx --body-text native` (see [when to choose it](../cli.md#pptx-text-rr-88-rr-91)).
- **Fonts.** The `studio` theme uses Figtree, an open font. `opf convert` embeds the open fonts a deck names in the PPTX (`--embed-fonts open`, the default), so PowerPoint shows Figtree on a computer that does not have it. An application that does not use the embedded fonts substitutes another font, and lines can break differently: install Figtree on that computer. A licensed font is never embedded. The PNGs always use OPF's bundled copy.
- **No header, footer or page number.** The starter sets none, and no default theme adds one. When a deck needs them, set `design.footer` (for example `{ "end": { "text": "{{slide.number}} / {{deck.slideCount}}" } }`) and keep footers to a few words: one that would wrap onto more than two lines gets the `opf/furniture-wraps` warning.
- **Text size.** The theme and the layouts set every size; chart text is 15 pt. A run's own `fontSize` still wins when you want one piece larger or smaller. See the [content guide](../../skills/opf-author/references/content.md).
- **The picture is an SVG.** PPTX export includes it with a PNG fallback for apps that cannot draw SVG.
- **Not checked here:** the PPTX was converted and inspected with the workspace CLI. Open it in the app you use before you send it.
