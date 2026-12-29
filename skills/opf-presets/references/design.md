# Catalog and design application

Direct local lookup:

```js
import { embed, validate, validateCatalogRecord } from '@openpresentation/opf';
import { gallery } from '@openpresentation/gallery';
const options = Object.keys(gallery.layouts).filter(id => id.includes('two-column'));
const font = gallery.fontSchemes.roboto;
const validation = validateCatalogRecord('layouts', publishedLayoutFile); // a record file with $schema and id
const report = validate(document, { catalogs: [gallery] });
const saved = embed(document, { catalogs: [gallery] }).document; // every record the deck uses, embedded
```

Check the record before copying its ID. A bare id resolves in `catalogs.custom`, then in the records embedded under `catalogs.default`, then in the catalog the host registered for its source (the first registered catalog when the document omits `default`); `name:id` resolves in that group, then in the catalog registered for its source. Nothing is fetched: a host registers catalogs with `{ catalogs }`, and a saved deck embeds what it uses.

Design example:

```json
{
  "design": {
    "theme": "studio",
    "fontScheme": "roboto",
    "colorScheme": {"id": "cool-horizon", "accent1": "#0F4C81"},
    "footer": {"start": {"text": "Working draft"}, "end": {"text": "{{slide.number}}"}}
  },
  "slides": [
    {"title": "Inherits shared design", "text": "The deck sets the base."},
    {"title": "A deliberate exception", "design": {"footer": "none"}, "text": "This slide suppresses the footer."}
  ]
}
```

### Light and dark: `design.variant` (from core 0.23.0)

A deck has one color scheme of twelve slots. A **variant** says which slot is the slide background and so which are the text and the card surface, the way PowerPoint's color map does; it never adds a second scheme. Use the string form first:

```json
{
  "design": { "variant": "light1" },
  "slides": [
    {"title": "Normal slide", "text": "Dark text on light1."},
    {"title": "Dark slide", "design": {"variant": "dark1"}, "text": "Light text on dark1; lines, chart gridlines and the code panel follow."},
    {"title": "Warm slide", "design": {"variant": "light2"}, "text": "light2 as the background."}
  ]
}
```

`variant` is `light1`, `light2`, `dark1` or `dark2` (the shorthand for `{ "background": "dark1" }`), or an accent `accent1` to `accent6` (the slide on that accent, with whichever of the light or dark text reads on it), on `design` and on `slides[n].design`; a slide's variant replaces the deck's. A layout record can name one too, above the deck's variant, or a value relative to the deck's tone: the default `section` is on `accent1`, `statement` and `quote` on `surface` (light2 on a light deck, dark2 on a dark one) and `cover` and `closing` on `brand` (dark2 with light text; dark1 where the deck is already on dark2); set the slide's own `design.variant` to keep such a slide on the deck's background. A fixed deck or theme background (a hex or `var:` color, a gradient, a pattern or a picture) beats the layout's variant: those slides keep the deck's photo or color, with text by its `tone` or luminance; a scheme-based one (none, a theme slot, a slot or role name such as `primary`) takes the layout's variant on top. The object form is only needed to reorder the accents: `{ "background": "light1", "accents": ["accent2", "accent1", "accent3", "accent4", "accent5", "accent6"] }` (a permutation of `accent1` to `accent6`; `primary`, `secondary`, `accent` and the chart series follow it). A theme-slot `design.background` (`"dark1"`) is the same shorthand. A solid hex background still decides light or dark by its luminance, and a picture or gradient background takes `"appearance": "dark"` or `"light"` (`{ "type": "image", "src": "asset:hero", "appearance": "dark" }`) to pick the map; without one it takes the deck's variant, else counts as light.

A theme record can list the variants it offers: `variants` is an array of `{ "id", "name", "variant" }`, where `variant` is a value of `design.variant`. The gallery's wave 1 themes each have four, named for their grounds: `studio` has `light`, `sand`, `accent` and `ink`; `night` has `dark`, `panel`, `light-break` and `light`; `gazette` has `light`, `cream`, `accent` and `moss`. The earlier themes `minimal` (a dark ground, Aptos), `classic` (light, Tenorite) and `bold` (light, burnt orange, Impact) are in the gallery beside them, with `light`, `light-alt`, `dark` and `dark-alt`. They are for pickers: read the entry, then write its `variant` into `design.variant` (or a slide's); the document keeps the value, not the entry id, and the engines read only `design.variant`. The gallery has no `dark` theme, so `design.theme: "dark"` is an unresolved reference; use the dark theme `night`, or a theme with a dark variant (`{"theme": "studio", "variant": "dark2"}`).

Every neutral follows the scheme through the variant: card and table borders, chart gridlines, axis lines and axis text (the text color at 20%, 15%, 25% and 65% over the background), the neutral metric trend, the code panel and its comments, and pie and treemap outlines are no longer fixed grays, so a dark slide gets light lines and a scheme with warm text gets warm lines. Set `design.variant` instead of hand-picking light and dark hex colors. Until 0.23.0 only the earlier behavior (luminance of the background, fixed slate lines) exists.

A header/footer zone lays its fields out side by side in one row, in the order `image`, `text`, `socials`, `date`, aligned to the zone's edge; `
` breaks lines inside a text. Logos live on the organization (`"organization": {"id": "acme", "name": "Acme", "logo": {"full": "./assets/acme-logo.svg", "icon": "./assets/acme-mark.svg"}}`, each shape a path or `{"onLight": ..., "onDark": ...}`); a zone places one with `"image": "var:organization.logo.icon"` (also `.wordmark`, `.stacked`, a bare `var:organization.logo` for the full logo, and `var:organization.<id>.logo` for a partner), and the onLight or onDark file is chosen per slide background. Covers draw the primary organization's full logo; `design.logo` is only an override (`"var:organization.beta.logo"`) or `"none"`. Generated values are variables in `text`, written in the order you want with `\n` between lines: `{{organization.name}}`, `{{speaker.name}}, {{speaker.role}}`, `{{slide.section}}`, `{{slide.number}} / {{deck.slideCount}}`, or any built-in such as `{{organization.tagline}}`. A `{{slide.number}}` in header or footer text exports as a native PowerPoint slide-number field; `{{deck.slideCount}}` is fixed text. There are no `organization`, `speaker`, `section` or `slideNumber` flags.

Theme defaults sit below explicit deck and slide design. A color- or font-scheme object's `id` resolves the base record before its other fields override it; `design.theme` is a reference string. Header/footer/watermark `"none"` differs from omission; set `"design": {"header": "none", "footer": "none"}` on a title slide to hide inherited furniture there. Header/footer zones write slide numbers as `text` (`"{{slide.number}} / {{deck.slideCount}}"`, `"A-{{slide.number}}"`) and take the date as `"date": true` or `"date": { "format": "MMM d, yyyy" }` (or `"yyyy-MM-dd"`). Use a fixed ISO date (`"date": { "value": "2026-04-23", "format": "MMM d, yyyy" }`) for packets and archives; `"date": true` is the live current date and needs the host's `date` option. A date and a slide number in one zone sit side by side; a row wider than its zone wraps its text. Dimensions accept presets or explicit inches; don't encode pixels as inches. Backgrounds can be theme slots, hex strings, image sources, or typed theme/solid/gradient/image/pattern objects. A picture background is `{"type":"image","src":"asset:hero","alt":"...","fit":"cover","focus":{"x":0.5,"y":0.7},"recolor":"grayscale","overlay":{"color":"dark1","opacity":0.4,"edge":"bottom"}}`, or the shorthand `"asset:hero"` (a source starting with `asset:`, `https://`, `data:`, `./` or `../` is a cover image; any other string that is not a slot or hex color is invalid). It fills the slide behind everything and never moves content; a picture that should push the content aside is an image block with `placement`. Without an `overlay`, core draws an automatic scrim behind text on the picture (the slide background color, a gradient from the edge the text is near or a band across it, at the lowest opacity that keeps the text at 4.5:1 over any picture); an overlay of your own replaces it and `"overlay": "none"` turns it off. Give a dark photo `"appearance": "dark"` so the text is light and the scrim dark. On a cover or section over a photo, core places the heading group where the measured picture is calm (top, middle or bottom, start or centered, else on the scrim or a start-side panel) and reports the candidates in `SlideComposition.pictureText`; set `"textPlacement"` on the background (`"top-start"`, `"middle-center"`, `"panel"`, ...) to choose one yourself.

That background flexibility applies to deck/slide design overrides. Catalog theme records use a slot of the color scheme, `"light1"`, `"light2"`, `"dark1"` or `"dark2"`, or `{ "color": "light2", "opacity": 0.8 }` to make it see-through. Keep a fixed hex background in an explicit `design.background` override. `validate` checks each embedded record against its companion schema; check a published record file with `validateCatalogRecord`.

`design.dimensions` takes a preset (`16:9`, `4:3`, `16:10`, the social-feed ratios `1:1`, `4:5` and `9:16`, `letter`, `a4`, and the aliases `widescreen` and `standard`) or custom inches. `design.watermark` is an image (`{"src":"asset:mark","opacity":0.08}`) or a text stamp (`{"text":"DRAFT","opacity":0.1}`): exactly one of `src` and `text`; the stamp is drawn centered and rotated 30 degrees counterclockwise in the heading font and the theme text color.

`design.list.bullet` is `character` (the default), `image` (the organization's icon logo) or `none`, or an object that styles the character bullet: `{"character": "▪", "color": "accent2", "size": 1.5}` (`size` in em of the text, 0.25 to 4). It exports as the paragraph's own bullet character, color and size. Pick a bullet character the text's font has (`▪`, `•`, `–`, `→` are in Aptos and its bundled replacement alike). Icon chips take `design.chip` (`shape`, a preset or `none`; `fill`, a solid color; `color`; `size` in reference pixels at a 720-pixel short edge; or `"none"`) on the theme, the deck, a layout record or a slide, field by field (slide first, then layout record, deck, theme), `chip` beside a slide's `icon` for its mark (a chip only when it sets a `shape`), and `chip` on a list, a group, an entry or a metric, the nearest winning field by field; leave them out for the theme's tinted circle. A theme or deck sets what every card looks like with `design.card` (`fill`, `stroke`, `radius` in reference pixels, `shadow` or `"none"`, `bar` (`edge`, `width`, `color`) or `"none"`, `padding`, `shape`, `adjust`, `opacity`, `variant`), field by field (slide first, then layout record, deck, theme), `padding` side by side; it styles `surface: "card"`, the cards of `design.surface: "card"` and `{ "preset": "card" }`, and turns no cards on. Leave `fill` out (the card neutral follows a dark slide) or name a scheme role: a hex fill is drawn as written on every slide.

Use font schemes for pair/role selection; load the actual font files separately. The core package contains font metadata, not every font binary. Rich text run overrides and schema-accepted design controls may exceed current SVG/PPTX visual coverage.

## Gallery reuse

With a compatible `opf-editor` build:

```js
import { loadOpfGallery, loadOpfGalleryItem } from '@openpresentation/opf-editor/galleries';
const gallery = await loadOpfGallery(registryUrl, {signal});
const chosen = gallery.items.find(item => item.id === desiredId);
if (!chosen) throw new Error('Requested example is absent from this registry');
const document = await loadOpfGalleryItem(chosen, {gallery: gallery.url, signal});
```

`registryUrl`, `signal`, and `desiredId` are host-provided. Custom registries can contain `items` with inline `opf` documents or `opfUrl` links. The helper supports PPTX.gallery descriptors, enforces size/origin boundaries, and requires browser CORS for remote requests. It does not scrape arbitrary HTML or fetch fonts or catalogs. Generic galleries should supply self-contained OPF, with every record embedded.

A local workspace snapshot and the public registry can differ. Preserve the selected source and its included records. Validate copied data against the installed OPF version before merging. Use transfer APIs (core `copySlides` carries the records, matching catalog groups by source) or a deliberate ID-remapping merge so imported assets, records and slide IDs cannot alter existing slide references.
