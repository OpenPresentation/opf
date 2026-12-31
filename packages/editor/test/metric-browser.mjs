import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import { loadFonts } from '@openpresentation/opf-render/fonts-node';
import {nativeFirstBaseline} from '@openpresentation/opf-render/fonts';

// Keyboard entry (Enter) selects all text; a pointer press places the caret instead (see test/click-entry-browser.mjs).
const enter=async locator=>{await locator.focus();await locator.page().keyboard.press('Enter');};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const cards=process.argv.includes('--cards');const screenshotBase=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:undefined;
const fingerprint=async()=>{
  const runtime={};
  for(const name of ['@openpresentation/opf','@openpresentation/opf-render','@openpresentation/opf-pptx','@openpresentation/opf-editor']){
    const root=path.dirname(fileURLToPath(import.meta.resolve(name+'/package.json')));
    const files=['package.json',...(await readdir(path.join(root,'dist'))).filter(file=>file.endsWith('.js')).sort().map(file=>'dist/'+file)];
    for(const file of files)runtime[name+'/'+file]=hash(await readFile(path.join(root,file)));
  }
  return runtime;
};
const runtime=await fingerprint();
const faces=(await loadFonts({ pack: 'office' })).registry.embeddedFonts.filter(face=>/^Roboto(?: Medium| SemiBold| ExtraBold)?$/.test(face.family)&&!face.italic);
assert.deepEqual(faces.map(face=>face.weight).sort((a,b)=>a-b),[400,500,600,700,800]);
const bundled=await build({stdin:{resolveDir:fileURLToPath(new URL('../',import.meta.url)),contents:`
  import {createEditorSession} from './dist/index.js';
  import {createCanvasEditor} from './dist/canvas.js';
  import { loadFonts } from '@openpresentation/opf-render/fonts-browser';
  import { gallery as defaultCatalog } from '@openpresentation/gallery';
  import {toPptx,fromPptx} from '@openpresentation/opf-pptx';
  window.mountMetric=async({deck,faces})=>{
    window.metricCanvas?.destroy();window.fonts?.dispose();window.failures=[];window.lastExport=null;window.lastImport=null;window.diagnostics=[];
    window.fonts=await loadFonts({ faces: faces.map(face=>({...face,data:Uint8Array.from(atob(face.dataUrl.split(',')[1]),c=>c.charCodeAt(0))})), substitutionPolicy:'visual',fallbackFamily:'Roboto' });
    window.editor=createEditorSession(deck,{rejectInvalid:true,catalogs:[defaultCatalog]});
    window.metricCanvas=createCanvasEditor(document.querySelector('#canvas'),{editor,fonts,onError:error=>failures.push(error.message)});
    await metricCanvas.ready;
    const action=(id,run)=>document.getElementById(id).onclick=async()=>{try{await run();}catch(error){failures.push(error.message);}};
    action('undo',()=>editor.undo());action('redo',()=>editor.redo());
    action('paginate',()=>{metricCanvas.commit();window.pagination=editor.paginateSlide(0,{minFontSizePx:24,fonts});});
    action('export',async()=>{metricCanvas.commit();window.accepted=editor.composeSlide(0,{fonts});window.lastExport=await toPptx(editor.presentation,{fonts,catalogs:[defaultCatalog]});});
    action('import',async()=>{window.lastImport=await fromPptx(lastExport,{onDiagnostic:d=>diagnostics.push(d)});editor.set('',lastImport,{rejectInvalid:true});});
  };`},bundle:true,platform:'browser',format:'iife',write:false,minify:true});
const bundle=bundled.outputFiles[0].text;
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined});
const errors=[],requests=[],results=[],scalarResults=[],invalidResults=[];
try {
  const page=await browser.newPage({viewport:{width:1440,height:1600}});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(/^https?:/.test(request.url()))requests.push(request.url());});
  await page.setContent('<button id="undo">Undo</button><button id="redo">Redo</button><button id="paginate">Paginate</button><button id="export">Export</button><button id="import">Import</button><div id="canvas" style="width:800px"></div>');
  await page.addScriptTag({content:bundle});await page.context().setOffline(true);
  const presentation=()=>page.evaluate(()=>editor.presentation);
  const target=path=>page.locator(`[data-canvas-target][data-opf-path="${path}"]`);
  const edit=async(path,value)=>{
    await enter(target(path));
    const input=page.getByRole('textbox',{name:`Edit ${path.split('.').at(-1)} inline`,exact:true});
    if(value!==undefined)await input.fill(value);
    await input.press('Control+Enter');
  };
  for(const dimensions of [{width:1280,height:720},{width:540,height:960}])for(const alignment of ['start','center','end']){const side={start:'left',center:'center',end:'right'}[alignment];
    const metric={value:42,unit:'ms',label:'Left\tRight  ',description:'Exact\r\n\r\ncontext',delta:0,trend:'flat'};
    const deck={design:{fontScheme:'roboto',...(cards?{surface:'card'}:{}),align:alignment,dimensions:{widthInches:dimensions.width/96,heightInches:dimensions.height/96}},slides:[{metric}]};
    await page.evaluate(args=>mountMetric(args),{deck,faces});
    const geometry=await page.evaluate(()=>editor.composeSlide(0,{fonts}).items[0].metricLayout);
    assert.equal(await page.evaluate(()=>Boolean(editor.composeSlide(0,{fonts}).items[0].frameBox)),cards);
    assert.equal(geometry.alignment,side);
    // LH-53: the trend is drawn as an arrow, not as text, so it has no inline text target; every drawn part does.
    // LH-123: the arrow is a target of its own over core's trendBox, and it opens the trend field instead of editing text.
    assert.ok(geometry.trendBox);
    {
      const arrow=target('slides.0.metric.trend');
      assert.equal(await arrow.count(),1);assert.equal(await arrow.getAttribute('data-opf-trend-arrow'),'');
      assert.equal(await arrow.locator('text').count(),0);assert.equal(await arrow.getAttribute('aria-label'),'Edit trend: flat');
      const rect=arrow.locator(':scope > rect.opf-selection'),box={x:Number(await rect.getAttribute('x')),y:Number(await rect.getAttribute('y')),width:Number(await rect.getAttribute('width')),height:Number(await rect.getAttribute('height'))};
      assert.ok(box.x<=geometry.trendBox.x&&box.y<=geometry.trendBox.y&&box.x+box.width>=geometry.trendBox.x+geometry.trendBox.width&&box.y+box.height>=geometry.trendBox.y+geometry.trendBox.height,'the target covers the arrow');
      await arrow.focus();await page.keyboard.press('Enter');
      const field=page.getByRole('form',{name:'Content properties'}).getByLabel('trend');
      assert.deepEqual(await field.locator('option').evaluateAll(options=>options.map(option=>option.value)),['up','down','flat']);
      await field.selectOption('up');await page.getByRole('button',{name:'Apply',exact:true}).click();
      assert.equal((await presentation()).slides[0].metric.trend,'up');
      await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual(await presentation(),deck);
    }
    for(const part of geometry.parts.filter(part=>part.visible)){
      assert.equal(await target(part.path).count(),1);
      const origins=await target(part.path).locator('text').evaluateAll(nodes=>nodes.map(node=>({x:Number(node.getAttribute('x')),baseline:Number(node.getAttribute('y')),anchor:node.getAttribute('text-anchor'),exact:node.getAttribute('data-opf-anchor')})));
      assert.equal(origins.length,part.linePositions.length);
      // Since opf-render#43 (FF-29) untabbed centered/right lines are edge-anchored: x is the
      // accepted line origin plus the accepted width times the alignment factor, with a matching
      // text-anchor. Tabbed lines keep their accepted origin with a start anchor. A tracked display line measured with the host's real
      // faces (opf#1322, `data-opf-anchor`) starts at the accepted origin, because a browser counts the spacing after the last character.
      const factor=alignment==='end'?1:alignment==='center'?.5:0;
      for(const [i,origin] of origins.entries()){
        const line=part.fit.sourceLines[i],edge=factor>0&&!origin.exact&&!line.segments.some(segment=>segment.kind==='tab');
        if(origin.exact)assert.equal(origin.exact,factor===1?'end':'middle');
        assert.equal(origin.anchor,edge?(factor===1?'end':'middle'):'start');
        assert.ok(Math.abs(origin.x-(part.linePositions[i].x+(edge?line.width*factor:0)))<=.00051,'SVG serializes accepted positions to three decimal places');
        assert.ok(Math.abs(origin.baseline-(part.linePositions[i].baseline-part.fit.fontSize*(1-nativeFirstBaseline([part.style.sourceFontFamily??part.style.fontFace?.family??part.style.fontFamily]))))<=.00051,'SVG serializes accepted positions to three decimal places');
      }
      await edit(part.path);assert.deepEqual(await presentation(),deck);
      assert.equal(await page.evaluate(()=>editor.canUndo),false,'Opening any metric field must preserve source and scalar types');
    }
    await enter(target('slides.0.metric.description'));
    const input=page.getByRole('textbox',{name:'Edit description inline',exact:true});
    const selection=await input.evaluate(node=>{
      const style=getComputedStyle(node),svg=document.querySelector('#canvas svg');
      return {drawn:getComputedStyle(document.querySelector('[data-canvas-editing]')).opacity,color:style.color,selectionColor:getComputedStyle(node,'::selection').color,start:node.selectionStart,end:node.selectionEnd,length:node.value.length,alignment:style.textAlign,lineHeight:parseFloat(style.lineHeight),width:parseFloat(style.width),scale:svg.getBoundingClientRect().width/svg.viewBox.baseVal.width};
    });
    assert.equal(selection.start,0);assert.equal(selection.end,selection.length);
    // The text is edited on its drawing: the input's own is transparent and the drawn one stays visible under it.
    assert.equal(selection.color,'rgba(0, 0, 0, 0)');assert.equal(selection.color,selection.selectionColor);assert.equal(selection.drawn,'1');
    assert.equal(selection.alignment,side);
    const part=geometry.parts.find(p=>p.role==='description');
    assert.ok(Math.abs(selection.lineHeight/selection.scale-part.fit.lineHeight)<.01);
    assert.ok(Math.abs(selection.width/selection.scale-part.box.width)<.01);
    if(screenshotBase&&alignment==='center')await page.locator('#canvas').screenshot({path:screenshotBase+`.${dimensions.width}-selection.png`});
    const changed='Edited\r\n\r\ncontext';await input.fill(changed);await input.press('Control+Enter');
    assert.equal((await presentation()).slides[0].metric.description,changed);
    await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual(await presentation(),deck);
    await page.getByRole('button',{name:'Redo',exact:true}).click();assert.equal((await presentation()).slides[0].metric.description,changed);
    await edit('slides.0.metric.value','43');assert.equal((await presentation()).slides[0].metric.value,43);
    await edit('slides.0.metric.delta','1');assert.equal((await presentation()).slides[0].metric.delta,1);
    await edit('slides.0.metric.unit','seconds');await edit('slides.0.metric.label','New\tLabel  ');
    const beforePagination=await presentation();
    await page.getByRole('button',{name:'Paginate',exact:true}).click();assert.equal((await presentation()).slides[0].composition.minFontSize,18);
    await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual(await presentation(),beforePagination);
    await page.getByRole('button',{name:'Redo',exact:true}).click();const accepted=await presentation();
    await page.getByRole('button',{name:'Export',exact:true}).click();await page.waitForFunction(()=>lastExport||failures.length);
    assert.deepEqual(await page.evaluate(()=>failures),[]);
    const bytes=await page.evaluate(()=>Array.from(lastExport));assert.ok(bytes.length>1000);
    await page.getByRole('button',{name:'Import',exact:true}).click();await page.waitForFunction(()=>lastImport||failures.length);
    {const imported=await presentation();/* opf-pptx with content topology (spec-gap P1) returns the root metric payload as slides.0.metric; earlier releases return one metric block. */assert.deepEqual(imported.slides[0].metric??imported.slides[0].blocks?.[0]?.metric,accepted.slides[0].metric);assert.ok(imported.slides[0].metric!==undefined||imported.slides[0].blocks.length===1);}
    assert.deepEqual((await page.evaluate(()=>diagnostics)).map(d=>d.code),[],'an unedited export imports back with its metric and card exact: no reflow is reported');
    await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual(await presentation(),accepted);
    assert.deepEqual(await page.evaluate(()=>failures),[]);
    if(screenshotBase&&alignment==='center')await page.locator('#canvas').screenshot({path:screenshotBase+`.${dimensions.width}-accepted.png`});
    results.push({dimensions,alignment,selection,parts:geometry.parts.length,exactMetricRoundTrip:true,exportSha256:hash(new Uint8Array(bytes)),exportBytes:bytes.length,substitutions:await page.evaluate(()=>fonts.substitutions)});
  }
  for(const dimensions of [{width:1280,height:720},{width:540,height:960}])for(const metric of [0,'','\r\n\r\n\n','0.00']){
    const deck={design:{fontScheme:'roboto',align:'end',dimensions:{widthInches:dimensions.width/96,heightInches:dimensions.height/96}},slides:[{metric}]};
    await page.evaluate(args=>mountMetric(args),{deck,faces});
    const body=target('slides.0.metric');assert.equal(await body.count(),1);assert.equal(await body.getAttribute('data-opf-metric-role'),'value');
    const part=await page.evaluate(()=>editor.composeSlide(0,{fonts}).items[0].metricLayout.parts[0]);
    if(typeof metric==='string'&&!metric.trim())assert.equal(Number(await body.locator(':scope > rect.opf-selection').getAttribute('height')),part.box.height+8);
    await edit('slides.0.metric');assert.deepEqual(await presentation(),deck);assert.equal(await page.evaluate(()=>editor.canUndo),false);
    await edit('slides.0.metric',typeof metric==='number'?'1':'Visible metric');
    assert.equal((await presentation()).slides[0].metric,typeof metric==='number'?1:'Visible metric');
    await page.getByRole('button',{name:'Undo',exact:true}).click();assert.deepEqual(await presentation(),deck);
    scalarResults.push({dimensions,source:metric,type:typeof metric,noOpPreserved:true,editUndoPreserved:true});
  }
  for(const [field,value,invalid] of [['value',42,'not a number']]){
    const deck={design:{fontScheme:'roboto'},slides:[{metric:{value:42,trend:'flat'}}]};
    await page.evaluate(args=>mountMetric(args),{deck,faces});
    await enter(target(`slides.0.metric.${field}`));const input=page.getByRole('textbox',{name:`Edit ${field} inline`,exact:true});
    await input.fill(invalid);await input.press('Control+Enter');assert.deepEqual(await presentation(),deck);
    assert.ok(await input.isVisible());assert.equal(await page.evaluate(()=>editor.canUndo),false);
    assert.ok((await page.evaluate(()=>failures)).length>0);await input.press('Escape');assert.deepEqual(await presentation(),deck);
    invalidResults.push({field,original:value,rejected:invalid,cancelPreserved:true});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  assert.deepEqual(await fingerprint(),runtime,'Resolved package sources changed during browser verification');
  const report={mode:'resolved-package-browser',cards,node:process.version,browser:browser.version(),platform:process.platform,runtime,bundleSha256:hash(bundle),verifierSha256:hash(await readFile(new URL(import.meta.url))),fontHashes:faces.map(face=>({family:face.family,weight:face.weight,italic:face.italic,sha256:hash(Buffer.from(face.dataUrl.split(',')[1],'base64'))})),results,scalarResults,invalidResults,errors,externalRequests:requests,
    scope:'Offline canvas with resolved dependencies: six wide/portrait/alignment metric workflows; exact accepted SVG origins and inline style, every drawn metadata field (the trend is an arrow, LH-53), source/type/CRLF/tab/no-op preservation, readable selection, numeric validation, atomic pagination undo, export and undoable metric reimport. Eight scalar/blank workflows and one rejected edit. Dependency mode must be bound by the caller; this report alone is not registry evidence. Native formatting, position/font recovery and native PowerPoint raster equivalence are not established.'};
  if(screenshotBase)await writeFile(screenshotBase,JSON.stringify(report,null,2)+'\n');
  console.log(`Metric canvas: ${results.length} aligned workflows, ${scalarResults.length} scalar/blank edits and ${invalidResults.length} guarded rejections pass offline.`);
}finally{await browser.close();}
