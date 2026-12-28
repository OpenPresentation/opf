---
type: changed
packages: [opf, render, editor]
---
Long decks open and edit several times faster in the editor (#1966):
- At 1,000 slides a title edit and the review after it take a fraction of the time, and the page stays usable while the deck opens and is first reviewed.
- `createValidator` keeps a review of the whole deck instead of the last 64 slides, and its new `prepare` does the work of a review in steps.
- `createReviewPanel` takes `deferFirst`, for a host that draws the deck before the first review; `continueOverfull` takes `keep(index)`, for slides already known to fit.
