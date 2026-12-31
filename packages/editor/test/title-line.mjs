// opf#1722: the line above or below a title. `title.rule` and `titleSlide.title.rule` are set to a word at the deck or on one slide, an
// object form is read as written and replaced whole by a word, and the change lands in JSON and in YAML source without touching the rest.
import assert from "node:assert/strict";
import { fromYaml, toYaml } from "@openpresentation/opf/yaml";
import { gallery } from "@openpresentation/gallery";
import { toSvg } from "@openpresentation/opf-render/svg";
import { getDesignOption, setDesignOption } from "../dist/design-options.js";
import { updateJsonSource } from "../dist/exact-source.js";
import { createEditorSession } from "../dist/index.js";
import { updateYamlSource } from "../dist/exact-yaml.js";

const catalogs = [gallery];
const yaml = `name: Title lines # the deck
design:
  title:
    align: start
    rule: { position: below, length: 64, color: accent2 } # ours
slides:
  - layout: cover
    title: Cover
  - title: Body
    text: One paragraph.
`;
const json = `{ "name": "Title lines",
  "design": { "title": { "align": "start", "rule": { "position": "below", "length": 64, "color": "accent2" } } },
  "slides": [ { "layout": "cover", "title": "Cover" }, { "title": "Body",   "text": "One paragraph." } ] }
`;
const formats = {
  json: { source: json, parse: JSON.parse, update: updateJsonSource, kept: '"title": "Body",   "text": "One paragraph."' },
  yaml: { source: yaml, parse: (text) => fromYaml(text).presentation, update: (text, document) => updateYamlSource(text, document, toYaml(document).yaml), kept: "name: Title lines # the deck" },
};

for (const [name, { source, parse, update, kept }] of Object.entries(formats)) {
  const editor = createEditorSession(parse(source), { rejectInvalid: true, catalogs });
  const original = editor.presentation;
  const written = () => {
    const text = update(source, editor.presentation);
    assert.deepEqual(parse(text), editor.presentation, `${name}: the source says what the session holds`);
    assert.ok(text.includes(kept), `${name}: the rest of the source stays as typed`);
    return text;
  };
  const line = (slide) => toSvg(editor.presentation, slide, { catalogs });

  assert.deepEqual(getDesignOption(original, "title.rule"), { value: { position: "below", length: 64, color: "accent2" }, scope: "deck", inherited: false });
  // A word replaces the whole object and keeps the title's other settings.
  for (const word of ["above", "below", "none"]) {
    const change = setDesignOption(editor, "title.rule", word);
    assert.equal(change.changed, true);
    assert.deepEqual(editor.presentation.design.title, { align: "start", rule: word }, `${name}: ${word}`);
    written();
    editor.undo();
    assert.deepEqual(editor.presentation, original, `${name}: ${word} is one undo step`);
  }
  // One slide switches the deck's line off, the deck keeps it; clearing the slide's value removes the title object it leaves empty.
  const drawn = line(2);
  setDesignOption(editor, "title.rule", "none", { slideIndex: 1 });
  assert.deepEqual(editor.presentation.slides[1].design, { title: { rule: "none" } });
  assert.deepEqual(editor.presentation.design, original.design);
  assert.deepEqual(getDesignOption(editor.presentation, "title.rule", { slideIndex: 1 }), { value: "none", scope: "slide", inherited: false });
  assert.notEqual(line(2), drawn, `${name}: the slide's line is gone`);
  written();
  setDesignOption(editor, "title.rule", null, { slideIndex: 1 });
  assert.equal(editor.presentation.slides[1].design?.title, undefined);
  // Title slides have a line of their own.
  const body = line(2);
  const cover = line(1);
  setDesignOption(editor, "titleSlide.title.rule", "above");
  assert.deepEqual(editor.presentation.design, { ...original.design, titleSlide: { title: { rule: "above" } } });
  assert.notEqual(line(1), cover, `${name}: the cover's line moves`);
  assert.equal(line(2), body, `${name}: other slides keep theirs`);
  written();
  assert.throws(() => setDesignOption(editor, "title.rule", "between"), /Title line is one of above, below, none/);
}
console.log("title-line: ok");
