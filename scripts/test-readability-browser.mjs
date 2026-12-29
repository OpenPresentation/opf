import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {withRecords} from './ecosystem-records.mjs';
const sourceRequire=createRequire(new URL('../packages/render/package.json',import.meta.url)),{chromium}=sourceRequire('playwright');
const output=path.resolve(process.argv[2]??'artifacts/readability-browser'),installed=process.argv[3]==='installed';
const consumer=path.resolve('artifacts/npm/consumer'),require=installed?createRequire(path.join(consumer,'package.json')):sourceRequire;
const moduleUrl=(name,source)=>installed?pathToFileURL(require.resolve(name)).href:new URL(source,import.meta.url).href;
const {toSvg, resolvePresentation}=await import(moduleUrl('@openpresentation/opf-render','../packages/render/dist/svg.js'));
const {loadFonts}=await import(moduleUrl('@openpresentation/opf-render/fonts-node','../packages/render/dist/fonts-node.js'));
const {toPptx}=await import(moduleUrl('@openpresentation/opf-pptx','../packages/pptx/dist/index.js'));
const pptxRequire=installed?require:createRequire(new URL('../packages/pptx/package.json',import.meta.url)),{unzipSync}=pptxRequire('fflate'),{XMLParser}=pptxRequire('fast-xml-parser');
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false}),array=v=>v===undefined?[]:Array.isArray(v)?v:[v];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),fonts=await loadFonts(),{registry}=fonts;
const rich=['Visible ',{text:'small requested run',fontSize:9,bold:true},' and x',{text:'2',superscript:true}];
// E3 (#1606): a fontSize written on a run in a table cell is the author's size. The selected floor diagnoses text that does not
// fit; it does not raise a written run. The table keeps one trial size and a written run scales with it (composition.ts,
// "its runs scale with `trial`"), so when the floor raises the cell's own text the written run keeps its proportion to that
// text and stays under the floor. Fixture 3 is the table whose header cell holds the 9 pt run of `rich`: the run must be
// present in the preview and in PPTX (whole or split across text nodes), draw at exactly 9 pt where the floor raises nothing,
// keep the same ratio to its cell's text at every floor, stay under the floor, and draw at one size in both outputs.
const WRITTEN_PT=9,WRITTEN_RUN='small requested run',TABLE_FIXTURE=3,TABLE_CELL='slides.0.table.rows.0.1',CELL_TEXT='Visible';
const words=text=>text.trim().split(/\s+/).filter(Boolean);
const isPiece=text=>text.trim()!==''&&WRITTEN_RUN.includes(text.trim());
const joined=pieces=>pieces.flatMap(piece=>words(piece.text)).join(' ');
const oneSize=(sizes,epsilon)=>sizes.every(size=>Math.abs(size-sizes[0])<epsilon);
const tableRatio=new Map();
// Fixture 4 is a stress table with no written size that cannot fit at the larger floors: its glyphs must still meet the floor
// (the engine reports the overflow, opf/text-overflow, instead of drawing under the floor), so its diagnostics are allowed.
const STRESS_FIXTURE=4,stressRows=Array.from({length:14},(_,row)=>[`Row ${row+1} of the stress table`,`Readable value ${row+1}`]);
const fixtures=[{text:'Short plain text retains its words.'},{text:rich},{list:[{text:'First idea',description:'Supporting detail.'},{text:'Second idea',description:[{text:'Small request',fontSize:9,italic:true}]}]},{table:{columns:['Item','Value'],rows:[['Plain cell',rich],['Second row','Readable data']]}},{table:{columns:['Item','Value'],rows:stressRows}}];

// The readability contract (E3): every glyph meets the selected floor, in the preview and in PPTX, except a run whose size the
// author wrote in a table cell (shapes and overlays follow the same rule; E3's own tests cover them). checkPreview and
// checkNative are that contract; the negative cases below must fail it before any deck is drawn.
function checkPreview(glyphs,{floor,table,key,info}) {
 const pieces=table?glyphs.filter(glyph=>glyph.path===TABLE_CELL&&isPiece(glyph.text)):[];
 for(const glyph of glyphs)if(!pieces.includes(glyph))assert.ok(glyph.size+1e-4>=floor,info({glyph,note:'every glyph the author did not size meets the floor'}));
 if(!table)return undefined;
 assert.equal(joined(pieces),WRITTEN_RUN,info({pieces,note:'the written table run is drawn'}));assert.ok(oneSize(pieces.map(piece=>piece.size),1e-3),info({pieces}));
 const writtenPx=pieces[0].size,cellText=glyphs.find(glyph=>glyph.path===TABLE_CELL&&glyph.text.trim()===CELL_TEXT);assert.ok(cellText,info({cell:glyphs.filter(glyph=>glyph.path===TABLE_CELL)}));
 assert.ok(writtenPx<floor,info({writtenPx,note:'a written run is not raised to the floor'}));
 const ratio=writtenPx/cellText.size;
 if(floor===16){assert.ok(cellText.size>floor,info({cellText}));assert.ok(Math.abs(writtenPx-WRITTEN_PT*4/3)<.02,info({writtenPx,note:'exactly 9 pt where the floor raises nothing'}));tableRatio.set(key,ratio);}
 else assert.ok(Math.abs(ratio-tableRatio.get(key))<.002,info({writtenPx,cellText:cellText.size,ratio,expected:tableRatio.get(key),note:'the written run scales only with its table'}));
 return writtenPx;
}
function checkNative(native,{floor,table,writtenPx,info}) {
 assert.ok(native.length>2);
 const nativePieces=table?native.filter(run=>isPiece(run.text)):[];
 for(const run of native){assert.ok(Number.isFinite(run.points),info({run}));if(!nativePieces.includes(run))assert.ok(run.points+.005>=floor*.75,info({run,note:'every PPTX run the author did not size meets the floor'}));}
 if(!table)return;
 assert.equal(joined(nativePieces),WRITTEN_RUN,info({nativePieces,note:'the written table run is exported'}));assert.ok(oneSize(nativePieces.map(run=>run.points),.006),info({nativePieces}));
 assert.ok(Math.abs(nativePieces[0].points*4/3-writtenPx)<.02,info({writtenPx,points:nativePieces[0].points,note:'one size in the preview and in PPTX'}));
 if(floor===16)assert.ok(Math.abs(nativePieces[0].points-WRITTEN_PT)<.006,info({points:nativePieces[0].points}));
}
{
 // Negative cases: each breaks the contract in one way and must be rejected.
 const info=extra=>JSON.stringify(extra),glyph=(text,path,size)=>({text,path,size,family:'Roboto'}),key='self-test';
 const good=[glyph('Readable source','slides.0.title',24),glyph('Visible ',TABLE_CELL,32),glyph(WRITTEN_RUN,TABLE_CELL,12),glyph('Plain cell','slides.0.table.rows.1.0',22.4)];
 checkPreview(good,{floor:16,table:true,key,info});tableRatio.delete(key);
 const reject=(name,run)=>{assert.throws(run,assert.AssertionError,name);tableRatio.delete(key);};
 reject('an unwritten table cell under the floor',()=>checkPreview(good.map(g=>g.text==='Plain cell'?{...g,size:12}:g),{floor:16,table:true,key,info}));
 reject('body text under the floor',()=>checkPreview([glyph('Short plain text','slides.0.text',12),glyph('Readable source','slides.0.title',24),glyph('Tag','slides.0.tag',16)],{floor:16,table:false,key,info}));
 reject('a written run raised to the floor',()=>checkPreview(good.map(g=>g.text===WRITTEN_RUN?{...g,size:16}:g),{floor:16,table:true,key,info}));
 reject('a written run that is not drawn',()=>checkPreview(good.filter(g=>g.text!==WRITTEN_RUN),{floor:16,table:true,key,info}));
 reject('a written run under its written size',()=>checkPreview(good.map(g=>g.text===WRITTEN_RUN?{...g,size:10}:g),{floor:16,table:true,key,info}));
 const native=[{text:'Readable source',points:18},{text:'Visible ',points:24},{text:WRITTEN_RUN,points:9},{text:'Plain cell',points:16.8}];
 checkNative(native,{floor:16,table:true,writtenPx:12,info});
 reject('an unwritten PPTX run under the floor',()=>checkNative(native.map(r=>r.text==='Plain cell'?{...r,points:9}:r),{floor:16,table:true,writtenPx:12,info}));
 reject('a PPTX size that differs from the preview',()=>checkNative(native.map(r=>r.text===WRITTEN_RUN?{...r,points:12}:r),{floor:16,table:true,writtenPx:12,info}));
 reject('a written run missing from PPTX',()=>checkNative(native.filter(r=>r.text!==WRITTEN_RUN),{floor:16,table:true,writtenPx:12,info}));
 console.log('8 negative cases rejected: unwritten cell, body text and PPTX runs under the floor; a written run raised, shrunk, missing or exported at another size.');
}
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:process.platform==='win32'&&!process.env.CI?'msedge':undefined}),results=[],errors=[],requests=[],stressDiagnostics=[];
try {
 const page=await browser.newPage();page.on('pageerror',error=>errors.push(error.message));await page.route(/^https?:/,route=>{requests.push(route.request().url());return route.abort();});await page.setContent('<style>body{margin:0}</style><main></main>');
 await page.evaluate(async faces=>{for(const face of faces)document.fonts.add(await new FontFace(face.family,`url(${face.dataUrl})`,{weight:String(face.weight),style:face.italic?'italic':'normal'}).load());await document.fonts.ready;},registry.embeddedFonts);
 for(const measured of [false,true])for(const [width,height]of [[1280,720],[720,1280]])for(const floor of [16,24,32])for(const [fixture,payload]of fixtures.entries()) {
  const deck = withRecords({design:{fontScheme:'roboto',dimensions:{widthInches:width/96,heightInches:height/96}},slides:[{title:'Readable source',tag:'Floor test',composition:{minFontSize:floor*.75,overflow:fixture===STRESS_FIXTURE?'warn':'error'},...structuredClone(payload)}]}),before=structuredClone(deck),options={trace:true,...(measured?{fonts}:{})};
  const bound=resolvePresentation(deck,options).slides[0],svg=toSvg(deck,1,options);assert.deepEqual(deck,before);if(fixture!==STRESS_FIXTURE)assert.deepEqual(bound.geometry.diagnostics,[]);else stressDiagnostics.push(bound.geometry.diagnostics.length);
  await page.setViewportSize({width,height});
  const glyphs=await page.evaluate(async svg=>{
   document.querySelector('main').innerHTML=svg;await document.fonts.ready;
   return [...document.querySelectorAll('text,tspan')].flatMap(node=>{
    const text=[...node.childNodes].filter(child=>child.nodeType===Node.TEXT_NODE).map(child=>child.textContent).join('');
    return text?[{text,path:node.closest('[data-opf-path]')?.getAttribute('data-opf-path'),size:parseFloat(getComputedStyle(node).fontSize),family:getComputedStyle(node).fontFamily}]:[];
   });
  },svg);
  assert.ok(glyphs.length>2);
  const table=fixture===TABLE_FIXTURE,info=extra=>JSON.stringify({measured,width,height,floor,fixture,...extra}),key=`${measured}|${width}|${height}`;
  const writtenPx=checkPreview(glyphs,{floor,table,key,info});
  const bytes=await toPptx(deck,options),files=unzipSync(bytes),xml=parser.parse(new TextDecoder().decode(files['ppt/slides/slide1.xml'])),native=[];
  const visit=node=>{if(!node||typeof node!=='object')return;for(const run of array(node['a:r'])){if(String(run['a:t']??''))native.push({text:String(run['a:t']),points:Number(run['a:rPr']?.sz)/100});}for(const [key,value]of Object.entries(node))if(key!=='a:r')for(const child of array(value))visit(child);};visit(xml);
  assert.ok(native.length>2);
  checkNative(native,{floor,table,writtenPx,info});
  results.push({measured,width,height,floor,fixture,glyphs,native,svgSha256:hash(svg),pptxSha256:hash(bytes)});
  if(measured&&floor===32&&(fixture===1||fixture===3)){const name=`${fixture===1?'rich':'table'}-${width}`;await writeFile(path.join(output,`${name}.svg`),svg);await page.screenshot({path:path.join(output,`${name}.png`)});}
 }
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 await writeFile(path.join(output,'report.json'),JSON.stringify({node:process.version,browser:browser.version(),installed,lockSha256:installed?hash(await readFile(path.join(consumer,'package-lock.json'))):undefined,verifierSha256:hash(await readFile(new URL(import.meta.url))),results,errors,requests,scope:'48 offline measured/estimated wide/portrait browser cases at selected floors 16/24/32; actual SVG glyph font sizes and separately parsed editable native run sizes. Source metadata stays exact. Browser sizes allow 0.0001px serialization precision and native sizes allow half a 0.01pt unit. No native Office execution, raster equivalence or general layout-quality certification.'},null,2)+'\n');
 assert.ok(stressDiagnostics.some(count=>count>0),'the stress table overflows at some floor, so the floor is really tested');
 console.log(`${results.length} offline browser/PPTX cases honor selected glyph floors while preserving source metadata (the stress table overflows in ${stressDiagnostics.filter(Boolean).length} of ${stressDiagnostics.length} and stays at the floor).`);
}finally{await browser.close();}
