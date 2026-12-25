---
type: added
packages: [editor]
tour: [technical/relationship-charts#1, technical/diagram-families#1, technical/table-and-code#1, technical/shapes#1]
---

Search Studios by family, name or task. The shared browser finder uses the host's existing navigation links and supports keyboard navigation.

The editor keeps a diagram's description and labels available to screen readers. Use Tab to move from an embed's edit button to its link, then Enter to follow the link.

Timeline Studio lets you mark events as done, current or planned and clear a status. Applying several changes together creates one undo step.

Chart autocomplete offers columns for bubble sizes, bullet targets, stacked offsets, sunburst levels and error bars. Highlight categories come from the chart's resolved data, including labels on every sunburst ring.

Chart and Table Studios can copy a block with inline data for another deck. The copy keeps the selected columns in order and leaves out source queries and locations. Copy chart and Copy table keep the original data binding.

Studios follow a selected block by ID when you reorder blocks in source. An unnamed block can also move if its contents still match exactly one block. When the selection is lost or ambiguous, choose an object again before copying or downloading a draft.

Font Scheme Studio edits heading, body, accent and code faces. Where an OPF role overrides a PowerPoint font pair, changing the role preserves the underlying pair.

React apps can embed any Studio with `OpfObjectStudio` or attach `OpfStudioPanel` to their own editor. The optional `@openpresentation/opf-editor/object-studio/react` entry loads the editor only on mount.

Use `createStudioDraft` and `readStudioDraft` from `@openpresentation/opf-editor/object-studio` to move a working deck, slide and selected object between editors as a local OPF JSON file.

Attach any Studio's controls to an existing editor with `mountStudioPanel`. Deck Studio offers Chart and Table shortcuts and lists other available panels under More controls. Closing a panel preserves the document, selection and undo history. Hosts can subscribe to the editor's `readOnly` event.

Browse searchable slide previews inside each Studio. The gallery renders visible examples on demand and opens the featured slide as an editable copy. Each example can select its own object on that slide.

Chart Studio includes a starter for every chart type, a picker for compatible types, and controls for axes, labels, highlights, colors and bands. Chart and Table Studio share the editor’s data grid, including dataset editing and column mapping.

Studio controls follow the object under the source cursor and keep keyboard focus after edits. Redrawing images or fonts preserves unfinished fields and text selection. Touchscreens get larger controls and 16px fields. Jump to the selected object's source or the first validation error. The source inspector identifies the selected view and supports keyboard scrolling of its JSON.

Studio hosts can carry a slide and object selection between sites using `studioSelectionParams` and restore it with `studioSelection`. The receiving Studio checks the selection against the supplied deck.

Choosing a Studio example calls the host's `beforeImport` hook so account integrations can start an independent draft or prevent a switch during a save.

Browser hosts can pass `rasterizePptxSvg` from the editor’s `/export` entry to the PowerPoint exporter. SVG logos and watermarks get a transparent PNG fallback for readers that need one.

Catalog Studio traces references, embeds dependencies and edits local copies. Export Studio stores an editable PowerPoint profile in the deck's extensions. Hosts with a PowerPoint reader can compare a file with its source and open the imported copy.

Narrative, Audience, Purpose and Tone Studios show the planning guidance behind a presentation. Edit individual beats and assignments without changing gallery records. Language, Social Platform and Reference Studios preview localized numbers, profiles and source citations.

Image, Video, Embed and Asset Studios edit media, captions, framing and shared files. Add a picture and its first slide in one undoable step. Video and embed previews show what PowerPoint exports.

Furniture, Logo and Watermark Studios edit repeated headers and footers, page numbering, organization marks and text or image stamps. Local image replacement checks the file before applying it as one undoable edit.

Dataset, Data Source, Variable and Template Studios share the source editor, preview and inspector. Edit a shared row, inspect its consumers and provenance, or copy a filled presentation while keeping the template.

Icon Studio edits marks and chips and searches registered sets. Icon Set Studio edits embedded glyph paths and drawing styles. Copying a deck from either Studio embeds the gallery glyphs it uses.

Deck, slide, composition and group Studios edit metadata, speaker notes, spacing, grids and nested block order. Adjust row and column weights with a proportional preview and a slider for two tracks. Copy a whole presentation or select one slide, group or composition.

The editor's `/object-studio` entry mounts a shared source and canvas workspace for charts, diagrams, tables, metrics, timelines, quotes, code, text, lists, backgrounds, surfaces, themes, font and color schemes, heading typography, layouts, shapes, connectors, fills, strokes and effects. Layouts open the region editor and include examples generated from the host's catalog. Shape Studio includes the searchable preset picker. Text and list controls edit individual runs and items. The `/studio-catalog` entry provides names and editable examples without loading the editor.
