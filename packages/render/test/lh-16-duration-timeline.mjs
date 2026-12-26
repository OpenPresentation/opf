import assert from 'node:assert/strict';
import {toSvg, resolvePresentation} from './catalog-harness.mjs';
import {loadFonts} from '../dist/fonts-node.js';
import {colorContrast} from '@openpresentation/opf/composition';
const fonts=await loadFonts();
for(const direction of ['ltr','rtl'])for(const dimensions of [{width:1280,height:720},{width:540,height:960}]){
  const document={language:direction==='rtl'?'ar':'en',design:{dimensions:{widthInches:dimensions.width/96,heightInches:dimensions.height/96},fontScheme:'roboto'},slides:[{layout:'timeline',title:'Six-week delivery',timeline:[{when:'Week 1',what:'Scope',duration:1},{when:'Weeks 2–5',what:'Build',duration:4},{when:'Week 6',what:'Launch'}]}]};
  const options={fonts,trace:true},bound=resolvePresentation(document,options).slides[0],layout=bound.geometry.items.find(item=>item.timelineLayout).timelineLayout;
  assert.ok(Math.abs(bound.design.dimensions.width-dimensions.width)<1e-6);assert.ok(Math.abs(bound.design.dimensions.height-dimensions.height)<1e-6);
  assert.equal(layout.overflow,false);
  const svg=toSvg(document,1,options),ranges=[...svg.matchAll(/<rect\b([^>]*data-opf-timeline-range="\d+"[^>]*)/g)];
  assert.equal(ranges.length,3);
  for(const [index,match] of ranges.entries())for(const key of ['x','y','width','height']){
    const actual=Number(new RegExp('(?:^|\\s)'+key+'="([^"]+)"').exec(match[1])[1]);
    assert.ok(Math.abs(actual-layout.ranges[index].box[key])<.001);
  }
  for(const label of ['Week 1','Weeks 2–5','Build','Launch'])assert.ok(svg.includes(label));
}
// #1304: a name on a solid block has a color that reads on it, and a planned block is an outline with the muted text color of a planned event.
for(const variant of ['light1','dark1']){
  const document={language:'en',design:{variant,fontScheme:'roboto'},slides:[{title:'Plan',timeline:[{what:'Scope',status:'done',duration:2},{what:'Build',status:'current',duration:4},{what:'Launch',status:'planned',duration:2}]}]};
  const svg=toSvg(document,1,{fonts,trace:true}),blocks=[...svg.matchAll(/<rect\b[^>]*data-opf-timeline-range="\d+"[^>]*>/g)].map(match=>match[0]),fill=text=>/ fill="(#\w+)"/.exec(text)[1];
  const color=name=>fill(svg.slice(svg.lastIndexOf('<text',svg.indexOf('>'+name+'<'))));
  assert.deepEqual(blocks.map(block=>/data-opf-timeline-status="(\w+)"/.exec(block)[1]),['done','current','planned']);
  assert.deepEqual(blocks.map(block=>/ stroke="/.test(block)),[false,false,true],'only the planned block is an outline');
  assert.equal(fill(blocks[0]),fill(blocks[1]));assert.notEqual(fill(blocks[2]),fill(blocks[0]));
  for(const [index,name] of ['Scope','Build','Launch'].entries())assert.ok(colorContrast(color(name),fill(blocks[index]))>=4.5,`${variant} ${name}`);
  assert.ok(!svg.includes('<circle'),'no dots');
}
console.log('duration ranges share exact SVG geometry in both directions and canvas shapes');
