// A page's review comments as PDF notes (text annotations): `[{x, y, author, text, created, resolved, replies}]`, places in the slide's units.
// One note holds a whole conversation, because most readers show a reply as a second note on top of the first. The marker is drawn here, so
// that every reader shows the same one and it grows with the slide. The window a reader opens gets a readable size and stays on the page.
import { applyPoint } from "./pdf-style.js";
import { num, ref, textString } from "./pdf-writer.js";
import { escapeText } from "./pdf-xml.js";

/** The side of the marker on a slide 720 units high, and the text and window that open from it, in points. */
const MARKER = 30, GAP = 6, TEXT = 16, WINDOW = 340, LINE = 1.35;
// Print, and for the state also Hidden.
const SHOWN = 4, HIDDEN = 6;
const time = (value) => {
  const date = new Date(value ?? NaN);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};
const stamp = (value) => { const iso = time(value); return iso ? `(D:${iso.slice(0, 19).replace(/[-:T]/g, "")}Z)` : ""; };

/** A speech bubble with three lines of text: amber with a dark outline, which shows on light and dark slides. */
const BUBBLE = "q 1 0.8 0.2 rg 0.2 0.16 0.05 RG 1.6 w 1 j 6 28 m 24 28 l 26.8 28 28.5 26.3 28.5 23.5 c 28.5 13 l 28.5 10.2 26.8 8.5 24 8.5 c 15 8.5 l 8 2 l 8 8.5 l 6 8.5 l 3.2 8.5 1.5 10.2 1.5 13 c 1.5 23.5 l 1.5 26.3 3.2 28 6 28 c b 1 J 1.8 w 7.5 22.5 m 22.5 22.5 l 7.5 18.2 m 22.5 18.2 l 7.5 13.9 m 16 13.9 l S Q";

/** What the note says: the comment, then each reply after its author. A blank line would make some readers drop the size of the text. */
export function noteText({ text, resolved, replies = [] }) {
  return [text, ...replies.map((reply) => `${reply.author}${time(reply.created) ? ` (${time(reply.created).slice(0, 10)})` : ""}: ${reply.text}`), ...(resolved ? ["[Resolved]"] : [])].join("\n").split(/[\r\n]+/).join("\n");
}

/** Write the notes of one page and return their references. */
export function addComments(file, page, comments) {
  if (!comments.length) return [];
  const refs = [], taken = [], unit = Math.min(page.width, page.height) / 720, side = MARKER * unit;
  const marker = file.addStream("/Type/XObject/Subtype/Form/BBox[0 0 30 30]/Resources<<>>", BUBBLE);
  const box = (x, y, width, height) => `/Rect[${[x, page.height - y - height, x + width, page.height - y].map((value) => num(value, 3)).join(" ")}]/P ${ref(page.object)}`;
  for (const comment of comments) {
    let [x, y] = applyPoint(page.root, comment.x, comment.y);
    x = Math.max(0, Math.min(page.width - side, x));
    y = Math.max(0, Math.min(page.height - side, y));
    // Comments at one place stand under one another, and in the next column at the foot of the page.
    while (taken.some((other) => Math.abs(other.x - x) < side && Math.abs(other.y - y) < side)) {
      y += side + GAP * unit;
      if (y + side > page.height) { y = 0; x = x > page.width / 2 ? x - side - GAP * unit : x + side + GAP * unit; }
    }
    taken.push({ x, y });
    const words = noteText(comment), at = stamp(comment.created), note = file.reserve(), popup = file.reserve(), rect = box(x, y, side, side);
    const lines = words.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * TEXT * 0.52 / (WINDOW - 24))), 0);
    const width = Math.min(WINDOW, page.width), height = Math.min(page.height, lines * TEXT * LINE + 56);
    const rich = `<?xml version="1.0"?><body xmlns="http://www.w3.org/1999/xhtml" style="font-family:Helvetica,sans-serif;font-size:${TEXT}pt">${words.split("\n").map((line) => `<p style="font-size:${TEXT}pt">${escapeText(line)}</p>`).join("")}</body>`;
    file.set(note, `/Type/Annot/Subtype/Text${rect}/F ${SHOWN}/Name/Comment/C[1 0.8 0.2]/AP<</N ${ref(marker)}>>/T${textString(comment.author)}/Contents${textString(words)}/RC${textString(rich)}/Popup ${ref(popup)}${at ? `/CreationDate${at}/M${at}` : ""}`);
    file.set(popup, `/Type/Annot/Subtype/Popup${box(Math.max(0, Math.min(page.width - width, x)), Math.max(0, Math.min(page.height - height, y + side + GAP * unit)), width, height)}/Parent ${ref(note)}/Open false`);
    refs.push(ref(note), ref(popup));
    if (comment.resolved) {
      const state = file.add(`/Type/Annot/Subtype/Text${rect}/F ${HIDDEN}/T${textString(comment.author)}/Contents${textString("Resolved")}/IRT ${ref(note)}/RT/R/StateModel(Review)/State(Completed)`);
      refs.push(ref(state));
    }
  }
  return refs;
}
