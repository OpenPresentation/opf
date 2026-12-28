import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {toPptx, fromPptx} from '../dist/index.js';
import {validate} from '@openpresentation/opf';

// opf#1297: `comments` as PowerPoint comments, asked for with `comments: true`, and PowerPoint's comments read back.
const deck = () => ({name: 'Review', slides: [
  {id: 'intro', title: 'Intro', text: 'Hello'},
  {id: 'results', title: 'Results', blocks: [
    {id: 'pair', type: 'group', blocks: [{id: 'words', type: 'text', text: 'One two'}, {id: 'bars', type: 'chart', chart: {type: 'bar', data: {columns: ['q', 'v'], rows: [['a', 1], ['b', 2]]}}}]},
    {id: 'points', type: 'list', list: ['x', 'y']},
    {id: 'numbers', type: 'table', table: {columns: ['a', 'b'], rows: [[1, 2]]}},
    {id: 'rate', type: 'metric', metric: {value: '5', label: 'x'}},
  ], shapes: [{id: 'star', shape: 'star5', x: 0.8, y: 0.8, width: 0.1, height: 0.1}]},
], comments: [
  {author: 'Dana Reyes', text: 'For <finance> & friends'},
  {slide: 'results', author: 'Sam Okoye', created: '2026-12-20T09:00:00Z', text: 'First line\nSecond line', resolved: true},
  ...['words', 'bars', 'points', 'numbers', 'rate', 'star'].map(block => ({block, author: 'Dana Reyes', email: 'dana@example.com', created: '2026-12-21T09:00:00Z', text: `On ${block}`,
    replies: [{author: 'Sam Okoye', created: '2026-12-21T10:30:00.250Z', text: 'Yes'}]})),
]});
const exported = async (document, options = {}) => {
  const issues = [], bytes = await toPptx(document, {...options, onDiagnostic: issue => issues.push(issue)});
  return {bytes, issues, parts: unzipSync(new Uint8Array(bytes))};
};
const xml = (parts, path) => strFromU8(parts[path]);

// Not asked for: nothing of a comment is anywhere in the file, the hidden records included, and the export says so once.
{
  const {parts, issues} = await exported(deck());
  assert.deepEqual(issues.filter(issue => issue.code === 'comments-omitted').map(({path, count}) => [path, count]), [['comments', 8]]);
  assert.equal(Object.keys(parts).some(path => /comment|authors/i.test(path)), false);
  const hex = text => Buffer.from(text).toString('hex').toUpperCase();
  for (const [path, bytes] of Object.entries(parts)) for (const secret of ['dana@example.com', 'Dana Reyes', 'On words']) {
    const text = Buffer.from(bytes).toString('latin1');
    assert.equal(text.includes(secret) || text.toUpperCase().includes(hex(secret)), false, `${path} holds ${secret}`);
  }
  assert.equal((await exported({...deck(), comments: undefined})).issues.some(issue => issue.code === 'comments-omitted'), false);
  await assert.rejects(toPptx(deck(), {comments: 'all'}), {code: 'invalid-comments-option'});
}

// Asked for: PowerPoint's parts, each comment on its object, and the same comments back, with full provenance and with none.
{
  const {parts, issues, bytes} = await exported(deck(), {comments: true});
  assert.equal(issues.some(issue => issue.code === 'comments-omitted'), false);
  assert.deepEqual(Object.keys(parts).filter(path => /comment|authors/i.test(path)).sort(), ['ppt/authors.xml', 'ppt/comments/modernComment_100_3B9ACA01.xml', 'ppt/comments/modernComment_101_3B9ACA02.xml']);
  assert.match(xml(parts, '[Content_Types].xml'), /PartName="\/ppt\/authors\.xml" ContentType="application\/vnd\.ms-powerpoint\.authors\+xml"/);
  assert.equal(xml(parts, 'ppt/authors.xml').match(/<p188:author /g).length, 3, 'Dana with and without an email, and Sam');
  const slide = xml(parts, 'ppt/slides/slide2.xml'), comments = xml(parts, 'ppt/comments/modernComment_101_3B9ACA02.xml');
  for (const [, id, creationId] of comments.matchAll(/<ac:\w+Mk id="(\d+)" creationId="([^"]+)"/g))
    assert.match(slide, new RegExp(`<p:cNvPr id="${id}"[^>]*>(?:(?!</p:cNvPr>).)*${creationId.replace(/[{}]/g, '\\$&')}`), 'the object carries the id the comment names');
  assert.equal(new Set([...comments.matchAll(/<p188:(?:cm|reply) id="([^"]+)"/g)].map(match => match[1])).size, 13);
  assert.match(comments, /<ac:graphicFrameMk /);
  // Schema order: extLst is the last child of the slide and of its content.
  assert.match(slide, /<p14:creationId[^>]*val="1000000002"\/><\/p:ext><\/p:extLst><\/p:cSld>/);
  assert.match(slide, /<\/p:clrMapOvr>.*<p:extLst><p:ext uri="\{6950BFC3[^>]*><p188:commentRel [^>]*r:id="rIdOpfComments"\/><\/p:ext><\/p:extLst><\/p:sld>$/s);

  const expected = [{slide: 'intro', ...deck().comments[0]}, ...deck().comments.slice(1)];
  const back = await fromPptx(bytes);
  assert.deepEqual(back.comments, expected);
  assert.deepEqual((await exported(deck(), {comments: true})).bytes, bytes, 'the same deck gives the same file');
  // Without the hidden records the blocks have no ids, so the commented ones get some.
  const plain = await fromPptx((await exported(deck(), {comments: true, provenance: false})).bytes);
  assert.equal(validate(plain, {only: ['format']}).valid, true);
  assert.deepEqual(plain.comments.map(({text}) => text), expected.map(({text}) => text));
  const blockOf = id => { const walk = nodes => nodes.flatMap(node => [node, ...walk(node.blocks ?? [])]); return [...walk(plain.slides[1].blocks), ...(plain.slides[1].shapes ?? [])].find(node => node.id === id); };
  assert.deepEqual(plain.comments.slice(2).map(({block}) => blockOf(block)?.type ?? blockOf(block)?.shape), ['text', 'chart', 'list', 'table', 'metric', 'star5']);
}

// Whether or not its comments are written, a slide draws the same: only ids and extensions are added.
{
  const strip = text => text.replace(/<a:ext uri="\{FF2B5EF4[^>]*>.*?<\/a:ext>/gs, '').replace(/<a:extLst><\/a:extLst>/g, '').replace(/(<p:cNvPr\b[^>]*)><\/p:cNvPr>/g, '$1/>')
    .replace(/<p:ext uri="\{(?:BB962C8B|6950BFC3)[^>]*>.*?<\/p:ext>/gs, '').replace(/<p:extLst><\/p:extLst>/g, '');
  const [plain, commented] = [await exported(deck()), await exported(deck(), {comments: true})];
  assert.equal(strip(xml(commented.parts, 'ppt/slides/slide2.xml')), xml(plain.parts, 'ppt/slides/slide2.xml'));
}

// A group's comment goes on the first object of the group; in a pictures-only file every comment is on its slide.
{
  const document = {...deck(), comments: [{block: 'pair', author: 'Dana', text: 'Both'}]};
  assert.equal((await fromPptx((await exported(document, {comments: true})).bytes)).comments[0].block, 'words');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const pictures = await exported(document, {as: 'images', comments: true, slideRasterizer: async () => new Uint8Array(png)});
  assert.match(xml(pictures.parts, 'ppt/comments/modernComment_101_3B9ACA02.xml'), /<pc:sldMkLst .*Both/);
  const silent = await exported(document, {as: 'images', slideRasterizer: async () => new Uint8Array(png)});
  assert.deepEqual(silent.issues.filter(issue => issue.code === 'comments-omitted').length, 1);
}

// Files PowerPoint wrote: a signed-in author's id, a comment on part of a text, text in several runs, an object known by its creation id only,
// and one that is a reaction alone.
{
  const {parts} = await exported({...deck(), comments: [{block: 'words', author: 'Dana', text: 'Old'}]}, {comments: true, provenance: false});
  const path = 'ppt/comments/modernComment_101_3B9ACA02.xml', author = /<p188:author id="([^"]+)"/.exec(xml(parts, 'ppt/authors.xml'))[1], creationId = /creationId="([^"]+)"/.exec(xml(parts, path))[1];
  parts['ppt/authors.xml'] = strToU8(xml(parts, 'ppt/authors.xml').replace(/userId="[^"]*" providerId="None"/, 'userId="S::dana@example.com::0f1e" providerId="AD"'));
  const comment = (body, more = '') => `<p188:cm id="{00000000-0000-4000-8000-000000000001}" authorId="${author}" created="2026-12-21T09:00:00.123"${more}><ac:txMkLst xmlns:ac="http://schemas.microsoft.com/office/drawing/2013/main/command"><pc:docMk xmlns:pc="u"/><pc:sldMk xmlns:pc="u" cId="1000000002" sldId="257"/><ac:spMk id="999" creationId="${creationId}"/><ac:txMk cp="0" len="3"><ac:context len="8" hash="1"/></ac:txMk></ac:txMkLst><p188:pos x="1" y="2"/>${body}</p188:cm>`;
  const text = runs => `<p188:txBody><a:bodyPr/><a:lstStyle/><a:p>${runs}</a:p></p188:txBody>`;
  parts[path] = strToU8(xml(parts, path).replace(/<p188:cm [\s\S]*<\/p188:cm>/, comment(text('<a:r><a:rPr lang="en-US"/><a:t>Is it </a:t></a:r><a:r><a:t>94%?</a:t></a:r><a:br/><a:r><a:t>&#x2714; ok</a:t></a:r>'), ' status="closed"') + comment(text(''))));
  const issues = [], back = await fromPptx(zipSync(parts), {onDiagnostic: issue => issues.push(issue)});
  assert.deepEqual(back.comments, [{block: 'text-1', author: 'Dana', email: 'dana@example.com', created: '2026-12-21T09:00:00.123Z', text: 'Is it 94%?\n✔ ok', resolved: true}]);
  assert.equal(issues.filter(issue => issue.code === 'comment-empty').length, 1);
}

// The older form: a flat list, a reply naming its parent.
{
  const {parts} = await exported({name: 'Old', slides: [{title: 'One'}]});
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
  const link = (path, type, target) => { parts[path] = strToU8(xml(parts, path).replace('</Relationships>', `<Relationship Id="rIdOld" Type="${R}/${type}" Target="${target}"/></Relationships>`)); };
  link('ppt/_rels/presentation.xml.rels', 'commentAuthors', 'commentAuthors.xml');
  link('ppt/slides/_rels/slide1.xml.rels', 'comments', '../comments/comment1.xml');
  parts['ppt/commentAuthors.xml'] = strToU8(`<p:cmAuthorLst ${P}><p:cmAuthor id="1" name="Dana &amp; co" initials="D" lastIdx="2" clrIdx="0"/><p:cmAuthor id="2" name="Sam" initials="S" lastIdx="1" clrIdx="1"/></p:cmAuthorLst>`);
  parts['ppt/comments/comment1.xml'] = strToU8(`<p:cmLst ${P}><p:cm authorId="1" dt="2015-03-01T10:00:00.000" idx="1"><p:pos x="10" y="10"/><p:text>Check &lt;this&gt;</p:text></p:cm>`
    + `<p:cm authorId="2" dt="2015-03-02T10:00:00.000" idx="1"><p:pos x="10" y="10"/><p:text>Done</p:text><p:extLst><p:ext uri="{C676402C-5697-4E1C-873F-D02D1690AC5C}"><p15:threadingInfo xmlns:p15="u" timeZoneBias="0"><p15:parentCm authorId="1" idx="1"/></p15:threadingInfo></p:ext></p:extLst></p:cm></p:cmLst>`);
  const back = await fromPptx(zipSync(parts));
  assert.deepEqual(back.comments, [{slide: 'slide-1', author: 'Dana & co', created: '2015-03-01T10:00:00Z', text: 'Check <this>', replies: [{author: 'Sam', created: '2015-03-02T10:00:00Z', text: 'Done'}]}]);
  assert.equal(back.slides[0].id, 'slide-1');
}

// A comment without a date stays without one, also when the caller sets the file's own time.
{
  const undated = {name: 'Undated', slides: [{id: 'one', title: 'One'}], comments: [{slide: 'one', author: 'Dana', text: 'When?', replies: [{author: 'Sam', text: 'Now'}]}]};
  const bytes = await toPptx(undated, {comments: true, timestamp: '2026-12-21T09:00:00Z'});
  assert.deepEqual((await fromPptx(bytes)).comments, undated.comments);
}

console.log('comments ok');
