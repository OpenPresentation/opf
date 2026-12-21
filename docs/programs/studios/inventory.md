# Studio inventory

Audit basis is the 17 schema files, all properties of the presentation, Slide, ContentPayload and Design, and 12 gallery directories at 61ab44bb7. Each name below is a route. Nested settings share their parent's editor and a deep link. A separate Studio earns a route when the result can be reused independently or needs a distinctive preview.

| Family | Studios | Scope |
| --- | --- | --- |
| Data visuals | chart-studio, table-studio, metric-studio | Chart types and mappings, error bars, axes, bands, highlights, offsets, table cells and scales, computed metrics, deltas and gauges |
| Relationships | diagram-studio, timeline-studio | Families, nodes, links, highlights and events |
| Structure | deck-studio, slide-studio, layout-studio, composition-studio, group-studio | Deck metadata and sections, slide types, notes, links, layout regions and previews, grids, placement, block sizes, distribution, tracks, rules and nested blocks |
| Design | theme-studio, color-scheme-studio, font-scheme-studio, typography-studio | Themes and slide overrides, variants, named roles, contrast, font pairs, script fallback, title, subtitle, tag, caption, rich runs and paragraph spacing |
| Decoration | surface-studio, background-studio, fill-studio, stroke-studio, effect-studio | Cards, radii, solid, gradient, image and pattern fills, borders, lines, arrowheads, shadow, reflection, glow, blur and opacity |
| Drawing | shape-studio, connector-studio, icon-studio, icon-set-studio | Presets and custom paths, adjustments, overlay shapes, anchors, connectors, marks, chips and icon sets |
| Content | text-studio, list-studio, quote-studio, code-studio | Text and links, list levels, markers, numbering, quotations and code blocks |
| Media | image-studio, video-studio, embed-studio, asset-studio | Fit, focus, crop, masks, placement, alt text, posters, supported embeds and portable asset bundles |
| Branding | furniture-studio, logo-studio, watermark-studio | Header, footer, numbering, organization identity and repeated marks |
| Data authoring | dataset-studio, data-source-studio, variable-studio, template-studio | Typed columns, queries, source attribution and versions, filters, bindings, limits, substitutions, translations and template inputs |
| Intent | narrative-studio, audience-studio, purpose-studio, tone-studio, language-studio, social-platform-studio, reference-studio | Beats and planning records, speaker links, language tags, citations and references with a consuming example |
| Portability | catalog-studio, export-studio | Catalog namespaces, custom records, missing dependencies, reader options, font embedding, import and round-trip comparison |

Catalog mapping is one to one by singular name except chart-types (chart-studio) and languages (language-studio uses a BCP-47 tag in the deck). Layout-preview-index belongs to layout-studio. Catalog-index and catalog-manifest belong to catalog-studio. Finding is the shared problems inspector. Extensions, IDs, dimensions, accessibility, filename, scalar types, enum values, tagged unions, ordering and validation constraints belong to their consumers. No standalone editor for an index, a diagnostic or a scalar. Re-audit new schema properties and catalog kinds during each bump.
