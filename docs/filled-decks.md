# Filled decks and refresh

Fill a template once, edit the deck as you like, and bring in new numbers later without losing an edit.

```sh
opf fill review.opf.json clients.csv decks/{client}.opf.json   # one deck per client
opf refresh decks/globex.opf.json -i                           # the numbers in clients.csv changed
```

A filled deck keeps the blanks of its template. The values sit beside them, and `madeFrom` says where they came from:

```json
{
  "madeFrom": {
    "template": "../review.opf.json",
    "templateVersion": 7,
    "data": "../clients.csv",
    "row": { "client": "Globex" }
  },
  "variables": {
    "client": { "type": "text", "value": "Globex" },
    "saved": { "type": "number", "value": 48200, "format": "$#,##0" }
  },
  "slides": [{ "title": "{{client}} saved {{saved}} this quarter" }]
}
```

It draws, exports and validates exactly like a deck with the words written out.

| `madeFrom` | What it says |
| --- | --- |
| `template` | The template's file, relative to this deck |
| `templateVersion` | The template's `version` when this deck was filled. `version` is a number you raise with each change to the template |
| `data` | The data file, relative to this deck |
| `row` | Which line of the data belongs to this deck: here, the one where `client` is Globex |

`opf fill` picks the first column that has a different value in every line, text before numbers. `--row-key <column>` picks another one. When no column tells the lines apart, `row` is the line's number, so keep the lines in the same order.

## New numbers

`opf refresh deck.opf.json -i` reads the data file again, finds the deck's line and changes the values. Everything else in the deck stays. `--data q4.csv` reads another file, and the deck remembers it. `--check` changes nothing and exits 1 when a value would change.

The report lists each variable that changed, with the old and the new value.

- **A number you typed yourself.** Add `"keep": true` to the variable, and a refresh leaves it alone. The report says which value it did not use. Without `keep`, the data's value replaces it.
- **Words you wrote over a blank** are plain words now. A refresh does not touch them.
- **A blank cell**, or a column that is gone: the variable keeps the value it had, and the report names it.
- **A line that is gone**, or that matches twice: nothing is written, and the error says so.

No tool refreshes a deck by itself.

## A newer template

Give the version the deck was filled from, and the difference between that version and the template is applied to the deck:

```sh
opf refresh decks/globex.opf.json -i --template-was review-7.opf.json
```

New slides, changed defaults and new designs arrive; your edits and values stay. Where you and the template changed the same thing, nothing is written and each place is listed. `--prefer ours` then keeps the deck's side and `--prefer theirs` takes the template's.

`opf refresh` says so when the template beside the deck has a higher `version` than the one the deck was filled from.

## A deck without the list of values

`opf fill --flatten` writes the values into the slides and leaves out the variables and `madeFrom`. Use it for a deck file that goes to somebody who should not see the values or your file names. Such a deck cannot be refreshed. `--combine` always does this, because one deck then holds several lines of the data. A PowerPoint, PDF or other exported file never has the list.

Decks filled before OPF 0.40 are flat too.

## From code

```js
import { fill, refresh } from "@openpresentation/opf";

const { decks } = fill(template, csv, { madeFrom: { template: "review.opf.json", data: "clients.csv" } });
const { presentation, changed, kept, notGiven } = refresh(decks[0].presentation, newCsv);
const { merge } = refresh(deck, newCsv, { template: version8, templateWas: version7 });   // merge.conflicts, prefer
```

`refresh` throws `OPFRefreshError` with a `code`: `not-filled`, `row-not-found`, `row-ambiguous` or `template-was-needed`. `deckNames(deck)` gives the deck's `name`, `description` and `filename` with the blanks filled in, for a window title or a file name.
