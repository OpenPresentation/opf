import {unzipSync,zipSync} from 'fflate';
import {XMLParser} from './xml.js';
import {readNestedInputZip} from './input-safety.js';
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false,removeNSPrefix:true,htmlEntities:{amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}});
const decoder=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
const array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
const xml=(entries,path)=>entries[path]?parser.parse(decoder.decode(entries[path])):undefined;
const find=(value,key)=>!value||typeof value!=='object'?[]:Array.isArray(value)?value.flatMap(item=>find(item,key)):Object.entries(value).flatMap(([name,child])=>name===key?array(child):find(child,key));
const text=value=>typeof value==='string'?value:value&&typeof value==='object'?String(value['#text']??''):value===undefined?'':String(value);
const richText=value=>value?.t!==undefined?text(value.t):array(value?.r).map(run=>text(run.t)).join('');
const escape=value=>value.replace(/[&<>"'\r\n\t]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;','\r':'&#13;','\n':'&#10;','\t':'&#9;'}[char]));
function relationship(entries,source,id){
 if(typeof id!=='string'||!id)return undefined;
 const slash=source.lastIndexOf('/'),part=`${source.slice(0,slash+1)}_rels/${source.slice(slash+1)}.rels`;
 const rel=array(xml(entries,part)?.Relationships?.Relationship).find(rel=>rel.Id===id);
 if(!rel||(rel.TargetMode!==undefined&&rel.TargetMode!=='Internal')||typeof rel.Target!=='string'||/^[a-z]+:/i.test(rel.Target)||/[\\?#]/.test(rel.Target))return undefined;
 const pieces=[];
 for(const component of (rel.Target.startsWith('/')?rel.Target.slice(1):source.slice(0,slash+1)+rel.Target).split('/')){
  if(component==='..'){if(!pieces.length)return undefined;pieces.pop();}else if(component&&component!=='.')pieces.push(component);
 }
 return {path:pieces.join('/'),type:rel.Type};
}
function embeddedWorkbook(entries,chartPart){
 const chart=xml(entries,chartPart)?.chartSpace;
 // A classic part keeps c:externalData under c:chartSpace; a chartex part keeps cx:externalData under cx:chartData.
 const ref=relationship(entries,chartPart,(chart?.externalData??chart?.chartData?.externalData)?.id);
 if(!ref?.type?.endsWith('/package')||!entries[ref.path])return undefined;
 // Read only bounded spreadsheet metadata. Never follow external workbook links.
 const nested=readNestedInputZip(entries,ref.path);
 let size=0;
 const workbook=Object.fromEntries(Object.entries(nested).filter(([name,bytes])=>{
  if(!/^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))return false;
  size+=bytes.length;if(size>16*1024*1024)throw Error('Chart workbook metadata exceeds the limit.');return true;
 }));
 return {chart, workbook, workbookPart:ref.path};
}
function workbookContext(entries,chartPart,level,stated){
 const context=embeddedWorkbook(entries,chartPart);
 if(!context)return undefined;
 const {chart,workbook}=context;
 // The category range: c:cat/c:xVal references, or the chartex cx:strDim type="cat" formula.
 const category=find(chart,'cat')[0]??find(chart,'xVal')[0]??find(chart,'strDim').find(dim=>dim?.type==='cat'),formula=stated??category?.strRef?.f??category?.multiLvlStrRef?.f??category?.numRef?.f??(category?.type==='cat'?category?.f:undefined);
 // Infer a heading only for one contiguous vertical category range with a row
 // above it. Other chart/workbook arrangements remain explicitly unrecovered.
 const range=/^(?:'((?:[^']|'')+)'|([^'!]+))!\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(text(formula));
 // 0.38: `level` (a sunburst's levels, written as the first columns of the range) names one column of a range several columns wide.
 if(!range||(level===undefined&&range[3].toUpperCase()!==range[5].toUpperCase())||Number(range[4])<2||Number(range[6])<Number(range[4])||Number(range[6])>1048576)return undefined;
 const toIndex=letters=>[...letters.toUpperCase()].reduce((value,letter)=>value*26+letter.charCodeAt(0)-64,0);
 const toLetters=index=>{let out='';for(let n=index;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
 if(range[3].length>3||range[5].length>3)return undefined;
 const first=toIndex(range[3]),column=toLetters(first+(level??0));
 if(level!==undefined&&first+level>toIndex(range[5]))return undefined;
 if(toIndex(column)>16384)return undefined;
 const name=(range[1]?.replaceAll("''","'")??range[2]);
 const sheet=array(xml(workbook,'xl/workbook.xml')?.workbook?.sheets?.sheet).find(sheet=>sheet.name===name);
 const sheetRef=relationship(workbook,'xl/workbook.xml',sheet?.id);
 if(!sheetRef?.type?.endsWith('/worksheet')||!workbook[sheetRef.path])return undefined;
 const cellRef=`${column}${Number(range[4])-1}`;
 const cell=find(xml(workbook,sheetRef.path)?.worksheet,'c').find(cell=>cell.r===cellRef);
 return {...context,sheetPart:sheetRef.path,cellRef,cell,firstColumn:range[3].toUpperCase()};
}

/** A reader for numeric marker-series ranges. A missing workbook leaves the chart caches as the available evidence. */
export function pointSeriesWorkbookReader(entries, chartPart) {
 const context = embeddedWorkbook(entries, chartPart);
 if (!context) return undefined;
 const {workbook} = context, cached = new Map();
 const sheets = array(xml(workbook, 'xl/workbook.xml')?.workbook?.sheets?.sheet);
 return ({sheet, column, first, last}) => {
  if (first < 1 || last < first || last > 1048576) throw Error('invalid marker series workbook range');
  if (!cached.has(sheet)) {
   const ref = relationship(workbook, 'xl/workbook.xml', sheets.find(item => item.name === sheet)?.id);
   if (!ref?.type?.endsWith('/worksheet') || !workbook[ref.path]) throw Error('a marker series worksheet cannot be read');
   const columns = new Map();
   for (const cell of find(xml(workbook, ref.path)?.worksheet, 'c')) {
    const address = /^([A-Z]{1,3})(\d+)$/.exec(cell.r);
    if (!address) continue;
    if (!columns.has(address[1])) columns.set(address[1], []);
    columns.get(address[1]).push({cell, row: Number(address[2])});
   }
   cached.set(sheet, columns);
  }
  const values = new Map();
  for (const {cell, row} of cached.get(sheet).get(column) ?? []) {
   if (row < first || row > last) continue;
   if (cell.v === undefined && cell.f === undefined && cell.is === undefined) continue;
   const raw = text(cell.v).trim();
   if (cell.f !== undefined || (cell.t !== undefined && cell.t !== 'n') || !raw || !Number.isFinite(Number(raw)) || values.has(row - first)) {
    throw Error('a marker series workbook cell is not a literal number');
   }
   values.set(row - first, Number(raw));
  }
  return values;
 };
}
// `stated`: the range of the categories, where the part's own category references name something else (a radial bar chart's rings).
export function readChartCategoryHeading(entries,chartPart,level,stated){
 try{
  const context=workbookContext(entries,chartPart,level,stated),cell=context?.cell;if(!cell||cell.f!==undefined)return undefined;
  if(cell.t==='inlineStr')return richText(cell.is);
  if(cell.t==='s'){
   const value=text(cell.v);if(!/^\d+$/.test(value))return undefined;
   const item=array(xml(context.workbook,'xl/sharedStrings.xml')?.sst?.si)[Number(value)];
   return item===undefined?undefined:richText(item);
  }
  // Error, boolean, date and formula results are not literal text headings.
  if(cell.t!==undefined&&!['str','n'].includes(cell.t))return undefined;
  return cell.v===undefined?undefined:text(cell.v);
 }catch(error){if(error?.code==='pptx-limit-exceeded')throw error;return undefined;}
}
export function writeChartCategoryHeading(entries,chartPart,heading,level){
 const context=workbookContext(entries,chartPart,level);
 if(!context?.cell||typeof heading!=='string')throw Error('Generated chart has no editable category heading cell.');
 for(const character of heading){const point=character.codePointAt(0);if(![9,10,13].includes(point)&&(point<32||point>=0xD800&&point<=0xDFFF||point===0xFFFE||point===0xFFFF))throw Error('Chart category heading contains an XML-invalid character.');}
 const workbook=unzipSync(entries[context.workbookPart]);
 const source=decoder.decode(workbook[context.sheetPart]),pattern=new RegExp(`<c\\b(?=[^>]*\\br="${context.cellRef}")[^>]*(?:\\/>|>[\\s\\S]*?<\\/c>)`);
 if(!pattern.test(source))throw Error('Generated category heading cell is missing.');
 workbook[context.sheetPart]=encoder.encode(source.replace(pattern,()=>`<c r="${context.cellRef}" t="inlineStr"><is><t xml:space="preserve">${escape(heading)}</t></is></c>`));
 // Update only table metadata related to this generated sheet and starting at
 // this header. Other embedded sheets/tables are never rewritten by inference.
 const slash=context.sheetPart.lastIndexOf('/');
 const relationships=xml(workbook,`${context.sheetPart.slice(0,slash+1)}_rels/${context.sheetPart.slice(slash+1)}.rels`);
 for(const rel of array(relationships?.Relationships?.Relationship)){
  const ref=relationship(workbook,context.sheetPart,rel.Id);
  if(!ref?.type?.endsWith('/table')||!workbook[ref.path])continue;
  const table=decoder.decode(workbook[ref.path]);
  if(xml(workbook,ref.path)?.table?.ref?.split(':')[0]!==context.cellRef.replace(/^[A-Z]+/,context.firstColumn))continue;
  workbook[ref.path]=encoder.encode(table.replace(new RegExp(`(<tableColumn\\b[^>]*\\bid="${(level??0)+1}"[^>]*\\bname=")[^"]*(")`),(_match,prefix,suffix)=>`${prefix}${escape(heading)}${suffix}`));
 }
 entries[context.workbookPart]=zipSync(workbook);
}

// OPF 0.40: cells of a generated chart's first sheet as formulas (`formulas`: cell reference to formula). Each keeps its value as the result.
export function writeChartWorkbookFormulas(entries,chartPart,formulas){
 const context=embeddedWorkbook(entries,chartPart);
 if(!context)throw Error('Generated chart has no embedded workbook.');
 const workbook=unzipSync(entries[context.workbookPart]),part='xl/worksheets/sheet1.xml';
 if(!workbook[part])throw Error('Generated chart workbook has no sheet.');
 let written=0;
 workbook[part]=encoder.encode(decoder.decode(workbook[part]).replace(/(<c\b[^>]*\br="([A-Z]+\d+)"[^>]*>)(<v>)/g,(cell,open,reference,value)=>formulas.has(reference)?(written+=1,`${open}<f>${escape(formulas.get(reference))}</f>${value}`):cell));
 if(written!==formulas.size)throw Error('Generated chart workbook cells are missing.');
 entries[context.workbookPart]=zipSync(workbook);
}

// RR-54: the number formats of a generated chart's value cells, so Edit Data in PowerPoint shows them as the chart does.
// `ranges` are the chart's numeric series ranges with their Excel codes ([{formula: "Sheet1!$B$2:$B$5", code}]). Each
// distinct code becomes a custom numFmt (ids from 164) and a cellXfs entry; every cell of its range (blank gap cells too)
// takes that style. The package writer writes no cellXfs, so the default style 0 is written with them. A chart without formats is
// never passed here, and its workbook keeps its bytes.
export function writeChartWorkbookFormats(entries,chartPart,ranges){
 if(!ranges.length)return;
 const chart=xml(entries,chartPart)?.chartSpace;
 const ref=relationship(entries,chartPart,chart?.externalData?.id);
 if(!ref?.type?.endsWith('/package')||!entries[ref.path])throw Error('Generated chart has no embedded workbook.');
 const workbook=unzipSync(entries[ref.path]);
 const stylesPart='xl/styles.xml';
 let styles=workbook[stylesPart]&&decoder.decode(workbook[stylesPart]);
 if(!styles||/<cellXfs\b/.test(styles)||!/<numFmts count="\d+">/.test(styles)||!/<dxfs\b/.test(styles))throw Error('Generated chart workbook styles are not in the expected form.');
 const codes=[...new Set(ranges.map(range=>range.code))];
 const numFmts=codes.map((code,index)=>`<numFmt numFmtId="${164+index}" formatCode="${escape(code)}"/>`).join('');
 styles=styles.replace(/<numFmts count="(\d+)">([\s\S]*?)<\/numFmts>/,(_match,count,body)=>`<numFmts count="${Number(count)+codes.length}">${body}${numFmts}</numFmts>`);
 const xfs=codes.map((_code,index)=>`<xf numFmtId="${164+index}" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>`).join('');
 // CT_Stylesheet order: numFmts, fonts, fills, borders, cellStyleXfs, cellXfs, cellStyles, dxfs.
 styles=styles.replace(/<dxfs\b/,`<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${codes.length+1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfs}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs`);
 workbook[stylesPart]=encoder.encode(styles);
 const sheets=array(xml(workbook,'xl/workbook.xml')?.workbook?.sheets?.sheet);
 for(const {formula,code}of ranges){
  const range=/^(?:'((?:[^']|'')+)'|([^'!]+))!\$?([A-Z]+)\$?(\d+):\$?([A-Z]+)\$?(\d+)$/i.exec(formula);
  if(!range||range[3].toUpperCase()!==range[5].toUpperCase())throw Error('Generated chart series range is not one column.');
  const name=range[1]?.replaceAll("''","'")??range[2];
  const sheetRef=relationship(workbook,'xl/workbook.xml',sheets.find(sheet=>sheet.name===name)?.id);
  if(!sheetRef?.type?.endsWith('/worksheet')||!workbook[sheetRef.path])throw Error('Generated chart series sheet is missing.');
  const column=range[3].toUpperCase(),first=Number(range[4]),last=Number(range[6]),style=codes.indexOf(code)+1;
  const sheet=decoder.decode(workbook[sheetRef.path]).replace(/<c r="([A-Z]+)(\d+)"(?![^>]*\bs=)/g,(cell,letters,row)=>letters===column&&Number(row)>=first&&Number(row)<=last?`<c r="${letters}${row}" s="${style}"`:cell);
  workbook[sheetRef.path]=encoder.encode(sheet);
 }
 entries[ref.path]=zipSync(workbook);
}

// Keynote drops every chart whose embedded table ref does not parse (opf-pptx#162), and Excel repairs the workbook when the chart data is
// opened. Each worksheet dimension and each table (and table autoFilter) ref that starts at the sheet's first data cell is set to the cell
// range the sheet actually holds: for a workbook whose cells changed after chart-workbook-writer.js wrote it (a split series' columns).
// `workbook` maps the unzipped workbook part names to bytes and is changed in place.
const columnNumber=letters=>[...letters].reduce((value,letter)=>value*26+letter.charCodeAt(0)-64,0);
const columnName=number=>{let name='';for(let n=number;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;return name;};
export function usedRange(sheetXml){
 let minColumn=Infinity,minRow=Infinity,maxColumn=0,maxRow=0;
 for(const [,letters,digits]of sheetXml.matchAll(/<c\b[^>]*?\br="([A-Z]{1,3})(\d{1,7})"/g)){
  const column=columnNumber(letters),row=Number(digits);
  minColumn=Math.min(minColumn,column);minRow=Math.min(minRow,row);maxColumn=Math.max(maxColumn,column);maxRow=Math.max(maxRow,row);
 }
 return maxRow?{start:`${columnName(minColumn)}${minRow}`,end:`${columnName(maxColumn)}${maxRow}`,ref:`${columnName(minColumn)}${minRow}:${columnName(maxColumn)}${maxRow}`,columns:maxColumn-minColumn+1}:undefined;
}
export function repairChartWorkbookRanges(workbook){
 for(const sheetPart of Object.keys(workbook)){
  if(!/^xl\/worksheets\/[^/]+\.xml$/.test(sheetPart))continue;
  const sheet=decoder.decode(workbook[sheetPart]),range=usedRange(sheet);
  if(!range)continue;
  const fixedSheet=sheet.replace(/(<dimension\b[^>]*\bref=")[^"]*(")/,(_match,prefix,suffix)=>`${prefix}${range.ref}${suffix}`);
  if(fixedSheet!==sheet)workbook[sheetPart]=encoder.encode(fixedSheet);
  const slash=sheetPart.lastIndexOf('/');
  const relationships=xml(workbook,`${sheetPart.slice(0,slash+1)}_rels/${sheetPart.slice(slash+1)}.rels`);
  for(const rel of array(relationships?.Relationships?.Relationship)){
   const ref=relationship(workbook,sheetPart,rel.Id);
   if(!ref?.type?.endsWith('/table')||!workbook[ref.path])continue;
   const table=decoder.decode(workbook[ref.path]);
   // Only a table anchored at the sheet's first data cell (every chart table) is resized.
   const start=/<table\b[^>]*\bref="\$?([A-Z]+)\$?(\d+)/.exec(table);
   if(!start||`${start[1]}${start[2]}`!==range.start)continue;
   const fixed=table.replace(/(<(?:table|autoFilter)\b[^>]*\bref=")[^"]*(")/g,(_match,prefix,suffix)=>`${prefix}${range.ref}${suffix}`);
   if(fixed!==table)workbook[ref.path]=encoder.encode(fixed);
  }
 }
 return workbook;
}
