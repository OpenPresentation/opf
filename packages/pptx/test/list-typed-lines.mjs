// A line added in PowerPoint to one box of a list (the export writes one box per line) is an entry of the same list, in its place.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {fromPptx, toPptx} from '@openpresentation/opf-pptx';

const long = 'Compare the three options on cost, risk and speed of delivery for every one of the regions that take part in the pilot, and name the one that the steering group can defend in front of the board next month';
const list = ['Review the evidence', long, 'Agree the budget', 'Assign owners'];
const path = 'ppt/slides/slide1.xml', added = 'Added in PowerPoint';
const linesOf = xml => [...xml.matchAll(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*?name="OPF list [^"]* line (\d+)"[\s\S]*?<\/p:sp>/g)].map(([shape]) => shape);
const textOf = shape => [...shape.matchAll(/<a:t>([^<]*)/g)].map(match => match[1]).join('');
const typeInto = async (deckList, index, edit, design) => {
  const parts = unzipSync(await toPptx({slides: [{title: 'Agenda', list: deckList, ...(design ? {design} : {})}]})), xml = strFromU8(parts[path]), shape = linesOf(xml)[index];
  const paragraph = shape.match(/<a:p>[\s\S]*?<\/a:p>/)[0], line = text => paragraph.replace(/<a:t>[^<]*/, `<a:t>${text}`);
  parts[path] = strToU8(xml.replace(shape, () => shape.replace(paragraph, () => edit(textOf(shape), line))));
  const result = await fromPptx(zipSync(parts));
  return (result.presentation ?? result).slides[0];
};
const append = (text, line) => line(text) + line(added);

const lines = linesOf(strFromU8(unzipSync(await toPptx({slides: [{title: 'Agenda', list}]}))[path])).map(textOf);
assert.ok(lines.length > list.length, 'the long entry wraps');
for (const [index, place] of [[0, 1], [1, 2], [lines.length - 1, list.length]])
  assert.deepEqual((await typeInto(list, index, append)).list, list.toSpliced(place, 0, added), `after line ${index}`);
// Several lines, and an empty one.
assert.deepEqual((await typeInto(list, 0, (text, line) => line(text) + line('One') + line('') + line('Two'))).list, list.toSpliced(1, 0, 'One', 'Two'));
// Enter in the middle of a wrapped entry: its later lines follow the second half.
const cut = lines[1].indexOf(' on cost');
assert.ok(cut > 0);
assert.deepEqual((await typeInto(list, 1, (text, line) => line(text.slice(0, cut)) + line(text.slice(cut + 1)))).list, list.toSpliced(1, 1, long.slice(0, cut), long.slice(cut + 1)));
console.log('list-typed-lines: lines typed into a list in PowerPoint stay in the list, in order.');
