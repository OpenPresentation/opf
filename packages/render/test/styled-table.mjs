import assert from 'node:assert/strict';
import {toPng, toSvg} from './catalog-harness.mjs'; // FA-23: registers the gallery snapshot (the documents name gallery records)
import {composeSlide, layoutTable} from '@openpresentation/opf/composition';

const table = {rows: [
  [{value: ['Styled ', {text: 'red', color: '#ff0000'}], colSpan: 2, rowSpan: 2, style: {
    fill:'#12345680', color:'#00ff00', align:'end', verticalAlign:'bottom',
    padding:{left:30, right:20, top:12, bottom:6},
    borders:{top:{color:'#fedcba80', width:4, dash:'dash'}, right:{color:'#aa00aa', width:2, dash:'dot'}, bottom:{color:'#000000', width:0}}
  }}, null, 'C'], [null, null, 'D'], ['E', 'F', {value:'Scalar', style:{align:'center', color:'#123456'}}]
]};
const document = {design:{theme:'studio', fontScheme:'roboto'}, slides:[{table}]};
const before = structuredClone(document);
const svg = toSvg(document, 1, {trace:true});
assert.equal((svg.match(/>Styled <\/tspan>/g) ?? []).length, 1);
assert.equal((svg.match(/>red<\/tspan>/g) ?? []).length, 1);
assert.ok(/<tspan(?=[^>]*fill="#00ff00")[^>]*>Styled <\/tspan>/i.test(svg));
assert.ok(/<tspan(?=[^>]*fill="#ff0000")[^>]*>red<\/tspan>/i.test(svg));
assert.ok(/<text(?=[^>]*fill="#123456")(?=[^>]*text-anchor="middle")[^>]*>Scalar<\/text>/.test(svg));
assert.match(svg, /data-opf-path="slides\.0\.table\.rows\.0\.0\.value"/);
assert.doesNotMatch(svg, /data-opf-path="slides\.0\.table\.rows\.(0\.1|1\.[01])"/);
assert.ok(/<rect(?=[^>]*fill="#12345680")(?=[^>]*data-opf-path="slides\.0\.table\.rows\.0\.0")[^>]*>/i.test(svg));
assert.ok(/<line(?=[^>]*stroke="#fedcba80")(?=[^>]*stroke-width="4")(?=[^>]*stroke-dasharray="16 12")[^>]*>/i.test(svg));
assert.ok(/<line(?=[^>]*stroke="#aa00aa")(?=[^>]*stroke-width="2")(?=[^>]*stroke-dasharray="2 4")[^>]*>/i.test(svg));
assert.doesNotMatch(svg, /data-opf-path="slides\.0\.table\.rows\.0\.0\.style\.borders\.bottom"/);
// A custom edge must remain visible after neighboring cells are filled.
assert.ok(svg.search(/stroke="#fedcba80"/i) > svg.lastIndexOf('<rect'));
const geometry = composeSlide(document.slides[0]);
const item = geometry.items.find(item => item.field === 'table');
const mergedLayout = layoutTable(table, item.box), merged = mergedLayout.rows[0].cells[0];
// WI-5: column widths follow content; the merged cell is its first two columns.
assert.ok(Math.abs(merged.box.width - (mergedLayout.columnWidths[0] + mergedLayout.columnWidths[1])) < 1e-6);
assert.equal(merged.box.height, 108);
assert.ok((await toPng(svg)).length > 1000);
assert.deepEqual(document, before);
// Verify rendered baselines, independently of the layout implementation: one
// short cell spanning two rows must move by equal amounts at middle/bottom.
for (const rich of [false,true]) {
  const baselines = [];
  for (const anchor of ['top','middle','bottom']) {
    const value = rich ? [{text:'Align',bold:true}] : 'Align';
    const aligned = toSvg({design:{theme:'studio',fontScheme:'roboto'},slides:[{table:{rows:[
      [{value,rowSpan:2,style:{verticalAlign:anchor}},'B'],[null,'C']
    ]}}]}, 1);
    const match = rich ? aligned.match(/<text([^>]*)><tspan[^>]*>Align<\/tspan><\/text>/) : aligned.match(/<text([^>]*)>Align<\/text>/);
    assert.ok(match);
    baselines.push(Number(match[1].match(/\by="([^"]+)"/)[1]));
  }
  assert.ok(baselines[1] > baselines[0], `${rich?'rich':'scalar'} middle baseline moves down`);
  assert.ok(baselines[2] > baselines[1], `${rich?'rich':'scalar'} bottom baseline moves down`);
  assert.ok(Math.abs((baselines[1]-baselines[0])-(baselines[2]-baselines[1])) < .001);
}
const lines = output => [...output.matchAll(/<line\b([^>]*)>/g)].map(match =>
  Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(([,key,value]) => [key,value])));

// Bright fills used to receive invisible white headers. Body cells must also
// adapt inherited colors; explicit cell/run colors always remain authoritative.
for(const [fill,headerColor,bodyColor,explicit] of [
  ['#F8FAFC','#000000','#000000'],['#0F172A','#FFFFFF','#FFFFFF'],
  ['#777777','#000000','#000000'],['#767676','#000000','#000000'], // RR-96: header text is core's readableSchemeColor (the more legible of tx1 and bg1), no longer white whenever white passes
  
  ['#FFFFFF80','#000000','#000000'], // DD-23: the translucent header fill sits over the soft header band, no longer the primary band['#F8FAFC','#FFFFFF','#FFFFFF','#FFFFFF'],
]){
  const style={fill,...(explicit?{color:explicit}:{})};
  const input={design:{background:'#FFFFFF',colorScheme:{id:'cool-horizon',dark1:'#000000'}},slides:[{table:{columns:[{value:'Header',style},{value:['Inherited',{text:'Explicit',color:'#FF0000'}],style}],rows:[[{value:'Body',style},{value:['BodyInherited',{text:'BodyExplicit',color:'#FF0000'}],style}]]}}]};
  const original=structuredClone(input),output=toSvg(input, 1);
  for(const [text,color] of [['Header',headerColor],['Inherited',headerColor],['Body',bodyColor],['BodyInherited',bodyColor],['Explicit','#FF0000'],['BodyExplicit','#FF0000']]){
    const attributes=output.match(new RegExp(`<(?:text|tspan)([^>]*)>${text}</(?:text|tspan)>`))?.[1];assert.ok(attributes,text);
    assert.ok(attributes.includes(`fill="${color}"`),`${fill} ${text}: ${attributes}`);
  }
  assert.deepEqual(input,original);
}
// An earlier custom merge edge must not be covered by later styled defaults.
const edgeTable = {rows:[
  [{value:'Merged',rowSpan:2,style:{borders:{right:{color:'#a100a1',width:2,dash:'dot'}}}}, {value:'B',style:{borders:{top:{color:'#111111',width:1}}}}],
  [null,{value:'C',style:{borders:{bottom:{color:'#111111',width:1}}}}]
]};
const edgeSvg = toSvg({slides:[{table:edgeTable}]}, 1,{trace:true});
const custom = lines(edgeSvg).find(line => line.stroke?.toLowerCase() === '#a100a1');
assert.ok(custom);
const shared = lines(edgeSvg).filter(line => line.x1 === custom.x1 && line.x2 === custom.x2);
assert.equal(shared.length,1,'neighbor defaults leave dotted gaps empty');
// A short explicit neighbor only removes its portion of a long merged edge.
// Include zero width: suppression must not depend on a visible stroke.
for (const width of [0,2]) {
  const split = toSvg({slides:[{table:{rows:[
    [{value:'Merge',rowSpan:3},'B'],
    [null,{value:'C',style:{borders:{left:{color:'#a100a1',width}}}}],
    [null,'D']
  ]}}]}, 1,{trace:true});
  // WI-5 (P20): a table draws no vertical rule by default, so there is no long implicit merge edge to split: only the explicit
  // border of C is drawn (and nothing at all for width 0), and the neighbours add no vertical line beside it.
  assert.equal(lines(split).filter(line => line['data-opf-path'] === 'slides.0.table.rows.0.0.style.borders.right').length,0,'no implicit vertical edge');
  assert.equal(lines(split).filter(line => line.stroke?.toLowerCase() === '#a100a1').length,width ? 1 : 0);
  const column = Number(lines(split).find(line => line['data-opf-path'] === 'slides.0.table.rows.1.1.style.borders.left')?.x1 ?? NaN);
  assert.equal(lines(split).filter(line => line.x1 === line.x2 && !(line.stroke?.toLowerCase() === '#a100a1')).length,0,'every other line is horizontal');
  assert.ok(width === 0 || Number.isFinite(column));
}
console.log('Styled table renderer passed: spans, fills/alpha, shared border precedence and suppression, scalar/rich vertical alignment, editable paths, run overrides and rasterization.');
