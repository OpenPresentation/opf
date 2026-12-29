// opf#1961: capitals and letter spacing that a theme gives its titles and tags are written on the runs of the PowerPoint file. A title or tag
// that carries just those comes back as plain text, so the theme keeps deciding them; what a run sets for itself stays on the run.
import assert from 'node:assert/strict';
import {gallery} from '@openpresentation/gallery';
import {fromPptx, toPptx} from '../dist/index.js';

const options = {catalogs: [gallery]};
for (const theme of ['boardroom', 'sidebar', 'keynote', 'swiss', 'atelier', 'signal']) {
  const deck = {name: 'Look', design: {theme}, slides: [
    {title: 'Annual results', subtitle: 'Board meeting'},
    {tag: 'Outlook', title: 'What will drive next year', text: 'Four lanes open to Singapore.'},
    {tag: [{text: 'Outlook', letterSpacing: 0.3}], title: ['Two of ', {text: 'three', caps: 'all', letterSpacing: 0.2}, ' sign'], text: 'Long deals.'},
  ]};
  const presentation = await fromPptx(await toPptx(deck, options), options), [cover, plain, own] = presentation.slides;
  assert.equal(presentation.design.theme, theme);
  assert.deepEqual([cover.title, cover.subtitle], ['Annual results', 'Board meeting'], theme);
  assert.deepEqual([plain.tag, plain.title], ['Outlook', 'What will drive next year'], theme);
  assert.equal(own.tag[0].letterSpacing, 0.3, `${theme}: the tag's own spacing`);
  const word = own.title.find(run => run.text === 'three');
  assert.deepEqual([word.caps, word.letterSpacing], ['all', 0.2], `${theme}: the word's own look`);
}
