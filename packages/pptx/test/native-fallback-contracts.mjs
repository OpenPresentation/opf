import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync,zipSync,strFromU8,strToU8} from 'fflate';
import {chartDrawPlan,renameRecordKeys,resolveChartData,validate} from '@openpresentation/opf';
import {chartMapPlan,paretoPlan} from '@openpresentation/opf/composition';
import {toPptx,fromPptx} from './helpers/default-catalog.mjs';

const hidden = ['Global header must be suppressed.','Global footer must be suppressed.'];
// 0.38: an empty slide header or footer is one that names a zone with nothing in it ({} keeps the deck's zones).
const flags = {
  design:{fontScheme:'roboto',header:{start:{text:hidden[0]}},footer:{end:{text:hidden[1]}}},
  slides:[
    {title:'False and empty',text:'Body one',design:{header:'none',footer:{center:{text:''}}}},
    {title:'Empty and false',text:'Body two',design:{header:{center:{text:''}},footer:'none'}},
    {title:'Inactive fields',text:'Body three',design:{header:{start:{text:''},center:{date:false}},footer:{end:{text:''}}}}
  ]
};
const assertNoHidden = (bytes, document) => {
  const entries = unzipSync(bytes);
  for(const [path,data] of Object.entries(entries)) {
    if(!/\.(xml|rels)$/.test(path))continue;
    const xml = strFromU8(data);
    for(const word of hidden)assert.ok(!xml.includes(word),`${path}: no hidden native words`);
    if(path.startsWith('ppt/tags/'))for(const [,hex] of xml.matchAll(/\bval="([0-9a-f]+)"/gi)) {
      const decoded=Buffer.from(hex,'hex').toString('utf8');
      for(const word of hidden)assert.ok(!decoded.includes(word),`${path}: no cached hidden words in decoded tag`);
    }
  }
  for(const word of hidden)assert.ok(!JSON.stringify(document).includes(word),'no hidden source words restored');
};
const original = structuredClone(flags);
const bytes = await toPptx(flags,{seed:1});assert.deepEqual(flags,original);
const imported = await fromPptx(bytes);
assert.equal(validate(imported,{only:['format']}).valid,true);
assert.equal(imported.design.header,undefined);assert.equal(imported.design.footer,undefined);
assert.deepEqual(imported.slides.map(slide=>slide.design),flags.slides.map(slide=>slide.design));
assertNoHidden(bytes,imported);
const replay=await toPptx(imported,{seed:1});const reimported=await fromPptx(replay);
assert.deepEqual(reimported.slides.map(slide=>slide.design),flags.slides.map(slide=>slide.design));
assertNoHidden(replay,reimported);

// An actual newly added native footer placeholder wins; deleting it restores
// the still-suppressed baseline, never either unrendered global definition.
const addedText='New native footer';
const control=unzipSync(await toPptx({slides:[{title:'Control',text:'Body',design:{footer:{end:{text:addedText}}}}]},{seed:1}));
const footerShape=[...strFromU8(control['ppt/slides/slide1.xml']).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(match=>match[0]).find(shape=>shape.includes(`<a:t>${addedText}</a:t>`));
assert.ok(footerShape);assert.match(footerShape,/<p:ph\b[^>]*type="ftr"/);
const untaggedFooter=footerShape.replace(/<p:custDataLst>[\s\S]*?<\/p:custDataLst>/g,'').replace(/(<p:cNvPr\b[^>]*\bid=")\d+"/, (_, prefix) => `${prefix}999"`)
// A shape without provenance is placed by its box centre (zoneOf). Since RR-91 a lone zone spans the content width, so the
// user-added footer is given the narrow box a person drops into the right third of the slide.
const rightThird=untaggedFooter.replace(/<a:off x="-?\d+"/,'<a:off x="8168640"').replace(/<a:ext cx="\d+"/,'<a:ext cx="3200400"');
assert.notEqual(rightThird,untaggedFooter);

const added=unzipSync(bytes);const baselineXml=strFromU8(added['ppt/slides/slide1.xml']);
added['ppt/slides/slide1.xml']=strToU8(baselineXml.replace('</p:spTree>',`${rightThird}</p:spTree>`));
const addedBytes=zipSync(added);const withFooter=await fromPptx(addedBytes);
assert.equal(withFooter.slides[0].design.footer.end.text,addedText);
assert.deepEqual(withFooter.slides.slice(1).map(slide=>slide.design),flags.slides.slice(1).map(slide=>slide.design));
assertNoHidden(addedBytes,withFooter);
added['ppt/slides/slide1.xml']=strToU8(strFromU8(added['ppt/slides/slide1.xml']).replace(rightThird,''));
assert.equal(strFromU8(added['ppt/slides/slide1.xml']),baselineXml);
const deletedBytes=zipSync(added);const afterDeletion=await fromPptx(deletedBytes);
assert.deepEqual(afterDeletion.slides.map(slide=>slide.design),flags.slides.map(slide=>slide.design));
assertNoHidden(deletedBytes,afterDeletion);

const fixture=JSON.parse(readFileSync(new URL('./fixtures/chartex-fallback-main.json',import.meta.url),'utf8'));
const chartOf=slide=>slide.chart??slide.blocks?.find(block=>block.chart)?.chart;
for(const name of ['world-category','all-seven'])for(const mode of ['auto','fallback']){
  // The sealed chart decks keep their 0.37 spelling (design.contentAlignment); they are exported through core's rename table (FR-17);
  // the tags store the current form (align).
  const source=renameRecordKeys(fixture.decks[name]), diagnostics=[];
  const exported=await toPptx(source,{seed:1,chartex:mode,onDiagnostic:issue=>diagnostics.push(issue)});
  // LH-60: a world chart over categories that are not places is drawn as columns in every mode and reports chart-fallback instead.
  // 0.38: a world chart over countries or US states is the map, written as shapes (not with chartex: 'fallback', which keeps its column chart): no chart part, so no adaptation.
  const drawnMap=chart=>mode==='auto'&&chart.type==='world'&&chartDrawPlan(chart,resolveChartData(chart)).type==='world'&&Boolean(chartMapPlan(chart.data.rows.map(row=>row[0])));
  if(!source.slides.every(slide=>drawnMap(chartOf(slide))))assert.ok(diagnostics.some(issue=>issue.code==='chart-data-adapted'&&['chartex-fallback','chart-fallback'].includes(issue.adaptation)));
  for(const stripped of [false,true]){
    const entries=unzipSync(exported);
    if(stripped)for(const path of Object.keys(entries))if(path.startsWith('ppt/tags/'))delete entries[path];
    const result=await fromPptx(zipSync(entries));assert.equal(result.slides.length,source.slides.length);
    for(const [index,slide] of source.slides.entries()){
      const actual=chartOf(result.slides[index]);
      // 0.38: the map's shapes carry the chart in their tag: with it the chart comes back as written, without it they are shapes.
      if(drawnMap(slide.chart)){
        if(stripped)assert.equal(actual,undefined,`${name}/${mode}: a map without its tag imports as its shapes`);
        else assert.deepEqual(actual,slide.chart,`${name}/${mode}: a tagged map imports as its chart`);
        continue;
      }
      assert.ok(actual);
      // RR-105: signed categorical histograms truthfully import their data-preserving column fallback, with or without provenance.
      const plan=chartDrawPlan(slide.chart,resolveChartData(slide.chart));
      const negativeHistogram=slide.chart.type==='histogram'&&plan.columns.length>1&&plan.rows.some(row=>row.slice(1).some(value=>typeof value==='number'&&value<0));
      const signedPareto=mode!=='fallback'&&slide.chart.type==='pareto'&&plan.columns.length===2&&plan.rows.some(row=>typeof row[1]==='number'&&row[1]<0);
      const expectedType=signedPareto?'combo':mode==='fallback'||slide.chart.type==='world'||negativeHistogram?'column':slide.chart.type;
      assert.equal(actual.type,expectedType,`${name}/${mode}/stripped${stripped}/slide${index+1}`);
      // LH-60: a box-and-whisker chart with one value per category is exported as one group (one box per series); its data record
      // restores the authored categories, and without the OPF tags the values come back under the group's name.
      const expectedData=stripped&&plan.fallback==='box-per-series'?{...slide.chart.data,rows:plan.rows}:slide.chart.data;
      if(signedPareto){
        const planned=paretoPlan(plan.rows.map(row=>({label:row[0],value:row[1]})).filter(point=>typeof point.value==='number'));
        assert.deepEqual(actual.data.rows,planned.bars.map((point,index)=>[point.label,point.value,planned.cumulative[index]]),`${name}/${mode}/stripped${stripped}: signed bars and explicit cumulative series`);
        assert.deepEqual(actual.data.columns.map(column=>typeof column==='string'?column:column.name),[...plan.columns,`${plan.columns[1]} — cumulative share`]);
      }else assert.deepEqual(actual.data,expectedData,`${name}/${mode}/stripped${stripped}: every authored category/series/value survives`);
    }
  }
}
console.log('All-suppressed furniture stays suppressed without cached global words; native addition/deletion stays authoritative. World/all-seven tagged and stripped auto/fallback native types and exact data PASS.');
