import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// The decks name the gallery's roboto font scheme, so the host catalog is registered (./catalog-harness.mjs).
import {resolvePresentation, toSvg} from './catalog-harness.mjs';
import {FURNITURE_GAP} from '@openpresentation/opf/composition';
import {loadFonts} from '../dist/fonts-node.js';
const prepared = await loadFonts();
const bytes=await readFile(new URL('fixtures/jpeg/expected-1.png',import.meta.url));
const image={src:`data:image/png;base64,${bytes.toString('base64')}`,alt:'Visible furniture logo'};
const wideLogo=`data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100"/>').toString('base64')}`;
const longWordOutcomes=[];
// The header-left text wraps only between whole words: core's lines and the drawn <text> lines are each whole words of the source.
function wholeWords(geometry,svg,source){
 const words=source.split(' '),label=geometry.furniture.parts.find(part=>part.path==='design.header.start.text');
 const check=(lines,where)=>{
  assert.deepEqual(lines.map(line=>line.trim()).filter(Boolean).join(' ').split(' '),words,`${where} keep every word in order`);
  for(const line of lines)for(const word of line.trim().split(/\s+/).filter(Boolean))assert.ok(words.includes(word),`${where}: "${line}" breaks inside a word`);
 };
 check(label.fit.lines,'core lines');
 check([...svg.matchAll(/<text\b[^>]*data-opf-path="design\.header\.start\.text"[^>]*>([^<]*)<\/text>/g)].map(match=>match[1]),'drawn lines');
}
for(const measured of [false,true])for(const floor of [16,32])for(const [width,height]of [[1280,720],[720,1280]]){
 const deck={organization:{id:'opf',name:'Organization'},design:{fontScheme:'roboto',image:{fit:'cover'},dimensions:{widthInches:width/96,heightInches:height/96},header:{start:{image,text:'Keep both'},center:{text:'{{organization.name}}'},end:{text:'{{slide.section}}'}},footer:{start:{date:'Literal date'},end:{text:'{{slide.number}}'}}},slides:[{section:'Section',title:'Furniture',text:'Body',composition:{minFontSize:floor*.75,overflow:'error'}}]};
 const before=structuredClone(deck),config={...(measured?{fonts:prepared}:{}),trace:true},geometry=resolvePresentation(deck,config).slides[0].geometry,svg=toSvg(deck, 1,config);
 assert.deepEqual(geometry.diagnostics,[]);assert.deepEqual(deck,before);
 assert.ok(svg.includes('Visible furniture logo'));assert.ok(svg.includes('xMidYMid meet'));
 // RR-71: the zone is a row, so a narrow portrait zone leaves the text little room and it wraps beside the image, between
 // whole words only (core caps the image at FURNITURE_IMAGE_SHARE of the zone and never breaks a word silently).
 wholeWords(geometry,svg,'Keep both');
 assert.equal((svg.match(/data-opf-furniture-field=/g)??[]).length,geometry.furniture.parts.length);
 {const [picture,label]=geometry.furniture.parts.filter(part=>part.kind==='header'&&part.zone==='start');assert.deepEqual([picture.type,label.type],['image','text'],'image, then text');assert.ok(Math.abs(label.box.x-(picture.box.x+picture.box.width+FURNITURE_GAP*Math.min(width,height)/720))<.01,'text beside the image after the furniture gap');}
 for(const match of svg.matchAll(/<text\b([^>]*)data-opf-path="design\.(header|footer)\.[^"]+"([^>]*)>/g))assert.ok(Number(/font-size="([^"]+)"/.exec(match[0])[1])>=floor);
 const disabled=structuredClone(deck);disabled.slides[0].design={header:'none',footer:'none'};const plain=toSvg(disabled, 1,config);assert.ok(!plain.includes('data-opf-furniture-field'));
 // 0.38.0: a slide header or footer that names no zone keeps the deck's zones (only "none" hides them), so an empty object changes nothing.
 const empty=structuredClone(deck);empty.slides[0].design={header:{},footer:{}};assert.equal(toSvg(empty, 1,config),svg);
 // A word wider than its share beside a wide logo either fits whole or is core's text-overflow at the part (which the
 // renderer refuses under overflow: 'error'); it is never broken across lines.
 const long=structuredClone(deck);long.design.header.start={image:{src:wideLogo,alt:'Wide logo'},text:'Confidentiality'};long.slides[0].composition.overflow='warn';
 const longGeometry=resolvePresentation(long,config).slides[0].geometry,flagged=longGeometry.diagnostics.filter(entry=>entry.code==='text-overflow'&&entry.path==='design.header.start.text');
 if(flagged.length){
  assert.match(flagged[0].message,/break inside the word/);
  const strict=structuredClone(long);strict.slides[0].composition.overflow='error';
  assert.throws(()=>toSvg(strict, 1,config),{code:'layout-overflow'});
 }else{assert.deepEqual(longGeometry.diagnostics,[]);wholeWords(longGeometry,toSvg(long, 1,config),'Confidentiality');}
 longWordOutcomes.push(flagged.length?'overflow':'whole');
}
assert.ok(longWordOutcomes.includes('whole')&&longWordOutcomes.includes('overflow'),'a long word fits whole where there is room and is reported where there is not');
assert.throws(()=>toSvg({design:{header:{start:{date:true}}},slides:[{text:'Body',composition:{overflow:'error'}}]}, 1),{code:'layout-overflow'});
// FF-27 / FA-31: slide-number text, fixed formatted dates and host-supplied current dates.
{
 const deck={design:{fontScheme:'roboto',header:{center:{text:'Internal Use Only'}},footer:{start:{date:{value:'2026-04-23',format:'MMM d, yyyy'}},center:{date:{format:'MMMM d, yyyy'}},end:{text:'{{slide.number}} / {{deck.slideCount}}'}}},slides:[{title:'Title',design:{header:'none',footer:'none'}},{title:'Two',text:'Body'},{title:'Three',text:'Body'}]};
 const before=structuredClone(deck),config={trace:true,date:'2026-09-22'},resolved=resolvePresentation(deck,config);
 assert.deepEqual(deck,before);
 assert.deepEqual(resolved.slides.map(slide=>slide.geometry.diagnostics),[[],[],[]]);
 assert.equal(resolved.slides[0].geometry.furniture?.parts.length??0,0,'A title-slide override hides inherited furniture.');
 for(const index of [1,2]){
  const parts=resolved.slides[index].geometry.furniture.parts,svg=toSvg(deck, index + 1,{...config});
  assert.deepEqual(parts.map(part=>part.text),['Internal Use Only','Apr 23, 2026','September 22, 2026',`${index+1} / 3`]);
  for(const text of ['Apr 23, 2026','September 22, 2026',`${index+1} / 3`])assert.ok(svg.includes(text),text);
  assert.equal((svg.match(/data-opf-furniture-field="date"/g)??[]).length,2);assert.ok(!/<g[^>]*data-opf-furniture-editable="true"[^>]*data-opf-furniture-field="date"/.test(svg),'Formatted and current dates are generated, not editable source text.');
  assert.deepEqual(parts.find(part=>part.zone==='end').fields,[{type:'slideNumber',start:0,end:1}]);
 }
 assert.throws(()=>toSvg({design:{footer:{start:{date:true}}},slides:[{text:'Body',composition:{overflow:'error'}}]}, 1,{date:'22/09/2026'}),RangeError);
 const literal=toSvg({design:{footer:{start:{date:'Q3 2026'}}},slides:[{text:'Body'}]}, 1,{trace:true});
 assert.ok(/<g[^>]*data-opf-furniture-editable="true"[^>]*data-opf-furniture-field="date"/.test(literal),'A date string without dateFormat stays editable literal text.');
}
console.log('Furniture renderer passed: shared readable fields, combined image/text, generated metadata, fit images, local disabling and unresolved-content rejection.');
