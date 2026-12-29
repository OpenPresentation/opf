// One current signed categorical histogram adaptation. Never native-bin eligibility.
import assert from 'node:assert/strict';
import {digest} from './identity.mjs';
import {inspectSevenArchive,bindSevenPhase,archiveDependencies} from './seven-chart-archive.mjs';
import {currentSevenSource,currentSevenArchiveContext,classifyCurrentSeven} from './seven-value-current.mjs';
import {sevenWorkbookAliasPartition} from './seven-value-archive.mjs';
import {assertCurrentSevenPublicData} from './seven-signed-pareto.mjs';
export const HISTOGRAM_VALUE_PROFILE='seven-histogram-classic-single-value-edit-v1';
export const HISTOGRAM_SNAPSHOT_PROFILE='seven-histogram-classic-setter-native-archives-v1';
export const HISTOGRAM_SELECTION=Object.freeze({slideIndex:2,seriesIndex:1,pointIndex:1,newValue:43});
// RR-105 Keynote fix 4 (2026-11-12): default fallback changed from a classic chart to a picture of OPF's own preview, 2026-11-12,
// supervisor decision for the owner, vetoable. The four chartex slides' mc:Fallback is now a picture and their classic chart parts are
// gone; the classic histogram (ppt/charts/chart2.xml), its workbook and every mc:Choice are unchanged. The native edits recorded under
// docs/handoff/2026-11-11 ran on the previous archive.
// RR-105 (#1290, 2026-11-12, chart workbook properties): only docProps/core.xml (creator, lastModifiedBy) and docProps/app.xml
// (Application) inside the seven embedded workbooks changed; every slide, chart part and workbook sheet, table and string part is
// byte-identical (part-by-part comparison of the all-seven chartex:'native' export of f3f0b2b1f and of this commit). Previous:
// {bytes:226821,sha256:'0ef9865fa636d57b3fa37d370884d507414d0377a5c56209cbddbabea308c567'}.
// RR-105 (#1290, 2026-11-12, notes page size): only ppt/presentation.xml changed (p:notesSz), part-by-part comparison with the
// export of 885219b9c. Previous: {bytes:226668,sha256:'c19ae4cda7488d6e25ffa48f6076a47ff51b740b4b37f11695aa85d1ea94224e'}.
// RR-105 (#1290, 2026-11-12, document properties): only docProps/app.xml changed (Application), part-by-part comparison with the
// export of 6e4da7119. Previous: {bytes:226667,sha256:'e3fa122fe5828ba09b64a883225db6560d65ab4ac75493d77e39836dd9393218'}.
// RR-105 (#1290, 2026-11-12, Company from the organization): only docProps/app.xml changed (no Company), part-by-part comparison
// with the export of af10f356f. Previous: {bytes:226652,sha256:'f2499b203652415226846220044d3bdc0853571a0f25ab2cc87d35e8ed083382'}.
// RR-105 (#1290, 2026-11-12, default alt text): only the seven slide parts changed, each by a generated descr on its chart frame
// (and its chartex picture fallback); part-by-part comparison with the export of ed9f0f909. Previous: {bytes:226636,sha256:'2022a31171208f984f7f3c1ccb2945d58598da6ce33a1c33c239bc4e6754e9db'}.
// RR-105 (#1290, 2026-11-12, layout names): only two slide layout parts changed, by their p:cSld name (Blank, Title Only); part-by-part
// comparison with the export of 6d0ba7d86. Previous: {bytes:226889,sha256:'167d0033ec26f33f5bc5a533dcc78f6925272f0f9c6e940298ca9577860becf2'}.
// RR-105 (opf#1293, 2026-11-13, theme font references): only the seven slide parts (each title's typeface written as +mj-lt and the
// like) and their ppt/tags/opfSlideN.xml native style fingerprints changed; each slide part equals the export of f75d6876b once every
// reference is resolved to the theme's family, and every chart, chartex, workbook and other part is byte-identical (part-by-part
// comparison). Previous: {bytes:226882,sha256:'84b02122f21a4fad9c592acd4bec3d5800be9b5608bb8be9b79b49d7d3b2d3f8'}.
// 0.35 layout-record change (owner decision 2026-11-18): layout tags only; only the 34 ppt/tags/opfLayout*.xml parts changed (the copied
// layout records and their hashes), part-by-part comparison with the export of 1f47d14a7. Previous: {bytes:226852,sha256:'d4e2aa819f10f1bda10f45c9ec7de8a404961d984125c457f28a9469200b7a1b'}.
// 0.35 region names (owner decision 2026-11-18): layout tags and placeholder names only; only the ppt/tags/opfLayout*.xml parts and 32 slide
// layouts whose only change is the placeholder cNvPr names from region names differ, part-by-part comparison with the export of 1f47d14a7.
// Previous: {bytes:226867,sha256:'22b22e26fc2f096be89dacc7f2d76440e0b6e2ed9ea83afc75451be5634684a6'}.
// 0.35 one arrangement key (owner decision 2026-11-18): layout tags only; only the 6 ppt/tags/opfLayout*.xml parts of agenda, agenda-split, process, flow, vertical-flow and
// inverted-pyramid differ (their record hash), part-by-part comparison with the export of 6578ab9db.
// Previous: {bytes:226752,sha256:'c375cf5049a1b2a02842190070578288916e7f54091216f454063e7585ac7bb0'}.
// 0.35 process absorbs flow (owner decision 2026-11-18): layout removed and renamed only; the `flow` slide layout and its ppt/tags/opfLayout*.xml part are removed with the later
// parts renumbered and the master, content-type and rels entries retargeted, `vertical-flow` is renamed `vertical-process` (cSld name, tag id and reference) and the process tag's
// record hash moved; part-by-part comparison with the export of 58735de64 after renumbering, no slide, chart, media or theme part differs.
// Previous: {bytes:226748,sha256:'eca0713d55f468a1fc1f86a8e614e198c71cac30e2c91e8f567e7de538107cb8'}.
// 0.35 one row-or-column vocabulary (owner decision 2026-11-18): layout tags only; only the 24 ppt/tags/opfLayout*.xml parts of the records that said flow none or design.contentDirection, whose record hash changed differ, part-by-part comparison with the export of eed73db34.
// Previous: {bytes:224775,sha256:'c81b9110f1255587ae5207bdaf7635b88b1cec904948e99e4cf66ee5a2b53ab3'}.
// 0.35 titlePosition (owner decision 2026-11-18): layout removed; layout tags only; the agenda-split slide layout and its ppt/tags/opfLayout*.xml part removed with the later parts renumbered and the master sldLayoutId list, master rels and [Content_Types].xml retargeted; the record hashes of the cycle, matrix and vertical-process tags; no slide layout geometry or placeholder name changed; part-by-part comparison with the export of 6d60192cb after renumbering.
// Previous: {bytes:224768,sha256:'73797fb5df62231d66806ee49684d5ec53b9d2107d5862caee3992ee72f05db8'}.
// 0.35 integration merged with main (owner decision 2026-11-18): layout tags, removals and renames only; only the org-chart ppt/tags/opfLayout*.xml part (its record hash; the record's description) differs from the export of the branch before the merge, 2baa023fe; against the export of main 5ffcef407 every part differs only in the ppt/tags/opfLayout*.xml parts, slide-layout placeholder names from the region names, the removed flow and agenda-split slide layouts and tags (later parts renumbered; master sldLayoutId list and rels, [Content_Types].xml and layout/slide rels retargeted) and vertical-flow renamed vertical-process; no slide, chart, media or theme part differs; part-by-part comparison with the export of 2baa023fe.
// Previous: {bytes:222791,sha256:'ec4dca43643897703946222dfae32f2e8b689b4ad8fb209551fb28919fceed27'}.
// 0.35 list columns by default (owner decision 2026-11-18): layout tags only; only the ppt/tags/opfLayout*.xml parts of agenda, faq and list differ (their record hashes: the records dropped listColumns); no slide layout, slide, chart, media or theme part differs; part-by-part comparison with the export of 175b55711.
// Previous: {bytes:222792,sha256:'e362f6c0797e45a3ad04cf2fcc51e11f75c3fe11b4ec451337e35df839b79336'}.
// 0.35.1 column anchors (owner decision 2026-11-23): layout tags only; only the ppt/tags/opfLayout*.xml parts of two-column and three-column differ (their record hashes: the records' anchor went from bottom to middle); no slide layout, slide, chart, media or theme part differs; part-by-part comparison with the export of 7697b2664.
// Previous: {bytes:222790,sha256:'664db47e0148f2cacae21b6818a5f3cfaeebb63fb5f9e295e46030f671436341'}.
// LH-194 to LH-199, the layout-sweep fixes (owner decision 2026-11-24, "Yes, refresh them"): layout tags and one chart part; only the ppt/tags/opfLayout*.xml parts of agenda, pillars, chart-beside, code, dashboard and team differ (their record hashes), and ppt/charts/chart7.xml, the column chart with negative values, whose plot area is written with layoutTarget inner (the negative-bar fix); no slide layout, slide, other chart, media or theme part differs; part-by-part comparison with the export of af413076e.
// Previous: {bytes:222788,sha256:'3b41ad559ae3b8e933813241ce6717fa91ae6799110b2a46e4271ebed1eb4417'}.
// opf#1415, choices 1 to 3, the chart label fix and option D (owner decision 2026-11-24, "Yes, refresh them"): three chart parts; only ppt/charts/chart2.xml, chart3.xml and chart7.xml differ, each in its data label bodies, written with wrap="none" (choice 2); no slide, layout, tag, media or theme part differs; part-by-part comparison with the export of 6f7548244.
// Previous: {bytes:222791,sha256:'5eba8a9f1f5e1e6293a73e69ef79aef620f409cf81daccf557071d66b706050e'}.
// DD-05 cover on the brand ground (owner decision 2026-12-04, "My answer is yes to both"): the cover layout record carries design.variant brand; only ppt/slideLayouts/slideLayout2.xml (the Cover layout) and its ppt/tags/opfLayout1.xml part differ; no slide, chart, media or theme part differs; the export with the variant removed from the cover record reproduces the previous pin byte for byte.
// Previous: {bytes:222804,sha256:'ff801e6045ed260d3b2e695d2e7197ccc9764dc050db694ea68d765911ebd83e'}.
// DD-09 six second treatments as gallery layout records (owner's yes to resealing, 2026-12-04): an export with the catalog registered writes every catalog layout as a native slide layout (RR-81), so six more ppt/slideLayouts/slideLayout*.xml parts and their ppt/tags/opfLayout*.xml tags are written and the later ones renumber; only slide layout, layout tag and packaging parts ([Content_Types].xml, the master's layout list and relationships, the slides' layout relationships) differ; no slide, chart, media or theme part differs; the export with the six records removed from the gallery reproduces the previous pin byte for byte.
// Previous: {bytes:222933,sha256:'c82b7113ce22c9efcedf354227fe89e006cb293bd777d5607bae7fe6538ce4d4'}.
// DD-07b studio is the engine default theme: the seven-chart source names no theme, so its export carries studio's colors and Figtree.
// Previous: {bytes:235196,sha256:'f6e8bc98ac1dc923cd9b960e8ce9c1d5981bdeccda6432cbac693109697fea52'}.
// DD-31 chartex label colors (opf#1628; PowerPoint passes of 2026-12-05): a chartex part writes its text in literal sRGB and its scheme fills and lines as the theme slot after the slide's color map, the style part carries each chart's data-label color, and a funnel's labels are white on a bar of relative luminance under 0.45, else the dark text, in the preview and in PowerPoint; only ppt/charts/chartEx1-4.xml and style1-4.xml differ, and the funnel's fallback picture (ppt/media/svg-6-4.svg and image-6-1.png, its labels white on the #097D65 bars instead of #F8F5EF); no slide, layout, tag or theme part differs; part-by-part comparison with the export of 307656499.
// Previous: {bytes:235627,sha256:'0542329f07e404205b202611604cfab1797de935bea34e7280124bd1e4f85f7a'}.
// FR-14 surface with DD-31 (merge of origin/main d9bbc83ab, 2026-12-16; FR-14's reseal decision of 2026-12-04, vetoable): main's DD-31 export plus FR-14's layout tags. Part-by-part comparison with FR-14's previous pin (235631 bytes, b33cd32e...): only ppt/charts/chartEx1-4.xml and style1-4.xml and the funnel's fallback picture (ppt/media/svg-6-4.svg, image-6-1.png) differ, DD-31's parts above; no slide, layout, tag or theme part differs, so the ppt/tags/opfLayout*.xml parts keep FR-14's record hashes.
// Previous: {bytes:235890,sha256:'41b07513f9bb9c9f1d6f547da5b70dbd38a85716bda583333aa3d3f40167091d'}.
// FR-17 align (2026-12-16; the standing 0.38.0 reseal yes, vetoable by the owner): the layout tags store a record's current key form (`align`). Part-by-part comparison with the export of origin/main bf894c8a7 (which reproduces the previous pin): only eleven ppt/tags/opfLayout*.xml parts differ, in their stored record hash; no slide, layout, chart, media, theme or document part differs.
// Previous: {bytes:235894,sha256:'5137d47b1351a12fc82e4e2495d3e2949e2736565863fd839f24819215f7a3f0'}.
// FR-15 anchor (2026-12-16; the release operator's order at FR-15's merge turn, under the standing 0.38.0 reseal yes, vetoable by the owner): FR-15 converted the gallery layout records' anchors to { y }. Part-by-part comparison with the export of origin/main 306272bd4 (which reproduces the previous pin): only 22 ppt/tags/opfLayout*.xml parts differ, each only in its stored record hash field; no slide, layout, chart, media, theme or document part differs.
// Previous: {bytes:235893,sha256:'604083c0f4fd950d2b0d3e1d5bddbe391687793056dff1277e12366923dbb474'}.
// LH-200 (2026-12-17; the release operator's order for LH-200's reseal, under the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed): four new gallery layout records and the opener rule. Part-by-part comparison with the export of origin/main c43d5bab6 (which reproduces the previous pin): the four added layouts (Cover top, Cover middle, Chart under title, Section centered) with their relationships and tags, their registration (8 content-type overrides, 4 sldLayoutId entries, master relationships rId48-51), the renumbering of the other 44 layouts (byte-identical by name; the seven slides keep their layouts by name), and Cover split and Section picture, whose title is now ctrTitle over a subTitle placeholder; no chart, workbook, slide content, media, theme or document part differs.
// Previous: {bytes:235890,sha256:'29092051db24a47378656c0ea589ce0c5efcb23e085028e3173a36c5cf54cf3f'}.
// Title keys (opf#1690, 2026-12-17; the release operator's order for the title keys' reseal, under the standing 0.38.0 reseal yes and the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed): the gallery layout records carry the title keys. Part-by-part comparison with the export of origin/main a1969ceeb (which reproduces the previous pin): only the 20 ppt/tags/opfLayout*.xml parts of those records differ, each only in its stored record hash (decoded); no slide, layout, chart, workbook, media, theme or document part differs.
// Previous: {bytes:244902,sha256:'729a6f345135d70222a40a1b109e58045b8546a39416ac975dd0451faf555cd6'}.
// PNG engine (opf#1833, 2026-12-22; under the owner's standing yes of 2026-12-18 to refresh locked test files that an approved change moves): resvg-napi replaces resvg-js. Part-by-part comparison with an export of the old engine (which reproduces the previous pin): only the fallback pictures ppt/media/image-1-1.png, image-4-1.png, image-5-1.png and image-6-1.png differ, each only in how the PNG file is packed (decoded pixels identical); no slide, layout, chart, workbook, theme or document part differs.
// Previous: {bytes:244963,sha256:'48bae71da45bc3142f14d76227a707b4258cbe361879f243d8d7d37d6545cf0c'}.
// opf#1554 (2026-12-23), compared part by part with the export of origin/main 58d7386f3: only ppt/charts/chart7.xml differs, the inner plot of a bar chart with a value below zero.
// Previous: {bytes:239947,sha256:'8fbb0079155ccbdd65641ac8c2b8f8dec1644eb5cd39255a645fe6a0892f8502'}.
// Chart and column defaults (2026-12-23, the owner's yes to the drawing changes with before and after pictures). Part-by-part comparison with the export of origin/main 2c6d2c097 (which reproduces the previous pin): only ppt/charts/chart7.xml (gapWidth 80, was 150, and the caption's edge) and the column gap of slideLayout20, 38, 41, 44 and 45 differ.
// Previous: {bytes:239952,sha256:'8ea35505bdbff81e591519414d4de01d7ab50c63623d05c6b0d1669cf961a469'}.
// Box chart look (opf#1922, 2026-12-25, the owner's yes to the PowerPoint look with before and after pictures). Part-by-part comparison with an export of the previous sources (which reproduces the previous pin): only the fallback picture of the box chart, ppt/media/image-4-1.png and svg-4-2.svg, differs.
// Previous: {bytes:239956,sha256:'015305dad41a3fbada6123402ad342b2d4d6972b77c4d74c2fac837fbf83032a'}.
// PowerPoint background styles (opf#1981, 2026-12-28, the owner's request that every exported object follows PowerPoint's color map). Part-by-part comparison with the export of 0.39.0 (which reproduces the previous pin): only colors differ in chart2, chart3, chart7, the four chartEx parts and their style parts; the seven slides and the 40 slide layouts with a plain background leave it to the slide master, which now carries it; the seven ppt/tags/opfSlide*.xml fingerprints follow. No chart data, workbook, media or theme part differs.
// Previous: {bytes:239965,sha256:'35239b9758631ab88a427c3a404fcd653a915ac80f7c5da16f6ef68957978dfa'}.
// White cards on the light2 background (2026-12-28): the export differs from the previous pin only in slideLayout11.xml and slideLayout16.xml, whose color map says bg2="lt1" instead of "lt2".
// Previous: {bytes:238922,sha256:'28c90d22f914d9e07d35863daf45ae72f3a32b9b368ff101e7073a8c6150ba15'}.
// Eight list diagram layouts (opf#1957): the export differs from the previous pin only in the slide layouts, their tags and the numbers that point to them.
// Previous: {bytes:238929,sha256:'79be4d8052fc74dd20dc01a075bb76498c8bda219c24a77766ca6ce9b955cd74'}.
// Board and tiles layouts, the studio theme's own type and the closing layout without its own alignment (opf#1959 to 1961, 2026-12-29).
// Previous: {bytes:254531,sha256:'e78ecc5d346def8a487ab98c422673eec23ff861de180f1a6b51de1a63fc182d'}.
export const HISTOGRAM_SOURCE_ARCHIVE=Object.freeze({bytes:258644,sha256:'b94f41f317872a741eb06c697edb54bfca3d98af79da7177bca37acff824a70c'});
export const HISTOGRAM_SOURCE_ARCHIVE_BEFORE_RR105_PICTURE=Object.freeze({bytes:184592,sha256:'04c92723efe8485678dc087ab88506486542aee860ad7bc4db11005600ab55fb'});
const keys=(value,names)=>assert.deepEqual(Object.keys(value).sort(),[...names].sort());
const modelHash=value=>digest(Buffer.from(JSON.stringify(value)));
const actionKeys=['op','slideIndex','shapeId','shapeName','branch','sourceType','comChartType','seriesIndex','maxSeriesCount','seriesName','chartPart','chartFamily','dataId','dimensionIndex','layoutId','dataFormula','workbookPart','worksheet','workbookCells','pointIndex','expectedValues','newValues','inputSha256','sourceModelSha256'];
export function assertHistogramAction(action){
 keys(action,actionKeys);
 for(const [key,value]of Object.entries({op:'set-seven-classic-histogram-values',slideIndex:2,shapeId:3,shapeName:'OPF chart 2',branch:'direct',sourceType:'histogram',comChartType:51,seriesIndex:1,maxSeriesCount:1,seriesName:'Value',chartPart:'ppt/charts/chart2.xml',chartFamily:'classic',dataId:null,dimensionIndex:null,layoutId:null,dataFormula:'Sheet1!$B$2:$B$5',worksheet:'Sheet1',workbookCells:['B2','B3','B4','B5'],pointIndex:1,expectedValues:[42,31,-8,19],newValues:[43,31,-8,19]}))assert.deepEqual(action[key],value,key);
 assert.match(action.workbookPart,/^ppt\/embeddings\/Microsoft_Excel_Worksheet[0-9]*\.xlsx(?![\s\S])/u);
 for(const key of ['inputSha256','sourceModelSha256'])assert.match(action[key],/^[a-f0-9]{64}(?![\s\S])/u);
 return action;
}
export function bindHistogramActionFile(bytes,action){
 assertHistogramAction(action);assert.ok(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=4194304);
 const parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));assertHistogramAction(parsed);assert.deepEqual(parsed,action);
 return{action:structuredClone(action),actionModelSha256:modelHash(action),actionFileIdentity:{bytes:bytes.length,sha256:digest(bytes)}};
}
function selected(archive){
 const shapes=archive.slides[1].shapes.filter(shape=>shape.kind==='chart');assert.equal(shapes.length,1);const shape=shapes[0];
 assert.deepEqual([shape.branch,shape.id,shape.name,shape.chart.family,shape.chart.construct],['direct',3,'OPF chart 2','classic','c:barChart']);
 assert.equal(shape.chartPart,'ppt/charts/chart2.xml');assert.equal(shape.chart.series.length,1);assert.equal(shape.chart.workbook.sheet,'Sheet1');
 const references=archive.slides.flatMap(slide=>slide.shapes).filter(other=>other.kind==='chart'&&other.chart.workbook.part===shape.chart.workbook.part);assert.equal(references.length,1,'This closed histogram owns one separate workbook');return shape;
}
export function bindCurrentHistogram(input,source,selection,{root,deps=archiveDependencies()}={}){
 assert.deepEqual(source,currentSevenSource(root));assert.deepEqual(selection,HISTOGRAM_SELECTION);
 assert.deepEqual(source.slides[1],{title:'histogram',chart:{type:'histogram',data:{columns:['Region','Value'],rows:[['North',42],['South',31],['East',-8],['West',19]]}}});
 const archiveContext=currentSevenArchiveContext(root,source),archive=inspectSevenArchive(input,deps,archiveContext),shape=selected(archive),chart=shape.chart,series=chart.series[0];
 const classification=classifyCurrentSeven(archive,source);assert.equal(classification[1].representation,'classic-column-fallback');
 assert.deepEqual(series,{index:'0',order:'0','c:tx':{formula:'Sheet1!$B$1',values:['Value']},'c:cat':{formula:'Sheet1!$A$2:$A$5',values:['North','South','East','West']},'c:val':{formula:'Sheet1!$B$2:$B$5',values:[42,31,-8,19]}});
 const action={op:'set-seven-classic-histogram-values',slideIndex:2,shapeId:shape.id,shapeName:shape.name,branch:'direct',sourceType:'histogram',comChartType:51,seriesIndex:1,maxSeriesCount:1,seriesName:'Value',chartPart:shape.chartPart,chartFamily:'classic',dataId:null,dimensionIndex:null,layoutId:null,dataFormula:series['c:val'].formula,workbookPart:chart.workbook.part,worksheet:chart.workbook.sheet,workbookCells:['B2','B3','B4','B5'],pointIndex:1,expectedValues:[42,31,-8,19],newValues:[43,31,-8,19],inputSha256:digest(input),sourceModelSha256:modelHash(source)};
 assertHistogramAction(action);histogramNumericReadback(archive,action);
 const arrays=archive.slides.flatMap(slide=>slide.shapes.filter(s=>s.kind==='chart').flatMap(s=>s.chart.family==='classic'?s.chart.series.map(v=>v['c:val'].values):s.chart.caches.flatMap(c=>c.dimensions.filter(d=>d.kind==='cx:numDim').map(d=>d.values))));assert.equal(Math.max(...arrays.map(a=>a.length)),4);
 return{archive,archiveContext,action,actionModelSha256:modelHash(action),classification,census:{arrays:arrays.length,maximum:4},representation:'classic-column-fallback',nativeTypeQualified:false};
}
export function histogramNumericReadback(archive,action){
 assertHistogramAction(action);const shape=selected(archive),chart=shape.chart,series=chart.series[0];assert.equal(chart.workbook.part,action.workbookPart);assert.equal(series['c:val'].formula,action.dataFormula);
 const cells=chart.workbook.cells;const workbookValues=action.workbookCells.map(cell=>{const found=cells.filter(row=>row.cell===cell);assert.equal(found.length,1);return found[0].value;});
 assert.deepEqual(series['c:val'].values,workbookValues,'Actual histogram cache/workbook disagree');
 const expectedCells=[['Region','Value'],...['North','South','East','West'].map((category,index)=>[category,workbookValues[index]])].flatMap((row,i)=>row.map((value,j)=>({cell:String.fromCharCode(65+j)+(i+1),value})));
 assert.deepEqual(cells,expectedCells,'Complete categorical histogram workbook required');return{values:[...series['c:val'].values],workbookValues};
}
export function compareHistogramPersisted({input,saved,source,action,phases,imports,root,deps=archiveDependencies()}){
 const bound=bindCurrentHistogram(input,source,HISTOGRAM_SELECTION,{root,deps});assert.deepEqual(bound.action,action);const after=inspectSevenArchive(saved,deps,bound.archiveContext);
 assert.deepEqual(sevenWorkbookAliasPartition(after),sevenWorkbookAliasPartition(bound.archive));
 const expected=structuredClone(bound.archive.slides),shape=selected({slides:expected});shape.chart.series[0]['c:val'].values[0]=43;const cell=shape.chart.workbook.cells.filter(row=>row.cell==='B2');assert.equal(cell.length,1);cell[0].value=43;
 assert.deepEqual(after.canvas,bound.archive.canvas);assert.deepEqual(after.slides,expected,'Whole-seven parsed archive changed beyond the one histogram cache/workbook cell');
 bindSevenPhase(bound.archive,phases.original);bindSevenPhase(after,phases['saved-reopened']);histogramNumericReadback(after,action);
 const baseline=imports.original.document;assertCurrentSevenPublicData(baseline,source,bound.archiveContext);const wanted=structuredClone(baseline);wanted.slides[1].chart.data.rows[0][1]=43;
 assert.deepEqual(imports['saved-reopened'].document,wanted,'Full public import must retain only the one histogram numeric edit');assert.deepEqual(imports['saved-reopened'].diagnostics,imports.original.diagnostics,'Actual histogram and whole-seven diagnostics must remain exact');
 return{profile:HISTOGRAM_VALUE_PROFILE,inputSha256:digest(input),savedSha256:digest(saved),representation:'classic-column-fallback',nativeTypeQualified:false,nativeAcceptance:false,registryAcceptance:false};
}
