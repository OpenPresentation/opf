# Studio inventory

The latest audit covers 17 schema files, 195 named definitions, 147 properties across four main objects and 12 gallery directories. Each of the 47 routes below serves a reusable object or a distinct preview. Nested settings share their parent’s editor.

| Family | Studios | Scope |
| --- | --- | --- |
| Data visuals | chart-studio, table-studio, metric-studio | Chart types and mappings, error bars, axes, bands, highlights, offsets, table cells and scales, computed metrics, deltas and gauges |
| Relationships | diagram-studio, timeline-studio | Families, nodes, links, highlights and events |
| Structure | deck-studio, slide-studio, layout-studio, composition-studio, group-studio | Deck metadata and sections, slide types, notes, links, slide timing and transitions, layout regions and previews, grids, placement, block sizes, distribution, tracks, rules and nested blocks |
| Design | theme-studio, color-scheme-studio, font-scheme-studio, typography-studio | Themes and slide overrides, variants, named roles, contrast, font pairs, script fallback, title, subtitle, tag, caption, rich runs and paragraph spacing |
| Decoration | surface-studio, background-studio, fill-studio, stroke-studio, effect-studio | Cards, radii, solid, gradient, image and pattern fills, borders, lines, arrowheads, shadow, reflection, glow, blur and opacity |
| Drawing | shape-studio, connector-studio, icon-studio, icon-set-studio | Presets and custom paths, adjustments, overlay shapes, shapes behind every slide, anchors, connectors, marks, chips and icon sets |
| Content | text-studio, list-studio, quote-studio, code-studio | Text and links, list levels, markers, numbering, quotations and code blocks |
| Media | image-studio, video-studio, embed-studio, asset-studio | Fit, focus, crop, masks, placement, alt text, clip playback, switchable views, posters, supported embeds, 3D model files and portable asset bundles |
| Branding | furniture-studio, logo-studio, watermark-studio | Header, footer, numbering, organization identity and repeated marks |
| Data authoring | dataset-studio, data-source-studio, variable-studio, template-studio | Typed columns, queries, source attribution and versions, filters, bindings, limits, substitutions, translations and template inputs |
| Intent | narrative-studio, audience-studio, purpose-studio, tone-studio, language-studio, social-platform-studio, reference-studio | Beats and planning records, speaker links, language tags, citations and references with a consuming example |
| Portability | catalog-studio, export-studio | Catalog namespaces, custom records, missing dependencies, reader options, font embedding, import and round-trip comparison |

Catalog mapping is one to one by singular name except chart-types (chart-studio) and languages (language-studio uses a BCP-47 tag in the deck). Layout-preview-index belongs to layout-studio. Catalog-index and catalog-manifest belong to catalog-studio. Finding is the shared problems inspector. Extensions, IDs, dimensions, accessibility, filename, scalar types, enum values, tagged unions, ordering and validation constraints belong to their consumers. No standalone editor for an index, a diagnostic or a scalar. Re-audit new schema properties and catalog kinds during each bump.

## Schema ownership

Use these tables to find the primary editor for a field. A setting can affect several Studios. For instance, a shape owns its alternative text, Stroke Studio covers a border shared with images, and the chart legend uses typography settings. The assignment identifies where to teach a setting. It does not promise a dedicated visual control or identical output across engines.

Export Studio handles the exporter and reader options outside the presentation schema. The shared inspector handles findings. Template Studio owns the root template field. Nested definitions follow their consuming editor, including scalar types. The schema file table omits the common `.schema.json` suffix.

The [inventory test](../../../packages/editor/test/studio-inventory.mjs) compares the route list with the shared editor registry and checks every row against the workspace schema and gallery. When a new field appears, assign it here and review its editing, rendering and export behavior.

### Presentation

| Studio | Property |
| --- | --- |
| asset-studio | `assets` |
| audience-studio | `audience` |
| catalog-studio | `catalogs` |
| data-source-studio | `datasources` |
| dataset-studio | `datasets` |
| deck-studio | `$schema`, `opf`, `id`, `name`, `description`, `filename`, `organization`, `speaker`, `author`, `takeaway`, `duration`, `keywords`, `design`, `slides`, `comments`, `locked`, `extensions` |
| icon-set-studio | `icons` |
| language-studio | `language` |
| narrative-studio | `narrative` |
| purpose-studio | `purpose` |
| reference-studio | `references` |
| template-studio | `template`, `version`, `madeFrom` |
| tone-studio | `tone` |
| variable-studio | `variables` |

### Slide

| Studio | Property |
| --- | --- |
| asset-studio | `model` |
| chart-studio | `chart` |
| code-studio | `code` |
| composition-studio | `composition` |
| diagram-studio | `diagram` |
| embed-studio | `embed` |
| group-studio | `blocks` |
| icon-studio | `icon` |
| image-studio | `image` |
| language-studio | `language` |
| layout-studio | `layout` |
| list-studio | `list`, `bullets`, `numbering` |
| metric-studio | `metric` |
| narrative-studio | `beat` |
| quote-studio | `quote` |
| shape-studio | `shapes` |
| slide-studio | `id`, `type`, `notes`, `section`, `hidden`, `reveal`, `locked`, `extensions` |
| table-studio | `table` |
| text-studio | `text`, `math` |
| theme-studio | `design` |
| timeline-studio | `timeline` |
| typography-studio | `title`, `subtitle`, `tag`, `caption` |
| video-studio | `video`, `views` |

### Design

| Studio | Property |
| --- | --- |
| background-studio | `background` |
| color-scheme-studio | `colorScheme` |
| deck-studio | `dimensions` |
| font-scheme-studio | `fontScheme` |
| furniture-studio | `header`, `footer` |
| icon-studio | `icon` |
| image-studio | `image` |
| layout-studio | `mirror` |
| list-studio | `list` |
| logo-studio | `logo` |
| shape-studio | `decoration` |
| slide-studio | `advance`, `transition` |
| surface-studio | `surface`, `card` |
| table-studio | `table` |
| theme-studio | `theme`, `variant` |
| timeline-studio | `timeline` |
| typography-studio | `title`, `titleSlide`, `subtitle`, `align`, `tag` |
| watermark-studio | `watermark` |

### ContentPayload

| Studio | Property |
| --- | --- |
| asset-studio | `model` |
| chart-studio | `chart` |
| code-studio | `code` |
| composition-studio | `region`, `size`, `align`, `anchor`, `composition`, `rule` |
| diagram-studio | `diagram` |
| embed-studio | `embed` |
| group-studio | `id`, `extensions`, `type`, `blocks` |
| icon-studio | `icon` |
| image-studio | `image` |
| list-studio | `list`, `bullets`, `numbering`, `columns` |
| metric-studio | `metric` |
| quote-studio | `quote` |
| shape-studio | `shape`, `hidden`, `reveal`, `locked` |
| surface-studio | `surface` |
| table-studio | `table` |
| text-studio | `text`, `math` |
| timeline-studio | `timeline` |
| typography-studio | `caption`, `fontWeight`, `letterSpacing`, `caps`, `lineHeight`, `paragraphSpacing` |
| video-studio | `video`, `views` |

### $defs

| Studio | Definition |
| --- | --- |
| asset-studio | `Assets`, `Asset`, `ModelPayload`, `ModelView` |
| audience-studio | `Audience` |
| background-studio | `BackgroundShortcut`, `Background`, `ColorBackground`, `GradientBackground`, `ImageBackground`, `BackgroundImage`, `PatternBackground` |
| catalog-studio | `Catalogs`, `CatalogGroup`, `CatalogSource`, `CatalogRecords`, `CatalogReference` |
| chart-studio | `ChartLineStroke`, `ChartReferenceLine`, `ChartBand`, `Chart`, `ChartErrorBars`, `ChartErrorAmount`, `ChartHighlight`, `ChartDataLabels`, `ChartData`, `ChartMapping`, `ChartDataCell`, `ChartBars`, `ChartSlices`, `ChartPictogram`, `ChartAxes`, `ChartAxis`, `ChartSeries`, `ChartQuadrants`, `ChartComparison` |
| code-studio | `Code` |
| color-scheme-studio | `ColorScheme`, `NamedColorValue`, `SlotOrRoleName`, `NamedColorName`, `HexColor`, `ColorRef`, `ColorTransform`, `SchemeColorName` |
| composition-studio | `Padding`, `BlockSize`, `BlockRule`, `CompositionPadding`, `Composition`, `Anchor`, `BlockDistribute`, `BlockTracks`, `SlideReveal`, `BlockReveal`, `RevealBy`, `RevealEffect` |
| connector-studio | `Connector`, `ConnectorEnd` |
| data-source-studio | `DataSourceId`, `DataSource`, `DataSources`, `DataSourceChoice`, `DataQuery`, `DataRetrieved`, `DataVersion`, `DataSha256`, `DataGenerator` |
| dataset-studio | `DataColumn`, `DatasetColumn`, `DatasetId`, `DatasetFields`, `Datasets`, `Dataset`, `DatasetRef`, `DataCondition`, `DataFilter`, `DataLink` |
| deck-studio | `Organization`, `Speaker`, `Comment`, `CommentReply`, `Locked`, `DimensionPreset`, `Dimensions`, `FiniteNumber` |
| diagram-studio | `Diagram`, `DiagramHighlight` |
| effect-studio | `Shadow`, `InnerShadow`, `Glow`, `Reflection` |
| embed-studio | `EmbedUrl`, `EmbedPayload` |
| fill-studio | `Gradient`, `Pattern`, `ShapeFill` |
| font-scheme-studio | `FontScheme` |
| furniture-studio | `HeaderFooter`, `HeaderFooterItem`, `HeaderFooterStyle` |
| group-studio | `ContentPayload` |
| icon-studio | `IconLookBlockOption`, `IconReference`, `IconStyle`, `Icon`, `NamedIcon`, `DesignIcon`, `ShapeIcon`, `MarkReference`, `MarkIcon`, `Chip`, `ChipStyle` |
| icon-set-studio | `Icons` |
| image-studio | `ImagePayload`, `Picture`, `PlainImage`, `OverlayImage`, `ImageCallout`, `ImageSource`, `ImageFocus`, `Overlay`, `ImagePlacement`, `ImageRecolor`, `DesignImage` |
| language-studio | `Language`, `LanguageTag` |
| list-studio | `ListItem`, `BulletItem`, `NumberingStyle`, `Numbering`, `NumberingSpec`, `ListBullet`, `DesignList`, `ListBulletStyle` |
| logo-studio | `OrganizationLogo`, `LogoSource` |
| metric-studio | `Metric`, `MetricGauge`, `MetricData`, `MetricDelta` |
| purpose-studio | `Purpose` |
| quote-studio | `Quote` |
| reference-studio | `Reference` |
| shape-studio | `ShapePreset`, `Shape`, `ShapePayload`, `FrameShape`, `ShapePath`, `ShapeAdjust`, `OverlayShape`, `DecorationShape`, `OverlayAnchor`, `ImageOrShapeBlockOption`, `ShapeBlockOption` |
| slide-studio | `Slide`, `Advance`, `Transition` |
| social-platform-studio | `Socials` |
| stroke-studio | `Stroke`, `Arrowhead`, `Line` |
| surface-studio | `Surface`, `SurfaceStyle`, `SurfaceImage`, `CardStyle`, `SurfaceRadius`, `SurfaceRadiusRule`, `SurfaceShadow`, `SurfaceBar`, `SurfaceBarRule` |
| table-studio | `Table`, `TableColorScale`, `TableRow`, `TableCell`, `TableCellValue`, `StyledTableCell`, `TableCellStyle`, `TableCellBorder`, `TableCellIcon`, `TableStyle`, `TableStylePreset`, `TableSectionStyle` |
| text-studio | `TextBlockOption`, `TextRun`, `Equation` |
| theme-studio | `Design`, `SlideDesign`, `ColorVariantSlot`, `ColorVariant`, `ThemeBackgroundSlot` |
| timeline-studio | `Timeline`, `TimelineEvent`, `TimelineStyle`, `TimelineMarker`, `DesignTimeline` |
| tone-studio | `Tone` |
| typography-studio | `TextSpacingOption`, `TextAlignBlockOption`, `FontWeight`, `LetterSpacing`, `TextCaps`, `LineHeight`, `ParagraphSpacing`, `TitleStyle`, `TitleSlideTitleStyle`, `TitlePosition`, `TitleSlideStyle`, `SubtitleStyle`, `TitleRule`, `TagStyle`, `Caption` |
| template-studio | `MadeFrom` |
| variable-studio | `Variables`, `Variable`, `ColorVariable`, `TextVariable`, `NumberVariable`, `NumberFormat`, `DateVariable`, `ImageVariable`, `UrlVariable`, `ListVariable` |
| video-studio | `VideoPayload`, `VideoTrim`, `Views`, `View` |
| watermark-studio | `Watermark` |

### Schema files

| Studio | File stem |
| --- | --- |
| audience-studio | `audience` |
| catalog-studio | `catalog-index`, `catalog-manifest` |
| chart-studio | `chart-type` |
| color-scheme-studio | `color-scheme` |
| deck-studio | `opf` |
| font-scheme-studio | `font-scheme` |
| icon-set-studio | `icon-set` |
| language-studio | `language` |
| layout-studio | `layout`, `layout-preview-index` |
| narrative-studio | `narrative` |
| purpose-studio | `purpose` |
| shared | `finding` |
| social-platform-studio | `social-platform` |
| theme-studio | `theme` |
| tone-studio | `tone` |

### Gallery directories

| Studio | Directory |
| --- | --- |
| audience-studio | `audiences` |
| chart-studio | `chart-types` |
| color-scheme-studio | `color-schemes` |
| font-scheme-studio | `font-schemes` |
| icon-set-studio | `icon-sets` |
| language-studio | `languages` |
| layout-studio | `layouts` |
| narrative-studio | `narratives` |
| purpose-studio | `purposes` |
| social-platform-studio | `social-platforms` |
| theme-studio | `themes` |
| tone-studio | `tones` |
