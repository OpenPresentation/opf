import assert from 'node:assert/strict';
import {unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {dateFormatOfField, formatDate, nativeDateField, parseDate, furniturePartFields, lineFields, nativeFieldType, slideNumberTemplate, escapeSlideTokens, mentionsSlideToken} from '../dist/furniture-fields.js';
import {validate} from '@openpresentation/opf';

const enc = new TextEncoder(), dec = new TextDecoder();
const options = {slideNumberFields: 'live', seed: 1, timestamp: '2026-01-01T00:00:00Z', zipDate: '2026-01-01T00:00:00Z'};
const deck = footer => ({design: {footer}, slides: [{title: 'Title', design: {footer: 'none'}}, {title: 'Two'}, {title: 'Three'}]});
const exportDeck = async (source, extra = {}) => {
  const before = structuredClone(source), issues = [];
  const bytes = await toPptx(source, {...options, ...extra, onDiagnostic: issue => issues.push(issue)});
  assert.deepEqual(source, before, 'Export leaves the source unchanged.');
  return {bytes, issues, entries: unzipSync(bytes)};
};
const slideXml = (entries, index) => dec.decode(entries[`ppt/slides/slide${index}.xml`]);
const furnitureParagraphs = xml => [...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match => match[0])
  .filter(shape => /name="OPF furniture/.test(shape)).map(shape => shape.match(/<a:p>[\s\S]*?<\/a:p>/)[0]);
const runs = paragraph => [...paragraph.matchAll(/<a:(r|fld)\b([^>]*)>[\s\S]*?<a:t>([^<]*)<\/a:t><\/a:\1>/g)]
  .map(([, kind, attributes, text]) => kind === 'fld' ? `[${attributes.match(/type="([^"]+)"/)[1]}:${text}]` : text).join('');
const read = async bytes => {
  const issues = [], imported = await fromPptx(bytes, {onDiagnostic: issue => issues.push(issue)});
  assert.equal(validate(imported, {only: ['format']}).valid, true);
  return {imported, issues, invalid: issues.filter(issue => issue.code === 'invalid-furniture-provenance')};
};
const edit = (entries, index, mutate) => {
  const copy = {...entries};
  copy[`ppt/slides/slide${index}.xml`] = enc.encode(mutate(slideXml(entries, index)));
  return zipSync(copy);
};

// FA-31: {{slide.number}} is a native field inside the tagged furniture shapes; {{deck.slideCount}} stays fixed text.
{
  const footer = {start: {text: 'Prepared for Northstar Health'}, end: {text: '{{slide.number}} / {{deck.slideCount}}'}};
  const {bytes, issues, entries} = await exportDeck(deck(footer));
  assert.deepEqual(issues, []);
  assert.deepEqual(furnitureParagraphs(slideXml(entries, 1)), [], 'The title slide override hides the footer.');
  for (const index of [2, 3]) assert.deepEqual(furnitureParagraphs(slideXml(entries, index)).map(runs), ['Prepared for Northstar Health', `[slidenum:${index}] / 3`]);
  assert.match(slideXml(entries, 2), /<a:fld id="\{[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-8[0-9A-F]{3}-[0-9A-F]{12}\}" type="slidenum"><a:rPr\b[^>]*lang="en-US"/);
  assert.deepEqual((await exportDeck(deck(footer))).bytes, bytes, 'Field ids are deterministic.');
  const {imported, invalid} = await read(bytes);
  assert.deepEqual(invalid, []);
  assert.deepEqual(imported.design.footer, footer);
  assert.deepEqual(imported.slides.map(slide => slide.design?.footer), ['none', undefined, undefined]);
  // A cached number that disagrees with the slide position (as after a move PowerPoint has not yet refreshed) is still a
  // live field: it imports as {{slide.number}}, and the fixed count beside it is now the words as they stand.
  const moved = await read(edit(entries, 2, xml => xml.replace(/(<a:fld\b[^>]*type="slidenum">[\s\S]*?<a:t>)2</, '$18<')));
  assert.deepEqual(moved.invalid, []);
  assert.deepEqual(moved.imported.slides[1].design.footer.end, {text: '{{slide.number}} / 3'});
  // Fixed text around the field that no longer matches the authored text is the current words; the field stays a token.
  const edited = await read(edit(entries, 3, xml => xml.replace('<a:t> / 3</a:t>', '<a:t> of 3</a:t>')));
  assert.deepEqual(edited.invalid, []);
  assert.deepEqual(edited.imported.slides[2].design.footer.end, {text: '{{slide.number}} of 3'}, 'Current native words are retained.');
  assert.deepEqual(edited.imported.slides[1].design.footer, footer, 'The slide that still agrees keeps the authored footer, as its own override once the slides disagree.');
}
{
  const footer = {end: {text: 'A-{{slide.number}}'}};
  const {bytes, entries} = await exportDeck(deck(footer));
  assert.deepEqual(furnitureParagraphs(slideXml(entries, 3)).map(runs), ['A-[slidenum:3]']);
  assert.deepEqual((await read(bytes)).imported.design.footer, footer);
  const plain = await exportDeck(deck({end: {text: '{{slide.number}}'}}));
  assert.deepEqual(furnitureParagraphs(slideXml(plain.entries, 2)).map(runs), ['[slidenum:2]']);
  assert.deepEqual((await read(plain.bytes)).imported.design.footer, {end: {text: '{{slide.number}}'}});
}

// Fixed dates are formatted text; their ISO value and pattern return while the text round-trips.
{
  const footer = {start: {date: { value: '2026-04-23', format: 'MMM d, yyyy' }}, center: {text: 'v0.8'}, end: {text: '{{slide.number}}'}};
  const {bytes, issues, entries} = await exportDeck(deck(footer));
  assert.deepEqual(issues, []);
  assert.deepEqual(furnitureParagraphs(slideXml(entries, 2)).map(runs), ['Apr 23, 2026', 'v0.8', '[slidenum:2]']);
  assert.doesNotMatch(slideXml(entries, 2), /type="datetime/);
  assert.deepEqual((await read(bytes)).imported.design.footer, footer);
  const rewritten = await read(edit(entries, 2, xml => xml.replace('Apr 23, 2026', 'Apr 24, 2026')));
  assert.deepEqual(rewritten.invalid, []);
  assert.deepEqual(rewritten.imported.slides[1].design.footer.start, {date: { value: '2026-04-24', format: 'MMM d, yyyy' }});
  const words = await read(edit(entries, 2, xml => xml.replace('Apr 23, 2026', 'Spring 2026')));
  assert.deepEqual(words.imported.slides[1].design.footer.start, {date: 'Spring 2026'}, 'Unparseable current words stay a literal date.');
  const month = await exportDeck(deck({center: {date: { value: '2026-04-23', format: 'MMM yyyy' }}}));
  assert.deepEqual((await read(month.bytes)).imported.design.footer, {center: {date: 'Apr 2026'}}, 'A pattern without a day cannot recover the ISO date.');
  const literal = await exportDeck(deck({start: {date: ' 2026-09-14 '}}));
  assert.deepEqual((await read(literal.bytes)).imported.design.footer, {start: {date: ' 2026-09-14 '}});
}

// Current dates are live PowerPoint date fields whose cached text is the host-supplied date.
{
  const footer = {start: {date: { format: 'MMMM d, yyyy' }}, center: {date: true}, end: {text: '{{slide.number}}'}};
  const {bytes, issues, entries} = await exportDeck(deck(footer), {date: '2026-09-22'});
  assert.deepEqual(issues, []);
  assert.deepEqual(furnitureParagraphs(slideXml(entries, 2)).map(runs), ['[datetime4:September 22, 2026]', '[datetime1:9/22/2026]', '[slidenum:2]']);
  const {imported, invalid} = await read(bytes);
  assert.deepEqual(invalid, []);
  assert.deepEqual(imported.design.footer, footer);
  // PowerPoint's Date and Time dialog can change the field type; the current type wins.
  const retyped = await read(edit(entries, 2, xml => xml.replace('type="datetime4"', 'type="datetime3"')));
  assert.deepEqual(retyped.imported.slides[1].design.footer.start, {date: { format: 'd MMMM yyyy' }});
  // A field replaced by typed text is a literal date.
  const typed = await read(edit(entries, 2, xml => xml.replace(/<a:fld\b[^>]*type="datetime1">(<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>)<a:t>[^<]*<\/a:t><\/a:fld>/, '<a:r>$1<a:t>Monday</a:t></a:r>')));
  assert.deepEqual(typed.imported.slides[1].design.footer.center, {date: 'Monday'});
  // Without a host date the current date is unresolved, as before; nothing reads a clock.
  const missing = await exportDeck(deck(footer));
  assert.ok(missing.issues.some(issue => issue.code === 'unresolved-content' && issue.path === 'design.footer.start.date'));
  // A pattern without an en-US field type is exported as fixed text, with a diagnostic.
  const iso = await exportDeck(deck({start: {date: { format: 'yyyy-MM-dd' }}}), {date: '2026-09-22'});
  assert.deepEqual(furnitureParagraphs(slideXml(iso.entries, 2)).map(runs), ['2026-09-22']);
  assert.deepEqual(iso.issues.map(issue => [issue.code, issue.path]), [['furniture-date-fixed', 'design.footer.start.date'], ['furniture-date-fixed', 'design.footer.start.date']]);
  await assert.rejects(exportDeck(deck(footer), {date: '22/09/2026'}), RangeError);
}

// Pure helpers.
assert.equal(formatDate('2026-04-23', "EEEE', 'MMMM d', 'yyyy"), 'Thursday, April 23, 2026');
for (const pattern of ['MMM d, yyyy', 'yyyy-MM-dd', 'EEEE, MMMM d, yyyy', 'd-MMM-yyyy', "dd/MM/yyyy 'x'"]) assert.equal(parseDate(formatDate('2024-02-29', pattern), pattern), '2024-02-29');
for (const [text, pattern] of [['Apr 2026', 'MMM yyyy'], ['23-Apr-26', 'd-MMM-yy'], ['Friday, April 23, 2026', 'EEEE, MMMM d, yyyy'], ['Feb 30, 2026', 'MMM d, yyyy'], ['x', 'hh']]) assert.equal(parseDate(text, pattern), null);
assert.deepEqual(furniturePartFields({field: 'text', text: '12', fields: [{type: 'slideNumber', start: 0, end: 2}]}), [{type: 'slideNumber', start: 0, end: 2}]);
assert.deepEqual(furniturePartFields({field: 'text', text: '12'}), [], 'Text with no field is fixed.');
assert.deepEqual(furniturePartFields({field: 'date', text: '2026'}), []);
// The zone text a native line stands for: each slide-number field is {{slide.number}}; typed words that spell a token stay literal.
assert.equal(slideNumberTemplate('2024 Report - 2', [{type: 'slidenum', text: '2', start: 14}]), '2024 Report - {{slide.number}}', 'The field is found by its offset, not by its digits.');
assert.equal(slideNumberTemplate('Page 3 of 9', [{type: 'slidenum', text: '3', start: 5}]), 'Page {{slide.number}} of 9');
assert.equal(slideNumberTemplate('3', [{type: 'datetime1', text: '3', start: 0}]), '3', 'Only a slide-number field becomes a token.');
assert.equal(slideNumberTemplate('Use {{slide.number}} here', []), 'Use \\{{slide.number}} here', 'Typed token words are escaped so they stay literal.');
assert.equal(slideNumberTemplate('{{slide.number}}', [{type: 'slidenum', text: '{{slide.number}}', start: 0}]), '{{slide.number}}');
assert.equal(escapeSlideTokens('{{customer}} {{ deck.slideCount }}'), '{{customer}} \\{{ deck.slideCount }}');
assert.equal(mentionsSlideToken('a {{slide.section}}'), true);
assert.equal(mentionsSlideToken('a {{organization.name}}'), false);
assert.equal(nativeFieldType({type: 'date', format: 'MMM-yy'}), 'datetime7');
assert.equal(nativeFieldType({type: 'date', format: 'MMM d, yyyy'}), null);
// RR-102: a date field in the deck's language when one of its fields shows the pattern, else en-US, else none (PowerPoint 16.0 lists).
assert.deepEqual(nativeDateField('dd/MM/yyyy', 'en-GB'), {type: 'datetime1', lang: 'en-GB'});
assert.deepEqual(nativeDateField('M/d/yyyy', 'en-GB'), {type: 'datetime1', lang: 'en-US'}, 'en-GB datetime1 is dd/MM/yyyy: the US pattern needs an en-US field.');
assert.deepEqual(nativeDateField('d MMMM, yyyy', 'en-AU'), {type: 'datetime3', lang: 'en-AU'});
assert.deepEqual(nativeDateField('yyyy-MM-dd', 'en-CA'), {type: 'datetime1', lang: 'en-CA'});
assert.deepEqual(nativeDateField('dd.MM.yyyy', 'de-DE'), {type: 'datetime1', lang: 'de-DE'});
assert.deepEqual(nativeDateField("yyyy'年'M'月'd'日'", 'ja-JP'), {type: 'datetime4', lang: 'ja-JP'}, 'Quoted and bare literals are one pattern.');
assert.deepEqual(nativeDateField('yyyy年M月d日', 'ja-JP'), {type: 'datetime4', lang: 'ja-JP'});
assert.deepEqual(nativeDateField('MMMM d, yyyy', 'en-GB'), {type: 'datetime4', lang: 'en-US'}, 'English month names are an en-US field in a deck whose names are English.');
assert.equal(nativeDateField('MMMM d, yyyy', 'de-DE'), null, 'FR-10: OPF draws German month names in a German deck, which an en-US field would not show: fixed text.');
assert.deepEqual(nativeDateField('M/d/yyyy', 'de-DE'), {type: 'datetime1', lang: 'en-US'}, 'A pattern without words is still an en-US field.');
assert.deepEqual(nativeDateField('dd/MM/yyyy', 'ar-SA'), null, 'ar-SA fields are Hijri; en-US has no dd/MM/yyyy.');
assert.deepEqual(nativeDateField('M/d/yyyy', 'ar-SA'), {type: 'datetime1', lang: 'en-US'});
assert.equal(nativeDateField('MMM d, yyyy', 'en-US'), null);
assert.equal(nativeFieldType({type: 'date', format: 'dd/MM/yyyy'}, 'en-GB'), 'datetime1');
assert.equal(dateFormatOfField('datetime1', 'en-GB'), 'dd/MM/yyyy');
assert.equal(dateFormatOfField('datetime1'), 'M/d/yyyy', 'A field without a language reads as en-US.');
assert.equal(dateFormatOfField('datetime1', 'EN-us'), 'M/d/yyyy');
assert.equal(dateFormatOfField('datetime2', 'ar-SA'), undefined, 'A language with no known list keeps its words.');
assert.equal(dateFormatOfField('datetime8', 'en-US'), undefined, 'A time is not an OPF date pattern.');
assert.deepEqual(lineFields('Page 12', [{type: 'slideNumber', start: 5, end: 7}], [{start: 0, end: 4}, {start: 5, end: 7}], ['Page', '12']), [[], [{type: 'slideNumber', start: 0, end: 2}]]);
assert.deepEqual(lineFields('1234', [{type: 'slideNumber', start: 0, end: 4}], [{start: 0, end: 2}, {start: 2, end: 4}], ['12', '34']), [[], []], 'A wrapped number stays fixed text.');

console.log('Furniture fields: live slide numbers, fixed {{deck.slideCount}}, fixed and current dates, native date types, edits and helpers pass. Native Office is a separate gate.');
