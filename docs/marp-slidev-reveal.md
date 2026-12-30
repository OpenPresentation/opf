# Marp, Slidev and reveal.js decks

OPF opens and saves the decks of three slide tools: [Marp](https://marp.app) and [Slidev](https://sli.dev), whose decks are Markdown, and [reveal.js](https://revealjs.com), whose deck is a web page.

```sh
opf convert deck.opf.json talk.marp.md
opf convert deck.opf.json talk.slidev.md
opf convert deck.opf.json talk.reveal.html
opf convert talk.marp.md deck.opf.json
```

```js
import { convert, open } from "@openpresentation/opf";

await convert("deck.opf.json", "talk.marp.md");
const deck = await open("talk.marp.md");
```

The name says which tool a file is for: `.marp.md`, `.slidev.md` and `.reveal.html`. A plain `.md` or `.html` name works with `--to marp|slidev|reveal` and `--from marp|slidev|reveal` (`format` and `from` in Node). A Markdown file whose front matter has `marp: true` is a Marp deck without either; `--from md` reads it as [OPF Markdown](markdown.md) all the same.

## Saving

The saved deck looks like OPF's own drawing of the slides: the same sizes, colors, typefaces and places.

- **Words stay words.** Titles, text, lists, tables, quotes, numbers and code are ordinary Markdown (or HTML in reveal.js) that you edit in the tool. One style sheet holds the look.
- **Charts, diagrams, timelines and shapes are pictures** (SVG files). None of the three tools can edit an OPF chart.
- **[Equations](math.md)** are `$…$` in Marp and Slidev, which set them themselves. In reveal.js they are drawn.
- **Files stand beside the deck.** Pictures, clips and the open typefaces go into a folder named after the tool: `talk.marp-media/`, `talk.reveal-media/`, and for Slidev `public/talk.slidev-media/`. Move them together with the deck. `--embed-fonts none` (`embedFonts: "none"`) leaves the typefaces out.
- **A live web page needs a connection.** In Slidev and reveal.js an `embed` is the page itself in a frame, so it stays empty offline or when the site does not allow frames. Marp has no frames and shows the picture or the card.
- **[Click animations](reveals.md)** are the tool's own: `v-click` and `v-clicks` in Slidev, `fragment` in reveal.js, and in Marp a list written with `*` or an element with `data-marpit-fragment`. Marp shows one part for each click, in the order of the page; a slide that needs more shows everything at once, and `reveal-at-once` says so.
- **Speaker notes, transitions, hidden slides, links between slides, headers, footers and slide numbers** are written as each tool has them. Marp cannot hide a slide, so a hidden slide is kept in the front matter and not shown.
- **Nothing is lost.** What a tool has no place for is kept as data in the front matter and in comments (Marp, Slidev) or attributes (reveal.js), so opening the file gives the same deck back. Change the words in the file, and the changed words come back in the same design. `not-kept` names what would not come back.

### Showing the deck

| Tool | Show it with | Good to know |
| --- | --- | --- |
| Marp | `marp talk.marp.md --allow-local-files --html`, or the Marp extension of VS Code | A page size other than 16:9 or 4:3 needs the theme file written beside the deck: end the command with `--theme-set talk.marp-media/theme.css` (`theme-file` says so). |
| Slidev | `slidev talk.slidev.md` in a folder with Slidev installed | The look is in `style.css` beside the deck. Slidev reads one `style.css` for each folder, so give each deck a folder of its own. |
| reveal.js | Open `talk.reveal.html` in a browser | It loads reveal.js 6.0.2 from the jsDelivr network, each file checked by its hash. `--reveal-path reveal.js/dist` (`revealPath`) names a copy of your own, and the page then needs no network. |

## Opening

A deck written by hand opens as an ordinary OPF deck: slides, titles, lists, tables, quotes, code, pictures, clips, columns, notes, transitions, links, backgrounds, headers, footers and page numbers. Each tool's own themes set the colors and typefaces, and so do colors in the front matter and in style sheets inside the file. Markdown pages of reveal.js (`data-markdown`) and nested, vertical slides open too, the vertical ones one after the other.

Findings say what has no OPF form, each with its line: scripts, components that draw something, and slides kept in another file (`left-out`). Words that the tool shows click by click become a [`reveal`](reveals.md). What goes away or stands out on a click is there from the start, and Slidev's `magic-move` shows its last step. Nothing is downloaded and no code in the file is run.

## In a browser or a worker

Each tool has a module of its own that works on text, without Node:

```js
import { fromMarp, toMarp } from "@openpresentation/opf/marp";
import { fromSlidev, toSlidev } from "@openpresentation/opf/slidev";
import { fromReveal, toReveal } from "@openpresentation/opf/reveal";
import * as renderer from "@openpresentation/opf-render";

const { presentation, valid, findings } = fromMarp(markdown);
const { text, files, lossless, loss } = toMarp(presentation, { renderer, drawing: { fonts }, name: "talk" });
```

`from…` needs no other package. `to…` draws the slides with the renderer you pass; `drawing` takes the options of its `drawSlide`, such as `fonts` (what `loadFonts()` returns), `catalogs` and `imageResolver`. `files` lists what belongs beside the deck, each with its `name` (a path from the deck), `type` and `bytes`. `toReveal` also takes `revealPath`.
