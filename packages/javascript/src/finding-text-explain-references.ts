/**
 * The hand-written `fix` and example of the rest of the format rules, the references rules and the policy rule, for `explain`
 * (`finding-text-explain.ts`). Internal module.
 */
import { type ExplainDetail, ex } from "./finding-text-explain-util.js";

const NARRATIVE = { name: "Arc", beats: [{ id: "hook", name: "Hook" }, { id: "proof", name: "Proof" }] };
const GALLERY_LAYOUT = { name: "Mine", regions: [{ name: "title" }] };
const DATA = { columns: ["Quarter", "Revenue"], rows: [["Q1", 12]] };
const ICON_SET = { name: "Brand", license: "MIT", copyright: "Copyright (c) 2026 Example", viewBox: [0, 0, 24, 24], style: "stroke", icons: { star: "M12 3l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6L3 10l6-1z" } };

export const REFERENCES_EXPLAIN: Readonly<Record<string, ExplainDetail>> = {
  "opf/run-color-unrecognized": ex(
    "Write a hex color (`#1F4E79`), a color scheme name (`accent1`, `text`) or a `var:` reference to a declared color variable.",
    { title: "Results", text: [{ text: "Up", color: "accnt1" }] },
    { title: "Results", text: [{ text: "Up", color: "accent1" }] },
  ),
  "opf/numbering-start-ignored": ex(
    "Add `numbering` to the list, or remove `start`. A start number only matters on a numbered list.",
    { title: "Steps", list: [{ text: "Third step", start: 3 }] },
    { title: "Steps", numbering: "decimal", list: [{ text: "Third step", start: 3 }] },
  ),
  "opf/anchor-ignored": ex(
    "Remove `placement` to place the picture in its cell with `anchor`, or remove `anchor` to keep the bleed. `placement` takes the picture out of the cells. A shape block whose box fills its cell has no room to move: give it a `size` or an `aspectRatio`, or place its text up or down inside the shape with `verticalAlign`.",
    { title: "Team", blocks: [{ image: { src: "https://example.com/team.jpg", alt: "The team", placement: { edge: "start" } }, anchor: { y: "middle" } }, { text: "Ten people, three sites." }] },
    { title: "Team", blocks: [{ image: { src: "https://example.com/team.jpg", alt: "The team", placement: { edge: "start" } } }, { text: "Ten people, three sites." }] },
  ),
  "opf/distribute-ignored": ex(
    "Remove `weights` (or use a column or a single row instead of a grid) so `distribute` can place the space the blocks do not need, or remove `distribute`.",
    { title: "Steps", composition: { mode: "column", weights: [1, 2], distribute: "between" }, blocks: [{ text: "First step" }, { text: "Second step" }] },
    { title: "Steps", composition: { mode: "column", distribute: "between" }, blocks: [{ text: "First step" }, { text: "Second step" }] },
  ),
  "opf/tracks-ignored": ex(
    "Put each card's blocks in a group (a block with `blocks`) so shared tracks can line them up, or remove `tracks`.",
    { title: "Plans", composition: { mode: "row", tracks: "shared" }, blocks: [{ text: "Starter" }, { text: "Team" }] },
    { title: "Plans", composition: { mode: "row", tracks: "shared" }, blocks: [{ blocks: [{ text: "Starter" }, { text: "Two seats." }] }, { blocks: [{ text: "Team" }, { text: "Ten seats." }] }] },
  ),
  "opf/slide-size-out-of-range": ex(
    "Use a custom `widthInches` and `heightInches` between 1 and 56, or a preset size.",
    { design: { dimensions: { widthInches: 0.5, heightInches: 60 } }, slides: [{ title: "Poster" }] },
    { design: { dimensions: { widthInches: 13.333, heightInches: 7.5 } }, slides: [{ title: "Poster" }] },
  ),
  "opf/newer-version": ex(
    "Open the file with a tool for the version it names in `opf`. A tool of an earlier version draws the rest and keeps the new part in the file.",
    { opf: "1.99", slides: [{ title: "Welcome", somethingNew: true }] },
    { slides: [{ title: "Welcome" }] },
  ),
  "opf/unsupported-version": ex(
    "Open the file with a tool for the version it names in `opf`.",
    { opf: "2.0", slides: [{ title: "Welcome" }] },
    { opf: "1.0", slides: [{ title: "Welcome" }] },
  ),
  "opf/undeclared-catalog": ex(
    "Declare the catalog group under `catalogs` (with its source), or write the reference without the group prefix.",
    { slides: [{ title: "Welcome", layout: "acme:hero" }] },
    { slides: [{ title: "Welcome", layout: "hero" }] },
  ),
  "opf/asset-reference": ex(
    "Add the asset to `assets` under that id, or name an asset that exists. External files and URLs are never fetched.",
    { assets: { logo: { src: "https://example.com/logo.png", alt: "Acme logo" } }, slides: [{ title: "Welcome", image: "asset:lgog" }] },
    { assets: { logo: { src: "https://example.com/logo.png", alt: "Acme logo" } }, slides: [{ title: "Welcome", image: "asset:logo" }] },
  ),
  "opf/asset-cycle": ex(
    "Give one asset in the loop a real source (an https:// address or embedded data) instead of an `asset:` reference to the next one.",
    { assets: { a: "asset:b", b: "asset:a" }, slides: [{ title: "Welcome", image: "asset:a" }] },
    { assets: { a: "asset:b", b: { src: "https://example.com/b.png", alt: "Team" } }, slides: [{ title: "Welcome", image: "asset:a" }] },
  ),
  "opf/asset-drawing": ex(
    "Write each color of the drawing as a scheme color, such as `var(--accent1)`, and draw it with paths, rectangles and linear gradients only. Without that the asset's `src` is drawn, in its own colors.",
    { slides: [{ title: "Welcome", design: { background: "asset:waves" } }], assets: { waves: { src: "https://example.com/waves.svg", drawing: { light: '<svg viewBox="0 0 1600 900"><path d="M0 800H1600V900H0Z" fill="#0B7285"/></svg>' } } } },
    { slides: [{ title: "Welcome", design: { background: "asset:waves" } }], assets: { waves: { src: "https://example.com/waves.svg", drawing: { light: '<svg viewBox="0 0 1600 900"><path d="M0 800H1600V900H0Z" fill="var(--accent1)"/></svg>' } } } },
  ),
  "opf/embedded-data-inline": ex(
    "Write the embedded file once in `assets`, as the last key of the document, and name it `asset:<id>` where it is used. `opf fix` does it for the whole deck.",
    { slides: [{ title: "Welcome", image: { src: "data:image/png;base64,iVBORw0KGgo... (thousands of characters)", alt: "The team at work" } }] },
    { slides: [{ title: "Welcome", image: { src: "asset:team-work", alt: "The team at work" } }], assets: { "team-work": { src: "data:image/png;base64,iVBORw0KGgo... (thousands of characters)" } } },
  ),
  "opf/assets-not-last": ex(
    "Move `assets` after every other key of the document. `opf fix` and `opf format` do it.",
    { assets: { logo: "./logo.png" }, slides: [{ title: "Welcome", image: "asset:logo" }] },
    { slides: [{ title: "Welcome", image: "asset:logo" }], assets: { logo: "./logo.png" } },
  ),
  "opf/catalog-record": ex(
    "Fix the record the way the message says (it names the field and what it should be). References to an invalid record are reported too until it is valid.",
    { catalogs: { custom: { themes: { mine: { name: "Mine", background: 12 } } } }, slides: [{ title: "Welcome" }] },
    { catalogs: { custom: { themes: { mine: { name: "Mine", background: "dark1" } } } }, slides: [{ title: "Welcome" }] },
  ),
  "opf/layout-template": ex(
    "Correct the region list: 1 to 12 entries, a `direction` of `row` or `column`, and numeric sizes above 0 (or `auto` only in a column). Region lists nest at most four levels: the record's own list is level 1, so splits nest at most three deep.",
    { catalogs: { custom: { layouts: { mine: { name: "Mine", direction: "row", regions: [{ name: "title" }, { name: "a", accepts: ["text"], size: "auto" }, { name: "b", accepts: ["text"] }] } } } }, slides: [{ title: "Welcome", layout: "mine" }] },
    { catalogs: { custom: { layouts: { mine: { name: "Mine", regions: [{ name: "title" }, { name: "a", accepts: ["text"], size: "auto" }, { name: "b", accepts: ["text"] }] } } } }, slides: [{ title: "Welcome", layout: "mine" }] },
  ),
  "opf/layout-region": ex(
    "Name each body region with a unique lowercase id that is not reserved (`title`, `subtitle`, `tag`, `auto`, `start`, `center`, `end`, `top`, `middle`, `bottom`), and give it something to accept.",
    { catalogs: { custom: { layouts: { mine: { name: "Mine", regions: [{ name: "title" }, { name: "start", accepts: ["text"] }] } } } }, slides: [{ title: "Welcome", layout: "mine" }] },
    { catalogs: { custom: { layouts: { mine: { name: "Mine", regions: [{ name: "title" }, { name: "body", accepts: ["text"] }] } } } }, slides: [{ title: "Welcome", layout: "mine" }] },
  ),
  "opf/unresolved-reference": ex(
    "Choose an id the catalog has (the finding names a near miss when there is one, and where the ids are listed), embed the record under `catalogs.custom`, register the catalog that defines it, or remove the reference.",
    { slides: [{ title: "Pillars", layout: "pilars" }] },
    { slides: [{ title: "Pillars", layout: "pillars" }] },
  ),
  "opf/catalog-record-not-in-source": ex(
    "Move the record to `catalogs.custom` (and drop the group prefix from its references), or use an id the catalog publishes.",
    { catalogs: { default: { source: "https://www.pptx.gallery", layouts: { "my-special": GALLERY_LAYOUT } } }, slides: [{ title: "Welcome", layout: "my-special" }] },
    { catalogs: { custom: { layouts: { "my-special": GALLERY_LAYOUT } } }, slides: [{ title: "Welcome", layout: "my-special" }] },
  ),
  "opf/chip-unused": ex(
    "Add an `icon` to the entries, the metric or the group the look should style, or remove it. A look with no icon under it draws nothing.",
    { catalogs: { custom: { iconSets: { brand: ICON_SET } } }, slides: [{ title: "Why us", blocks: [{ list: ["Rated first", "Ships daily"], icon: { chip: { shape: "roundedRectangle" } } }] }] },
    { catalogs: { custom: { iconSets: { brand: ICON_SET } } }, slides: [{ title: "Why us", blocks: [{ list: [{ text: "Rated first", icon: "brand:star" }, "Ships daily"], icon: { chip: { shape: "roundedRectangle" } } }] }] },
  ),
  "opf/unused-reference": ex(
    "Cite the reference from a text, bullet or list item, or remove it. Nothing is drawn for a reference nobody cites.",
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", text: "Up 12%" }] },
    { references: [{ id: "gartner", text: "Gartner, 2026" }], slides: [{ title: "Market", text: [{ text: "Up 12%", cite: "gartner" }] }] },
  ),
  "opf/icon-unknown": ex(
    "Use an icon the set has (search_icons finds names by keyword), add the name to the deck's `icons`, or remove the icon.",
    { catalogs: { custom: { iconSets: { brand: ICON_SET } } }, slides: [{ title: "Why us", list: [{ text: "Rated first", icon: "brand:stra" }] }] },
    { catalogs: { custom: { iconSets: { brand: ICON_SET } } }, slides: [{ title: "Why us", list: [{ text: "Rated first", icon: "brand:star" }] }] },
  ),
  "opf/icon-invalid": ex(
    "Keep only shapes in the icon's SVG, with no script, event handler, external reference or raster.",
    { icons: { mark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><image href="https://example.com/a.png" width="24" height="24"/></svg>' }, slides: [{ title: "Why us", list: [{ text: "Rated first", icon: "mark" }] }] },
    { icons: { mark: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M4 12l5 5L20 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>' }, slides: [{ title: "Why us", list: [{ text: "Rated first", icon: "mark" }] }] },
  ),
  "opf/unused-dataset": ex(
    "Point a chart or table at the dataset with `data: { dataset }`, or remove it.",
    { datasets: { sales: DATA }, slides: [{ title: "Revenue", text: "Up 12%" }] },
    { datasets: { sales: DATA }, slides: [{ title: "Revenue", chart: { type: "column", alt: "Revenue", data: { dataset: "sales" } } }] },
  ),
  "opf/extends-chain": ex(
    "Name a record that does not build on this one. To change a default record under its own id, write `default:` before it.",
    { design: { theme: "acme" }, slides: [{ title: "Results" }], catalogs: { custom: { themes: { acme: { name: "Acme", extends: "acme-dark" }, "acme-dark": { name: "Acme dark", extends: "acme" } } } } },
    { design: { theme: "acme" }, slides: [{ title: "Results" }], catalogs: { custom: { themes: { acme: { name: "Acme", colorScheme: "studio" }, "acme-dark": { name: "Acme dark", extends: "acme" } } } } },
  ),
  "opf/comment-target-unknown": ex(
    "Change `block` or `slide` to an id the document has, or remove it to make the comment about the whole deck.",
    { slides: [{ title: "Results", blocks: [{ id: "pass", text: "94% of the tests pass." }] }], comments: [{ block: "pas", author: "Dana", text: "Where does 94% come from?" }] },
    { slides: [{ title: "Results", blocks: [{ id: "pass", text: "94% of the tests pass." }] }], comments: [{ block: "pass", author: "Dana", text: "Where does 94% come from?" }] },
  ),
  "opf/unknown-beat": ex(
    "Use one of the narrative's beat ids, add the beat to the narrative record, or remove the `beat` link.",
    { narrative: "arc", catalogs: { custom: { narratives: { arc: NARRATIVE } } }, slides: [{ title: "Intro", beat: "intro" }] },
    { narrative: "arc", catalogs: { custom: { narratives: { arc: NARRATIVE } } }, slides: [{ title: "Intro", beat: "hook" }] },
  ),
  "opf/slide-theme-dimensions": ex(
    "Set `design.dimensions` on the deck, or give every slide's theme the same dimensions. A PPTX has one slide size.",
    { design: { theme: "night" }, catalogs: { custom: { themes: { "wide-a4": { name: "A4", dimensions: "a4" } } } }, slides: [{ title: "Letter", design: { theme: "wide-a4" } }] },
    { design: { theme: "night", dimensions: "a4" }, catalogs: { custom: { themes: { "wide-a4": { name: "A4", dimensions: "a4" } } } }, slides: [{ title: "Letter", design: { theme: "wide-a4" } }] },
  ),
  "opf/variable-unknown": ex(
    "Declare the variable under `variables`, correct the name, or write `\\{{` for literal braces.",
    { variables: { name: { type: "text", value: "Acme" } }, slides: [{ title: "Hello {{nmae}}" }] },
    { variables: { name: { type: "text", value: "Acme" } }, slides: [{ title: "Hello {{name}}" }] },
  ),
  "opf/variable-unknown-value": ex(
    "Declare the variable the value belongs to under `variables`, or drop the value. The values are what a host passes when it fills the deck (`validate` option `values`, `opf fill`); one for an undeclared variable is ignored.",
    { values: { name: "Acme", nope: 1 } },
    { values: { name: "Acme" } },
  ),
  "opf/variable-unused": ex(
    "Use the variable as `{{id}}` or `var:id` where it belongs, or remove its declaration.",
    { variables: { client: { type: "text", value: "Acme" } }, slides: [{ title: "Proposal" }] },
    { variables: { client: { type: "text", value: "Acme" } }, slides: [{ title: "Proposal for {{client}}" }] },
  ),
  "opf/variable-translation-duplicate": ex(
    "Keep one key per language: tags compare without regard to case, so 'de-AT' and 'de-at' are the same language and only the first is drawn.",
    { language: "de", variables: { cta: { type: "text", value: "Book", translations: { "de-AT": { value: "Buchen" }, "de-at": { value: "Bestellen" } } } }, slides: [{ title: "{{cta}}" }] },
    { language: "de", variables: { cta: { type: "text", value: "Book", translations: { "de-AT": { value: "Buchen" } } } }, slides: [{ title: "{{cta}}" }] },
  ),
  "opf/variable-translation-unused": ex(
    "Declare the language that selects the translation ('language' on the deck or a slide), or remove it. A language read from the text does not select a translation.",
    { variables: { cta: { type: "text", value: "Book", translations: { de: { value: "Buchen" } } } }, slides: [{ title: "{{cta}}" }] },
    { language: "de", variables: { cta: { type: "text", value: "Book", translations: { de: { value: "Buchen" } } } }, slides: [{ title: "{{cta}}" }] },
  ),
  "opf/variable-reference-unknown": ex(
    "Declare the color variable under `variables`, or use another color. Until then a default color is drawn.",
    { slides: [{ title: "Results", text: [{ text: "Up", color: "var:brand" }] }] },
    { variables: { brand: { type: "color", value: "#1F4E79" } }, slides: [{ title: "Results", text: [{ text: "Up", color: "var:brand" }] }] },
  ),
  "opf/contract": ex(
    "Change the value to one the host's policy allows (the finding lists them), or ask the host to widen the policy.",
    { slides: [{ title: "Welcome", layout: "cover" }] },
    { slides: [{ title: "Welcome", layout: "text" }] },
  ),
};
