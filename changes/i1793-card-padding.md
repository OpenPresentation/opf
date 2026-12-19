---
type: fixed
packages: [opf]
---
#1793 (output-changing for cards that hug their text): a card whose height comes from its content (a lone block's `surface: "card"`, a carded note beside a paragraph, a row of cards that hug) keeps the inset its cell would give it, `design.card.padding` else the card inset (24 px at 720), instead of a sixteenth of the hugged box's shorter side (8 to 11 px on a 1280 px slide). Its height grows by that room. A card in a small cell, such as a KPI tile, keeps its smaller inset.

Two carded blocks side by side in a group of `surface: "none"` keep two thirds of the slide's gap between them (not a thirtieth of the group's shorter side, about 5 px), and a block inside a card takes no stack share of its own, so the text of such a slide keeps its size.
