import {nativeTableEntries} from './table-values.js';
import assert from 'node:assert/strict';
import {unzipSync,zipSync} from 'fflate';
import {validate} from '@openpresentation/opf';
import {fromPptx,toPptx} from '../dist/index.js';

const encoder=new TextEncoder(),decoder=new TextDecoder();
const rgb=color=>`<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;
const line=(color='123456',width=19050,dash='solid')=>`<a:ln w="${width}">${rgb(color)}<a:prstDash val="${dash}"/></a:ln>`;
const edge=(name,body)=>`<a:${name}>${body}</a:${name}>`;
const part=(name,borders)=>`<a:${name}><a:tcStyle><a:tcBdr>${borders}</a:tcBdr></a:tcStyle></a:${name}>`;
const tableOf=deck=>(deck.slides[0].table ?? deck.slides[0].blocks?.find(block=>block.table)?.table);
const all=table=>[...(table.columns?[table.columns]:[]),...table.rows];
const bases=new Map();
async function fixture({definition='',properties='',rows=3,columns=3,direct=()=>'',theme,modify=xml=>xml}={}){
 const key=rows+':'+columns;
 if(!bases.has(key))bases.set(key,nativeTableEntries(await toPptx({design:{dimensions:{widthInches:1280/96,heightInches:720/96}},slides:[{table:{rows:Array.from({length:rows},(_,r)=>Array.from({length:columns},(_,c)=>`${r},${c}`))}}]})));
 const entries={...bases.get(key)},path='ppt/slides/slide1.xml';
 let index=0;
 let xml=decoder.decode(entries[path]).replace(/<a:tcPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:tcPr>)/g,()=>`<a:tcPr>${direct(Math.floor(index/columns),index++%columns)}</a:tcPr>`);
 xml=xml.replace(/<a:tblPr\b[^>]*(?:\/>|>[\s\S]*?<\/a:tblPr>)/,`<a:tblPr ${properties}><a:tableStyle styleId="{12345678-1234-1234-1234-123456789ABC}" styleName="Border fixture">${definition}</a:tableStyle></a:tblPr>`);
 entries[path]=encoder.encode(modify(xml));
 if(theme){const path=Object.keys(entries).find(path=>/^ppt\/theme\/theme\d+\.xml$/.test(path));entries[path]=encoder.encode(decoder.decode(entries[path]).replace(/<a:lnStyleLst>[\s\S]*?<\/a:lnStyleLst>/,`<a:lnStyleLst>${theme}</a:lnStyleLst>`));}
 const bytes=zipSync(entries),copy=bytes.slice(),diagnostics=[];
 const deck=await fromPptx(bytes,{onDiagnostic:d=>diagnostics.push(d)});
 assert.deepEqual(bytes,copy);assert.equal(validate(deck, {only: ['format']}).valid,true);
 return {deck,rows:all(tableOf(deck)),diagnostics,bytes};
}
const outer={top:'AA0000',right:'00AA00',bottom:'0000AA',left:'AAAA00'};
const frame=part('wholeTbl',Object.entries(outer).map(([name,color])=>edge(name,line(color))).join('')+edge('insideH',line('112233',28575,'dot'))+edge('insideV',line('445566',38100,'dash')));
const grid=await fixture({definition:frame});assert.deepEqual(grid.diagnostics,[]);
for(let r=0;r<3;r++)for(let c=0;c<3;c++)for(const name of Object.keys(outer)){
 const outside={top:r===0,right:c===2,bottom:r===2,left:c===0}[name];
 const horizontal=name==='top'||name==='bottom';
 assert.deepEqual(grid.rows[r][c].style.borders[{left:"start",right:"end"}[name]??name],outside?{color:'#'+outer[name],width:2}:{color:horizontal?'#112233':'#445566',width:horizontal?3:4,dash:horizontal?'dot':'dash'},`${r},${c} ${name}`);
}
const again=all(tableOf(await fromPptx(await toPptx(grid.deck))));
assert.deepEqual(again.map(row=>row.map(cell=>cell.style.borders)),grid.rows.map(row=>row.map(cell=>cell.style.borders)),'Resolved frame/grid borders survive native re-export');

const colors={wholeTbl:'101010',band1H:'202020',band2H:'303030',band1V:'404040',band2V:'505050',lastCol:'606060',firstCol:'707070',lastRow:'808080',seCell:'909090',swCell:'A0A0A0',firstRow:'B0B0B0',neCell:'C0C0C0',nwCell:'D0D0D0'};
const conditions=Object.entries(colors).map(([name,color])=>part(name,edge('top',line(color)))).join('');
const properties='firstRow="1" lastRow="1" firstCol="1" lastCol="1" bandRow="1" bandCol="1"';
const conditional=await fixture({rows:5,columns:5,properties,definition:conditions});assert.deepEqual(conditional.diagnostics,[]);
// A first or last column and a column band are one region from top to bottom, so their top is the table's; a row's or a band's is its own.
assert.deepEqual(conditional.rows.map(row=>row.map(cell=>cell.style.borders.top.color)),[
 ['#D0D0D0','#B0B0B0','#B0B0B0','#B0B0B0','#C0C0C0'],
 Array(5).fill('#202020'),Array(5).fill('#303030'),Array(5).fill('#202020'),
 ['#A0A0A0','#808080','#808080','#808080','#909090']
]);
// Which part's line PowerPoint 16.0 draws on every edge, measured with one color for each line of each part. `h` lists the horizontal edges from top
// to bottom and `v` the vertical ones of a row, the parts and lines by their initials (2H.b: the bottom line of band2H).
{
 const parts={W:'wholeTbl','1H':'band1H','2H':'band2H','1V':'band1V','2V':'band2V',LC:'lastCol',FC:'firstCol',LR:'lastRow',FR:'firstRow',se:'seCell',sw:'swCell',ne:'neCell',nw:'nwCell'};
 const sides={l:'left',r:'right',t:'top',b:'bottom',iH:'insideH',iV:'insideV'},names=new Map();
 const definitionOf=(list,change=(part,side,xml)=>xml)=>list.map((key,p)=>part(parts[key],Object.entries(sides).map(([side,name],s)=>{
  const color=(0x101010+p*0x100000+s*0x1000).toString(16).toUpperCase().slice(-6);names.set('#'+color,`${key}.${side}`);return change(key,side,edge(name,line(color)));
 }).join('')));
 const eleven=Object.keys(parts).slice(0,9),on=(...flags)=>flags.map(flag=>`${flag}="1"`).join(' ');
 const measured=async(properties,list,change)=>{
  const {rows}=await fixture({rows:7,columns:6,properties,definition:definitionOf(list,change).join('')});
  const name=border=>border.width?names.get(border.color):'none',at=(r,c,side)=>name(rows[r][c].style.borders[side]);
  for(let r=0;r<7;r++)for(let c=0;c<6;c++){
   if(r)assert.equal(at(r,c,'top'),at(r-1,c,'bottom'),'cells that touch agree');
   if(c)assert.equal(at(r,c,'start'),at(r,c-1,'end'),'cells that touch agree');
  }
  return {h:Array.from({length:8},(_,r)=>Array.from({length:6},(_,c)=>r<7?at(r,c,'top'):at(6,c,'bottom'))),v:Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>c<6?at(r,c,'start'):at(r,5,'end')))};
 };
 const six=name=>Array(6).fill(name),row=key=>[`${key}.l`,...Array(5).fill(`${key}.iV`),`${key}.r`];
 const banded=await measured(on('firstRow','lastRow','bandRow'),eleven);
 assert.deepEqual(banded,{h:['FR.t','FR.b','2H.t','2H.b','2H.t','2H.b','LR.t','LR.b'].map(six),v:['FR','1H','2H','1H','2H','1H','LR'].map(row)});
 const columns=await measured(on('firstCol','lastCol'),eleven);
 assert.deepEqual(columns,{h:['t',...Array(6).fill('iH'),'b'].map(side=>[`FC.${side}`,...Array(4).fill(`W.${side}`),`LC.${side}`]),v:Array(7).fill(['FC.l','FC.r','W.iV','W.iV','W.iV','LC.l','LC.r'])});
 const corners=await measured(on('firstRow','lastRow','firstCol','lastCol','bandRow','bandCol'),Object.keys(parts)),ends=(key,side,left,right)=>[`${left}.${side}`,...Array(4).fill(`${key}.${side}`),`${right}.${side}`];
 assert.deepEqual(corners.h,[ends('FR','t','nw','ne'),ends('FR','b','nw','ne'),...Array(4).fill(['FC.iH','1V.iH','2V.iH','1V.iH','2V.iH','LC.iH']),ends('LR','t','sw','se'),ends('LR','b','sw','se')]);
 assert.deepEqual(corners.v,[['nw.l','nw.r','FR.iV','FR.iV','FR.iV','ne.l','ne.r'],...Array(5).fill(['FC.l','FC.r','2V.l','2V.r','2V.l','LC.l','LC.r']),['sw.l','sw.r','LR.iV','LR.iV','LR.iV','se.l','se.r']]);
 const hidden=await measured(on('firstRow','lastRow','bandRow'),eleven,(key,side,xml)=>key==='FR'&&side==='b'||key==='LR'&&side==='t'?edge(sides[side],'<a:ln><a:noFill/></a:ln>'):xml);
 assert.deepEqual([hidden.h[1],hidden.h[6],hidden.h[2]],[six('none'),six('none'),six('2H.t')],'a line without fill hides the weaker line');
 const empty=await measured(on('firstRow','lastRow','bandRow'),eleven,(key,side,xml)=>/^[12]H$/.test(key)?'':xml);
 assert.deepEqual([empty.h[2],empty.v[1]],[six('W.iH'),row('W')],'an empty part shows the one below');
}
const one=await fixture({rows:1,columns:1,properties,definition:conditions});assert.equal(one.rows[0][0].style.borders.top.color,'#D0D0D0');
const partial=await fixture({definition:frame+part('firstRow',edge('top','<a:ln w="47625"/>')),properties:'firstRow="1"',direct:(r,c)=>r===0&&c===0?`<a:lnT>${rgb('FEDCBA')}</a:lnT>`:''});
assert.deepEqual(partial.diagnostics,[]);assert.deepEqual(partial.rows[0][0].style.borders.top,{color:'#FEDCBA',width:5});assert.deepEqual(partial.rows[0][1].style.borders.top,{color:'#AA0000',width:5});
const reset=await fixture({definition:frame,direct:()=>'<a:lnT><a:noFill/></a:lnT><a:lnL w="0"/>'});assert.deepEqual(reset.diagnostics,[]);
assert.ok(reset.rows.flat().every(cell=>cell.style.borders.top.width===0&&cell.style.borders.start.width===0));
const overrideInterior=await fixture({definition:frame+part('band1H',edge('insideH',line('ABCDEF',9525))),properties:'bandRow="1"'});
assert.equal(overrideInterior.rows[0][1].style.borders.top.color,'#AA0000','Interior overrides do not recolor the outer frame');
assert.equal(overrideInterior.rows[0][1].style.borders.bottom.color,'#112233','A band is one row, so it has no line inside');
assert.equal(overrideInterior.rows[1][1].style.borders.top.color,'#112233');

const reference=index=>part('wholeTbl',edge('top',`<a:lnRef idx="${index}"><a:srgbClr val="2468AC"><a:alpha val="50000"/></a:srgbClr></a:lnRef>`));
const theme=line('FF0000')+'<a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"><a:alphaMod val="50000"/></a:schemeClr></a:solidFill><a:prstDash val="dot"/></a:ln>';
const referenced=await fixture({definition:reference(2),theme});assert.deepEqual(referenced.diagnostics,[]);
assert.deepEqual(referenced.rows[0][0].style.borders.top,{color:'#2468AC40',width:3,dash:'dot'});
const single=await fixture({definition:reference(1),theme:line('ABCDEF')});assert.deepEqual(single.diagnostics,[]);assert.equal(single.rows[0][0].style.borders.top.color,'#ABCDEF');
const none=await fixture({definition:frame+part('firstRow',edge('top','<a:lnRef idx="0"/>')),properties:'firstRow="1"'});assert.deepEqual(none.diagnostics,[]);assert.equal(none.rows[0][0].style.borders.top.color,'#AA0000');
const zero=await fixture({definition:reference(0)});assert.deepEqual(zero.diagnostics,[]);assert.equal(zero.rows[0][0].style.borders.top.width,0,'Index zero alone must not invent a black default border');
const missing=await fixture({definition:reference(999)});assert.equal(missing.diagnostics.filter(d=>d.code==='unsupported-table-border').length,3);
const incomplete=await fixture({definition:reference(999),direct:()=>`<a:lnT>${rgb('FEDCBA')}</a:lnT>`});assert.ok(incomplete.diagnostics.some(d=>d.code==='unsupported-table-border'));
for(const direct of ['<a:lnT><a:noFill/></a:lnT>','<a:lnT w="0"/>',`<a:lnT w="19050">${rgb('FEDCBA')}<a:prstDash val="solid"/></a:lnT>`]){
 const masked=await fixture({definition:reference(999),direct:()=>direct});assert.deepEqual(masked.diagnostics,[],'Invisible or complete direct lines mask missing theme references');
}
const diagonal=await fixture({definition:part('wholeTbl',edge('tl2br',line()))});assert.ok(diagonal.diagnostics.some(d=>d.code==='unsupported-table-cell-effect'));
const custom=await fixture({definition:part('wholeTbl',edge('top',`<a:ln w="19050">${rgb('123456')}<a:custDash><a:ds d="100000" sp="100000"/></a:custDash></a:ln>`)),direct:()=>'<a:lnT><a:prstDash val="dash"/></a:lnT>'});assert.deepEqual(custom.diagnostics,[],'A direct preset dash replaces an inherited custom dash');
// Replace the first four native cells with one dense 2x2 merge. Blank
// continuation properties are unspecified; explicit differing edge segments
// must diagnose instead of disappearing silently.
const merge=(xml,segment='')=>{let index=0;return xml.replace(/<a:tc(?:\s[^>]*)?>[\s\S]*?<\/a:tc>/g,cell=>{
 const i=index++;if(i===0)return cell.replace('<a:tc>','<a:tc rowSpan="2" gridSpan="2">');
 if(i===1)return `<a:tc rowSpan="2" hMerge="1"><a:tcPr>${segment}</a:tcPr></a:tc>`;
 if(i===3)return '<a:tc gridSpan="2" vMerge="1"><a:tcPr/></a:tc>';
 if(i===4)return '<a:tc hMerge="1" vMerge="1"><a:tcPr/></a:tc>';
 return cell;
});};
const merged=await fixture({definition:frame,rows:2,modify:xml=>merge(xml)});
assert.deepEqual(merged.diagnostics,[]);assert.equal(merged.rows[0][0].rowSpan,2);assert.equal(merged.rows[0][0].colSpan,2);
assert.equal(merged.rows[0][0].style.borders.bottom.color,'#0000AA','Merged anchor reaches the outer bottom frame');
assert.equal(merged.rows[0][0].style.borders.end.color,'#445566','Merged anchor ends at an interior vertical edge');
const segments=await fixture({definition:frame,rows:2,modify:xml=>merge(xml,`<a:lnT w="9525">${rgb('ABCDEF')}</a:lnT>`)});
assert.ok(segments.diagnostics.some(d=>d.code==='unsupported-table-merge-border'&&d.path.endsWith('rows.0.1')));
assert.equal(segments.rows[0][0].style.borders.top.color,'#AA0000');assert.equal(segments.rows[0][1],null);
console.log('Native conditional table borders passed: outer frame/interior grid, bands/edges/corners, partial/direct overrides, theme lines/alpha, missing-reference masking, repeated conversion and diagnostics.');
