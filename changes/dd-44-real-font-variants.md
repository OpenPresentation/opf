---
type: fixed
packages: [opf, gallery]
---
DD-44: two defaults that changed form once text was measured with a font's real widths. A heading of two or more sentences that wraps now breaks between its sentences while the lines stay even (the shorter at least half the longer): the balancer's credit for a line that ends a sentence was so small that any nearly even pair of lines beat it, so a cover set in Figtree read "A smaller pilot. A / clearer decision."; it now reads "A smaller pilot. / A clearer decision." and grows only while that break fits. A closing note with a bold label ("Recommendation: ...") keeps its band when a font handle measures the text: the band sized its text box from the line boxes, a little less than the placed lines take with measured outlines, so the note stepped down a size and the band was dropped for plain text. The `cover`, `cover-split` and `comparison` previews of `@openpresentation/gallery/previews` are redrawn.
