// FF-19: script fonts, lang and RTL in previews. Offline and deterministic.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as core from '@openpresentation/opf/composition';
import {toPng} from '../dist/index.js';
// The decks name gallery font schemes (roboto, meiryo, ...): render with the host catalog registered.
import {catalogs, toSvg, resolvePresentation} from './catalog-harness.mjs';
import {loadFonts,scriptFontPackages,BUNDLED_FONT_MANIFEST} from '../dist/fonts-node.js';
import {createScriptFonts,createScriptTextMeasurement,detectScripts,itemizeScripts,scriptFontAliases,scriptFontRole,textRole,SCRIPT_FONT_FAMILIES,SCRIPT_FONT_REPLACEMENTS} from '../dist/fonts.js';

const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));

// Pack metadata: open licenses, exact optional peers, hash-pinned faces.
const scriptPackages=scriptFontPackages('all');
assert.ok(scriptPackages.length>=30);
for(const item of scriptPackages){
  assert.equal(item.license,'OFL-1.1',item.name);
  // RR-63: no font package is a runtime dependency, the default glyph-fallback face (Noto Sans) included.
  assert.equal(pkg.peerDependencies[item.name],item.version,`${item.name} is an exact peer`);
  assert.equal(pkg.peerDependenciesMeta[item.name].optional,true,`${item.name} is optional`);
  assert.equal(pkg.devDependencies[item.name],item.version,`${item.name} is pinned for tests`);
  assert.equal(pkg.dependencies[item.name],undefined,`${item.name} must not bloat the runtime install`);
  assert.ok(item.faces.length>=1&&item.faces.every(face=>/^[0-9a-f]{64}$/.test(face.sha256)),item.name);
  assert.match(await readFile(new URL(`../node_modules/${item.name}/${item.licenseFile}`,import.meta.url),'utf8'),/SIL Open Font License, Version 1\.1/);
}
for(const item of BUNDLED_FONT_MANIFEST.packages.filter(entry=>entry.pack!=='scripts'))assert.equal(item.scripts,undefined);
assert.deepEqual(scriptFontPackages(['Hira']).map(item=>item.name),['@expo-google-fonts/noto-sans-jp']);
assert.throws(()=>scriptFontPackages(['Zzzz']),{code:'font-script-unavailable'});
assert.throws(()=>scriptFontPackages('Jpan'),{code:'invalid-font-scripts'});
// Every designated family that the pack pins is a real pinned face.
const pinnedFamilies=new Set(scriptPackages.flatMap(item=>item.faces.map(face=>face.family)));
for(const [script,entry] of Object.entries(SCRIPT_FONT_FAMILIES))assert.ok(Object.values(entry).some(family=>pinnedFamilies.has(family)),`${script} has a pinned replacement`);
for(const rule of SCRIPT_FONT_REPLACEMENTS)assert.ok(rule.substitutes.some(family=>pinnedFamilies.has(family)),`${rule.requestedFamily} has a pinned replacement`);
assert.equal(scriptFontAliases(['Noto Sans JP']).Meiryo,'Noto Sans JP');
assert.equal(scriptFontAliases(['Noto Sans JP'])['MS Mincho'],'Noto Sans JP');
assert.equal(scriptFontAliases([]).Meiryo,undefined);

// Itemization by Unicode script with PowerPoint's slot rules for common characters.
assert.deepEqual(itemizeScripts('ABC 日本語、テスト。').map(run=>[run.text,run.script,run.role]),[['ABC ','Latn','latin'],['日本語、テスト。','Jpan','eastAsian']]);
assert.deepEqual(itemizeScripts('中文 text').map(run=>run.script),['Hans','Latn']);
assert.deepEqual(itemizeScripts('中文',{bcp47:'zh-Hant'}).map(run=>run.script),['Hant']);
// ASCII spaces, digits and punctuation next to East Asian text use the latin slot.
assert.deepEqual(itemizeScripts('한국어 漢字').map(run=>[run.text,run.script]),[['한국어','Kore'],[' ','Latn'],['漢字','Kore']]);
assert.deepEqual(itemizeScripts('売上は12%増').map(run=>[run.text,run.role]),[['売上は','eastAsian'],['12%','latin'],['増','eastAsian']]);
// CJK punctuation (U+3000-303F) and fullwidth forms (U+FF00-FFEF) are East Asian, also at the start of a text.
assert.deepEqual(itemizeScripts('「引用」').map(run=>[run.text,run.role]),[['「引用」','eastAsian']]);
assert.deepEqual(itemizeScripts('　ABC').map(run=>[run.text,run.role]),[['　','eastAsian'],['ABC','latin']]);
assert.deepEqual(itemizeScripts('ABC（x）').map(run=>[run.text,run.role]),[['ABC','latin'],['（','eastAsian'],['x','latin'],['）','eastAsian']]);
// Curly quotes, dashes and the ellipsis follow the language: East Asian under ja-JP, Latin otherwise.
const japaneseProfile={bcp47:'ja',script:'Jpan',scriptRole:'eastAsian'};
assert.deepEqual(itemizeScripts('“Hi” — ok…',japaneseProfile).map(run=>run.role),['eastAsian','latin','eastAsian','latin','eastAsian','latin','eastAsian']);
assert.deepEqual(itemizeScripts('“Hi” — ok…',{bcp47:'en'}).map(run=>run.role),['latin']);
// ASCII neutrals stay inside complex-script runs; leading ones join the first complex-script run.
assert.deepEqual(itemizeScripts('12 مرحبا 34').map(run=>[run.text,run.script]),[['12 مرحبا 34','Arab']]);
assert.deepEqual(itemizeScripts('"مرحبا" hello').map(run=>[run.text,run.script]),[['"مرحبا" ','Arab'],['hello','Latn']]);
// Paragraph direction comes from core paragraphDirection (core #134): required, never vendored.
// Every paragraph's rendered direction must equal core's, including marks, isolates and historic RTL scripts.
assert.equal(typeof core.paragraphDirection,'function','the linked core exports paragraphDirection');
{
  const ch=code=>String.fromCodePoint(code),arabic=ch(0x645)+ch(0x631)+ch(0x62D)+ch(0x628)+ch(0x627),hebrew=ch(0x5E9)+ch(0x5DC)+ch(0x5D5)+ch(0x5DD);
  const LRM=ch(0x200E),RLM=ch(0x200F),ALM=ch(0x61C),LRI=ch(0x2066),RLI=ch(0x2067),PDI=ch(0x2069);
  const samples=[
    [arabic+' PowerPoint','rtl'],['PowerPoint '+arabic,'ltr'],['123 !?','rtl'],['English only.','ltr'],[hebrew,'rtl'],
    [LRM+'123','ltr'],[RLM+'123 abc','rtl'],[ALM+' abc','rtl'],
    [LRI+arabic+PDI+' abc','ltr'],[RLI+'abc'+PDI+' '+arabic,'rtl'],
    [ch(0x10900)+ch(0x10901)+' abc','rtl'],[ch(0x10A10)+' abc','rtl'],
  ];
  const rendered=(text,language)=>{
    const svg=toSvg({$schema:'https://openpresentation.org/schema/opf/v1',name:'direction',language,design:{fontScheme:'roboto'},slides:[{title:'T',text}]}, 1);
    // The body: any size but the 54 px title (a lone short body grows from its 28 or 32 px start, LH-48).
    const body=/<text [^>]*font-size="(?!54")[0-9.]+"[^>]*>([\s\S]*?)<\/text>/.exec(svg)[1];
    // The renderer wraps an RTL paragraph in RLE...PDF.
    return body.startsWith(ch(0x202B))&&body.endsWith(ch(0x202C))?'rtl':'ltr';
  };
  for(const [text,expected] of samples){
    assert.equal(core.paragraphDirection(text,'rtl'),expected,'core rule for '+JSON.stringify(text));
    assert.equal(rendered(text,'ar'),core.paragraphDirection(text,'rtl'),'preview direction equals core for '+JSON.stringify(text));
    assert.equal(rendered(text,'en'),core.paragraphDirection(text,'ltr'),'left-to-right deck for '+JSON.stringify(text));
  }
}
// Heading or body slots follow the text's role, not its latin family.
assert.equal(textRole({path:'slides.0.title'}),'heading');assert.equal(textRole({path:'slides.2.subtitle.1'}),'heading');
assert.equal(textRole({path:'slides.0.text'}),'body');assert.equal(textRole({path:'slides.0.blocks.1.text.0'}),'body');assert.equal(textRole({}),undefined);
{
  const same={latin:'Roboto',eastAsian:'Heading EA',complexScript:'Roboto'},body={latin:'Roboto',eastAsian:'Body EA',complexScript:'Roboto'};
  const planner=createScriptFonts({heading:same,body,script:'Latn'});
  assert.equal(planner.plan('Title 日本',{fontFamily:'Roboto',path:'slides.0.title'}).find(run=>!run.own).family,'Heading EA');
  assert.equal(planner.plan('Body 日本',{fontFamily:'Roboto',path:'slides.0.text'}).find(run=>!run.own).family,'Body EA');
}
assert.deepEqual(itemizeScripts('हिन्दी').map(run=>run.role),['complexScript']);
assert.equal(scriptFontRole('Thai'),'complexScript');assert.equal(scriptFontRole('Cyrl'),'latin');
assert.deepEqual(detectScripts({slides:[{title:'Привет',text:['日本語です','ไทย']}]}),['Jpan','Thai']);
for(const script of ['Jpan','Hans','Arab','Deva','Thai','Latn','Cyrl','Grek'])assert.equal(scriptFontRole(script),core.scriptFontRole(script),script);

const scriptsNeeded=['Jpan','Hans','Hant','Kore','Arab','Hebr','Deva','Thai','Guru'];
const fonts=await loadFonts({pack:'base',scripts:scriptsNeeded});
assert.equal(fonts.registry.textMeasurement.resolveStyle({fontFamily:'Meiryo',fontWeight:400}).fontFamily,'Noto Sans JP');
assert.equal(fonts.embeddedFonts.length,9,'Script faces stay out of embedded SVG fonts unless requested');
assert.ok(fonts.fontFiles.some(file=>/NotoSansJP_400Regular\.ttf$/.test(file)));
// No italic CJK faces: italic requests use upright advances, recorded as visual.
fonts.registry.clearSubstitutions();
const italic=fonts.registry.resolveFont({fontFamily:'Noto Sans JP',fontWeight:400,italic:true});
assert.equal(italic.italic,false);assert.equal(italic.compatibility,'visual');
assert.equal(fonts.registry.substitutions.length,1);
// Noto Sans Gurmukhi's tippi has a null mark anchor, which fontkit 2 could not apply; it measures (fontkit 3, HarfBuzz).
assert.ok(fonts.registry.textMeasurement.measure('ਪੰਜਾਬੀ',20,{fontFamily:'Noto Sans Gurmukhi',fontWeight:400})>0);
// The raw registry stays strict: no hidden fallback without the script-aware wrapper.
assert.throws(()=>fonts.registry.textMeasurement.measure('日本語',20,{fontFamily:'Roboto',fontWeight:400}),{code:'missing-glyph'});

const svgFamilies=svg=>[...new Set([...svg.matchAll(/font-family="([^"]*)"/g)].map(match=>match[1].split(',')[0].trim()))];
const scriptRuns=svg=>[...svg.matchAll(/<tspan font-family="([^",]*)[^"]*"[^>]*>([^<]*)<\/tspan>/g)].map(match=>[match[1],match[2]]);
const deck=(language,fontScheme,title,text)=>({$schema:'https://openpresentation.org/schema/opf/v1',name:`FF-19 ${language}`,language,design:{fontScheme},slides:[{title,text}]});
const classes=[
  {id:'latin',language:'en',scheme:'roboto',title:'Quarterly review',text:'Revenue grew 12% year over year.',family:'Roboto',lang:'en',rtl:false},
  {id:'cyrillic',language:'ru',scheme:'roboto',title:'Квартальный обзор',text:'Выручка выросла на 12%.',family:'Roboto',lang:'ru',rtl:false},
  {id:'greek',language:'el',scheme:'roboto',title:'Τριμηνιαία ανασκόπηση',text:'Τα έσοδα αυξήθηκαν 12%.',family:'Roboto',lang:'el',rtl:false},
  {id:'ja',language:'ja',scheme:'meiryo',title:'四半期レビュー',text:'売上は前年比12%増加しました。',family:'Noto Sans JP',lang:'ja',rtl:false,substitution:'Meiryo'},
  {id:'zh-Hans',language:'zh-Hans',scheme:'microsoft-yahei',title:'季度回顾',text:'收入同比增长12%。',family:'Noto Sans SC',lang:'zh-Hans',rtl:false,substitution:'Microsoft YaHei'},
  {id:'zh-Hant',language:'zh-Hant',scheme:'microsoft-jhenghei',title:'季度回顧',text:'營收年增12%。',family:'Noto Sans TC',lang:'zh-Hant',rtl:false,substitution:'Microsoft JhengHei'},
  {id:'ko',language:'ko',scheme:'malgun-gothic',title:'분기별 검토',text:'매출이 전년 대비 12% 증가했습니다.',family:'Noto Sans KR',lang:'ko',rtl:false,substitution:'Malgun Gothic'},
  {id:'ar',language:'ar',scheme:'arabic-typesetting',title:'مراجعة ربع سنوية',text:'نمت الإيرادات بنسبة 12% على أساس سنوي.',family:'Noto Naskh Arabic',lang:'ar',rtl:true,substitution:'Arabic Typesetting'},
  {id:'he',language:'he',scheme:'david',title:'סקירה רבעונית',text:'ההכנסות גדלו ב-12% משנה לשנה.',family:'Noto Serif Hebrew',lang:'he',rtl:true,substitution:'David'},
  {id:'hi',language:'hi',scheme:'mangal',title:'तिमाही समीक्षा',text:'राजस्व में साल-दर-साल 12% की वृद्धि हुई।',family:'Noto Sans Devanagari',lang:'hi',rtl:false,substitution:'Mangal'},
  {id:'th',language:'th',scheme:'angsana-new',title:'การทบทวนรายไตรมาส',text:'รายได้เติบโตขึ้น 12% เมื่อเทียบกับปีก่อน',family:'Noto Sans Thai',lang:'th',rtl:false,substitution:'Angsana New'},
];
const report=[];
for(const value of classes){
  const document=deck(value.language,value.scheme,value.title,value.text);
  fonts.registry.clearSubstitutions();
  const svg=toSvg(document, 1,{fonts: fonts, trace:true});
  // Deterministic: identical SVG for identical input and fonts.
  assert.equal(toSvg(document, 1,{fonts: fonts, trace:true}),svg,`${value.id} SVG is deterministic`);
  const families=svgFamilies(svg);
  assert.ok(families.includes(value.family),`${value.id} draws ${value.family}: ${families}`);
  if(value.substitution)assert.ok(fonts.registry.substitutions.some(item=>item.requestedFamily===value.substitution&&item.resolvedFamily===value.family&&item.compatibility==='visual'),`${value.id} records ${value.substitution}`);
    assert.match(svg,new RegExp(` lang="${value.lang}"`),`${value.id} lang`);
  assert.match(svg,new RegExp(` xml:lang="${value.lang}"`),`${value.id} xml:lang`);

  assert.equal(svg.includes('\u202b'),value.rtl,`${value.id} right-to-left embeddings`);
  report.push({id:value.id,families});
}

// Script text inside a Latin deck: each run takes its slot's face, and the
// measured advance is the sum of the per-run advances.
const mixed=deck('en','roboto','Mixed 日本語 title','Body with 中文 and العربية text');
const mixedSvg=toSvg(mixed, 1, {fonts: fonts});
assert.deepEqual(scriptRuns(mixedSvg).map(([family])=>family),['Noto Sans SC','Noto Sans SC','Noto Sans Arabic']);
for(const element of mixedSvg.match(/<text [^>]*>(?:(?!<\/text>).)*<\/text>/gs).filter(item=>item.includes('<tspan x='))){
  // Positioned runs replace one textLength that would span differently fonted tspans.
  assert.doesNotMatch(element.slice(0,element.indexOf('>')),/textLength/);
  const advances=[...element.matchAll(/<tspan [^>]*textLength="([\d.]+)"[^>]*x="([\d.]+)"/g)].map(match=>[Number(match[1]),Number(match[2])]);
  for(let index=1;index<advances.length;index++)assert.ok(Math.abs(advances[index-1][1]+advances[index-1][0]-advances[index][1])<0.002,'Runs abut at their measured advances');
}
const resolvedMixed=resolvePresentation(mixed, {fonts: fonts}).slides[0];
const measurement=resolvedMixed.textMeasurement,style={fontFamily:'Roboto',fontWeight:400};
const parts=[['Body with ','Roboto'],['中文','Noto Sans SC'],[' and ','Roboto'],['العربية ','Noto Sans Arabic'],['text','Roboto']];
const sum=parts.reduce((total,[text,fontFamily])=>total+fonts.registry.textMeasurement.measure(text,25,{...style,fontFamily}),0);
assert.ok(Math.abs(measurement.measure('Body with 中文 and العربية text',25,style)-sum)<1e-9);
// Latin text measures exactly as before (the wrapper passes it through).
assert.equal(measurement.measure('Revenue grew 12%.',25,style),fonts.registry.textMeasurement.measure('Revenue grew 12%.',25,style));
assert.ok(measurement.outlineBounds('中文 and',25,style).width>0);

// A Japanese language in a Latin deck: the East Asian slot is the language's
// font (Yu Gothic since 0.35), previewed with its designated replacement.
const latinJapanese=toSvg(deck('ja','roboto','Quarterly 四半期','Body'), 1, {fonts: fonts});
assert.deepEqual(scriptRuns(latinJapanese).map(([family])=>family),['Noto Sans JP']);
// Han with a Traditional Chinese language uses the TC face.
assert.deepEqual(scriptRuns(toSvg(deck('zh-Hant','roboto','Report 季度','Body'), 1, {fonts: fonts})).map(([family])=>family),['Noto Sans TC']);

// Right to left: a line with Arabic letters is one embedding (opf#922: Safari ignores isolate marks in SVG text); its runs, each an embedding that ends with a left-to-right mark, are placed
// from the right edge. A Latin-only line in the same deck keeps its order.
const arabicMixed=toSvg(deck('ar','roboto','العربية PowerPoint 365.','English only line.'), 1, {fonts: fonts});
const title=arabicMixed.match(/<text [^>]*font-size="54"[^>]*>(.*?)<\/text>/s)[1];
const positions=[...title.matchAll(/<tspan [^>]*x="([\d.]+)"[^>]*>\u202b([^<]*)\u202c\u200e<\/tspan>/g)].map(match=>[match[2],Number(match[1])]);
// RR-59 (#175): the Arabic run draws without its trailing space (bidi L1 would put it at the run's right edge), after the space's advance.
assert.deepEqual(positions.map(([text])=>text),['العربية','PowerPoint 365.']);
const latinTspan=/<tspan [^>]*>\u202bPowerPoint 365\.\u202c\u200e<\/tspan>/.exec(title)[0];
const latinEnd=Number(/ x="([\d.]+)"/.exec(latinTspan)[1])+Number(/textLength="([\d.]+)"/.exec(latinTspan)[1]);
assert.ok(positions[0][1]-latinEnd>5,`the space between the runs stays in x (${positions[0][1]-latinEnd})`);
assert.ok(positions[0][1]>positions[1][1],'The first logical run is placed to the right');
assert.match(arabicMixed,/>English only line\.</);


// Direction is per paragraph: every wrapped line of an RTL paragraph is embedded,
// including lines with only Latin words, and each paragraph decides on its own.
const paragraphDeck=deck('ar','roboto','Title','مرحبا '+'English words wrap here '.repeat(12)+'\nSecond paragraph in English.');
const svg=toSvg(paragraphDeck, 1, {fonts: fonts});
// The body lines: any size but the 54 px title (a lone body grows from its role size when it fills little, LH-48).
const body=[...svg.matchAll(/<text [^>]*font-size="(?!54")[0-9.]+"[^>]*>([\s\S]*?)<\/text>/g)].map(match=>match[1]);
assert.ok(body.length>=3,'the RTL paragraph wraps');
assert.ok(body.slice(0,-1).every(line=>line.includes('\u202b')),'every wrapped line of the RTL paragraph is embedded');
assert.ok(body.slice(0,-1).some(line=>!/[؀-ۿ]/.test(line)),'a wrapped RTL-paragraph line holds only Latin words');
assert.ok(!body.at(-1).includes('\u202b'),'the English paragraph stays left to right');
const diagnostics=[];toSvg(paragraphDeck, 1,{onDiagnostic:item=>diagnostics.push(item)});
assert.ok(!diagnostics.some(item=>/^language-preview/.test(item.code)),'no language diagnostic with a resolver');


// Estimated previews (no registry) name every candidate so the host resolves glyphs.
const estimated=toSvg(deck('ja','roboto','Quarterly 四半期','Body'), 1);
assert.match(estimated,/<tspan font-family="Yu Gothic, Noto Sans JP, Noto Serif JP, sans-serif">四半期<\/tspan>/);
assert.doesNotMatch(toSvg(deck('en','roboto','Quarterly review','Body'), 1),/<tspan/);

// Raster output is deterministic and draws the script faces from fontFiles.
const pngA=await toPng(toSvg(deck('ja','meiryo','四半期レビュー','売上'), 1, {fonts: fonts}),{fonts: fonts, scale:.25});
const pngB=await toPng(toSvg(deck('ja','meiryo','四半期レビュー','売上'), 1, {fonts: fonts}),{fonts: fonts, scale:.25});
assert.deepEqual(pngA,pngB);
const withoutFace=await toPng(toSvg(deck('ja','meiryo','四半期レビュー','売上'), 1, {fonts: fonts}),{ fonts: {...fonts, fontFiles:fonts.fontFiles.filter(file=>!/NotoSansJP/.test(file))},scale:.25});
assert.notDeepEqual(pngA,withoutFace,'The raster uses the pinned Noto Sans JP face');

// Deck-level API for pagination and editors: the same wrapper outside the renderer.
const wrapped=createScriptTextMeasurement(fonts.registry.textMeasurement,core.resolveScriptFonts(deck('ja','roboto','x','y'),{catalogs}));
assert.ok(wrapped.measure('四半期',20,style)>0);
assert.equal(createScriptFonts({},wrapped).textMeasurement.measure('四半期',20,style),wrapped.measure('四半期',20,style),'Wrapping twice does not change measurement');

// Without the script pack, a strict registry still reports what is missing.
const strict=await loadFonts({pack:'base'});
assert.throws(()=>toSvg(deck('ja','roboto','四半期','Body'), {fonts: strict}),{code:'missing-glyph'});
assert.throws(()=>toSvg(deck('ja','meiryo','四半期','Body'), {fonts: strict}),{code:'font-unavailable'});
console.log(`Script fonts passed: ${classes.length} script classes (${report.map(item=>`${item.id}:${item.families.join('/')}`).join(', ')}), mixed-script runs, lang, RTL embeddings, estimated stacks, deterministic raster and ${scriptPackages.length} pinned OFL packages.`);
