# Feature Tours, Studios and libraries

Product and architecture proposal · 21 December 2026

A reader can change a chart in a release tour, inspect the corresponding OPF, compare it with the original, and take the edited chart into a report. The same controls should work in the lesson, a standalone Studio and a selected slide. The [inventory](inventory.md) maps the schema and catalog to 47 destinations in 12 families. See the [roadmap](burndown.md) for implementation status.

## Product boundaries

- **openpresentation.org** hosts searchable versioned tours and anonymous Studios with rendered examples, editing, source inspection, copy and export. Load editing code only on demand. Keep keyboard navigation and small screens usable.
- **openpresentation.com** adds identity, storage, private collections, history, sharing, publishing, discovery, forking and reuse. Only an explicit action transfers a deck, including hidden slides and notes. Links carry an embedded copy and selection in the fragment. Larger or private transfers use a local OPF file. The receiving Studio checks the selection against the adapter before opening an independent draft.
- **OPF** owns the schema, default catalog, validation, editor and rendering engines. pptx.gallery presents examples. Keep .org MCP read-only. Account API and MCP operations use the caller’s access.

## Shared editor

A host lends an editor session or opens a disposable example. The session owns selection, the editable source, last valid document, diagnostics and undo. Object adapters find targets, propose validated patches, expose starters and project settings, resolved defaults and related records. Use the actual canvas, font loader and exporters. Suspend writes on invalid source or read-only access. Detach views without destroying a borrowed session.

[Chart and Table panels](../../../packages/editor/docs/embedding.md#add-chart-or-table-controls-to-an-existing-editor) run inside Deck Studio and tour drafts. One gesture should yield one undo entry. Preserve selection across expansion and resolve stable IDs again after reordering. Ask for reselection on ambiguity or removal. Extend the same panel contract to other families.

## Release archive

Generate each tour on the site’s post-publication bump, outside the package release gates. Pin the tag, engines, example inputs and file hashes. Map change notes to real renders or observed behavior. Fall back to changed examples and report unmapped items for site review. Verify existing archives on replay, reject collisions and preserve candidate material separately. Show only approved native images matching the fixture, revision, application, profile and slide. A Keynote-reader file opened in PowerPoint is PowerPoint evidence.

## Reference contract

Use `opf-library:<id>@<revision>#<pointer>` for an immutable private selection. Check tenant access on every read and the expected head on save. Restoring creates a revision. A reviewed publication receives a separate public ID, license and digest. Strip unrelated slides, private notes and connections. Withdrawal prevents future reads. Previously exported copies and forks remain usable.

Resolve only by explicit request through trusted hosts. Keep ordinary embedded OPF for rendering offline. Private source may include `extensions["org.openpresentation.library"]` with a binding map from destination pointers to references and source pointers. Validate kinds, hashes, dependencies, conflicts and the complete result. Keep private locks out of shared decks. Never silently replace unavailable content. Preview any refresh against pinned history, follow stable IDs and commit approved changes together.

## Resume

Check the three branch heads, release operator status and roadmap. Leave operator worktrees and gates alone. The .org repository holds the detailed design and two-Worker rehearsal in `docs/studio-architecture.md` and `docs/studio-testing.md`. See `docs/studio-pilot.md` in .com for account and offline tests. Require matching published packages and qualified hosted previews before rollout.
