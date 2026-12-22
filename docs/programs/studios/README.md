# Feature Tours, Studios and libraries

Product and architecture proposal · 21 December 2026 · independent of the 0.38.0 candidate

A reader lands on a stable link to a bubble chart in a release tour. They compare the rendered slide with available native captures, inspect the mapping and the deck defaults, open the example in Chart Studio, and change a value. Copy gives them either the object or the working deck. Export uses the editor's engines. Saving to an account is an explicit action. Publishing a revision is a separate decision.

## What should be reusable

**Design proposal.** Give the person editing a chart the same chart controls in a lesson, a slide sidebar and a full Studio. A reader should be able to change a value in the lesson, open the full workspace with that exact draft, then insert the result in a deck. A deck author should be able to select an existing chart and do the same work in place. Opening another view should never reset the draft or start a second undo history.

| Where | What the host mounts | What owns the edit |
| --- | --- | --- |
| Release tour or documentation | Archived before view, one live preview, a few controls and Reset | A disposable copy of the example, created on first interaction |
| Standalone Studio | Gallery, preview, controls, source, inspection and export | A local working deck with the selected object in context |
| Presentation editor | Controls and inspection beside the existing slide | The host's selection, session, permissions and undo history |
| Library | Lightweight preview, dependency list and revision comparison | An immutable revision until the user chooses Edit or Fork |
| Agent or batch process | Typed operations, diagnostics and export with no UI | A caller-owned document and expected revision |

Keep all 47 [direct links](inventory.md). Organize discovery around the twelve families in the inventory. Let a chart author open typography or color controls inline and return to the same chart. A user should never need to know the schema name of a font scheme to change a label.

### Component boundaries

1. A headless session owns the draft, last valid deck, selected object and history. A host can supply a session or request a disposable one. A view detaches without destroying a borrowed session. Separate decks never share mutable selection or draft state.
2. Each object adapter finds targets, declares capabilities, reads explicit and inherited values, proposes typed edits and lists dependencies. Apply a user gesture as one validated transaction. Resolve the target again before committing asynchronous edits. A removed or ambiguous target asks for reselection. Never silently write to the first remaining chart.
3. Independently mountable preview, controls, source, inspector, examples and diagnostics subscribe to that session. Ship an accessible, themed default composition and small framework bindings. Load the source editor, export engines and authenticated services only when needed. A page with fifty examples should initially cost about as much as a gallery of static previews.
4. The host supplies optional persistence, asset resolution, identity and publication actions. Render an anonymous Studio with no service credentials. A library insert previews inherited changes and lets the author choose between adopting the destination theme and carrying a snapshot of the original design. Preserve revision pins across either choice.

### First proof of reuse

Mount the same chart controls in a tour card and an editor sidebar. Change a grid cell and observe one history entry, one preview update and one matching source edit. Open the full Studio without a reload. Enter invalid source and verify that both views keep the draft and identify the error while export stays unavailable. Correct it, change the theme, and inspect which labels inherit the new font. Close both panels, undo from the deck and check that adjacent objects and the user's selection survived. Repeat with two independent decks on the same page and with no UI through the agent API.

Deck Studio uses the [Chart and Table panels](../../../packages/editor/docs/embedding.md#add-chart-or-table-controls-to-an-existing-editor) to edit an existing selection. These panels share the editor's session and detach independently. Opening an inline lesson in the full workspace and extending the panel contract to the other families remain next steps.

## Ownership and interfaces

* **openpresentation.org** serves static archives at `/tours/<version>#<example>` and anonymous tools at `/<object>-studio`. Search labels, categories, source keys and change notes. Keep the version and original engine identity visible. Open the source in the current editor only after checking compatibility. Preserve the original on migration. Provide keyboard navigation, readable small screens and text alternatives. No account, cookies for identity, or cloud document upload required.
* **OPF editor** owns the shared interaction. An adapter declares its object selector, starters, patches and inspection projections. One editor session owns the full document, current slide, undo, draft, validation and selection. Its CodeMirror schema completion, canvas, property panels, font gate, SVG renderer and export menu stay authoritative. Invalid source stays visible with diagnostics. Suspend writes and copying until corrected. Resolve inheritance using the registered catalogs and engine context. Distinguish explicit settings, resolved values and embedded records.
* **openpresentation.com** uses the same editor with app catalogs, embedding and an account adapter. Use existing Clerk identity and tenant checks, Convex transactions and the platform's authenticated API. Public browsing only reads a deliberately published projection. The current public homepage and the full app have separate launch schedules.
* **pptx.gallery** remains a collection of finished examples. The monorepo's gallery owns defaults. Neither becomes a user database. The read-only .org MCP keeps schema, catalog, example, validation and viewer tools. The account MCP and API can search, read pinned revisions, materialize and fork within granted scope. Treat remote content as inert data.

## Release archive

Run on the site's post-publication bump, outside package publishing. Build from the same tag, matching engines and example assets. Use a versioned manifest mapping release entries to topic, label, source file, slide and optional explanation. Compare changed examples with the previous tag as a fallback. Track entries without visuals explicitly and request editorial follow-up for gaps. For behavior changes show an input and observed result, including diagnostics for CLI-only behavior. A generic sample cannot establish feature coverage.

Store immutable JSON and rendered assets by version. Reuse a frozen manifest on repeat runs, check hashes, reject collisions, and keep missing native captures optional. Attach native images only with matching revision, fixture, slide, profile and application identity. Keep labeled candidate material separate from final results. Corrections get a new manifest revision. Only curated public examples and approved images go on the site. Keep logs and native run directories out of git. A tour failure goes to site repair review, never to the release gate.

The supplied pilot has 167 examples in 15 topics and 127 change notes from commit `61ab44bb71fafd0d4bab18b623801a666089682a`. Its Keynote-reader export is displayed in PowerPoint. Only label actual Keynote output Keynote.

## Keeping the selected object

The .org handoff sends the embedded deck, zero-based slide number and an escaped JSON Pointer in the URL fragment. The .com Studio matches the pointer against the objects its adapter can edit on that slide. A missing or ambiguous selection stops the import. Old links with only a deck continue to open the first matching object on slide one. The address only selects a field in the transferred copy. It grants no account access.

An explicit sign-in can keep the draft, slide and selected object in session storage in the current tab for up to 30 minutes. Only a short-lived draft ID goes into the redirect URL. Restoring the draft consumes it. Saving a revision or publishing a reviewed copy still requires a separate action.

## Library reference contract

1. Allocate opaque, permanent object IDs with an immutable kind and owner tenant. Store append-only numbered revisions containing canonical embedded OPF, object pointer, format and engine versions, asset digests, content digest and optional fork origin. Compare the expected head on save. A stale save offers reload or fork. Restore creates a revision. Collections are private membership lists. Publication explicitly selects one revision and reuse license, independently of later saves.
2. Use `opf-library:<id>@<revision>` as a **host resolver key**. No URL fetches from OPF. For example, a builder resolves that key to a chart and assigns the returned object to `slides[0].blocks[0].chart`. A JSON-only producer can supply an adjacent binding manifest keyed by JSON Pointer. For catalog records emit existing `name:id` bindings with embedded records. For arbitrary objects materialize ordinary OPF fields and keep optional provenance in a companion lock file. A bare key in a chart field is invalid in 0.38. A future schema proposal requires separate review.
3. Resolve before rendering. Check read rights on every request, allowed kind and pointer, digest, size, dependencies, cycles and version compatibility. Fetch only from the configured service. Reject unknown or unsafe paths. Use core embed and asset packaging, then validate the whole deck. Never include bearer tokens, private tenant names or private origin metadata in exports. Account saves and downloads on .com pass through its existing embedding boundary.
4. Latest is an explicit lookup that produces a pin. Refresh shows a diff and commits new pins together. Offline opens use the embedded snapshot and flagged stale provenance. Missing, revoked or deleted items leave existing snapshots intact. Fresh resolution fails closed with a uniform unavailable response, never a replacement object. Deletion tombstones IDs. Explain before publishing that revocation cannot retract exports or forks.
5. Authorize via server identity and tenant membership on every private operation. Public discovery, previews, sharing and forks only expose opted-in revisions. Strip private notes, credentials, external data connections and unrelated slides before publishing, require a preview and validate dependencies and licenses. Store private assets behind equivalent checks. Rate limit resolution and publishing, paginate discovery, support reporting and takedown. Test cross-tenant denial, stale updates, unpublish, offline reopen and exact replay.

### Tracking an object through reordering

The stored pointer addresses a specific revision. Only an explicit comparison reads newer private data. Both Deck Studio and MCP verify the old and proposed revisions against authenticated history. They use the OPF engine’s `toIdPointer` on the older document and `resolveIdPointer` on the newer one. This applies to the object path and to the `from` selection inside a portable example. The proposed lock records numeric pointers at the new pin. The receiving deck’s destination stays fixed.

For example, if the slide named by ID `weekly-orders` moves from first to second, the proposal changes `@1#/slides/0/chart` to `@2#/slides/1/chart`. If the pin selects the whole deck, its `from` pointer changes instead. An ID must remain unique in its original array. Moving an identified block to another parent or removing it stops the comparison. An index without an ID still selects by position. Inspect those positions in the preview and keep IDs stable across edits.

### Direct references in private OPF source

Deck Studio accepts an ordinary OPF document with an optional top-level `extensions["org.openpresentation.library"]` object. The object contains `format` set to `opf-studio-source/1` and a `bindings` map. For example, attach this extension to a deck whose first slide already contains a chart.

```json
{
  "format": "opf-studio-source/1",
  "bindings": {
    "/slides/0/chart": {
      "reference": "opf-library:dk_0123456789abcdef01234567@2#/slides/0/chart",
      "from": "/slides/0/blocks/0/chart"
    }
  }
}
```

The illustrative pin identifies a chart in a saved revision. The `from` pointer selects the chart in the portable example returned by the library. The destination replaces the existing chart in the receiving deck. Downloading a private source freezes both content digests and converts array appends to their resulting positions. Recheck positions after rearranging slides.

Deck Studio can also build these bindings visually. Choose a saved revision or a public example, inspect its objects, choose a destination and review the combined deck before applying it. A source block carries its formatting. A chart directly on a slide can go into a new block by itself. For that operation, use `"from": "/slides/0/chart"` and `"asBlock": true` at destination `/slides/0/blocks/-` in the binding map. The same map works with the authenticated MCP tool `bind_studio_objects`. Inspection and review each check access to the pinned revision. Offline review uses only the ZIPs the user supplies.

A normal OPF reader displays the embedded snapshot. Opening the source in Deck Studio shows the pins locally. Resolving them requires an explicit action in the panel or `useSourceBindings: true` on `bind_studio_objects`. The account checks apply on every fresh read. The embedded copy remains available without those reads. Only the private source and lock should contain the IDs. Keep both private because ordinary tools can preserve extensions. Use the separate materialized deck for sharing after reviewing its content.

## Public revisions in the pilot

The .com directory at `/studio-gallery` lists published examples across all Studios. Share the title search and optional object filter with a URL such as `/studio-gallery?kind=chart&search=Weekly`. Only the browser applies the filters. The directory reads the public projection with no account token. The same filters work through the authenticated API and `search_studio_gallery`. Omit the kind to include all Studios. Visibility applies before pagination and full-text search.

Selecting a card opens its source Studio. **Use in Deck Studio** stages the public reference as an instruction to append its first example slide. The link accepts only a public pin and cannot fetch a private revision. In an existing Deck Studio draft, **Choose a public example** offers the same selection without leaving the page. The user can edit the pointers before review. Applying the reviewed result starts an independent draft.

The public gallery issues `opf-library:pub_<encoded-id>@<sha256>` after projecting one reviewed example and embedding its explicit catalog references. The digest covers the document in canonical JSON key order. The ID identifies this publication, even when two authors publish identical content. A new publication receives a new ID. Withdrawal stops fresh reads of the old ID. Offline copies and independent drafts remain usable. A digest checks the content against an already trusted reference. It makes no claim about authorship or licensing.

The account application's browser can read the public projection without a private credential. Its hosted API and MCP keep their existing principal checks and rate limits. Search by kind and title using `search_studio_gallery`, then send the selected reference to `read_studio_object`. JSON source stays ordinary OPF. The application resolves references explicitly, with no fetch during rendering. The public ZIP carries the example, lock and license separately. Public and private references use distinct parsers and data sources.

## Acceptance and resumption

For pre-release integration, [test both local Workers with packed dependencies](local-testing.md). The archive and the development editor have different provenance requirements.

Read [the inventory](inventory.md) and [roadmap](burndown.md). Inspect all three branch heads and the release operator's latest status before integration. Never update the operator's worktree, pins, gates or native jobs. Completion requires the same edit, validation, copy, render, download and reuse tests across adapters, archived version replay, and account isolation tests on the full application. Production launch follows each site's own preview and verification contract.
