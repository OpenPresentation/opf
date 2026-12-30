// Current-corpus admission. Historical checkpoint03 remains a separate contract.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {digest,fileIdentity} from './identity.mjs';
import {inspectSevenArchive,archiveDependencies} from './seven-chart-archive.mjs';
import {bindSingleSevenValueTarget,comparePersistedSevenValueEdit} from './seven-value-archive.mjs';
import {assertSevenValueRawPreservation} from './seven-value-raw.mjs';
import {currentSignedParetoContext} from './seven-signed-pareto.mjs';

export const CURRENT_SEVEN_FIXTURE='packages/pptx/test/fixtures/chartex-fallback-main.json';
// RR-105 (#1290, 2026-11-12, chart workbook properties): the fixture's `source` review record and `entries` export hashes moved; its
// `decks` (and `decks['all-seven']`, the only part this route reads) are byte-identical, checked by comparing JSON.stringify of
// `decks` and of `decks['all-seven']` against f3f0b2b1f. Previous: a4ade4939074e2f1b63f989e7e82c0ce83e162a470305341b3daee049de1e7b8.
// RR-105 (#1290, 2026-11-12, notes page size): the fixture's `source` review record and `entries` export hashes moved again; `decks`
// is byte-identical to 885219b9c (JSON.stringify compared). Previous: 7bb6762cbebe0a704485dcb35021952480fde034ec73b0d89a78bd186b21a0c0, 73099 bytes.
// RR-105 (#1290, 2026-11-12, document properties): the fixture's `source` review record and `entries` export hashes moved again; `decks`
// is byte-identical to 6e4da7119 (JSON.stringify compared). Previous: 6941c0b445ad2ad8cd930cd23b15435e57fb6eada0631c57f5b38566d7a5482b, 77459 bytes.
// RR-105 (#1290, 2026-11-12, Company from the organization): the fixture's `source` review record and `entries` export hashes moved
// again; `decks` is byte-identical to af10f356f (JSON.stringify compared). Previous: 462a069d533106c5a8e856b34fb204ecdb803a97c5db7441f47f5f87834c8858, 81848 bytes.
// RR-105 (#1290, 2026-11-12, default alt text): the fixture's `source` review record and `entries` export hashes moved again;
// `decks` is byte-identical to ed9f0f909 (JSON.stringify compared). Previous: cc7c4ea6175a67089ad6bf800a3a05a6d0cffdb8ce87e1c824efaaa34e6f6dc8, 86226 bytes.
// RR-105 (#1290, 2026-11-12, layout names): the fixture's `source` review record and `entries` export hashes moved again;
// `decks` is byte-identical to 6d0ba7d86 (JSON.stringify compared). Previous: 5012eee13db635e6228479af1681adb1e9a9cd1c51dd6254d517bbcfb3aadd91, 90652 bytes.
// RR-105 (opf#1293, 2026-11-13, theme font references): the fixture's `source` review record and `entries` export hashes moved again;
// `decks` and `decks['all-seven']` are byte-identical to f75d6876b (JSON.stringify compared). Previous:
// 9db434794ee429312f7f7ea5f494aa0b0295ac54bc7c25497e414135f5b04852, 95027 bytes.
// 0.35 layout-record change (owner decision 2026-11-18): layout tags only; the fixture's `source` review record and `entries` export hashes moved,
// `decks` and `decks['all-seven']` are byte-identical to 1f47d14a7 (JSON.stringify compared). Previous: 0cb03a44684d456be94905c7382e34db19f8f1def7d984388f06fcb10b3de255, 99005 bytes.
// 0.35 region names (owner decision 2026-11-18): layout tags and placeholder names only; the fixture's `source` review record and `entries`
// export hashes moved (32 ppt/tags/opfLayout*.xml parts and 32 slide layouts whose only change is the placeholder names from region names),
// `decks` and `decks['all-seven']` are byte-identical to a8e81dbbb (JSON.stringify compared). Previous: 8d0c1d0ab86f60228cad66a7eebd229e84bf80bc6608d85d12434dec20d2c5ca, 103275 bytes.
// 0.35 one arrangement key (owner decision 2026-11-18): layout tags only; the fixture's `source` review record and `entries` export hashes moved (the 6 ppt/tags/opfLayout*.xml parts of
// agenda, agenda-split, process, flow, vertical-flow and inverted-pyramid, whose record hash changed), `decks` and `decks['all-seven']` are
// byte-identical to 6578ab9db (JSON.stringify compared). Previous: 5de19d097657910b0340229eb12b2a83a15161adc9ff1f6054b95a64996ad4fa, 107253 bytes.
// 0.35 process absorbs flow (owner decision 2026-11-18): layout removed and renamed only; the fixture's `source` review record and `entries` export hashes moved (the
// `flow` slide layout and its ppt/tags/opfLayout*.xml part removed with the later parts renumbered and the master, content-type and rels entries retargeted, `vertical-flow`
// renamed `vertical-process` in its cSld name and tag, the process tag's record hash), `decks` and `decks['all-seven']` are byte-identical to 58735de64 (JSON.stringify compared).
// Previous: 928b07663065f457e6e395cb09036b9169a5018e4affbd1667e19d24b978e5bd, 111231 bytes.
// 0.35 one row-or-column vocabulary (owner decision 2026-11-18): layout tags only; the fixture's `source` review record and `entries` export hashes moved
// (the 24 ppt/tags/opfLayout*.xml parts of the records that said flow none or design.contentDirection, whose record hash changed), `decks` and `decks['all-seven']` are byte-identical to eed73db34 (JSON.stringify compared). Previous: 32c2fc609ac9aada2645e3a49e054833b9b24f03c449af76b9e80937c9cf9ccb, 115209 bytes.
// 0.35 titlePosition (owner decision 2026-11-18): layout removed; layout tags only; the fixture's `source` review record and `entries` export hashes moved
// (the agenda-split slide layout and its ppt/tags/opfLayout*.xml part removed with the later parts renumbered and the master sldLayoutId list, master rels and [Content_Types].xml retargeted; the record hashes of the cycle, matrix and vertical-process tags; no slide layout geometry or placeholder name changed), `decks` and `decks['all-seven']` are byte-identical to 6d60192cb (JSON.stringify compared). Previous: e313155690ef2afcc4607e20961651773e6f2d21cd013a8142ec39bad37ba872, 119187 bytes.
// 0.35 integration merged with main (owner decision 2026-11-18): layout tags, removals and renames only; the fixture's `source` review record and `entries` export hashes moved
// (only the org-chart ppt/tags/opfLayout*.xml part (its record hash; the record's description) differs from the export of the branch before the merge, 2baa023fe; against the export of main 5ffcef407 every part differs only in the ppt/tags/opfLayout*.xml parts, slide-layout placeholder names from the region names, the removed flow and agenda-split slide layouts and tags (later parts renumbered; master sldLayoutId list and rels, [Content_Types].xml and layout/slide rels retargeted) and vertical-flow renamed vertical-process; no slide, chart, media or theme part differs), `decks` and `decks['all-seven']` are byte-identical to 2baa023fe (JSON.stringify compared). Previous: 75a17041a837b7e48ad2326472afbceae4236c5bd1294f4a84a221b57e3f5588, 123165 bytes.
// 0.35 list columns by default (owner decision 2026-11-18): layout tags only; the fixture's `source` review record and `entries` export hashes moved
// (only the ppt/tags/opfLayout*.xml parts of agenda, faq and list differ (their record hashes: the records dropped listColumns); no slide layout, slide, chart, media or theme part differs), `decks` and `decks['all-seven']` are byte-identical to 175b55711 (JSON.stringify compared). Previous: 95f3243a580f78d8406fbfb561da78ab0f1d30654f5cd4bde6b0d80d66632629, 127143 bytes.
// 0.35 script default fonts (owner decision 2026-11-23): the Japanese default is Yu Gothic; the fixture's `source` review record and note and the `world-category` entry's export hash moved
// (only the world-category archive differs, in the family name Meiryo to Yu Gothic in its theme, chart, docProps font list and document tag; the all-seven archive is byte-identical), `decks` and `decks['all-seven']` are byte-identical to 9523eddc3 (JSON.stringify compared). Previous: 11c3bdee061e5a918ccda94af789bfa3aacc20d5e94df9deaf0145e86f20787e, 131121 bytes.
// 0.35.1 column anchors (owner decision 2026-11-23): layout tags only; the fixture's `source` review record and `entries` export hashes moved
// (only the ppt/tags/opfLayout*.xml parts of two-column and three-column differ (their record hashes: the records' anchor went from bottom to middle); no slide layout, slide, chart, media or theme part differs), `decks` and `decks['all-seven']` are byte-identical to 919a4d703 (JSON.stringify compared). Previous: 813dc9dbc56127f4e7de59d55d610bd17a75ce693a35666632b1d585b7786320, 133208 bytes.
// LH-194 to LH-199, the layout-sweep fixes (owner decision 2026-11-24, "Yes, refresh them"): the fixture's `source` review record and `entries` export hashes moved
// (in all nine archives the ppt/tags/opfLayout*.xml parts of agenda, pillars, chart-beside, code, dashboard and team differ (their record hashes: the sweep's anchor, flow and card changes); in all-seven also ppt/charts/chart7.xml, the column chart with negative values, whose plot area is now written with layoutTarget inner (the negative-bar fix); no other part differs), `decks` and `decks['all-seven']` are byte-identical to af413076e (JSON.stringify compared). Previous: 5f18de2c82ef725851fe32fa13550f30154f44d372704017911a68969efcef86, 137186 bytes.
// opf#1415, choices 1 to 3, the chart label fix and option D (owner decision 2026-11-24, "Yes, refresh them"): the fixture's `source` review record and `entries` export hashes moved
// (in all nine archives only ppt/charts/chart*.xml differ: every data label body is written with wrap="none" (choice 2); in pareto-multi the plot area is also written as the preview's plot, layoutTarget inner (the chart label fix); no other part differs), `decks` and `decks['all-seven']` are byte-identical to 6f7548244 (JSON.stringify compared). Previous: 2dbbf5095eb4577ca67ec13e261a6acef349d0857ceda5157c27089552e4f9c3, 141164 bytes.
// DD-05 cover on the brand ground (owner decision 2026-12-04, "yes" to resealing): the fixture's `entries` export hashes moved
// (in all nine archives only ppt/slideLayouts/slideLayout2.xml, the Cover layout, and its ppt/tags/opfLayout1.xml part differ: the layout carries the
// brand variant), `decks` and `decks['all-seven']` are byte-identical to origin/main a8c74dac3 (JSON.stringify compared). Previous: 7d4ba6e2eb9b105a21797a32b5d8f4ab5e6f051c47dd943ba7788e9bfdb3e395, 149120 bytes.
// DD-09 six second treatments as gallery layout records (owner's yes to resealing, 2026-12-04): the fixture's `source` review record and `entries` export hashes moved
// (in all nine archives six slide layouts and their ppt/tags/opfLayout*.xml tags are added, one per new catalog layout (RR-81), the later ones renumber, and only slide layout, layout tag and packaging parts differ; no slide, chart, media or theme part differs; resealed by packages/pptx/scripts/review-chartex-fallback-archives.mjs against origin/main 6f55d5112), `decks` and `decks['all-seven']` are byte-identical to origin/main 6f55d5112 (JSON.stringify compared). Previous: 64e35e14eb7de8c9b98c31e2a9919b725782fdb4a91ffa534a351d92880b964d, 149120 bytes.
// DD-07b studio is the engine default theme: the chartex fallback decks name no theme, so their exports carry studio's colors and Figtree; resealed by packages/pptx/scripts/review-chartex-fallback-archives.mjs against origin/main 1559d177 (`decks` unchanged; `source` and `entries` moved). Previous: 157076 B, 29209a7b.
// FR-14 surface (coordinator decision 2026-12-04, vetoable by the owner: "yes, reseal the moved locks"): the gallery layout records write design.surface for design.contentBox: the fixture's `source` review record and `entries` export hashes moved
// (in all nine archives only the ppt/tags/opfLayout*.xml parts of the nine renamed layouts (two-column, three-column, pillars, comparison, process, faq, scorecard, dashboard and team) differ, in their stored record hash; no slide layout, slide, chart, media or theme part differs; part-by-part comparison with the export of origin/main e3fa92df4), `decks` and `decks['all-seven']` are byte-identical to origin/main e3fa92df4 (JSON.stringify compared). Previous: 6225ecd6717d36aaa51d0feeff38763202de85cec41f2c4af88dfe30f8300542, 157076 bytes.
// FR-17 align (the standing 0.38.0 reseal yes, lead 2026-12-16, vetoable by the owner): the document and slide tags and a layout tag's record hash store the current form `align`. The fixture's `source` review record and `entries` export hashes moved (review-chartex-fallback-archives.mjs against origin/main bf894c8a7: in eight archives only ppt/tags/opfLayout*.xml of eleven layouts differ, in their stored record hash; in world-category, whose deck sets design.contentAlignment: center, also ppt/tags/opfDocument.xml (the key `align`) and nine ppt/slideLayouts/*.xml parts, whose placeholder paragraphs are start-aligned (algn l, was ctr) because a layout record's align now ranks above the deck's); `decks` are byte-identical to origin/main bf894c8a7. Previous: cafcee081d55e21e2865edb3c07955f20c5905a392a9598eb59cbabb2f0d67cc, 161054 bytes. Now: dd760d5713baad498976a15986f76fd752145537781bcaec03eaa1357be82896, 165032 bytes.
// FR-15 anchor (2026-12-16; the release operator's order at FR-15's merge turn, under the standing 0.38.0 reseal yes, vetoable by the owner): FR-15 converted the gallery layout records' anchors to { y }. The fixture's `source` review record and `entries` export hashes moved (review-chartex-fallback-archives.mjs against origin/main 306272bd4: in all nine archives only the ppt/tags/opfLayout*.xml parts of 22 layouts differ, in their stored record hash; no slide, layout, chart, media, theme or document part differs), `decks` and `decks['all-seven']` are byte-identical. Previous: 165032 B, dd760d57.
// LH-200 (2026-12-17; the release operator's order for LH-200's reseal, under the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed): four new gallery layout records and the opener rule (Cover split and Section picture write PowerPoint's centered title over a subtitle placeholder). The fixture's `source` review record and `entries` export hashes moved (review-chartex-fallback-archives.mjs against origin/main c43d5bab6: in all nine archives the four added layouts with their relationships and tags, their registration, the renumbering of the other layouts (byte-identical by name) and the two opener layouts differ; no chart, workbook, slide content, theme or document part differs), `decks` and `decks['all-seven']` are byte-identical. Previous: 169616 B, 340db120.
// Title keys (opf#1690, 2026-12-17; the release operator's order for the title keys' reseal, under the standing 0.38.0 reseal yes and the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed): the gallery layout records carry the title keys. The fixture's `source` review record and `entries` export hashes moved (review-chartex-fallback-archives.mjs against origin/main a1969ceeb: in all nine archives only the 20 ppt/tags/opfLayout*.xml parts of those records differ, each only in its stored record hash; no chart, workbook, slide, layout, theme or document part differs), `decks` and `decks['all-seven']` are byte-identical. Previous: 174675 B, 069396cb.
// FR-15 lone anchor (2026-12-19; the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed): the numbers layout record loses its anchor top. The fixture's `source` review record and `entries` export hashes moved
// (review-chartex-fallback-archives.mjs against #1774 6823199a8: in all nine archives only ppt/tags/opfLayout34.xml differs, only in its stored record hash), `decks` and `decks['all-seven']` are byte-identical. Previous: 742056eb3b122f8a284f199abc736a983a9cdbe795719000a6997a318266a5f9.
// opf#1554 (2026-12-23): the fixture's `source` note and the `all-seven` export hash moved (compared part by part with the export of origin/main 58d7386f3: only
// ppt/charts/chart7.xml, the inner plot of a bar chart with a value below zero), `decks` and `decks['all-seven']` are byte-identical. Previous: 3a7ca75941861272bcbba334e7f7668d73fca57035db8bc359f2c74945145e60, 188341 bytes.
// Chart and column defaults (2026-12-23, the owner's yes to the drawing changes with before and after pictures): the fixture's `source` review record and `entries` export hashes moved
// (review-chartex-fallback-archives.mjs against origin/main 2c6d2c097: the bar gap (gapWidth 80, was 150), the caption edge and the column gap of the slide layouts' placeholders), `decks` and `decks['all-seven']` are byte-identical. Previous: 0e2382273294f345c75f46877be76d0adea2bea5b7a5c8863f376a62c14b26a3.
// PowerPoint background styles (opf#1981, 2026-12-28, the owner's request that every exported object follows PowerPoint's color map): the fixture's `source` review record and `entries` export hashes moved
// (colors that follow the background styles are theme colors with transforms, and a slide leaves a background that repeats the deck's to the master; every color is as before when the file opens), `decks` and `decks['all-seven']` are byte-identical. Previous: 31e101597a68a20f375beb07bd98d4c65a40f31897120a06815cc5b852c1b00f, 194374 bytes.
// White cards on the light2 background (2026-12-28): the fixture's `source` review record and `entries` export hashes moved (the two slide layouts drawn on light2 say bg2="lt1"
// in their color map, nothing else), `decks` and `decks['all-seven']` are byte-identical. Previous: 43b9fba7e83a37f5b12915b937ce9acc40866b7daef8b56be239670f20d9393e, 196042 bytes.
// Eight list diagram layouts (opf#1957): the fixture's `source` note and `entries` export hashes moved (every file carries eight more slide layouts),
// `decks` and `decks['all-seven']` are byte-identical. Previous: 2471e03a2e751f0c019ef6d4d374d8248360cabbacc4a14d797a93ba082f47c1, 196259 bytes.
// Board and tiles layouts, the studio theme's own type and the closing layout without its own alignment (opf#1959 to 1961, 2026-12-29): the fixture's
// `source` review record and `entries` export hashes moved (layout parts and the studio theme only), `decks` is unchanged. Previous: ec152e0eae421e5522eb401e06f915a9c2e8bf96c404912c9d29be3889708457, 199491 bytes.
export const CURRENT_SEVEN_FIXTURE_SHA256='94fc8f4811891da409ee8a692a985d1ba58ed602e328fda00975b3d81359cd59';
export const CURRENT_VALUE_PROFILE='seven-chart-treemap-single-value-edit-v1';
export function currentSevenSource(root=fileURLToPath(new URL('../../',import.meta.url))){
 const bytes=fs.readFileSync(path.join(root,CURRENT_SEVEN_FIXTURE));
 assert.equal(digest(bytes),CURRENT_SEVEN_FIXTURE_SHA256,'Current source fixture identity changed');
 return JSON.parse(bytes).decks['all-seven'];
}
export function currentSevenArchiveContext(root=fileURLToPath(new URL('../../',import.meta.url)),source=currentSevenSource(root)){
 assert.deepEqual(source,currentSevenSource(root));const file=path.join(root,CURRENT_SEVEN_FIXTURE);
 return currentSignedParetoContext(source,{path:file,...fileIdentity(file)});
}
export function classifyCurrentSeven(archive,source){
 assert.equal(source.slides.length,7);assert.equal(archive.slides.length,7);
 return source.slides.map((slide,index)=>{
  // RR-105: a chartex chart's mc:Fallback is a picture of OPF's preview (shape kind 'picture'); only an export without a rasterizer
  // keeps the classic chart there.
  const charts=archive.slides[index].shapes.filter(shape=>shape.kind==='chart'),pictures=archive.slides[index].shapes.filter(shape=>shape.kind==='picture'),type=slide.chart.type;
  if(type==='histogram'||type==='world'){
   assert.equal(charts.length,1,'Current adapted source must expose one direct chart');assert.equal(pictures.length,0,'A direct chart has no fallback picture');
   assert.equal(charts[0].branch,'direct');assert.equal(charts[0].chart.family,'classic');assert.equal(charts[0].chart.construct,'c:barChart');
   assert.equal(charts[0].chart.series.length,1);assert.deepEqual(charts[0].chart.series[0]['c:val'].values,slide.chart.data.rows.map(row=>row[1]));
   assert.deepEqual(charts[0].chart.series[0]['c:cat'].values,slide.chart.data.rows.map(row=>row[0]));
   assert.deepEqual(charts[0].chart.workbook.cells,[slide.chart.data.columns,...slide.chart.data.rows].flatMap((row,index)=>row.map((value,column)=>({cell:String.fromCharCode(65+column)+(index+1),value}))),'Current classic adaptation must preserve its complete untransformed source table');
   return{slideIndex:index+1,sourceType:type,representation:'classic-column-fallback',editableHere:false,nativeTypeQualified:false};
  }
  if(type==='pareto'){
   assert.equal(charts.length,1);assert.equal(pictures.length,0);assert.equal(charts[0].branch,'direct');assert.equal(charts[0].chart.family,'classic');assert.equal(charts[0].chart.construct,'currentSignedParetoComboV1');
   return{slideIndex:index+1,sourceType:type,representation:'unreviewed-static-signed-pareto-classic-combo',editableHere:false,nativeTypeQualified:false};
  }
  if(type==='treemap'){
   assert.equal(charts.length+pictures.length,2,'Treemap requires Choice plus Fallback');assert.deepEqual([...charts,...pictures].map(shape=>shape.branch),['choice','fallback']);
   assert.equal(charts[0].chart.family,'chartEx');if(!pictures.length)assert.equal(charts[1].chart.family,'classic');
   return{slideIndex:index+1,sourceType:type,representation:'chartEx-choice',editableHere:true,nativeTypeQualified:false};
  }
  // Do not freeze an unreviewed Pareto/Box/other target to an old native model.
  // Their ACTUAL unedited representation is bound in the envelope and raw guard.
  const branches=[...charts,...pictures];assert.ok(branches.length===1||branches.length===2);assert.ok(pictures.length<=1);
  if(branches.length===1){assert.equal(charts[0].branch,'direct');assert.equal(charts[0].chart.family,'classic');}
  else{assert.deepEqual(branches.map(shape=>shape.branch),['choice','fallback']);assert.equal(charts[0].chart.family,'chartEx');if(!pictures.length)assert.equal(charts[1].chart.family,'classic');}
  return{slideIndex:index+1,sourceType:type,representation:branches.length===1?'unreviewed-classic-fallback':'unreviewed-chartEx-choice',editableHere:false,nativeTypeQualified:false};
 });
}
export function bindCurrentTreemap(input,source,selection,{root,deps=archiveDependencies()}={}){
 assert.deepEqual(source,currentSevenSource(root),'Current source is not the reviewed exact all-seven deck');
 assert.deepEqual(Object.keys(selection).sort(),['newValue','pointIndex','seriesIndex','slideIndex'].sort());
 const archiveContext=currentSevenArchiveContext(root,source),archive=inspectSevenArchive(input,deps,archiveContext),classification=classifyCurrentSeven(archive,source);
 const selected=classification[selection.slideIndex-1];assert.ok(selected?.editableHere&&selected.sourceType==='treemap','Only current treemap is reviewed; fallback/Box/Pareto/other targets refuse');
 const arrays=archive.slides.flatMap(slide=>slide.shapes.filter(shape=>shape.kind==='chart').flatMap(shape=>shape.chart.family==='classic'?shape.chart.series.map(series=>series['c:val'].values):shape.chart.caches.flatMap(cache=>cache.dimensions.filter(dim=>dim.kind==='cx:numDim').map(dim=>dim.values))));
 assert.ok(arrays.length>0);const maximum=Math.max(...arrays.map(values=>values.length));
 // This is a derived current-input result, NOT the historical46-array census.
 assert.equal(maximum,4,'Current input no longer matches the existing four-value action bound');
 const bound=bindSingleSevenValueTarget(input,source,{...selection,branch:'choice'},{deps,archiveContext});
 assert.equal(bound.action.sourceType,'treemap');assert.equal(bound.action.comChartType,117);
 return{...bound,archiveContext,classification,census:{arrays:arrays.length,maximum},representation:'native-treemap-choice'};
}
export function compareCurrentTreemapEdit(options){
 const rebound=bindCurrentTreemap(options.input,options.source,{slideIndex:options.action.slideIndex,seriesIndex:1,pointIndex:options.action.pointIndex,newValue:options.action.newValues[options.action.pointIndex-1]},{root:options.root,deps:options.deps});
 const current={...options,archiveContext:rebound.archiveContext};
 const parsed=comparePersistedSevenValueEdit(current);
 const raw=assertSevenValueRawPreservation(current);
 return{...parsed,profile:CURRENT_VALUE_PROFILE,rawOoxmlStyleFidelity:'strict-current-raw-signature-match',raw,nativeAcceptance:false,registryAcceptance:false,nativeMapQualified:false};
}
