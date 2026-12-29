// opf#506, opf#1951: decks saved for Marp, Slidev and reveal.js keep every slide, and their style sheet repeats OPF's drawing.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {before,test} from 'node:test';
import {gallery} from '@openpresentation/gallery';
import {fromMarp,toMarp} from '@openpresentation/opf/marp';
import {fromReveal,toReveal} from '@openpresentation/opf/reveal';
import {fromSlidev,toSlidev} from '@openpresentation/opf/slidev';
import * as renderer from '@openpresentation/opf-render';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {loadMath} from '@openpresentation/opf-render/math';

const catalogs=[gallery],tools=[['marp',toMarp,fromMarp],['slidev',toSlidev,fromSlidev],['reveal',toReveal,fromReveal]];
let fonts;
before(async()=>{fonts=await loadFonts({pack:'office',substitutionPolicy:'visual'});});
const save=(write,deck,more={})=>write(deck,{renderer,drawing:{fonts,catalogs},name:'talk',...more});
const example=(name)=>JSON.parse(readFileSync(new URL(`../../../examples/${name}.opf.json`,import.meta.url),'utf8'));

for(const [tool,write,read] of tools)for(const name of ['technical/full-feature-tour','technical/content-payload-matrix'])test(`${tool}: ${name} comes back whole`,()=>{
 const deck=example(name),saved=save(write,deck),again=read(saved.text,{validate:false}).presentation,css=saved.files.find(file=>/style\.css$/.test(file.name)),all=saved.text+(css?new TextDecoder().decode(css.bytes):'');
 assert.deepEqual(saved.loss,[]);assert.equal(saved.lossless,true);
 assert.deepEqual(again.slides,deck.slides);
 for(const file of saved.files)if(file!==css)assert.ok(file.bytes.length>0&&all.includes(file.name.split('/').at(-1)),file.name);
 assert.deepEqual(save(write,deck).text,saved.text,'the same deck gives the same file');
});

const look=(deck)=>Object.fromEntries(tools.map(([tool,write])=>{const saved=save(write,deck),css=saved.files.find(file=>/style\.css$/.test(file.name));return [tool,saved.text+(css?new TextDecoder().decode(css.bytes):'')];}));

test('titles, lists, tables and quotations stay words to edit; a chart is a picture',()=>{
 const texts=look({slides:[{title:'Tide table',table:{columns:['Day','High'],rows:[['Mon','3.1 m']]}},{title:'Said',quote:{text:'Water waits for no one.',attribution:'Harbor master'}},{title:'Ships',chart:{type:'bar',data:{columns:['Year','Ships'],rows:[['2025',410]]}}}]});
 assert.match(texts.marp,/^# Tide table$/m);assert.match(texts.slidev,/\| Mon \| 3\.1 m \|/);assert.match(texts.marp,/^> .*Water waits/m);
 assert.match(texts.reveal,/<h1>Tide table<\/h1>/);assert.match(texts.reveal,/<td>Mon<\/td>/);
 for(const text of Object.values(texts))assert.match(text,/talk-media\/chart-1\.svg/);
});

test('what a browser would lay out another way: gauges, small capitals, paragraph spacing, links, a number beside its label',()=>{
 const deck={slides:[
  {title:'Score',metric:{label:'Net Promoter Score',value:41,gauge:{min:-100,max:100}}},
  {title:'Rooms',blocks:[{text:'Most guests named quiet first.\nThe rest came for the food.',paragraphSpacing:0.6},{list:['Garden wing','Courtyard'],caps:'small',letterSpacing:0.08}]},
  {title:'Go back',text:[{text:'To the first slide',link:'https://openpresentation.org'}]},
 ]};
 for(const [tool,text] of Object.entries(look(deck))){
  assert.match(text,/talk-media\/metric-1\.svg/,tool);
  assert.match(text,/font-variant-caps: small-caps/,tool);
  assert.match(text,/<br><span class="gap-\d+"><\/span>The rest/,tool);
  assert.match(text,/ a \{ color: #[0-9A-F]{6}; text-decoration: underline;/i,tool);
 }
});

test('page numbers keep the words around them',()=>{
 const texts=look({design:{footer:{end:{text:'{{slide.number}} / {{deck.slideCount}}'}}},slides:[{title:'One'},{title:'Two'}]});
 assert.match(texts.marp,/content: attr\(data-marpit-pagination\) " \/ " attr\(data-marpit-pagination-total\);/);
 assert.match(texts.slidev,/<SlideCurrentNo \/> \/ <SlidesTotal \/>/);assert.match(texts.reveal,/2 \/ 2/);
});

test('a Marp page number has the colors of its slide, and an odd page size is a theme in whole pixels',()=>{
 const saved=save(toMarp,{design:{dimensions:{widthInches:7.5,heightInches:13.333},footer:{end:{text:'{{slide.number}}'}}},slides:[{title:'Dark',design:{background:'#102030'}},{title:'Light',design:{background:'#FFFFFF'}}]});
 const colors=[...saved.text.matchAll(/section::after \{[^}]*?color: (#[0-9A-Fa-f]{6})/g)].map(([,color])=>color);
 assert.equal(new Set(colors).size,2,'light on dark, then dark on light');
 const theme=saved.files.find(file=>/theme\.css$/.test(file.name));
 assert.match(saved.text,/^theme: opf-720x1280$/m);assert.match(new TextDecoder().decode(theme.bytes),/width: 720px; height: 1280px;/);
});

test('reveal.js comes from the network with a hash, or from a folder of your own',()=>{
 const deck={slides:[{title:'One'}]},web=save(toReveal,deck).text,own=save(toReveal,deck,{revealPath:'lib/reveal',embedFonts:false});
 assert.match(web,/https:\/\/cdn\.jsdelivr\.net\/npm\/reveal\.js@[\d.]+\/dist\/[^"]+" integrity="sha384-/);
 assert.doesNotMatch(own.text,/https:\/\/cdn/);assert.match(own.text,/lib\/reveal\//);assert.ok(!own.files.some(file=>/ttf|woff/.test(file.name)));
});

test('review comments stay out of the file, and the report says so',()=>{
 for(const [tool,write,read] of tools){
  const saved=save(write,{slides:[{id:'one',title:'One'}],comments:[{slide:'one',author:'Dana Reyes',email:'dana@example.com',text:'Not for the audience'}]});
  assert.doesNotMatch(saved.text,/Dana|dana@|audience/,tool);
  assert.ok(saved.loss.includes('comments'),tool);
  assert.equal(read(saved.text).presentation.comments,undefined,tool);
 }
});

test('equations: LaTeX between dollar signs in Marp and Slidev, drawn in reveal.js, and back from all three (opf#509)',async()=>{
 await loadMath();
 const deck={slides:[{title:'Alone',math:'\\frac{1}{50}'},{title:['Rate ',{math:'c'}],text:['At ',{math:'c = 0.02',color:'#B42318'},' a month it costs $5 or $6.']},{title:'List',list:['a',['b ',{math:'x^2'}]]}]};
 for(const [tool,write,read] of tools){
  const saved=save(write,deck);assert.deepEqual(read(saved.text,{validate:false}).presentation.slides,deck.slides,tool);
  assert.doesNotMatch(saved.text,/[\ufffc\u{108000}-\u{10fffd}]/u,tool);
  if(tool==='reveal')assert.match(saved.text,/<svg[^>]*data-math="x\^2"/);else{assert.match(saved.text,/\$x\^2\$/,tool);assert.match(saved.text,/\\\$5/,`${tool}: a price is no equation`);}
 }
});
