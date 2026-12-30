# Comments

A deck can carry the review notes of the people who work on it. They live in one list, `comments`, at the top level of the
file, so a slide reads the same with or without them. No engine draws a comment on a slide.

```json
{
  "slides": [
    { "id": "results", "title": "Tests pass", "blocks": [{ "id": "pass-rate", "metric": { "value": "94%", "label": "Pass rate" } }] }
  ],
  "comments": [
    {
      "block": "pass-rate",
      "author": "Dana Reyes",
      "created": "2026-12-21T09:00:00Z",
      "text": "Where does 94% come from?",
      "replies": [{ "author": "Sam Okoye", "created": "2026-12-21T10:30:00Z", "text": "Friday, from the nightly run." }]
    },
    { "slide": "results", "author": "Sam Okoye", "text": "Is this still true?", "resolved": true },
    { "author": "Dana Reyes", "text": "Send this to finance before Friday." }
  ]
}
```

| Key | What it is |
| --- | --- |
| `block` | The id of the block, nested group or overlay shape the comment is about |
| `slide` | The id of the slide the comment is about |
| `id` | Optional, unique among the comments and replies of the deck. It lets an edit name a comment while others add or delete comments: `/comments/@c1/resolved` |
| `author`, `text` | Who wrote it and what it says. Both are required. The text is plain, and its line breaks are kept |
| `email` | The author's email address, optional. Everyone who gets the file can read it, and no engine fills it in |
| `created` | When it was written, an ISO 8601 date and time, optional |
| `replies` | The answers, oldest first, each with `author`, `text`, and optionally `id`, `email` and `created` |
| `resolved` | `true` once it is settled. It stays in the file until someone deletes it |

A comment names a `block` or a `slide`, never both (an error). With neither it is about the whole deck. A target that no
slide or block has is a warning, `opf/comment-target-unknown`: the deck still draws the same.

The text of a comment is not deck content. Variables in it are not filled in, and it does not count in the deck's statistics.

## When the deck is edited

Two functions of `@openpresentation/opf` keep comments in place:

- `locateComments(deck)` gives each comment with what it is about: the slide's position and the JSON Pointer of its target.
- `moveComments(before, after)` gives the JSON Patch to apply after an edit. The comments of a deleted block move to its
  slide (which gets an `id` if it had none), and the comments of a deleted slide go with it. The patch is empty when nothing
  has to change. A live editor passes `{ newId }` to make that `id` random, because two people editing at the same moment could
  otherwise give two slides the same one.

`opf merge` merges the comments that two people added.

## PowerPoint files and other exports

**An export leaves comments out**, so that review notes and email addresses do not reach an audience by accident. A web page, its
offline package, pictures, a video and a Marp, Slidev or reveal.js deck never have them ([what each format keeps](export-formats.md)).
PowerPoint, LibreOffice and PDF files can, and so can a PowerPoint template that keeps its slides. The export reports how many it left out (`comments-omitted`), and writes them when asked:

```bash
opf convert deck.opf.json review.pptx --comments
opf convert deck.opf.json review.odp --comments
opf convert deck.opf.json review.pdf --comments
```

In code that is `comments: true` for `convert`, opf-pptx's `toPptx` and opf-odp's `toOdp`. In PowerPoint they are PowerPoint's own comments, with
replies and the resolved mark, on the object they are about:

- PowerPoint has no comment about a whole deck, so that one goes on the first slide.
- Keynote removes them when it opens the file, and says that comments of an unsupported type were removed. Use PowerPoint for a review.
- PowerPoint has no object for a group of blocks. Its comment goes on the first object of the group.
- PowerPoint numbers its comments itself, so an `id` does not come back from a PowerPoint file.
- PowerPoint wants a date, so a comment without `created` shows 1 January 1980 there.
- In a pictures-only file (`--as images`) every comment is on its slide.

In LibreOffice they are LibreOffice's own comments, each reply after the comment it answers. Email addresses are not written. In a PDF each comment is a small marker in the
free space beside the block it is about. The note that opens from it holds the comment and its replies.

Importing a PowerPoint file reads its comments, whoever made the file, in the current form and in the older one. The comment on
an object goes to the block that object became. The comment on a title, or on an object that is no block, goes to the slide.
A slide or block that gets a comment and has no `id` is given one.
