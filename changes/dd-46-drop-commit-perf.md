---
type: fixed
packages: [editor]
---
DD-46: a Studio drop commit does less work that cannot change its result, so the editor's `perf` suite (a drop commit at 300 slides, p95 under 450 ms on CI) has headroom again. The slide adapter hands the session the report it already checked the prepared document with (the session uses it only for exactly that document and its own catalogs, through `applyPatch`'s `validated` option); the canvas binds the drawn slide's geometry without validating the document `toSvg` has just validated; the conversion targets, the slide keys, the continuation key and the content controls' layout choices are worked out once per version of the document from the session's frozen snapshot instead of from a fresh copy of the deck per question. Documents, SVG, geometry and reports are unchanged (`test/drop-commit-equality.mjs` compares each to the full path on the suite's deck and on examples).
