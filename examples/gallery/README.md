# OPF Example Gallery

This folder contains 100 generated example decks organized by scenario, and one hand-authored deck.

- `industries/`: vertical market and operating model examples.
- `business-functions/`: department and function-specific decks.
- `education/`: K-12, higher education, research, and workforce learning examples.
- `government/`: public-sector, civic, regulator, and public engagement examples.
- `presentation-types/`: common deck shapes such as pitches, QBRs, training, incident reviews, and reports.
- `international/`: region-specific examples, written in English and tagged with the English of their region (`en-JP`, `en-IN`, `en-BR`, `en-DE`, `en-AE`). The decks in other languages and scripts are the technical fixtures (`multilingual-slides`, `language-and-writing`, `localized-timeline`, `shape-overlays-rtl`).
- `design-and-media/`: design, media and data-storytelling scenarios.

The generated decks follow the [design standard](../../skills/opf-author/references/design-standard.md) (DD-13). Each names one of the three themes (`studio`, `night`, `gazette`, a third of the decks each) and a layout for every slide, and sets no other design key: no color, font, size, alignment, background, header or footer. A deck has 8 to 12 slides: a cover, one divider and a closing on the theme's deep and accent grounds, one statement or one quote, and content slides of at most 30 words that never repeat a layout back to back (figures, a chart that says one thing, a table or comparison, cards with icons, a sequence). The organizations, figures and quotations are fictional.

The decks carry no pictures yet. They ship in `@openpresentation/opf` and in the MCP server, and photographs would grow both; the picture layouts (`cover-split`, `section-picture`, `agenda-beside`, `hero`, `image-beside`, `image`) join the decks when the photo package is published. Until then the [showcase decks](../showcase/README.md) and the [slide-kind galleries](../kinds/README.md) show the themes with photographs. The format's other features (design overrides, custom catalogs, assets, video, code, furniture) are shown by the fixtures in `examples/technical/`.

One deck here is hand-authored rather than generated: `design-and-media/data-story-academy-corporate-programs.opf.json`, a 16-slide corporate programs deck for Data Story Academy (datastoryacademy.com). Its cover panels, squiggles, cards and lockup are the deck's own vector artwork, embedded as SVG assets, and it shows sections, speaker notes, highlighted charts and blocks in cells on image backgrounds. The generator leaves it alone, and `pnpm check:examples-convert` covers it like the generated decks.

Every generated deck validates with no warning (`opf validate --fail-on warning`; the generator refuses to write one that does not) and converts to PNG and PPTX with `opf convert` as it is; `pnpm check:examples-convert` keeps it so.
