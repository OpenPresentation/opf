import assert from 'node:assert/strict';
import {toSvg} from '../src/svg.js';
// The alignment decks below name the gallery's roboto font scheme, so they pass the host catalog (core Catalog[]) explicitly.
import {gallery as defaultCatalog} from '@openpresentation/gallery';
const catalogs=[defaultCatalog];
const deck={organization:{id:'acme',name:'Acme'},design:{header:{start:{text:'Confidential'},center:{text:'{{slide.section}}'},end:{text:'{{organization.name}}'}},footer:{start:{text:'{{slide.number}}'},center:{date:'2026-09-07'},end:{text:'Review'}}},slides:[{title:'Slide',section:'Results'}]};
const svg=toSvg(deck, 1,{trace:true});for(const text of ['Confidential','Results','Acme','2026-09-07','Review','design.header.start'])assert.ok(svg.includes(text),text);
const hidden=toSvg({...deck,slides:[{title:'Slide',design:{header:false,footer:false}}]}, 1);assert.ok(!hidden.includes('Confidential'));assert.ok(!hidden.includes('Review'));
for(const angle of [0,90,180]){const svg=toSvg({design:{background:{type:'gradient',gradient:{angle,stops:[{position:0,color:'#FF0000'},{position:1,color:'#0000FF'}]},opacity:.4}},slides:[{title:'Gradient'}]}, 1);assert.match(svg,/opacity="0.4"/);assert.ok(svg.includes(angle===0?'x1="0%"':angle===90?'y1="0%"':'x1="100%"'));}
for(const preset of ['pct5','ltHorz','diagStripe','wdUpDiag','openDmnd','wave']){
 const diagnostics=[],svg=toSvg({design:{background:{type:'pattern',pattern:{preset,foregroundColor:'#123456'}}},slides:[{}]}, 1,{onDiagnostic:d=>diagnostics.push(d)});
 assert.match(svg,/<pattern[^>]*>[^]*#123456[^]*<\/pattern>/,preset);assert.deepEqual(diagnostics,[],preset);
}
const stripe=preset=>toSvg({design:{background:{type:'pattern',pattern:{preset}}},slides:[{}]}, 1).match(/<pattern[^]*<\/pattern>/)[0];
assert.equal(stripe('wdUpDiag'),stripe('diagStripe'),'PPTX export writes diagStripe as wdUpDiag; the preview draws both alike');
const unknown=[];toSvg({design:{background:{type:'pattern',pattern:{preset:'engineDots'}}},slides:[{}]}, 1,{onDiagnostic:d=>unknown.push(d.code)});assert.deepEqual(unknown,['unsupported-pattern']);
const raster='data:image/png;base64,iVBORw0KGgo=';
assert.match(toSvg({design:{background:{type:'image',src:raster},watermark:{src:raster,opacity:.12}},slides:[{}]}, 1),/xMidYMid slice/);
console.log('Design preview: header/footer zones, inheritance suppression, angles, opacity, patterns, image background and watermark passed.');

assert.match(toSvg({design:{title:{ align: 'end' },contentAlignment:'center',contentBox:true},slides:[{title:'Right',text:'Center'}]}, 1),/text-anchor="end"/);

// Titles follow design.title.align only (unset: left, as core composition
// places them, RR-93a: and the tag, which sits over the title; WI-2: and the subtitle in the title area); body text follows contentAlignment; a slide's own contentAlignment keeps the tag and subtitle on the content. Default
// estimated measurement and accepted outline placement must agree.
{
  const {loadFonts}=await import('../src/fonts-node.js');
  const prepared = await loadFonts();
  const anchors=svg=>Object.fromEntries([...svg.matchAll(/<text\b[^>]*>/g)].map(m=>m[0]).filter(tag=>/data-opf-path="slides\.0\.(title|subtitle|tag|text)"/.test(tag)).map(tag=>[tag.match(/data-opf-path="slides\.0\.(\w+)"/)[1],tag.match(/text-anchor="(\w+)"/)?.[1]??'start']));
  // opf#1322 (2026-11-13): the body stays under the display size. A tracked display line that was measured with real faces is start-anchored
  // at core's own x (test/display-anchor-browser.mjs), so its anchor attribute no longer names its alignment.
  const slide={tag:'Tag',title:'Title',subtitle:'Subtitle',text:'Body',composition:{maxFontSizePx:54}};
  for(const options of [{},{fonts: prepared}]){
    assert.deepEqual(anchors(toSvg({design:{fontScheme:'roboto',contentAlignment:'center'},slides:[slide]}, 1,{...options,trace:true,catalogs})),{tag:'start',title:'start',subtitle:'start',text:'middle'});
    assert.deepEqual(anchors(toSvg({design:{fontScheme:'roboto',contentAlignment:'end',title:{ align: 'center' }},slides:[{...slide,design:{title:{ align: 'end' },contentAlignment:'start'}}]}, 1,{...options,trace:true,catalogs})),{tag:'start',title:'end',subtitle:'start',text:'start'});
  }
  console.log('Design preview alignment: the heading group uses titleAlignment (default left) and body uses contentAlignment with estimated and outline measurement.');
}