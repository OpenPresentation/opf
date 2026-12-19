---
type: fixed
packages: [opf, cli]
---

`paginate` (and `opf convert` and `opf paginate`, which paginate by default) no longer refuses a deck that `opf validate` accepts when a slide names a record of a document catalog group with a prefix, such as `layout: "brand:my-list"` under `catalogs.brand` (opf#1764). Each slide and each page it makes is checked as a one-slide document, which now carries the deck's `catalogs`, so the reference is no longer reported as `opf/undeclared-catalog`.
