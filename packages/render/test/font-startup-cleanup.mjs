// Actual font parser/bytes with controlled browser bookkeeping, never external fetches.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {loadFonts} from '../dist/fonts-browser.js';
const require=createRequire(import.meta.url);
const data=new Uint8Array(readFileSync(require.resolve('@expo-google-fonts/roboto/400Regular/Roboto_400Regular.ttf')));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
function browser({faceGate,ready=Promise.resolve()}={}){
 const added=deferred(),faces=new Set();faces.ready=ready;
 const add=faces.add.bind(faces);faces.add=face=>{add(face);added.resolve();return faces;};
 class Face{async load(){await faceGate;return this;}}
 return {document:{fonts:faces,defaultView:{FontFace:Face}},faces,added};
}
const FILES={shapeWasm:'harfbuzzjs/dist/harfbuzz.wasm',subsetWasm:'harfbuzzjs/dist/harfbuzz-subset.wasm'};
const plain=await loadFonts({faces:[{data}],document:browser().document});
const width=handle=>handle.textMeasurement.measure('Actual font bytes',20,{fontFamily:'Roboto'});
for(const option of ['shapeWasm','subsetWasm']){
 // A WASM file that cannot be loaded never stops the fonts: the handle works without that engine and says so once.
 const failures={
  'network error':()=>Promise.reject(new TypeError('Failed to fetch')),
  'missing file':async()=>({ok:false,status:404}),
  'not WebAssembly':async()=>({ok:true,arrayBuffer:async()=>new TextEncoder().encode('<!doctype html>').buffer}),
 };
 for(const [name,fetch] of Object.entries(failures)){
  const env=browser(),diagnostics=[];
  const handle=await loadFonts({faces:[{data}],document:env.document,[option]:'/failed.wasm',fetch,onDiagnostic:item=>diagnostics.push(item)});
  assert.deepEqual(diagnostics.map(({code,package:from,file})=>[code,from,file]),[['harfbuzz-unavailable','harfbuzzjs',FILES[option]]],`${option}/${name}`);
  assert.ok(diagnostics[0].message.startsWith(`${option} could not be loaded (`));
  assert.equal(env.faces.size,1);assert.equal(handle.subsets,undefined);assert.equal(handle.outlines.shape,undefined);
  assert.equal(width(handle),width(plain),'the fallback measures as a handle without WASM');
  handle.dispose();assert.equal(env.faces.size,0);
  // The diagnostic callback is optional.
  (await loadFonts({faces:[{data}],document:browser().document,[option]:'/failed.wasm',fetch})).dispose();
 }
 // A Content-Security-Policy without 'wasm-unsafe-eval' refuses the compile, not the download.
 {
  const env=browser(),diagnostics=[],instantiate=WebAssembly.instantiate;
  WebAssembly.instantiate=()=>Promise.reject(new WebAssembly.CompileError('blocked by CSP'));
  try{const handle=await loadFonts({faces:[{data}],document:env.document,[option]:new Uint8Array([0]),onDiagnostic:item=>diagnostics.push(item)});assert.ok(width(handle)>0);handle.dispose();}
  finally{WebAssembly.instantiate=instantiate;}
  assert.match(diagnostics[0].message,/blocked by CSP/);assert.equal(diagnostics.length,1);
 }
 // The caller's own mistake and an abort still reject, promptly, and leave no face registered.
 for(const order of ['registry-first','wasm-first']){
  const gate=deferred(),wasm=deferred(),env=browser({faceGate:order==='wasm-first'?gate.promise:undefined}),controller=new AbortController(),diagnostics=[];
  const error=new Error(`${option}/${order}`);
  const pending=loadFonts({faces:[{data}],document:env.document,[option]:'/controlled.wasm',fetch:()=>wasm.promise,signal:controller.signal,onDiagnostic:item=>diagnostics.push(item)});
  const rejected=assert.rejects(pending,actual=>actual===error,'the abort reason is preserved');
  if(order==='registry-first'){await env.added.promise;assert.equal(env.faces.size,1);}
  controller.abort(error);wasm.reject(error);await rejected;assert.equal(env.faces.size,0,'already registered faces are removed promptly');
  gate.resolve();await tick();assert.equal(env.faces.size,0,'a late face cannot register after rejection');
  assert.deepEqual(diagnostics,[]);
 }
 // A never-settling font fetch or fonts.ready promise must not delay the rejection.
 const env=browser();
 await assert.rejects(loadFonts({faces:[{url:'/pending-font'}],document:env.document,[option]:42,fetch:()=>new Promise(()=>{})}),{code:'invalid-font-source'});
 assert.equal(env.faces.size,0);
 const ready=deferred(),wasm=deferred(),pendingEnv=browser({ready:ready.promise}),controller=new AbortController(),readyError=new Error(`${option}/pending-ready`);
 const pending=loadFonts({faces:[{data}],document:pendingEnv.document,[option]:'/controlled.wasm',fetch:()=>wasm.promise,signal:controller.signal});
 const rejected=assert.rejects(pending,actual=>actual===readyError);await pendingEnv.added.promise;
 controller.abort(readyError);wasm.reject(readyError);await rejected;assert.equal(pendingEnv.faces.size,0);ready.resolve();await tick();assert.equal(pendingEnv.faces.size,0);
}
plain.dispose();
{
 const env=browser();
 const handle=await loadFonts({faces:[{data}],document:env.document});
 assert.equal(env.faces.size,1);assert.ok(handle.textMeasurement.measure('Actual font bytes',20,{fontFamily:'Roboto'})>0);
 handle.dispose();handle.dispose();assert.equal(env.faces.size,0);
}
console.log('Font startup cleanup passed: failed WASM falls back with a diagnostic; aborts and invalid sources reject promptly and leave no face; successful measurement and disposal.');
