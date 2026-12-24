import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fromMarkdown, toMarkdown} from '@openpresentation/opf/markdown';
import {fromYaml, scanYamlComments, toYaml} from '@openpresentation/opf/yaml';
import {updateMarkdownSource} from '../dist/exact-markdown.js';
import {createTextMemory, updateYamlSource} from '../dist/exact-yaml.js';

// opf#1274: a change made outside the source pane is written into the author's YAML or Markdown. Only the lines that changed are written.
const source = `# yaml-language-server: $schema=https://openpresentation.org/schema/presentation/v1
name: 'My deck'   # working title
design:
  fontScheme: roboto  # the house font

slides:
  # The cover
  - id: cover
    title: "Hello"
    subtitle: plain words # why

  # --- numbers ---

  # Revenue slide
  - id: revenue
    title: >-
      Folded text
      here
    notes: |
      line one
      line two
    items:
    - one
    # about two
    - two
    - three # third
  - id: end
    blocks:
      - { text: "x", id: a }
      - text: yes it is
        # inside
# the end
`;
const deckOf = text => fromYaml(text).presentation;
const change = (edit, text = source) => {
  const deck = structuredClone(deckOf(text));
  edit(deck);
  const result = updateYamlSource(text, deck, toYaml(deck).yaml);
  assert.notEqual(result, null, `written in place: ${edit}`);
  assert.deepEqual(deckOf(result), deck, `reads as the document: ${edit}`);
  return result;
};
const lines = text => text.split('\n');
/** The lines a change takes out of the source and puts in. */
const difference = result => {
  const a = lines(source), b = lines(result);
  let head = 0, tail = 0;
  while (head < a.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  return [a.slice(head, a.length - tail), b.slice(head, b.length - tail)];
};
let cases = 0;
const changes = (edit, removed, added) => { assert.deepEqual(difference(change(edit)), [removed, added], String(edit)); cases++; };

assert.deepEqual(fromYaml(source).findings.filter(item => item.severity === 'error'), [], 'the fixture is valid OPF');
assert.equal(updateYamlSource(source, deckOf(source), toYaml(deckOf(source)).yaml), source, 'no change, no other text');

// A value keeps its quoting and the comment behind it.
changes(deck => { deck.name = "It's"; }, ["name: 'My deck'   # working title"], ["name: 'It''s'   # working title"]);
changes(deck => { deck.slides[0].title = 'Say "hi"'; }, ['    title: "Hello"'], ['    title: "Say \\"hi\\""']);
changes(deck => { deck.slides[0].subtitle = 'yes'; }, ['    subtitle: plain words # why'], ['    subtitle: "yes" # why']);
changes(deck => { deck.slides[0].subtitle = 'two\nlines'; }, ['    subtitle: plain words # why'], ['    subtitle: "two\\nlines" # why']);
changes(deck => { deck.slides[1].notes = 'line one\nline 2\n'; }, ['      line two'], ['      line 2']);
changes(deck => { deck.slides[2].blocks[0].text = 'a, b'; }, ['      - { text: "x", id: a }'], ['      - { text: "a, b", id: a }']);
changes(deck => { deck.slides[2].blocks[0].surface = 'card'; }, ['      - { text: "x", id: a }'], ['      - { text: "x", id: a, surface: "card" }']);
// A value of another kind, a new key, a removed key.
changes(deck => { deck.slides[0].title = [{text: 'Hello ', bold: true}, {text: 'you'}]; }, ['    title: "Hello"'], ['    title:', '      - text: "Hello "', '        bold: true', '      - text: you']);
changes(deck => { deck.slides[0].tag = 'new'; }, [], ['    tag: new']);
changes(deck => { delete deck.slides[0].subtitle; }, ['    subtitle: plain words # why'], []);
// Lists: an item goes with the comment right above it; the others keep theirs, wherever they move.
changes(deck => { deck.slides[1].items.splice(1, 1); }, ['    # about two', '    - two'], []);
changes(deck => { deck.slides[1].items.splice(1, 0, 'new'); }, [], ['    - new']);
changes(deck => { deck.slides.splice(1, 1); }, lines(source).slice(13, 26), []);
{
  const moved = change(deck => { deck.slides.push(deck.slides.shift()); });
  assert.equal(scanYamlComments(moved).count, scanYamlComments(source).count, 'moving a slide loses no comment');
  assert.ok(moved.includes('  # The cover\n  - id: cover\n    title: "Hello"\n    subtitle: plain words # why\n# the end\n'), 'the slide moves with its comments');
  assert.ok(moved.includes('  # Revenue slide\n  - id: revenue\n    title: >-\n      Folded text\n      here\n'));
  cases++;
}
// Several changes at once, and CRLF line endings.
{
  const edit = deck => { deck.slides.push({id: 'last', title: 'Last'}); deck.slides[0].title = 'Hi'; deck.slides.splice(1, 1); deck.id = 'deck'; };
  const result = change(edit);
  for (const kept of ['# yaml-language-server', '# working title', '# the house font', '# The cover', '# why', '# --- numbers ---', '# inside', '# the end']) assert.ok(result.includes(kept), kept);
  assert.equal(change(edit, source.replaceAll('\n', '\r\n')), result.replaceAll('\n', '\r\n'));
  cases++;
}
// What cannot be done in place is refused, and the caller writes the whole document.
for (const text of ['slides: [', 'a: &x 1\nslides: []\n', 'slides: []\nslides: []\n', '- 1\n']) assert.equal(updateYamlSource(text, deckOf(source), toYaml(deckOf(source)).yaml), null, text);

// Every string and every move in a real deck, written with a comment above each slide.
{
  const deck = JSON.parse(await readFile(new URL('../../../examples/gallery/education/athletics-budget-review.opf.json', import.meta.url), 'utf8'));
  const text = toYaml(deck).yaml.replace(/^ {2}- /gm, '  # a slide\n  - ');
  const count = scanYamlComments(text).count;
  for (const [index, slide] of deck.slides.entries()) for (const value of ['New: words # here', '- dash', ' space ', 'a\n\nb\n', '12', '']) {
    const next = structuredClone(deck);
    next.slides[index].title = value;
    const result = updateYamlSource(text, next, toYaml(next).yaml);
    assert.deepEqual(deckOf(result), next);
    assert.equal(scanYamlComments(result).count, count);
    if (typeof slide.title === 'string' && !value.includes('\n')) assert.equal(lines(result).filter((line, at) => line !== lines(text)[at]).length, 1, 'one line changes');
  }
  cases++;
}

// The memory gives the exact text of an earlier document back, until the author writes something the older texts miss.
{
  const memory = createTextMemory(3);
  memory.note({a: 1}, 'a: 1 # x');
  memory.note({a: 2}, 'a: 2 # x');
  assert.equal(memory.recall('a: 2 # x', {a: 1}), 'a: 1 # x');
  assert.equal(memory.recall('a: 2', {a: 1}), undefined, 'another text is shown');
  memory.note({a: 2}, 'a: 2 # x\n# y');
  assert.equal(memory.recall('a: 2 # x\n# y', {a: 1}), undefined, 'the comment written since is not lost');
  for (const a of [3, 4, 5]) memory.note({a}, `a: ${a}`);
  assert.equal(memory.recall('a: 5', {a: 2}), undefined, 'the oldest text goes first');
  assert.equal(memory.recall('a: 5', {a: 3}), 'a: 3');
  cases++;
}

// Markdown: a slide that did not change keeps its text, also when it moves; the front matter is YAML.
{
  const markdown = `---
name: Notes   # the file name
design:
  # the house font
  fontScheme: roboto
---

# First

* star bullets
* are kept

---

<!-- slide: id=two -->
Second
======

Some *text*.


---

# Third
`;
  const deck = fromMarkdown(markdown).presentation;
  assert.equal(deck.slides.length, 3);
  const edit = change => { const next = structuredClone(deck); change(next); const result = updateMarkdownSource(markdown, toMarkdown(next).markdown); assert.notEqual(result, null, String(change)); assert.deepEqual(fromMarkdown(result).presentation, fromMarkdown(toMarkdown(next).markdown).presentation); return result; };
  assert.equal(edit(next => { next.slides[2].title = 'Last'; }), markdown.replace('# Third', '# Last'));
  assert.equal(edit(next => { next.name = 'Talk'; }), markdown.replace('name: Notes', 'name: Talk'));
  const moved = edit(next => { next.slides.push(next.slides.shift()); });
  assert.ok(moved.endsWith('# First\n\n* star bullets\n* are kept\n'), moved);
  assert.ok(edit(next => { next.slides.splice(1, 1); }).includes('* are kept\n\n---\n\n# Third\n'));
  assert.ok(edit(next => { next.slides.splice(1, 0, {title: 'New'}); }).includes('* are kept\n\n---\n\n# New\n\n---\n\n<!-- slide: id=two -->'));
  assert.equal(updateMarkdownSource('', toMarkdown(deck).markdown), null);
  cases++;
}
console.log(`Exact text: YAML and Markdown keep what a change does not touch (${cases} cases).`);
