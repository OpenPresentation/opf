import {readBackgroundColor} from './background.js';

const has=(value,key)=>Object.hasOwn(value??{},key);
const fills=['a:solidFill','a:noFill','a:gradFill','a:blipFill','a:pattFill','a:grpFill'];

export function mergeNativeLine(...levels){
  const result={};
  for(const level of levels){
    if(!level)continue;
    if(fills.some(key=>has(level,key)))for(const key of fills)delete result[key];
    if(has(level,'a:prstDash')||has(level,'a:custDash')){delete result['a:prstDash'];delete result['a:custDash'];}
    // A complete direct line or an invisible line masks an unavailable theme
    // reference; partial overrides still need the missing inherited properties.
    if(has(level,'a:noFill')||Number(level.w)===0||(has(level,'w')&&fills.some(key=>has(level,key))&&has(level,'a:prstDash')))delete result._opfUnresolvedTableLine;
    Object.assign(result,level);
  }
  return result;
}

function nativeStyleLine(border,context){
  if(border['a:ln'])return border['a:ln'];
  const reference=border['a:lnRef'];
  if(!reference)return undefined;
  const unresolved={_opfUnresolvedTableLine:true};
  if(!/^\d+$/.test(reference.idx??''))return unresolved;
  const index=Number(reference.idx);
  if(index===0)return undefined;
  const lines=context.format?.['a:lnStyleLst']?.['a:ln'];
  const selected=(Array.isArray(lines)?lines:lines?[lines]:[])[index-1];
  if(!selected)return unresolved;
  const line={...selected};
  if(line['a:solidFill']){
    const color=readBackgroundColor(line['a:solidFill'],{...context,placeholder:readBackgroundColor(reference,context)});
    if(!color)return {...line,...unresolved};
    line['a:solidFill']={'a:srgbClr':{val:color.hex.slice(1),'a:alpha':{val:String(Math.round(color.alpha*100000))}}};
  }
  return line;
}

export function nativeCellExtent(row,column,rowCount,columnCount,geometry={}){
  const span=(value,remaining)=>{const n=Number(value??1);return Number.isSafeInteger(n)&&n>=1&&n<=remaining?n:1;};
  return {top:row===0,left:column===0,bottom:row+span(geometry.rowSpan,rowCount-row)===rowCount,right:column+span(geometry.gridSpan,columnCount-column)===columnCount};
}

// Which part's line an edge shows where parts meet, from weak to strong (measured in PowerPoint 16.0, every edge of 21 tables).
const STRENGTH=['wholeTbl','band1H','band2H','band1V','band2V','lastCol','firstCol','lastRow','firstRow','seCell','swCell','neCell','nwCell'];
const ROWS=new Set(['band1H','band2H','firstRow','lastRow']),COLUMNS=new Set(['band1V','band2V','firstCol','lastCol']);
const EDGES=[['left','a:lnL','insideV'],['right','a:lnR','insideV'],['top','a:lnT','insideH'],['bottom','a:lnB','insideH']];

/** The lines `name`, a part of a table style, gives a cell. Its left, right, top and bottom are the outline of the part's region (a
 * band is one row or column, a first row the whole row), its inside lines those between two cells of the region. A line without fill counts:
 * it hides the weaker part's. `previous` holds {line, rank} by edge. */
export function inheritNativeBorders(previous,decoration,name,extent,context){
  const result={...previous},borders=decoration['a:tcBdr']??{},rank=STRENGTH.indexOf(name);
  const corner=!ROWS.has(name)&&!COLUMNS.has(name)&&name!=='wholeTbl';
  const outline=edge=>corner||extent[edge]||(edge==='top'||edge==='bottom'?ROWS:COLUMNS).has(name);
  const take=(key,border)=>{
    const line=border&&nativeStyleLine(border,context);
    if(line!==undefined)result[key]={line:mergeNativeLine(result[key]?.line,line),rank};
  };
  for(const [edge,,inside] of EDGES)take(edge,borders['a:'+(outline(edge)?edge:inside)]);
  for(const edge of ['tl2br','tr2bl'])take(edge,borders['a:'+edge]);
  return result;
}

/** Two cells that touch show one line: the stronger part's, whichever cell has it. `cells` are rows of {borders, geometry}; both cells get it. */
export function shareNativeBorders(cells){
  const meet=(a,edge,b,other)=>{
    if(!a?.borders||!b?.borders)return;
    const [x,y]=[a.borders[edge],b.borders[other]],line=(x?.rank??-1)>=(y?.rank??-1)?x:y;
    if(line)a.borders[edge]=b.borders[other]=line;
  };
  const span=value=>{const n=Number(value??1);return Number.isSafeInteger(n)&&n>=1?n:1;},on=value=>['1','true','on'].includes(value);
  cells.forEach((row,r)=>row.forEach((cell,c)=>{
    const below=cells[r+span(cell.geometry.rowSpan)]?.[c],right=row[c+span(cell.geometry.gridSpan)];
    if(below&&!on(below.geometry.vMerge))meet(cell,'bottom',below,'top');
    if(right&&!on(right.geometry.hMerge))meet(cell,'right',right,'left');
  }));
}

export function nativeBorderProperties(borders){
  const result={};
  for(const [edge,key] of [...EDGES,['tl2br','a:lnTlToBr'],['tr2bl','a:lnBlToTr']])if(borders[edge])result[key]=borders[edge].line;
  return result;
}

export function mergeCellBorderOverrides(inherited,direct,merged){
  const result={...merged};
  for(const key of ['a:lnL','a:lnR','a:lnT','a:lnB','a:lnTlToBr','a:lnBlToTr'])if(inherited[key]&&direct[key])result[key]=mergeNativeLine(inherited[key],direct[key]);
  return result;
}
