// opf#1672 (kn-pp-mixed-direction-order): PowerPoint orders words by the language of their run and guesses the direction of a paragraph that
// states none. A Hebrew or Arabic phrase of a left-to-right deck is a run of its own language in a paragraph with rtl="0".
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';

const options = {catalogs: [gallery]};
const slidesOf = async deck => (await fromPptx(await toPptx(deck, options), options)).slides;
const xmlOf = bytes => strFromU8(unzipSync(bytes)['ppt/slides/slide1.xml']);
const paragraphs = xml => xml.match(/<a:p>[\s\S]*?<\/a:p>/g).map(paragraph => ({
  rtl: /<a:pPr\b[^>]*\srtl="(\d)"/.exec(paragraph)?.[1],
  runs: [...paragraph.matchAll(/<a:rPr\b([^>]*)>[\s\S]*?<a:t>([^<]*)<\/a:t>/g)].map(([, properties, text]) => [/\slang="([^"]*)"/.exec(properties)[1], /\saltLang="([^"]*)"/.exec(properties)?.[1], text]),
}));

const slide = {
  title: 'Plan תוכנית השערים 12 opens',
  blocks: [
    {items: ['Haifa says שלום עולם today', 'Rate خطة 25% now', 'Plain English line']},
    {table: {columns: ['Name', 'Word'], rows: [['Port', 'the שער gate']]}},
  ],
};
for (const language of ['en-US', 'fr-FR']) {
  const bytes = await toPptx({name: 'mixed', language, slides: [slide]}, options), all = paragraphs(xmlOf(bytes)), find = text => all.find(({runs}) => runs.map(run => run[2]).join('') === text);
  // A number after a phrase belongs to it, as in the preview; the words around it keep the deck's language.
  assert.deepEqual(find(slide.title), {rtl: '0', runs: [[language, undefined, 'Plan '], ['he-IL', 'he-IL', 'תוכנית השערים 12'], [language, undefined, ' opens']]});
  assert.deepEqual(find('Rate خطة 25% now'), {rtl: '0', runs: [[language, undefined, 'Rate '], ['ar-SA', 'ar-SA', 'خطة 25%'], [language, undefined, ' now']]});
  assert.equal(find('the שער gate').rtl, '0', 'a table cell too');
  assert.deepEqual(find('Plain English line'), {rtl: undefined, runs: [[language, undefined, 'Plain English line']]});
  const back = await fromPptx(bytes, options);
  assert.equal(back.language, language);
  assert.deepEqual(back.slides[0].blocks[0].items, slide.blocks[0].items, 'the import joins the phrase again');
  assert.equal(back.slides[0].title, slide.title);
  assert.deepEqual(back.slides[0].blocks[1].table.rows, slide.blocks[1].table.rows);
}

// Words with a style or a language of their own keep it, and only those.
{
  const text = ['Say ', {text: 'שלום', language: 'he-IL'}, ' and ', {text: 'one עולם two', bold: true}, ' now'];
  const [back] = await slidesOf({name: 'own', language: 'en-US', slides: [{title: 'Words', blocks: [{text}]}]});
  assert.deepEqual((back.text ?? back.blocks[0].text).map(run => run.language || run.bold ? run : run.text), text);
}

// An edit in PowerPoint is kept: the changed words come back, joined to the rest of the line.
{
  const files = unzipSync(await toPptx({name: 'edit', language: 'en-US', slides: [slide]}, options));
  files['ppt/slides/slide1.xml'] = strToU8(strFromU8(files['ppt/slides/slide1.xml']).replace('<a:t>שלום עולם</a:t>', '<a:t>ערב טוב</a:t>'));
  assert.equal((await fromPptx(zipSync(files), options)).slides[0].blocks[0].items[0], 'Haifa says ערב טוב today');
}

console.log('Mixed-direction phrases: a stated direction, a run for each Hebrew or Arabic phrase, and the same deck back.');
