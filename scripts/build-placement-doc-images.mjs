// Draws the pictures the placement guide (docs/placement.md) shows, into docs/images/placement/<name>.png.
//
//   node scripts/build-placement-doc-images.mjs          write the PNGs and manifest.json
//   node scripts/build-placement-doc-images.mjs --check  fail when a picture is missing, stale or not used by the guide (pnpm check:placement-doc-images)
//
// Every picture is one or more slides of a small inline deck, drawn by the renderer of this checkout (packages/render/dist) with the bundled
// office fonts, so the guide shows what the engine does. Each deck is validated first: an error fails the build. A picture with two or three
// panels sets the slides side by side at one scale, each under a label. manifest.json holds the SHA-256 of every panel's SVG, which is what
// --check compares (a PNG's bytes may differ between machines, the SVG does not).
import {createHash} from 'node:crypto';
import {mkdir,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'docs/images/placement');
const guide=path.join(root,'docs/placement.md');
const check=process.argv.includes('--check');
const {toSvg,toPng}=await import('../packages/render/dist/index.js');
const {loadFonts}=await import('../packages/render/dist/fonts-node.js');
const {gallery}=await import('../packages/gallery/dist/index.js');
const {validate}=await import('../packages/javascript/dist/index.js');

const svgImage=(from,to,w=300,h=400)=>`data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#g)"/><circle cx="${w/2}" cy="${h*0.42}" r="${w*0.15}" fill="#ffffff" fill-opacity=".35"/></svg>`).toString('base64')}`;
const PORTRAIT=svgImage('#c47a3a','#c47a3a');
const LANDSCAPE=svgImage('#4f7fa8','#4f7fa8',600,300);
const TEXT3=[{text:'Orders arrive'},{text:'Batches bake'},{text:'Boxes go out'}];
const PRICES={
 'Starter':[{surface:'card',blocks:[{text:'Starter'},{text:'$40 a month'}]},{surface:'card',blocks:[{text:'Neighborhood bakery with two shops'},{text:'$120 a month'}]}]
};
const four=[{text:'Stone oven'},{text:'Deck oven'},{text:'Convection oven'},{text:'Proofing box'}];

// A panel is [label, slide, deck options]; a picture is its panels in order, with a one-line purpose for the report.
const IMAGES={
 'd01-model':{what:'A title and three cards in a row: a block fills the space its group gives it',panels:[
  ['Three blocks in a group',{title:'Three plans',composition:{mode:'row'},blocks:[
   {surface:'card',blocks:[{text:'Starter'},{text:'$40 a month'}]},{surface:'card',blocks:[{text:'Studio'},{text:'$80 a month'}]},{surface:'card',blocks:[{text:'Bakery'},{text:'$120 a month'}]}]}]]},
 'd02-bottom':{what:'Put this at the bottom: a list beside a portrait, without and with anchor y bottom',panels:[
  ['No anchor',{title:'Before the morning bake',composition:{mode:'row'},blocks:[{image:{ src: PORTRAIT, alt: 'The baker at the oven', aspectRatio: 0.75 }},{list:['Tune the oven','Bake the test batch']}]}],
  ['anchor y: bottom',{title:'Before the morning bake',composition:{mode:'row'},blocks:[{image:{ src: PORTRAIT, alt: 'The baker at the oven', aspectRatio: 0.75 }},{list:['Tune the oven','Bake the test batch'],anchor:{y:'bottom'}}]}]]},
 'd03-center':{what:'Center these three: lines at the top, then anchor y middle with align center',panels:[
  ['No keys',{title:'How an order moves',composition:{mode:'column'},blocks:TEXT3}],
  ['anchor y: middle, align: center',{title:'How an order moves',design:{align:'center'},composition:{mode:'column',anchor:{y:'middle'}},blocks:TEXT3}]]},
 'd04-spread':{what:'Spread these apart: three lines together, then distribute between',panels:[
  ['No distribute',{title:'How an order moves',composition:{mode:'column'},blocks:TEXT3}],
  ['distribute: between',{title:'How an order moves',composition:{mode:'column',distribute:'between'},blocks:TEXT3}]]},
 'd05-picture':{what:'A picture at full size, then at 0.6 of its width, centered up and down',panels:[
  ['No size',{title:'The new oven',blocks:[{image:{src:LANDSCAPE,alt:'A stone oven'}}]}],
  ['size width 0.6, anchor y middle',{title:'The new oven',blocks:[{image:{src:LANDSCAPE,alt:'A stone oven'},size:{width:0.6},anchor:{y:'middle'}}]}]]},
 'd06-tracks':{what:'Two cards whose prices start at different heights, then at one height with tracks shared',panels:[
  ['tracks: none',{title:'Plans',composition:{mode:'row',tracks:'none'},blocks:PRICES.Starter}],
  ['tracks: shared',{title:'Plans',composition:{mode:'row',tracks:'shared'},blocks:PRICES.Starter}]]},
 'd07-modes':{what:'The same four blocks as a row, a column and a grid of two columns',panels:[
  ['mode: row',{title:'Four ovens',composition:{mode:'row'},blocks:four}],
  ['mode: column',{title:'Four ovens',composition:{mode:'column'},blocks:four}],
  ['mode: grid, columns: 2',{title:'Four ovens',composition:{mode:'grid',columns:2},blocks:four}]]},
 'd08-nine':{what:'A small round shape in nine positions of its space (x start, center, end by y top, middle, bottom)',panels:[
  ['anchor x and y',{title:'Nine places for a small shape',composition:{mode:'grid',columns:3,gap:0.02},blocks:
   ['top','middle','bottom'].flatMap(y=>['start','center','end'].map(x=>({surface:'card',blocks:[{shape:{ name: 'ellipse', aspectRatio: 1, fill: 'accent1' },size:{widthPx:56},anchor:{x,y}}]})))}]]},
 'd09-on-or-in':{what:'The guide\'s slide: anchor in the first card (words at its foot, the card keeps its height) and on the second card (the card shrinks to its words and sits at the foot)',panels:[
  ['Left card: anchor in its composition. Right card: anchor on the card',{title:'Two ways to say bottom',composition:{mode:'row'},blocks:[{surface:'card',composition:{anchor:{y:'bottom'}},blocks:[{text:'Starter'},{text:'$40'}]},{surface:'card',anchor:{y:'bottom'},blocks:[{text:'Bakery'},{text:'$120'}]}]}]]},
 'd10-size':{what:'A shape one half of its space wide, then 160 pixels wide, each beside text',panels:[
  ['size width 0.5 (a share)',{title:'A badge beside the text',composition:{mode:'row'},blocks:[{shape:{ name: 'roundedRectangle', fill: 'accent2' },size:{width:0.5,heightPx:64},text:'New'},{text:'Sourdough every Saturday from March.'}]}],
  ['size widthPx 160 (pixels)',{title:'A badge beside the text',composition:{mode:'row'},blocks:[{shape:{ name: 'roundedRectangle', fill: 'accent2' },size:{widthPx:160,heightPx:64},text:'New'},{text:'Sourdough every Saturday from March.'}]}]]},
 'd11-cards':{what:'Three cards: one fills the row, one hugs at the top, one hugs at the foot',panels:[
  ['Cards that fill and cards that hug',{title:'Cards that fill and cards that hug',composition:{mode:'row'},blocks:[
   {surface:'card',blocks:[{text:'Fills the row'},{text:'No key'}]},
   {surface:'card',anchor:{y:'top'},blocks:[{text:'Hugs at the top'},{text:'anchor y top'}]},
   {surface:'card',anchor:{y:'bottom'},blocks:[{text:'Hugs at the foot'},{text:'anchor y bottom'}]}]}]]},
 'd12-vertical-align':{what:'The same half-height shape three times: no key, anchor y bottom (the shape moves), verticalAlign bottom (its words move)',panels:[
  ['No key',{title:'A shape and its words',composition:{mode:'row'},blocks:[{shape:{ name: 'rectangle', fill: 'accent1' },text:'Fresh today',size:{height:0.5}},{text:'Beside the text.'}]}],
  ['anchor y: bottom',{title:'A shape and its words',composition:{mode:'row'},blocks:[{shape:{ name: 'rectangle', fill: 'accent1' },text:'Fresh today',size:{height:0.5},anchor:{y:'bottom'}},{text:'The shape moves.'}]}],
  ['verticalAlign: bottom',{title:'A shape and its words',composition:{mode:'row'},blocks:[{shape:{ name: 'rectangle', fill: 'accent1', verticalAlign: 'bottom' },text:'Fresh today',size:{height:0.5}},{text:'The words move.'}]}]]},
 'd13-spacing':{what:'The same slide with the default distances, then with gap, padding, headingGap and a card padding all changed',panels:[
  ['Default distances',{title:'Four distances',composition:{mode:'row'},blocks:[{surface:'card',blocks:[{text:'Mix'},{text:'Rest'}]},{surface:'card',blocks:[{text:'Bake'},{text:'Pack'}]}]}],
  ['gap 0.08, padding 0.14, headingGap 0.12, card padding 40',{title:'Four distances',composition:{mode:'row',gap:0.08,padding:0.14,headingGap:0.12},blocks:[{surface:{preset:'card',padding:40},blocks:[{text:'Mix'},{text:'Rest'}]},{surface:{preset:'card',padding:40},blocks:[{text:'Bake'},{text:'Pack'}]}]}]]},
 'd14-layout':{what:'A layout region that says bottom places its lone block there; the slide\'s own anchor replaces it',panels:[
  ['Region anchor y: bottom',{title:'The layout decides',layout:'custom:note-low',blocks:[{text:'A note that sits at the foot.',region:'main'}]}],
  ['Block anchor y: top wins',{title:'The slide decides',layout:'custom:note-low',blocks:[{text:'A note that sits at the top.',region:'main',anchor:{y:'top'}}]}]],
  catalogs:{custom:{layouts:{'note-low':{name:'Note low',direction:'column',regions:[{name:'title',size:'auto'},{name:'main',size:1,accepts:['text'],anchor:{y:'bottom'}}]}}}}},
};

const fonts=await loadFonts({pack:'office'});
const problems=[];
const manifest={};
const files={};
const sha=text=>createHash('sha256').update(text).digest('hex');
const PANEL_W={1:960,2:620,3:430};
const GAP=20,LABEL=34;
for(const [name,picture] of Object.entries(IMAGES)){
 const panels=[];
 for(const [label,slide] of picture.panels){
  const deck={$schema:'https://openpresentation.org/schema/opf/v1',name,language:'en-US',...(picture.catalogs?{catalogs:picture.catalogs}:{}),slides:[slide]};
  const report=validate(deck,{catalogs:[gallery]});
  const errors=report.findings.filter(finding=>finding.severity==='error');
  const warnings=report.findings.filter(finding=>finding.severity==='warning');
  for(const finding of [...errors,...warnings])problems.push(`${name} (${label}): ${finding.severity} ${finding.ruleId} ${finding.message}`);
  const diagnostics=[];
  const svg=toSvg(deck,1,{fonts,catalogs:[gallery],onDiagnostic:diagnostic=>diagnostics.push(diagnostic)});
  for(const diagnostic of diagnostics)problems.push(`${name} (${label}): ${diagnostic.code} ${diagnostic.message??''}`.trim());
  panels.push({label,svg});
 }
 manifest[name]=panels.map(panel=>sha(panel.svg));
 const width=PANEL_W[panels.length];
 const height=Math.round(width*9/16);
 const total=panels.length*width+(panels.length+1)*GAP;
 const canvasHeight=LABEL+height+GAP*2;
 let body='';
 for(const [index,panel] of panels.entries()){
  const x=GAP+index*(width+GAP);
  const png=await toPng(panel.svg,{fonts,scale:width/1280});
  body+=`<text x="${x}" y="${GAP+16}" font-family="Inter, Arial, sans-serif" font-size="${panels.length===1?20:18}" font-weight="700" fill="#33333f">${panel.label.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</text>`;
  body+=`<rect x="${x-1}" y="${GAP+LABEL-1}" width="${width+2}" height="${height+2}" fill="none" stroke="#c9c9d3"/>`;
  body+=`<image x="${x}" y="${GAP+LABEL}" width="${width}" height="${height}" href="data:image/png;base64,${Buffer.from(png).toString('base64')}"/>`;
 }
 const sheet=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${total}" height="${canvasHeight}" viewBox="0 0 ${total} ${canvasHeight}"><rect width="100%" height="100%" fill="#ffffff"/>${body}</svg>`;
 files[`${name}.png`]=Buffer.from(await toPng(sheet,{fonts,scale:1}));
}
const text=await readFile(guide,'utf8');
for(const file of Object.keys(files))if(!text.includes(`](images/placement/${file})`))problems.push(`docs/placement.md does not show images/placement/${file}`);
const manifestText=JSON.stringify(manifest,null,1)+'\n';

if(check){
 const current=await readFile(path.join(output,'manifest.json'),'utf8').catch(()=>null);
 if(current===null)problems.push('docs/images/placement/manifest.json is missing');
 else if(current!==manifestText)problems.push('docs/images/placement/manifest.json is stale (the engine draws a slide differently)');
 const present=await readdir(output).catch(()=>[]);
 for(const file of Object.keys(files))if(!present.includes(file))problems.push(`docs/images/placement/${file} is missing`);
 for(const file of present)if(file!=='manifest.json'&&!files[file])problems.push(`docs/images/placement/${file} belongs to no picture in the script`);
 if(problems.length){
  console.error(`Placement guide images are not up to date (run node scripts/build-placement-doc-images.mjs):\n${problems.map(problem=>`  ${problem}`).join('\n')}`);
  process.exit(1);
 }
 console.log(`Placement guide images: ${Object.keys(files).length} current.`);
}else{
 await rm(output,{recursive:true,force:true});
 await mkdir(output,{recursive:true});
 for(const [file,png] of Object.entries(files))await writeFile(path.join(output,file),png);
 await writeFile(path.join(output,'manifest.json'),manifestText);
 console.log(`Wrote ${Object.keys(files).length} placement guide images:\n  ${Object.entries(files).map(([file,png])=>`${file} ${Math.round(png.length/1024)} KB`).join('\n  ')}`);
 if(problems.length){console.error(problems.join('\n'));process.exit(1);}
}
