// OPF 0.39: a picture that an edit writes into the document goes to `assets`, once, in the same undo step; the source text of the
// document keeps `assets` last, and moving `assets` there keeps every other byte.
import assert from "node:assert/strict";
import { assetsLast } from "@openpresentation/opf";
import { fromMarkdown, toMarkdown } from "@openpresentation/opf/markdown";
import { fromYaml, toYaml } from "@openpresentation/opf/yaml";
import { nodeAtPath, readDocument } from "../src/source-navigation-read.js";
import { createEditorSession } from "../dist/index.js";
import { createSourceMemory, updateJsonSource } from "../dist/exact-source.js";
import { updateMarkdownSource } from "../src/exact-markdown.js";
import { updateYamlSource } from "../src/exact-yaml.js";

const picture = (letter, length = 2000) => `data:image/png;base64,${letter.repeat(length)}`;
const deck = () => ({ slides: [{ title: "Dogs", image: { src: "./a.png", alt: "Two dogs playing" } }, { title: "Cats", text: "x" }] });

// 1. The session.
{
  const editor = createEditorSession(deck());
  const events = [];
  editor.subscribe((event) => events.push(event));
  const change = editor.set("slides.0.image.src", picture("A"));
  assert.equal(editor.presentation.slides[0].image.src, "asset:two-dogs-playing");
  assert.deepEqual(editor.presentation.assets, { "two-dogs-playing": { src: picture("A") } });
  assert.equal(events.length, 1, "one change");
  assert.deepEqual(events[0].patches, change.patches, "the event carries the whole change");
  editor.applyPatch([{ op: "add", path: "/slides/1/blocks", value: [{ image: { src: picture("A"), alt: "Again" } }] }, { op: "remove", path: "/slides/1/text" }]);
  assert.equal(editor.presentation.slides[1].blocks[0].image.src, "asset:two-dogs-playing", "the same file is stored once");
  editor.set("name", "Pets");
  assert.deepEqual(Object.keys(editor.presentation), ["slides", "name", "assets"]);
  const latest = editor.presentation;
  for (let step = 0; step < 3; step++) editor.undo();
  assert.deepEqual(editor.presentation, deck());
  assert.equal(editor.canUndo, false);
  for (let step = 0; step < 3; step++) editor.redo();
  assert.deepEqual(editor.presentation, latest);
}

// 2. What it leaves alone: short data, data that was already in a slide, typed source, and the place of the author's `assets`.
{
  const small = `data:image/png;base64,${"A".repeat(200)}`;
  const editor = createEditorSession({ assets: { logo: "./logo.png" }, slides: [{ title: "x", image: { src: picture("O"), alt: "Old" } }, { title: "y", image: { src: "./b.png", alt: "New" } }] });
  editor.set("slides.1.image.src", small);
  assert.equal(editor.presentation.slides[1].image.src, small);
  editor.applyPatch([{ op: "replace", path: "/slides/1/image/src", value: picture("N") }], { source: "source-pane" });
  assert.equal(editor.presentation.slides[1].image.src, picture("N"));
  editor.set("slides.1.image.src", picture("M"));
  assert.deepEqual([editor.presentation.slides[0].image.src, editor.presentation.slides[1].image.src], [picture("O"), "asset:new"]);
  assert.deepEqual(Object.keys(editor.presentation), ["assets", "slides"]);
}

// 3. The text of the document.
{
  const source = '{\n  "assets": {\n    "a": "./a.png"\n  },\n\n  "slides": [ { "title": "Caf\\u00e9" } ],\n  "name": "x"\n}\n';
  const moved = updateJsonSource(source, assetsLast(JSON.parse(source)), createSourceMemory());
  assert.equal(moved, '{\n  "slides": [ { "title": "Caf\\u00e9" } ],\n  "name": "x",\n  "assets": {\n    "a": "./a.png"\n  }\n}\n');
  const { assets, ...rest } = JSON.parse(moved);
  const added = updateJsonSource(moved, { ...rest, author: "y", assets }, createSourceMemory());
  assert.equal(added, moved.replace('"name": "x",\n', '"name": "x",\n  "author": "y",\n'));
  assert.equal(updateJsonSource(source, JSON.parse(source), createSourceMemory()), source);
}
{
  const source = "# My deck\nassets:\n  a: ./a.png # the logo\nslides:\n  - title: x\nname: y\n";
  const document = assetsLast(fromYaml(source, { validate: false }).presentation);
  const moved = updateYamlSource(source, document, toYaml(document).yaml);
  assert.ok(moved.startsWith("# My deck\n"));
  assert.match(moved, /slides:\n {2}- title: x\nname: y\nassets:\n {2}a: \.\/a\.png # the logo\n$/);
}
{
  const source = "---\nname: x\n---\n\n# A\n\n*  odd   spacing\n\n---\n\n```opf-assets\na: ./a.png\n```\n";
  const document = fromMarkdown(source, { validate: false }).presentation;
  const next = { ...document, assets: { ...document.assets, b: "./b.png" } };
  assert.equal(updateMarkdownSource(source, toMarkdown(next).markdown), source.replace("a: ./a.png\n", "a: ./a.png\nb: ./b.png\n"));
  const plain = source.slice(0, source.indexOf("\n---\n\n```opf"));
  assert.equal(updateMarkdownSource(plain, toMarkdown(document).markdown), source);
}

// 4. The editor's source tools find an asset in the `opf-assets` block (go to definition, references, rename).
{
  const source = "# A\n\n![Logo](asset:logo)\n\n---\n\n```opf-assets\nlogo: ./logo.png\n```\n";
  const { root } = readDocument(source, "md");
  const node = nodeAtPath(root, ["assets", "logo"]);
  assert.equal(source.slice(node.from, node.to), "./logo.png");
  assert.equal(root.props.find(({ key }) => key === "slides").value.items.length, 1);
}
console.log("Embedded pictures go to assets, and assets stay last in the source.");
