import assert from 'node:assert/strict';
import {unzipSync,zipSync} from 'fflate';
import {toPptx, fromPptx, resolvePresentation} from './helpers/default-catalog.mjs';
import {loadFonts} from '@openpresentation/opf-render/fonts-node';
import {ENGINE_DEFAULT_COLOR_SCHEME} from '@openpresentation/opf/composition';
import PptxGenJS from 'pptxgenjs-plus';
const fonts=await loadFonts({pack: 'office'}),enc=new TextEncoder(),dec=new TextDecoder();
const deck={design:{fontScheme:'roboto',dimensions:{widthInches:5.625,heightInches:10}},slides:[{tag:'Source',title:'A complete heading with enough words to wrap across lines',subtitle:'Supporting text',text:'Body remains present'}]};
const bytes=await toPptx(deck,{fonts}),initial=(await fromPptx(bytes)).slides[0];
assert.equal(initial.title,deck.slides[0].title);
const subtitleOnly=await fromPptx(await toPptx({design:{fontScheme:'roboto'},slides:[{subtitle:'Keep the subtitle role'}]},{fonts}));
assert.equal(subtitleOnly.slides[0].title,undefined);assert.equal(subtitleOnly.slides[0].subtitle,'Keep the subtitle role');
const modify=mutate=>{const entries=unzipSync(bytes);mutate(entries);return zipSync(entries);};
const slide=(entries,mutate)=>entries['ppt/slides/slide1.xml']=enc.encode(mutate(dec.decode(entries['ppt/slides/slide1.xml'])));
const tags=entries=>Object.keys(entries).filter(file=>file.startsWith('ppt/tags/opfHeading'));
const data=bytes=>JSON.parse(Buffer.from(dec.decode(bytes).match(/val="([^"]+)"/)[1],'hex').toString());
const tagFile=entries=>tags(entries).find(file=>data(entries[file]).field==='title');
const editTag=(entries,mutate)=>{const file=tagFile(entries),xml=dec.decode(entries[file]),hex=xml.match(/val="([^"]+)"/)[1],value=data(entries[file]);mutate(value);entries[file]=enc.encode(xml.replace(hex,Buffer.from(JSON.stringify(value)).toString('hex').toUpperCase()));};
const legacy=await fromPptx(modify(entries=>{for(const file of tags(entries)){const xml=dec.decode(entries[file]),hex=xml.match(/val="([^"]+)"/)[1],value=data(entries[file]);delete value.boundary;delete value.separator;entries[file]=enc.encode(xml.replace(hex,Buffer.from(JSON.stringify(value)).toString('hex').toUpperCase()));}}));
// RR-105 (opf#1291): a wrapped title is one Title shape now, so without boundary tags its current text is the whole title.
assert.equal(legacy.slides[0].title,deck.slides[0].title,'Legacy tags on one title shape keep its current text');
// Line shapes with legacy tags (what exports before boundary tags wrote): a title with a tab still has one shape per line.
const lineDeck={...deck,slides:[{...deck.slides[0],title:'Agenda\tA complete heading with enough words to wrap across lines'}]},lineBytes=await toPptx(lineDeck,{fonts});
const lineEntries=unzipSync(lineBytes);for(const file of tags(lineEntries)){const xml=dec.decode(lineEntries[file]),hex=xml.match(/val="([^"]+)"/)[1],value=data(lineEntries[file]);delete value.boundary;delete value.separator;lineEntries[file]=enc.encode(xml.replace(hex,Buffer.from(JSON.stringify(value)).toString('hex').toUpperCase()));}
const oldTitleLines=resolvePresentation(lineDeck,{fonts}).slides[0].geometry.items.find(item=>item.field==='title').text.lines;
assert.ok(oldTitleLines.length>1);
assert.equal((await fromPptx(zipSync(lineEntries))).slides[0].title,oldTitleLines.map(line => line.replace(/ +$/u, '')).join('\n'),'Legacy tags retain current native line breaks without inventing source boundaries');
const changed=await fromPptx(modify(entries=>slide(entries,xml=>xml.replace('A complete','An edited'))));
assert.equal(changed.slides[0].title,initial.title.replace('A complete','An edited'),'Current native text wins over authoring source');
const reordered=await fromPptx(modify(entries=>slide(entries,xml=>{const shapes=[...xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(m=>m[0]);return xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,()=>shapes.pop());})));
for(const field of ['title','subtitle','tag'])assert.equal(reordered.slides[0][field],initial[field]);
const renamed=await fromPptx(modify(entries=>slide(entries,xml=>xml.replace(/name="OPF heading [^"]+"/g,'name="Renamed heading"'))));
assert.equal(renamed.slides[0].title,initial.title);
// Clearing a complete tagged heading in Office must not become an unknown-shape
// description or promote the body into its role. Tags never restore old text.
for(const field of ['title','subtitle','tag']) {
 const cleared=await fromPptx(modify(entries=>slide(entries,xml=>xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>shape.includes(`name="OPF heading slides.0.${field} line `)?shape.replace(/<a:t>[\s\S]*?<\/a:t>/g,'<a:t></a:t>'):shape))));
 assert.equal(cleared.slides[0][field].trim(),'');
 assert.ok(!JSON.stringify(cleared).includes('PowerPoint shape:'));
 assert.ok(JSON.stringify(cleared).includes('Body remains present'));
 for(const other of ['title','subtitle','tag'].filter(value=>value!==field))assert.equal(cleared.slides[0][other],initial[other]);
}
const corruptions={
  duplicate:entries=>slide(entries,xml=>xml.replace(/(<p:sp>(?:(?!<p:sp>)[\s\S])*?name="OPF heading slides\.0\.title line 0"[\s\S]*?<\/p:sp>)/,'$1$1')),
  badCount:entries=>editTag(entries,value=>value.count++),
  badIndex:entries=>editTag(entries,value=>value.line=-1),
  badGroup:entries=>editTag(entries,value=>value.group='slides.99.title'),
  badField:entries=>editTag(entries,value=>value.field='constructor'),
  badEncoding:entries=>{const file=tagFile(entries);entries[file]=enc.encode(dec.decode(entries[file]).replace(/val="[^"]+"/,'val="invalid"'));},
  mixedIdentity:entries=>{const file=tagFile(entries),xml=dec.decode(entries[file]),tag=xml.match(/<p:tag\s[^>]+\/>/)[0].replace('OPF_HEADING_V1','OPF_CODE_V1');entries[file]=enc.encode(xml.replace('</p:tagLst>',tag+'</p:tagLst>'));},
};
// RR-105 (opf#1291): a wrapped title is one shape, so the group corruptions (a missing, duplicated or inconsistent line) are checked on a
// title that keeps line shapes (a tab), as on every title before; on the one title shape each damage still keeps the visible words.
corruptions.missingTag=entries=>{delete entries[tagFile(entries)];};
const modifyLines=mutate=>{const entries=unzipSync(lineBytes);mutate(entries);return zipSync(entries);};
for(const [name,mutate] of Object.entries(corruptions)) {
  const issues=[],result=await fromPptx(modifyLines(mutate),{onDiagnostic:item=>issues.push(item)});
  assert.ok(issues.some(item=>item.code==='invalid-heading-provenance'),name);
  const text=JSON.stringify(result);for(const word of ['complete','heading','enough','words','wrap','across','lines'])assert.ok(text.includes(word),`${name}: retain native ${word}`);
  const single=JSON.stringify(await fromPptx(modify(mutate),{onDiagnostic:()=>{}}));
  for(const word of ['complete','heading','enough','words','wrap','across','lines'])assert.ok(single.includes(word),`${name}, one title shape: retain native ${word}`);
}
console.log(`Heading provenance: native edits, shape renaming/reordering and ${Object.keys(corruptions).length} damaged/ambiguous group fallbacks preserve visible words.`);

// A complete role prevents body promotion into *other*, absent heading roles.
// Compare every quote line, including repeated lines and the final attribution.
let roleCases=0;
for(const measured of [fonts,undefined])
for(const dimensions of [{widthInches:1280/96,heightInches:720/96},{widthInches:540/96,heightInches:960/96}]) {
 for(const headings of [{title:'Known title'},{tag:'Known tag'},{subtitle:'Known subtitle'},{title:'Known title',subtitle:'Known subtitle'}]) {
  const document={design:{dimensions,fontScheme:'roboto'},slides:[{...headings,quote:{text:'Keep this body line in the body. '.repeat(6),attribution:'A reviewer',source:'Recorded interview'}}]};
  const source=structuredClone(document),bound=resolvePresentation(document,{fonts:measured}).slides[0];
  const quoteParts=bound.geometry.items.find(item=>item.quoteLayout).quoteLayout.parts;
  const expectedLines=quoteParts.flatMap(part=>part.fit.lines.filter(Boolean));
  const expected=quoteParts.flatMap(part=>part.fit.lines.filter(Boolean).map(text=>({type:'text',text:[{
   // The measured export names the native weight faces (Roboto SemiBold body, Roboto Medium footer);
   // import maps them back to the family with the face's weight (FR-13; it was bold for the SemiBold body and nothing for the Medium
   // footer). The estimated export (no fonts) writes the family with b="1" for the body, which reads as bold.
   text,...(measured?{fontWeight:part.role==='body'?600:500}:part.role==='body'?{bold:true}:{}),
   fontSize:Math.round(part.fit.fontSize*75)/100,
   fontFamily:'Roboto',
   // The default ground's text slots (DD-07b: studio's light1 ground, so dark1 for the body and dark2 for the attribution).
   color:part.role==='body'?ENGINE_DEFAULT_COLOR_SCHEME.dark1:ENGINE_DEFAULT_COLOR_SCHEME.dark2
  }]})));
  const tagged=await toPptx(document,{fonts:measured}),copy=new Uint8Array(tagged),restored=(await fromPptx(tagged)).slides[0];
  assert.deepEqual(document,source);assert.deepEqual(tagged,copy);
  // FF-57: the unchanged export restores the quote payload, and no body line is promoted into an absent heading role.
  for(const field of ['title','subtitle','tag'])assert.equal(restored[field],headings[field]);
  // The root quote payload returns as the slide's own field (content topology).
  assert.deepEqual(restored.quote,source.slides[0].quote);assert.equal(restored.blocks,undefined);
  // The same quote authored without OPF_QUOTE_V1 tags (as PowerPoint would) keeps the text-line fallback checked below.
  const untagged=unzipSync(tagged);
  slide(untagged,xml=>xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>shape.includes('name="OPF quote ')?shape.replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/,''):shape));
  const exported=zipSync(untagged),result=(await fromPptx(exported)).slides[0];
  for(const field of ['title','subtitle','tag'])assert.equal(result[field],headings[field]);
  assert.deepEqual(result.blocks,expected);roleCases++;
  if(!headings.subtitle&&headings.title) {
   const parts=unzipSync(exported);let changed=false;
   slide(parts,xml=>xml.replace(/<p:sp>[\s\S]*?<\/p:sp>/g,shape=>{
    if(changed||shape.includes('OPF heading')||!shape.includes('<a:t>'))return shape;
    changed=true;
    return shape.replace(/<p:nvPr\s*\/>|<p:nvPr>([\s\S]*?)<\/p:nvPr>/,(_,content)=>`<p:nvPr>${content??''}<p:ph type="subTitle"/></p:nvPr>`);
   }));
   assert.ok(changed);
   const explicit=(await fromPptx(zipSync(parts))).slides[0];
   assert.equal(explicit.subtitle,expectedLines[0],'A current native subtitle placeholder remains authoritative');
   assert.deepEqual(explicit.blocks,expected.slice(1));
  }
 }
}
// Presentations without OPF roles retain the existing native geometry fallback.
const ordinary=new PptxGenJS(),native=ordinary.addSlide();
native.addText('Ordinary title',{x:.4,y:.3,w:8,h:.4,fontSize:28});
native.addText('Ordinary subtitle',{x:.4,y:.9,w:8,h:.3,fontSize:18});
native.addText('Ordinary body',{x:.4,y:2,w:8,h:1,fontSize:16});
const inferred=(await fromPptx(await ordinary.write({outputType:'nodebuffer'}))).slides[0];
assert.deepEqual(inferred.title,[{text:'Ordinary title',fontFamily:'Calibri'}]);assert.deepEqual(inferred.subtitle,[{text:'Ordinary subtitle',fontFamily:'Calibri'}]);
assert.deepEqual(inferred.blocks,[{type:'text',text:[{text:'Ordinary body',fontSize:16,color:'#000000'}],region:'block-1'}]);
console.log(`Heading role isolation: ${roleCases} wide/portrait quote imports, explicit native placeholders and ordinary untagged title/subtitle inference pass.`);
