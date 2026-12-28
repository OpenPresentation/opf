import assert from 'node:assert/strict';
import {unzipSync, zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {XMLValidator} from 'fast-xml-parser';
const {toPptx, fromPptx} = await import(process.env.OPF_TEST_PPTX_MODULE ?? '../dist/index.js');
const decoder = new TextDecoder(), encoder = new TextEncoder();
const slide = 'ppt/slides/slide1.xml', master = 'ppt/slideMasters/slideMaster1.xml', theme = 'ppt/theme/theme1.xml';
const base = unzipSync(await toPptx({slides:[{}]}));
const layout = 'ppt/' + decoder.decode(base['ppt/slides/_rels/slide1.xml.rels']).match(/Type="[^"]*\/slideLayout"[^>]*Target="([^"]+)"/)[1].replace(/^\.\.\//, '');
const edit = (parts, path, change) => { parts[path] = encoder.encode(change(decoder.decode(parts[path]))); };
const bg = (parts, path, fill) => edit(parts, path, xml => xml.replace(/<p:bg>.*?<\/p:bg>/s, '').replace(/(<p:cSld\b[^>]*>)/, '$1' + (fill ? '<p:bg>' + fill + '</p:bg>' : '')));
const solid = hex => `<p:bgPr><a:solidFill><a:srgbClr val="${hex}"/></a:solidFill></p:bgPr>`;
const scheme = (slot, alpha='') => `<p:bgPr><a:solidFill><a:schemeClr val="${slot}">${alpha}</a:schemeClr></a:solidFill></p:bgPr>`;
const map = (parts, path, kind, slot) => edit(parts,path,xml => {
  const full = decoder.decode(parts[master]).match(/<p:clrMap ([^>]+)\/>/)[1].replace(/bg1="\w+"/,`bg1="${slot}"`);
  const override = `<p:clrMapOvr>${kind === 'master' ? '<a:masterClrMapping/>' : '<a:overrideClrMapping '+full+'/>'}</p:clrMapOvr>`;
  return xml.replace(/<p:clrMapOvr>.*?<\/p:clrMapOvr>/s,'').replace(/<\/(p:sld|p:sldLayout)>/,override+'</$1>');
});
let cases=0;
async function check(change, expected, diagnostic) {
  const parts = {...base};for(const path of [slide,layout,master])bg(parts,path,null);
  // Stable colors make expected output independent of the installed generator's theme.
  for(const [slot,hex] of [['accent1','123456'],['accent2','ABCDEF']]) edit(parts,theme,xml => xml.replace(new RegExp(`<a:${slot}>.*?</a:${slot}>`,'s'),`<a:${slot}><a:srgbClr val="${hex}"/></a:${slot}>`));
  change(parts);
  for(const [path,bytes] of Object.entries(parts)) if(path.endsWith('.xml'))assert.equal(XMLValidator.validate(decoder.decode(bytes)),true,path);
  const bytes=zipSync(parts), original=new Uint8Array(bytes), reports=[], themeReports=[];
  // Deck theme colors are reported separately (FF-24); translucent or missing
  // theme slots are not OPF color-scheme values. Backgrounds still resolve them.
  const imported=await fromPptx(bytes,{onDiagnostic:d=>(d.path?.startsWith('design.')?themeReports:reports).push(d)});
  // RR-96: a color map OPF cannot name as a variant (bg1 on an accent) is reported with the deck-level diagnostics too.
  assert.ok(themeReports.every(d=>d.code==='unsupported-theme-colors'||d.code==='unsupported-color-map'),JSON.stringify(themeReports));
  assert.deepEqual(bytes,original,'Native source bytes stay intact');
  assert.equal(validate(imported, {only: ['format']}).valid,true);
  const comparable = background => background?.opacity === undefined ? background : {...background, opacity: Math.round(background.opacity * 1e12) / 1e12};
  assert.deepEqual(comparable(imported.slides[0].design?.background),expected);
  if(diagnostic) {assert.equal(reports[0]?.code,diagnostic);assert.equal(reports[0]?.path,'slides.0.design.background');}
  // RR-96: an override that maps bg1 to an accent is not a variant OPF names; that is reported on slides[n].design.variant, apart from the background.
  else assert.deepEqual(reports.filter(d=>d.code!=='unsupported-color-map'),[]);
  if(expected) {
    const again=await fromPptx(await toPptx(imported));
    assert.deepEqual(comparable(again.slides[0].design.background),expected,'Resolved colors remain editable through another native round-trip');
  }
  cases++;
}
await check(p=>bg(p,master,solid('123456')),{type:'solid',color:'#123456'});
await check(p=>{bg(p,master,solid('123456'));bg(p,layout,solid('ABCDEF'));},{type:'solid',color:'#ABCDEF'});
await check(p=>{bg(p,master,solid('123456'));bg(p,layout,solid('ABCDEF'));bg(p,slide,solid('010203'));},{type:'solid',color:'#010203'});
await check(p=>{bg(p,master,solid('123456'));bg(p,slide,'<p:bgPr><a:noFill/></p:bgPr>');},{type:'solid',color:'#FFFFFF',opacity:0});
await check(p=>bg(p,slide,scheme('accent1','<a:alpha val="40000"/>')),{type:'solid',color:'accent1',opacity:.4});
// A translucent theme accent is no color of the deck's scheme, so it stays the color it paints.
for(const explicit of [false,true])await check(p=>{
  edit(p,theme,x=>x.replace('<a:accent1><a:srgbClr val="123456"/></a:accent1>','<a:accent1><a:srgbClr val="123456"><a:alpha val="20000"/></a:srgbClr></a:accent1>'));
  bg(p,slide,scheme('accent1',explicit?'<a:alpha val="50000"/>':''));
},{type:'solid',color:'#123456',opacity:explicit?.5:.2});
// RR-96: a plain bg1 background is the variant's own background: nothing to import (the color map carries it).
await check(p=>bg(p,master,scheme('bg1')),undefined);
await check(p=>{bg(p,master,scheme('bg1'));edit(p,master,x=>x.replace(/(<p:clrMap [^>]*)bg1="\w+"/,'$1bg1="accent1"'));},{type:'solid',color:'accent1'});
await check(p=>{bg(p,master,scheme('bg1'));map(p,layout,'override','accent1');edit(p,slide,x=>x.replace(/<p:clrMapOvr>.*?<\/p:clrMapOvr>/s,''));},{type:'solid',color:'accent1'});
await check(p=>{bg(p,master,scheme('bg1'));map(p,layout,'override','accent1');map(p,slide,'override','accent2');},{type:'solid',color:'accent2'});
// <a:masterClrMapping/> on a slide states no map of its own, so the layout's override still holds, as PowerPoint draws it (LH-96 writes for that).
await check(p=>{bg(p,master,scheme('bg1'));map(p,layout,'override','accent1');map(p,slide,'master');},{type:'solid',color:'accent1'});

const fillList = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill><a:gsLst><a:gs pos="0"><a:schemeClr val="accent1"/></a:gs><a:gs pos="100000"><a:schemeClr val="accent2"/></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill><a:solidFill><a:srgbClr val="13579B"/></a:solidFill>';
const setStyles = p => edit(p,theme,x=>x.replace(/<a:fillStyleLst>.*?<\/a:fillStyleLst>/s,`<a:fillStyleLst>${fillList}</a:fillStyleLst>`).replace(/<a:bgFillStyleLst>.*?<\/a:bgFillStyleLst>/s,`<a:bgFillStyleLst>${fillList}</a:bgFillStyleLst>`));
await check(p=>{
  setStyles(p);edit(p,theme,x=>x.replaceAll('<a:schemeClr val="phClr"/>','<a:schemeClr val="phClr"><a:alpha val="50000"/></a:schemeClr>'));
  bg(p,layout,'<p:bgRef idx="1001"><a:schemeClr val="accent2"><a:alpha val="40000"/></a:schemeClr></p:bgRef>');
},{type:'solid',color:'#ABCDEF',opacity:.5});
for(const index of [0,1000,1,1001,2,1002,3,1003]) {
  const expected = [0,1000].includes(index) ? {type:'solid',color:'#FFFFFF',opacity:0}
    : index%1000===1 ? {type:'solid',color:'accent2',opacity:.4}
    : index%1000===3 ? {type:'solid',color:'#13579B'}
    : {type:'gradient',gradient:{angle:90,stops:[{position:0,color:'#123456'},{position:1,color:'#ABCDEF'}]}};
  await check(p=>{setStyles(p);bg(p,layout,`<p:bgRef idx="${index}"><a:schemeClr val="accent2"><a:alpha val="40000"/></a:schemeClr></p:bgRef>`);}, expected);
}
// A layout/slide theme override replaces only the supplied theme component.
for(const owner of [layout,slide]) await check(p=>{
  bg(p,master,scheme('accent1'));
  const rels=owner.replace(/\/([^/]+)$/,'/_rels/$1.rels');
  edit(p,rels,x=>x.replace('</Relationships>','<Relationship Id="rIdThemeOverride" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/themeOverride" Target="../theme/themeOverride1.xml"/></Relationships>'));
  const colorScheme=decoder.decode(p[theme]).match(/<a:clrScheme.*?<\/a:clrScheme>/s)[0].replace('123456','654321');
  p['ppt/theme/themeOverride1.xml']=encoder.encode(`<a:themeOverride xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${colorScheme}</a:themeOverride>`);
  edit(p,'[Content_Types].xml',x=>x.replace('</Types>','<Override PartName="/ppt/theme/themeOverride1.xml" ContentType="application/vnd.openxmlformats-officedocument.themeOverride+xml"/></Types>'));
},{type:'solid',color:'#654321'});

await check(p=>{
  setStyles(p);
  bg(p,slide,'<p:bgRef idx="1003"><a:schemeClr val="accent1"/></p:bgRef>');
  const format=decoder.decode(p[theme]).match(/<a:fmtScheme.*?<\/a:fmtScheme>/s)[0].replaceAll('13579B','2468AC');
  p['ppt/theme/themeOverride1.xml']=encoder.encode(`<a:themeOverride xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${format}</a:themeOverride>`);
  edit(p,'ppt/slides/_rels/slide1.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rIdThemeOverride" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/themeOverride" Target="../theme/themeOverride1.xml"/></Relationships>'));
  edit(p,'[Content_Types].xml',x=>x.replace('</Types>','<Override PartName="/ppt/theme/themeOverride1.xml" ContentType="application/vnd.openxmlformats-officedocument.themeOverride+xml"/></Types>'));
},{type:'solid',color:'#2468AC'});

await check(p=>{
  bg(p,master,scheme('accent1'));
  // Relationships, not standard filenames, identify the effective theme.
  p['ppt/theme/custom-brand.xml']=p[theme];delete p[theme];
  edit(p,'ppt/slideMasters/_rels/slideMaster1.xml.rels',x=>x.replace('../theme/theme1.xml','../theme/custom-brand.xml'));
  edit(p,'[Content_Types].xml',x=>x.replace('/ppt/theme/theme1.xml','/ppt/theme/custom-brand.xml'));
},{type:'solid',color:'accent1'});

for(const [change,code] of [
  [p=>bg(p,slide,scheme('missing')),'unsupported-background-fill'],
  [p=>{bg(p,master,solid('123456'));bg(p,slide,'<p:bgPr><a:pattFill prst="pct5"/></p:bgPr>');},'unsupported-background-fill'],
  [p=>{bg(p,slide,scheme('accent1'));delete p[theme];},'unsupported-background-fill'],
  [p=>bg(p,slide,scheme('accent1','<a:tint val="50000"/>')),'unsupported-background-fill'],
  [p=>{bg(p,slide,scheme('accent1'));edit(p,theme,x=>x.replace('<a:accent1><a:srgbClr val="123456"/></a:accent1>','<a:accent1><a:schemeClr val="accent1"/></a:accent1>'));},'unsupported-background-fill'],
  [p=>bg(p,slide,'<p:bgRef idx="9999"><a:schemeClr val="accent1"/></p:bgRef>'),'unsupported-background-fill'],
  [p=>{setStyles(p);bg(p,slide,'<p:bgRef idx="1"><a:schemeClr val="missing"/></p:bgRef>');},'unsupported-background-fill'],
]) await check(change,undefined,code);

// Expected RGB values were independently calculated with Python colorsys HLS,
// rounding to the nearest eight-bit channel only after the complete sequence.
const transformsXml = operations => operations.map(([name,value]) => `<a:${name} val="${value}"/>`).join('');
for (const [operations,hex] of [
  [[['lumMod',50000]], '#091A2B'],
  [[['lumMod',50000],['lumOff',50000]], '#579ADC'],
  [[['lumOff',50000],['lumMod',50000]], '#1F5A94'],
  [[['lumMod',50000],['lumOff',20000],['lumMod',50000]], '#0D2740'],
  [[['lum',75000]], '#96BFE9'],
  [[['lumOff',200000],['lumMod',50000]], '#2C80D3'],
  [[['lumOff',-200000]], '#000000'],
  [[['lumMod',200000]], '#2468AC'],
]) for (const owner of [slide,master]) await check(p=>bg(p,owner,scheme('accent1',transformsXml(operations))),{type:'solid',color:hex});
for (const [operations,opacity] of [
  [[['alpha',40000],['alphaMod',50000]], .2],
  [[['alphaMod',50000],['alpha',40000]], .4],
  [[['alpha',40000],['alphaOff',20000],['alphaMod',50000]], .3],
  [[['alpha',40000],['alphaMod',50000],['alphaOff',20000]], .4],
  [[['alpha',40000],['alphaOff',-50000]], 0],
  [[['alphaMod',200000]], 1],
  [[['alpha',40000],['alphaMod',50000],['alphaOff',20000],['alphaMod',50000]], .2],
]) await check(p=>bg(p,slide,scheme('accent1',transformsXml(operations))),{type:'solid',color:'accent1',...(opacity===1?{}:{opacity})});
for (const [hex,operations,expected] of [
  ['000000',[['lumOff',50000]],'#808080'],
  ['FFFFFF',[['lumMod',50000]],'#808080'],
  ['808080',[['lumOff',25000]],'#C0C0C0'],
  ['FF0000',[['lumMod',50000]],'#800000'],
  ['00FF00',[['lumMod',50000],['lumOff',50000]],'#80FF80'],
]) await check(p=>bg(p,slide,`<p:bgPr><a:solidFill><a:srgbClr val="${hex}">${transformsXml(operations)}</a:srgbClr></a:solidFill></p:bgPr>`),{type:'solid',color:expected});
// Theme transforms precede reference transforms; placeholder transforms follow
// the reference. Keep precision and order across all three layers.
await check(p=>{
  setStyles(p);
  edit(p,theme,x=>x.replace('<a:accent1><a:srgbClr val="123456"/></a:accent1>','<a:accent1><a:srgbClr val="123456"><a:lumMod val="50000"/><a:alpha val="40000"/></a:srgbClr></a:accent1>').replaceAll('<a:schemeClr val="phClr"/>','<a:schemeClr val="phClr"><a:lumMod val="50000"/><a:alphaOff val="20000"/></a:schemeClr>'));
  bg(p,layout,'<p:bgRef idx="1001"><a:schemeClr val="accent1"><a:lumOff val="20000"/><a:alphaMod val="50000"/></a:schemeClr></p:bgRef>');
},{type:'solid',color:'#0D2740',opacity:.4});
await check(p=>bg(p,slide,'<p:bgPr><a:solidFill><a:sysClr val="window" lastClr="123456"><a:lumMod val="200000"/></a:sysClr></a:solidFill></p:bgPr>'),{type:'solid',color:'#2468AC'});
await check(p=>{
  setStyles(p);edit(p,theme,x=>x.replaceAll('<a:schemeClr val="accent1"/>','<a:schemeClr val="accent1"><a:lumMod val="50000"/><a:alpha val="40000"/><a:alphaMod val="50000"/></a:schemeClr>'));
  bg(p,slide,'<p:bgRef idx="1002"><a:schemeClr val="accent2"/></p:bgRef>');
},{type:'gradient',gradient:{angle:90,stops:[{position:0,color:'#091A2B33'},{position:1,color:'#ABCDEF'}]}});
for (const xml of ['<a:alphaMod val="-1"/>','<a:alphaOff val="100001"/>','<a:lum val="100001"/>','<a:lumMod/>','<a:lumMod val="no"/>','<a:lumMod val="50000"><a:unknown/></a:lumMod>','<a:lumMod val="50000"/><a:tint val="50000"/>']) await check(p=>bg(p,slide,scheme('accent1',xml)),undefined,'unsupported-background-fill');

const themed={slides:[{design:{background:{type:'theme',slot:'dark1',opacity:.25}}}]};
const restored=await fromPptx(await toPptx(themed));
assert.equal(restored.slides[0].design.background.opacity,.25,'Theme-slot export retains background opacity');
console.log(`Native background inheritance passed: ${cases} layout/master/theme/map/reference/diagnostic cases and theme-slot opacity.`);
