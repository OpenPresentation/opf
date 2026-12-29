import { splitOpfPath, opfPathToJsonPointer, getValueAtPath, applyJsonPatch } from './index.js';
import { firstErrorMessage, checkFormat } from "./checks.js";
import {collectReservedPresentationIds, remapSlideTreeIds} from "./presentation-ids.js";
import {cellBlocks,isGridCell} from '@openpresentation/opf/composition';
const prefix=(a,b)=>a.length<=b.length&&a.every((part,i)=>part===b[i]);
// OPF 0.35: a slide without a layout places every root block in a cell of its grid or none. A block that joins the root blocks of such a
// slide takes the cell of its neighbor (the block before it, else the one after), so it stacks in that cell; a block that leaves them for
// a group no longer names a cell (a nested block names none).
function placedAt(slide,blocks,index,block){
  if(!cellBlocks(slide)||isGridCell(block.region))return block;
  const neighbor=blocks[index-1]??blocks[index];
  return isGridCell(neighbor?.region)?{...block,region:neighbor.region}:block;
}
function leavingCells(block){
  if(!isGridCell(block?.region))return block;
  const {region:_cell,...rest}=block;
  return rest;
}

/** Move one complete block. The insertion index refers to the destination before removal. */
export function prepareBlockMove(presentation,fromPath,toContainerPath,toIndex) {
  const from=splitOpfPath(fromPath),to=splitOpfPath(toContainerPath);
  if(from.at(-2)!=='blocks'||!/^(0|[1-9][0-9]*)$/.test(from.at(-1)??''))throw new TypeError('Move a complete block using its blocks/index path.');
  const sourceIndex=Number(from.at(-1)),sourceContainer=from.slice(0,-2),sourceArray=from.slice(0,-1);
  const containers=new Set(listBlockContainers(presentation).map(item=>item.path));
  if(!containers.has(opfPathToJsonPointer(sourceContainer))||!containers.has(opfPathToJsonPointer(to)))throw new TypeError('Choose slide or group block containers.');
  const source=getValueAtPath(presentation,sourceArray),destination=getValueAtPath(presentation,[...to,'blocks']);
  if(!Array.isArray(source)||sourceIndex>=source.length||!Array.isArray(destination))throw new RangeError('Source and destination must be existing block containers.');
  if(!Number.isInteger(toIndex)||toIndex<0||toIndex>destination.length)throw new RangeError('Destination insertion index is out of range.');
  if(prefix(from,to))throw new Error('A group cannot move into itself or one of its descendants.');
  const same=JSON.stringify(sourceContainer)===JSON.stringify(to);
  const index=same&&toIndex>sourceIndex?toIndex-1:toIndex;
  if(same&&index===sourceIndex)return {presentation:structuredClone(presentation),patches:[],path:opfPathToJsonPointer(from),changed:false};
  if(!same&&source.length===1)throw new Error('This move would leave an empty block container. Move the group or add another block first.');
  // Removing a preceding sibling shifts a destination group's address.
  const rebased=[...to];
  if(!same&&prefix(sourceArray,to)&&/^(0|[1-9][0-9]*)$/.test(to[sourceArray.length]??'')&&Number(to[sourceArray.length])>sourceIndex)
    rebased[sourceArray.length]=String(Number(to[sourceArray.length])-1);
  const target=[...rebased,'blocks',String(index)];
  const guards=[sourceContainer,...(same?[]:[to])].filter((path,i,all)=>!all.some((other,j)=>j!==i&&other.length<path.length&&prefix(other,path)));
  const patches=[...guards.map(path=>({op:'test',path:opfPathToJsonPointer(path),value:structuredClone(getValueAtPath(presentation,path))})),
    {op:'remove',path:opfPathToJsonPointer(from)},
    {op:'add',path:opfPathToJsonPointer(target),value:structuredClone(to.length===2?placedAt(getValueAtPath(presentation,to),destination.filter((_,i)=>!same||i!==sourceIndex),index,source[sourceIndex]):sourceContainer.length===2?leavingCells(source[sourceIndex]):source[sourceIndex])}];
  const next=applyJsonPatch(presentation,patches),validation=checkFormat(next);
  if(!validation.valid)throw new Error(firstErrorMessage(validation, 'The moved document is not valid OPF.'));
  return {presentation:next,patches,path:opfPathToJsonPointer(target),changed:true};
}

/** Discover actual block containers without interpreting imported content as instructions. */
export function listBlockContainers(presentation,{slideIndex,includeImplicit=false}={}) {
  const result=[];
  function visit(value,path,label,depth=0){
    if(!value||typeof value!=='object'||depth>32)return;
    if(Array.isArray(value.blocks)){
      result.push({path:opfPathToJsonPointer(path),label,count:value.blocks.length});
      value.blocks.forEach((block,i)=>visit(block,[...path,'blocks',String(i)],`${label} › Group ${i+1}`,depth+1));
    }
  }
  (presentation?.slides??[]).forEach((slide,i)=>{
    if(slideIndex!==undefined&&slideIndex!==i)return;
    const path=['slides',String(i)],label=`Slide ${i+1}`;
    if(includeImplicit&&!Array.isArray(slide.blocks))result.push({path:opfPathToJsonPointer(path),label,count:contentFields.filter(key=>Object.hasOwn(slide,key)).length,implicit:true});
    visit(slide,path,label);
  });
  return result;
}

const contentFields=['text','list','bullets','image','video','views','embed','model','chart','table','code','diagram','math','metric','quote','timeline'];
function preparedChange(presentation,container,next,path) {
  const pointer=opfPathToJsonPointer(container);
  const patches=[{op:'test',path:pointer,value:structuredClone(getValueAtPath(presentation,container))},
    {op:'replace',path:pointer,value:next}];
  const result=applyJsonPatch(presentation,patches),validation=checkFormat(result);
  if(!validation.valid)throw new Error(firstErrorMessage(validation, 'The changed document is not valid OPF.'));
  return {presentation:result,patches,path:opfPathToJsonPointer(path),changed:true};
}
/** Insert into a slide or an existing group. Implicit payloads become blocks; a block inserted among blocks in cells takes its neighbor's cell. */
export function prepareBlockInsert(presentation,containerPath,block,index) {
  const path=splitOpfPath(containerPath),pointer=opfPathToJsonPointer(path);
  if(!listBlockContainers(presentation,{includeImplicit:true}).some(c=>c.path===pointer))throw new TypeError('Choose a slide, group or named region content container.');
  if(!block||typeof block!=='object'||Array.isArray(block))throw new TypeError('Insert an OPF content block object.');
  const next=structuredClone(getValueAtPath(presentation,path));
  if(!Array.isArray(next.blocks)){
    next.blocks=contentFields.filter(key=>Object.hasOwn(next,key)).map(key=>({...(next.type?{type:next.type}:{}),[key]:next[key]}));
    for(const key of [...contentFields,'type'])delete next[key];
  }
  const at=index??next.blocks.length;
  if(!Number.isInteger(at)||at<0||at>next.blocks.length)throw new RangeError('Insertion index is out of range.');
  next.blocks.splice(at,0,structuredClone(path.length===2?placedAt(next,next.blocks,at,block):block));
  return preparedChange(presentation,path,next,[...path,'blocks',String(at)]);
}
function checkedBlock(presentation,path) {
  const parts=splitOpfPath(path),container=parts.slice(0,-2),index=Number(parts.at(-1));
  if(parts.at(-2)!=='blocks'||!/^(0|[1-9][0-9]*)$/.test(parts.at(-1)??'')||!listBlockContainers(presentation).some(c=>c.path===opfPathToJsonPointer(container)))throw new TypeError('Choose a complete block using its blocks/index path.');
  const blocks=getValueAtPath(presentation,[...container,'blocks']);
  if(index>=blocks.length)throw new RangeError('Block does not exist.');
  return {parts,container,index,blocks};
}
/**
 * Replace one complete block with another block. This is block replacement only (FF-16):
 * the old payload is discarded and nothing is converted into the new content type. The
 * block keeps its `id`, `extensions` and `rule` (FR-18) when the new block sets none. An implicit slide or
 * region payload (exactly one content field, no `blocks`) is replaced in place, keeping its
 * other slide fields. The test guard fails if the block changed since it was read.
 */
export function prepareBlockReplace(presentation,path,block) {
  if(!block||typeof block!=='object'||Array.isArray(block))throw new TypeError('Replace with an OPF content block object.');
  const parts=splitOpfPath(path),pointer=opfPathToJsonPointer(parts);
  const explicit=parts.at(-2)==='blocks'&&/^(0|[1-9][0-9]*)$/.test(parts.at(-1)??'');
  let old,next;
  if(explicit){
    const {index,blocks}=checkedBlock(presentation,path);
    old=blocks[index];
    next=structuredClone(block);
    for(const key of ['id','extensions','rule'])if(next[key]===undefined&&old[key]!==undefined)next[key]=structuredClone(old[key]);
  } else {
    const implicit=listBlockContainers(presentation,{includeImplicit:true}).find(c=>c.path===pointer&&c.implicit);
    if(!implicit)throw new TypeError('Choose a complete block using its blocks/index path, or a slide or region with one content field.');
    if(implicit.count!==1)throw new TypeError('This slide or region holds several content fields. Choose one block, or insert and remove blocks.');
    old=getValueAtPath(presentation,parts);
    next=structuredClone(old);
    for(const key of [...contentFields,'type'])delete next[key];
    // The block's own id and extensions would overwrite the slide's; they are not carried over.
    const {id:ignoredId,extensions:ignoredExtensions,...payload}=structuredClone(block);
    Object.assign(next,payload);
  }
  const patches=[{op:'test',path:pointer,value:structuredClone(old)},{op:'replace',path:pointer,value:next}];
  const result=applyJsonPatch(presentation,patches),validation=checkFormat(result);
  if(!validation.valid)throw new Error(firstErrorMessage(validation, 'The replaced block is not valid OPF.'));
  return {presentation:result,patches,path:pointer,changed:JSON.stringify(old)!==JSON.stringify(next)};
}
/** Duplicate the entire block immediately after itself, preserving formatting and asset references. */
export function prepareBlockDuplicate(presentation,path) {
  const {container,index,blocks}=checkedBlock(presentation,path);
  const copy=structuredClone(blocks[index]);
  remapSlideTreeIds({blocks:[copy]},new Set(collectReservedPresentationIds(presentation)));
  return prepareBlockInsert(presentation,opfPathToJsonPointer(container),copy,index+1);
}
/** Delete a block and prune empty ancestor groups; a slide itself is never deleted. */
export function prepareBlockRemove(presentation,path) {
  let {parts,container,index,blocks}=checkedBlock(presentation,path);
  while(blocks.length===1&&container.length>2){
    ({parts,container,index,blocks}=checkedBlock(presentation,container));
  }
  const next=structuredClone(getValueAtPath(presentation,container));next.blocks.splice(index,1);
  const selection=next.blocks.length?[...container,'blocks',String(Math.min(index,next.blocks.length-1))]:container;
  return preparedChange(presentation,container,next,selection);
}

/** Small, schema-valid starting points. Media requires an explicit source. */
export function createContentBlock(kind,{source,shape}={}) {
  const presets={
    text:{text:'Add your text'},
    list:{list:['First point','Second point']},
    chart:{chart:{type:'column',data:{columns:['Category','Value'],rows:[['A',12],['B',18],['C',9]]}}},
    table:{table:{columns:['Item','Value'],rows:[['First','12'],['Second','18']]}},
    metric:{metric:{value:42,label:'Metric'}},
    quote:{quote:{text:'Add a quotation',attribution:'Source'}},
    code:{code:{source:'const message = "Hello";',language:'javascript'}},
    diagram:{diagram:'flowchart LR\n  Plan --> Build --> Ship'},
    timeline:{timeline:[{when:'Now',what:'First milestone'},{when:'Next',what:'Second milestone'}]},
    group:{composition:{mode:'column'},blocks:[{text:'First point'},{text:'Second point'}]}
  };
  // SH-06: a shape block with the preset chosen (a rectangle without one); text and styling are set afterwards.
  if(kind==='shape')return {shape:typeof shape==='string'&&shape?shape:'rectangle'};
  if(kind==='image'||kind==='video'){
    if(typeof source!=='string'||!source.trim())throw new TypeError('Choose a media file or enter its source.');
    return {[kind]:source};
  }
  // FR-08: an embed is a web page; only an https address is one.
  if(kind==='embed'){
    const address=typeof source==='string'?source.trim():'';
    if(!/^https:\/\/[^\s/?#]\S*$/.test(address)||address.length>2048)throw new TypeError('Enter the page\'s https address, for example https://app.example.com/dashboard.');
    return {embed:address};
  }
  if(!Object.hasOwn(presets,kind))throw new TypeError('Unknown content block kind.');
  return structuredClone(presets[kind]);
}
