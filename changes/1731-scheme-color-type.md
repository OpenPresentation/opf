---
type: fixed
packages: [opf]
---
opf#1731: the TypeScript type `SchemeColorName` leaves out the hyperlink colors, as the schema does. Before, the type accepted `hyperlink` and `followedHyperlink` and validation then refused them.
