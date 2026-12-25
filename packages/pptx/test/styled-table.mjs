import assert from 'node:assert/strict';
import {unzipSync} from 'fflate';
import {XMLParser} from 'fast-xml-parser';
import {toPptx} from '../dist/index.js';
import {colorHex,themeColorsOf,clrMapOf} from './helpers/scheme-colors.mjs';
import {composeSlide, layoutTable} from '@openpresentation/opf/composition';

const parser = new XMLParser({ignoreAttributes:false, attributeNamePrefix:'', parseTagValue:false});
const array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];
const find = (value,key) => !value || typeof value !== 'object' ? [] : Array.isArray(value) ? value.flatMap(item => find(item,key)) : Object.entries(value).flatMap(([name,child]) => name === key ? array(child) : find(child,key));
const fill = '#12345680', border = {color:'#aabbcc80', width:2, dash:'dot'};

// RR-96: header text is the role (bg1 or tx1) that reads better on the fill, as the preview draws it (core readableSchemeColor): on #767676 black wins.
// Check actual native run colors rather than merely calling the shared chooser.
for(const [fill,headerColor,bodyColor,explicit] of [
  ['#F8FAFC','000000','000000'],['#0F172A','FFFFFF','FFFFFF'],
  ['#777777','000000','000000'],['#767676','000000','000000'],
  ['#FFFFFF80','000000','000000'], // DD-23: the translucent header fill sits over the soft header band, no longer the primary band['#F8FAFC','FFFFFF','FFFFFF','#FFFFFF'],
]){
  const style={fill,...(explicit?{color:explicit}:{})};
  const input={design:{background:'#FFFFFF',colorScheme:{id:'cool-horizon',dark1:'#000000'}},slides:[{table:{columns:[{value:'Header',style},{value:['Inherited',{text:'Explicit',color:'#FF0000'}],style}],rows:[[{value:'Body',style},{value:['BodyInherited',{text:'BodyExplicit',color:'#FF0000'}],style}]]}}]};
  // RR-96: a text colour that is a scheme colour of the slide (black dark1, white light1 here) is written as schemeClr; read what it stands for.
  const original=structuredClone(input),bytes=await toPptx(input),parts=unzipSync(bytes),xml=new TextDecoder().decode(parts['ppt/slides/slide1.xml']);
  const theme=themeColorsOf(new TextDecoder().decode(parts['ppt/theme/theme1.xml'])),clrMap=clrMapOf(new TextDecoder().decode(parts['ppt/slideMasters/slideMaster1.xml']));
  const runs=find(parser.parse(xml),'a:r');
  for(const [text,color] of [['Header',headerColor],['Inherited',headerColor],['Body',bodyColor],['BodyInherited',bodyColor],['Explicit','FF0000'],['BodyExplicit','FF0000']]){
    const run=runs.find(run=>run['a:t']===text);assert.ok(run,text);
    assert.equal(colorHex(run['a:rPr']['a:solidFill'],theme,clrMap),color,`${fill} ${text}`);
  }
  assert.deepEqual(input,original);
}
const table = {rows:[
  [{value:['Merged ',{text:'red',color:'#ff0000'}],rowSpan:2,colSpan:2,style:{fill,color:'#abcdef80',align:'end',verticalAlign: 'bottom',padding:{top:0,start:3,bottom:6},borders:{top:border,bottom:{color:'#000',width:0}}}},null,{value:'C',style:{padding:{start:17},borders:{end:{color:'#00ff00',width:3,dash:'dash'}}}}],
  [null,null,{value:'D',style:{align:'center',padding:{top:.25,end:19}}}],
  ['E','F','G']
]};

for (const scale of [1,.5]) {
  const deck = {design:{dimensions:{widthInches:1280*scale/96,heightInches:720*scale/96}},slides:[{table}]};
  const before = structuredClone(deck), bytes = await toPptx(deck);
  assert.deepEqual(await toPptx(deck), bytes, 'Styled export is deterministic');
  const xml = new TextDecoder().decode(unzipSync(bytes)['ppt/slides/slide1.xml']);
  const native = find(parser.parse(xml),'a:tbl')[0], rows = array(native['a:tr']);
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(row => array(row['a:tc']).length),[3,3,3]);
  const cells = rows.map(row => array(row['a:tc']));
  assert.equal(cells[0][0].rowSpan,'2');
  assert.equal(cells[0][0].gridSpan,'2');
  assert.equal(cells[0][1].hMerge,'1');
  assert.equal(cells[1][0].vMerge,'1');
  assert.equal(cells[1][1].vMerge,'1');
  assert.equal(cells[1][1].hMerge,'1');
  assert.deepEqual(find(cells[1][0],'a:t'),[]);
  assert.equal((xml.match(/<a:t>Merged <\/a:t>/g) ?? []).length,1);
  const props = cells[0][0]['a:tcPr'];
  assert.equal(props.anchor,'b');
  assert.equal(Number(props.marT),0);
  assert.equal(Number(props.marL),Math.round(3*scale*9525));
  assert.equal(Number(props.marB),Math.round(6*scale*9525));
  assert.equal(props['a:solidFill']['a:srgbClr'].val,'123456');
  assert.equal(Number(props['a:solidFill']['a:srgbClr']['a:alpha'].val),50196);
  assert.equal(Number(props['a:lnT'].w),Math.round(2*scale*9525));
  assert.equal(props['a:lnT']['a:prstDash'].val,'sysDot');
  assert.equal(Number(props['a:lnT']['a:solidFill']['a:srgbClr']['a:alpha'].val),50196);
  assert.ok(Object.hasOwn(props['a:lnB'],'a:noFill'));
  assert.equal(props['a:lnB'].w,'0');
  assert.ok(find(cells[0][0],'a:pPr').every(p => p.algn === 'r'));
  assert.equal(find(cells[0][0],'a:rPr')[0]['a:solidFill']['a:srgbClr'].val,'ABCDEF');
  assert.equal(find(cells[0][0],'a:rPr')[1]['a:solidFill']['a:srgbClr'].val,'FF0000');
  assert.equal(find(cells[0][0],'a:rPr')[1]['a:solidFill']['a:srgbClr']['a:alpha'],undefined,'An explicit opaque run overrides a translucent cell text color');
  assert.equal(Number(cells[0][2]['a:tcPr'].marL),Math.round(17*scale*9525));
  assert.equal(cells[0][2]['a:tcPr']['a:lnR']['a:prstDash'].val,'dash');
  assert.equal(Number(cells[1][2]['a:tcPr'].marT),Math.round(.25*scale*9525));
  assert.equal(Number(cells[1][2]['a:tcPr'].marR),Math.round(19*scale*9525));
  assert.ok(find(cells[1][2],'a:pPr').every(p => p.algn === 'ctr'));
  const item = composeSlide(deck.slides[0],{width:1280*scale,height:720*scale}).items.find(item => item.field === 'table');
  // The composed table: a lone table that fills little of the body is laid out grown (LH-48, `tableGrowth`), as the export does.
  // DD-23: and a main-block table under TABLE_FILL_TARGET of its cell stretches its rows (`tableRowHeight`).
  const geometry = layoutTable(table,item.box,{scale,...(item.tableGrowth?{growth:item.tableGrowth}:{}),...(item.tableRowHeight?{rowHeight:item.tableRowHeight}:{})});
  rows.forEach((row,i) => assert.ok(Math.abs(Number(row.h)/9525-geometry.rows[i].box.height)<.001));
  assert.deepEqual(deck,before);
}

// Fully covered rows contain no anchors; the native library must still emit them.
const full = await toPptx({slides:[{table:{rows:[[{value:'All',rowSpan:3,colSpan:2},null],[null,null],[null,null]]}}]});
const fullRows = find(parser.parse(new TextDecoder().decode(unzipSync(full)['ppt/slides/slide1.xml'])),'a:tr');
assert.deepEqual(fullRows.map(row => array(row['a:tc']).length),[2,2,2]);
console.log('Styled native table export passed: merged grid, unique text, full covered rows, colors/alpha, border dashes, zero/fractional padding, alignment, scaled row geometry and determinism.');

// Native PowerPoint reads physical continuation borders and shared neighbors.
// Anchor-only XML passed earlier checks but visibly truncated a merged dash.
for (const scale of [1,.5]) {
  const right={color:'#22558880',width:3,dash:'dash'};
  const top={color:'#556677',width:2,dash:'dot'};
  const source={design:{dimensions:{widthInches:1280*scale/96,heightInches:720*scale/96}},slides:[{table:{rows:[
    [{value:'Anchor',rowSpan:2,colSpan:2,style:{borders:{end:right,top,bottom:{color:'#000000',width:0}}}},null,'R1'],
    [null,null,'R2'],['B1','B2','Corner']
  ]}}]};
  const before=structuredClone(source);
  const bytes=await toPptx(source);
  const native=find(parser.parse(new TextDecoder().decode(unzipSync(bytes)['ppt/slides/slide1.xml'])),'a:tbl')[0];
  const cells=array(native['a:tr']).map(row=>array(row['a:tc']));
  for(const [r,c,edge] of [[0,1,'R'],[1,1,'R'],[0,2,'L'],[1,2,'L']]) {
    const line=cells[r][c]['a:tcPr']['a:ln'+edge];
    assert.equal(Number(line.w),Math.round(3*scale*9525));
    assert.equal(line['a:prstDash'].val,'dash');
    assert.equal(line['a:solidFill']['a:srgbClr'].val,'225588');
    assert.equal(Number(line['a:solidFill']['a:srgbClr']['a:alpha'].val),50196);
  }
  assert.equal(cells[0][1]['a:tcPr']['a:lnT']['a:prstDash'].val,'sysDot');
  for(const [r,c,edge] of [[1,0,'B'],[1,1,'B'],[2,0,'T'],[2,1,'T']]) {
    assert.equal(cells[r][c]['a:tcPr']['a:ln'+edge].w,'0');
    assert.ok(Object.hasOwn(cells[r][c]['a:tcPr']['a:ln'+edge],'a:noFill'));
  }
  assert.deepEqual(find(cells[1][1],'a:t'),[],'Continuation border normalization never duplicates text');
  assert.deepEqual(source,before,'Shared-edge normalization must not mutate the source');
}
console.log('Native merge perimeter regression passed: continuation and neighbor edges, transparent dashes, dotted top, hidden bottom and scaling.');

// opf#1916: PowerPoint breaks a line up to 2.5 px before it fills its cell. A header whose word fills its column gets that room out of the
// margin its text does not stand against, so the text keeps its place; a cell with room to spare keeps the table's margins.
{
  const source={slides:[{title:'Results',layout:'table-beside',blocks:[
    {table:{columns:['Team','Participants','Completion','Median time (min)'],rows:[['A',28,'89%',5.8],['B',24,'79%',6.7]]}},
    {text:'Test with two teams for six weeks. Measure task completion and time before deciding what to scale.'}
  ]}]};
  const native=find(parser.parse(new TextDecoder().decode(unzipSync(await toPptx(source))['ppt/slides/slide1.xml'])),'a:tbl')[0];
  const [header,first]=array(native['a:tr']).map(row=>array(row['a:tc']).map(cell=>cell['a:tcPr']));
  const margin=(cell,side)=>Number(cell['mar'+side])/9525;
  assert.ok(margin(header[0],'R')<8.5&&margin(header[0],'R')>6.5&&margin(header[0],'L')===10,'"Team" stands at the left: its right margin gives the room');
  assert.ok(margin(header[1],'L')<8.5&&margin(header[1],'L')>6.5&&margin(header[1],'R')===10,'"Participants" stands at the right: its left margin gives the room');
  for(const cell of first)assert.deepEqual([margin(cell,'L'),margin(cell,'R')],[10,10],'A cell with room to spare keeps its margins');
}
console.log('Table line room passed: a header that fills its column keeps its last letter on its line in PowerPoint.');
