import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {mkdir,mkdtemp,readFile,realpath,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {FONT_ROUTE_CASE_NAMES,loadFontRouteSource,previewRoutePins,selectFontRoutes} from './font-routes.mjs';
import {generatePrimaryFixtures} from './generate.mjs';
import {parseArguments,sealSuite} from './prepare.mjs';
import {digest} from './identity.mjs';
const require=createRequire(new URL('../../packages/javascript/package.json',import.meta.url));
const rootRequire=createRequire(new URL('../../package.json',import.meta.url));
const Ajv=require('ajv/dist/2020.js').default,addFormats=require('ajv-formats').default;
const ajv=new Ajv({allErrors:true,strict:false});addFormats(ajv);
const validate=ajv.compile(JSON.parse(await readFile(new URL('../../spec/schemas/opf.schema.json',import.meta.url),'utf8')));
const rows=slide=>slide.text.filter(value=>typeof value==='object');

test('font route selection is opt-in, bounded and canonical without changing default CLI',()=>{
 const base=['--consumer','consumer','--output','output','--pptx-repo','pptx'];
 assert.equal(parseArguments(base)['--font-routes'],undefined);
 assert.deepEqual(parseArguments([...base,'--font-routes','all'])['--font-routes'],FONT_ROUTE_CASE_NAMES);
 const names=[FONT_ROUTE_CASE_NAMES[3],FONT_ROUTE_CASE_NAMES[0]];
 assert.deepEqual(selectFontRoutes(names.join(',')),[...names].reverse());
 for(const value of ['',',','all,all',`${names[0]},${names[0]}`,'font-route-missing','../other','ALL'])assert.throws(()=>selectFontRoutes(value));
 assert.throws(()=>parseArguments([...base,'--font-routes']),/Missing value/);
 assert.throws(()=>parseArguments([...base,'--font-routes','all','--font-routes','all']),/Duplicate/);
});

test('five schema-valid route fixtures preserve corpus text, explicit upright styles and unresolved native scope',async()=>{
 const source=await loadFontRouteSource(selectFontRoutes('all'));
 assert.deepEqual(Object.keys(source.decks),FONT_ROUTE_CASE_NAMES);
 assert.equal(source.sourceFiles.length,2);
 for(const name of FONT_ROUTE_CASE_NAMES){
  const deck=source.decks[name],route=source.fontRoutes[name];
  assert.equal(validate(deck),true,JSON.stringify(validate.errors));
  assert.equal(deck.slides.length,3);
  assert.equal(deck.design.fontScheme.complexScript.major,route.requestedNativeFamily);
  assert.equal(deck.design.fontScheme.complexScript.minor,route.requestedNativeFamily);
  assert.equal(route.referenceMeasurement.sha256,null);assert.equal(route.physicalNativeFace,null);
  assert.equal(route.nativeAcceptance,false);assert.equal(route.productionCoefficientsSelected,false);
  assert.ok(route.controls.some(control=>control.id==='numbers'));
  assert.ok(route.controls.some(control=>control.id==='latin'));
  assert.ok(route.controls.some(control=>control.id==='neutrals'));
  assert.ok(route.controls.some(control=>control.id==='mixed'));
  for(const slide of deck.slides)assert.equal(slide.list ?? slide.bullets,undefined,'measurement rows must not acquire list fitting or bullets');
  for(const [index,weight]of [400,700].entries())for(const item of rows(deck.slides[index])){
   assert.equal(item.fontFamily,route.requestedNativeFamily);assert.equal(item.bold,weight===700);assert.equal(item.italic,false);
  }
  assert.deepEqual(rows(deck.slides[2]).map(item=>item.fontSize),[18,18,24,24,32,32]);
 }
 const arabic=source.decks[FONT_ROUTE_CASE_NAMES[0]];
 assert.equal(rows(arabic.slides[0])[0].text,'مراجعة ربع سنوية للمبيعات');
 assert.equal(rows(arabic.slides[0])[2].text,'مَرْحَبًا بِكُمْ فِي الْعَرْضِ');
 assert.ok(rows(arabic.slides[0]).some(item=>item.text.includes('۰۱۲۳۴۵۶۷۸۹')));
 const telugu=source.decks[FONT_ROUTE_CASE_NAMES[1]];
 assert.equal(rows(telugu.slides[0])[1].text,'క్ష జ్ఞ స్త్ర క్త ప్ర శ్రీ');
 await assert.rejects(()=>loadFontRouteSource([FONT_ROUTE_CASE_NAMES[1],FONT_ROUTE_CASE_NAMES[0]]),/canonical explicit/);
});

test('current run language projects pinned corpus metadata without rewriting literal text or historical corpus keys',async()=>{
 const corpusFile=new URL('../../docs/programs/font-fidelity-everywhere/tracker-inputs/script-corpora-20261001/script-corpora.json',import.meta.url);
 const original=await readFile(corpusFile),corpus=JSON.parse(original);
 const source=await loadFontRouteSource(selectFontRoutes('all'));
 for(const name of FONT_ROUTE_CASE_NAMES){
  const route=source.fontRoutes[name],deck=source.decks[name];
  const samples=route.samples.map(id=>corpus.groups.find(group=>group.script===route.script).samples.find(sample=>sample.id===id));
  for(const [index,weight]of [400,700].entries())for(const [row,sample]of samples.entries()){
   const authored=rows(deck.slides[index])[row];
   assert.deepEqual(authored,{text:sample.text,fontFamily:route.requestedNativeFamily,fontSize:18.75,bold:weight===700,italic:false,language:sample.lang??route.language});
   assert.deepEqual(Buffer.from(authored.text,'utf16le'),Buffer.from(sample.text,'utf16le'),'literal UTF16 units, marks, digits and punctuation stay exact');
  }
  for(const slide of deck.slides)for(const run of [...slide.title,...rows(slide)]){
   assert.equal(Object.hasOwn(run,'lang'),false,'authored runs use only the current language field');
   assert.equal(typeof run.language,'string');
  }
  const literal=structuredClone(deck);
  literal.slides[0].title=[{text:'lang left right language start end',language:'fr-FR'}];
  assert.equal(validate(literal),true,JSON.stringify(validate.errors));
  assert.equal(literal.slides[0].title[0].text,'lang left right language start end');
  literal.slides[0].title[0].lang='fr-FR';delete literal.slides[0].title[0].language;
  assert.equal(validate(literal),false,'legacy authored run.lang is rejected rather than silently accepted');
 }
 assert.deepEqual(await readFile(corpusFile),original,'pinned historical corpus bytes stay immutable');
 assert.ok(corpus.groups.flatMap(group=>group.samples).some(sample=>Object.hasOwn(sample,'lang')),'historical corpus metadata keeps its own lang key');
});

test('measurement rows keep point sizes and upright weights through shared rich-text fitting',async()=>{
 const peer=createRequire(rootRequire.resolve('@openpresentation/opf-pptx/package.json'));
 const corePeer=createRequire(peer.resolve('@openpresentation/opf/package.json'));
 const {fitRichText}=await import(new URL('./dist/composition.js',pathToFileURL(corePeer.resolve('@openpresentation/opf/package.json'))).href);
 const source=await loadFontRouteSource(selectFontRoutes('all'));
 for(const deck of Object.values(source.decks))for(const slide of deck.slides){
  const fit=fitRichText(slide.text,{x:0,y:0,width:1100,height:550},25,16,{style:{fontFamily:deck.design.fontScheme.minor,fontWeight:400}});
  assert.equal(fit.overflow,false);assert.equal(fit.fontSize,25);
  assert.equal(fit.richLines.length,rows(slide).length);
  for(const [index,line]of fit.richLines.entries())for(const fragment of line.fragments){
   const authored=rows(slide)[index];
   assert.equal(fragment.fontSize*0.75,authored.fontSize);
   assert.equal(fragment.style.fontFamily,authored.fontFamily);
   assert.equal(fragment.style.fontWeight,authored.bold?700:400);assert.equal(fragment.style.italic,false);
  }
 }
});

function fakeEngines(){
 const bytes=[Buffer.from('synthetic preview 400'),Buffer.from('synthetic preview 700')];
 const faces=[400,700].map((weight,i)=>({family:'Noto Naskh Arabic',weight,italic:false,sha256:digest(bytes[i])}));
 const calls={exports:[],previews:[],loads:[]};
 const fonts={ensure:async()=>{},registry:{describeFaces:()=>faces,exportFaces:()=>faces.map((face,i)=>({family:face.family,data:bytes[i]}))}};
 const engines={
  core:{validate:deck=>({valid:validate(deck),findings:validate.errors??[]}),convert:async(deck,options)=>{calls.previews.push({deck,options});return {files:deck.slides.map(()=>({bytes:Buffer.from(options.format)}))};}},
  pptx:{toPptx:async(deck,options)=>{calls.exports.push({deck,options});return Buffer.from(JSON.stringify(deck));},fromPptx:async bytes=>JSON.parse(Buffer.from(bytes).toString())},
  render:{loadFonts:async options=>{calls.loads.push(options);return fonts;}},gallery:{source:'synthetic unit-test gallery',layouts:{one:{}}},
  fflate:{unzipSync:bytes=>Object.fromEntries(JSON.parse(Buffer.from(bytes).toString()).slides.map((_,index)=>[`ppt/slides/slide${index+1}.xml`,Buffer.from('<p:sp>')])),strFromU8:bytes=>Buffer.from(bytes).toString()},
  fontManifest:{packages:[{name:'synthetic-unit-test-package',version:'test-only',license:'OFL-1.1',faces}]},
 };
 return {engines,calls,fonts};
}

test('selected generation seals all files, shares measured handle and refuses reused outputs or mismatched pins',async()=>{
 const scratch=await realpath(await mkdtemp(path.join(tmpdir(),'native-font-routes-')));
 try{
  const consumer=path.join(scratch,'consumer'),output=path.join(scratch,'attempt');await mkdir(consumer);
  const {engines,calls,fonts}=fakeEngines(),names=[FONT_ROUTE_CASE_NAMES[0]];
  const result=await generatePrimaryFixtures({consumer,output,sourceIdentity:{scope:'unit-test-only'},engines,fontRouteNames:names});
  assert.equal(result.cases.length,1);assert.deepEqual(result.scope,{kind:'font-routes',caseIds:names,defaultSuite:false,fullSuite:false,nativeAcceptance:false});
  assert.deepEqual(calls.loads,[{pack:'office',scripts:['Arab']}]);
  assert.ok(calls.exports.every(call=>call.options.fonts===fonts));assert.ok(calls.previews.every(call=>call.options.fonts===fonts));
  assert.ok(calls.exports.every(call=>call.deck.name.includes('Traditional Arabic')));
  assert.deepEqual(JSON.parse(await readFile(path.join(output,'actions',names[0]+'.json'))),[]);
  const metadata=JSON.parse(await readFile(path.join(output,result.cases[0].fontRouteMetadata)));
  assert.equal(metadata.requestedNativeFamily,'Traditional Arabic');assert.equal(metadata.preview.expectedFamily,'Noto Naskh Arabic');
  assert.equal(metadata.preview.actualPinnedBytesVerified,true);assert.equal(metadata.preview.physicalNativeFaceClaimed,false);
  assert.equal(metadata.referenceMeasurement.sha256,null);assert.equal(metadata.nativeAcceptance,false);
  await writeFile(path.join(output,'inspection','extra-selected-diagnostic.json'),'retained diagnostic');
  const suite=await sealSuite(output,{schemaVersion:1,...result});
  assert.ok(suite.files.some(file=>file.path==='inspection/extra-selected-diagnostic.json'),'seal walks whole generated tree independently');
  for(const file of suite.files){const bytes=await readFile(path.join(output,file.path));assert.equal(file.sha256,digest(bytes));assert.equal(file.bytes,bytes.length);}
  assert.deepEqual(JSON.parse(await readFile(path.join(output,'suite.json'))).files,suite.files);
  await assert.rejects(()=>sealSuite(output,result),{code:'EEXIST'});
  await assert.rejects(()=>generatePrimaryFixtures({consumer,output,sourceIdentity:{scope:'test'},engines,fontRouteNames:names}),{code:'EEXIST'});
  await assert.rejects(()=>generatePrimaryFixtures({consumer,output:path.join(consumer,'invalid'),sourceIdentity:{scope:'test'},engines,fontRouteNames:names}),/inside installed consumer/);
  const other=fakeEngines();other.engines.fontManifest.packages[0].faces[0].sha256='0'.repeat(64);
  const source=await loadFontRouteSource(names);
  assert.throws(()=>previewRoutePins(source.fontRoutes[names[0]],other.fonts,other.engines.fontManifest),/loaded preview bytes differ/);
  const linked=path.join(scratch,'linked');await mkdir(linked);await symlink(consumer,path.join(linked,'foreign'),process.platform==='win32'?'junction':'dir');
  await assert.rejects(()=>sealSuite(linked,{schemaVersion:1}),/symlink/);
 }finally{await rm(scratch,{recursive:true,force:true});}
});
