import {XMLParser} from './xml.js';
import {checkImportedFormat} from './format-check.js';
import {attachTextTags,decodeTextTag,groupUnchanged} from './code-provenance.js';
import {sourceLineParagraphs} from './text-provenance.js';
import {cleanBase,taggedPartValue,tagSeparator,mappedLook} from './rich-heading.js';
import {currentThemeLook} from './document-provenance.js';

const STATUSES=['done','current','planned'];
const TAG='OPF_TIMELINE_V1',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false});
const decoder=new TextDecoder('utf-8',{fatal:true}),array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
export const attachTimelineTags=(entries,records)=>attachTextTags(entries,records,TAG,'opfTimeline','timeline',{signed:true});

// Only topology, relative durations and line boundaries are retained. Every field value comes from
// current native text; clearing or editing a field cannot restore old words.
export function timelineManifest(value,layout) {
  if(layout.drawing)return drawnManifest(value,layout);
  const events=Array.isArray(value)?value:value.events;
  return {shorthand:Array.isArray(value),eventCount:events.length,...(layout.ranges?.length?{durations:events.map(event=>event.duration??null)}:{}),...(layout.ranges?.length&&!layout.markers.length?{blocks:true}:{}),
    parts:layout.parts.map(part=>({eventIndex:part.eventIndex,field:part.role==='event-description'?'description':part.role,lines:part.fit.sourceLines.length}))};
}
/** opf#1958: the texts of a timeline with a look in their part order: its own, then the phases' names. */
export const timelineTexts=layout=>[...layout.parts,...(layout.phases??[]).map(phase=>phase.label)];
// opf#1958: a timeline with a look keeps, beside the topology of its texts, what no native shape says: the look as written, what each event
// says about its own marker or bar (its status, color, icon, start and duration; a moved bar gives the last two anew), which events a phase
// covers, and how many shapes draw it.
const EVENT_FIELDS=['status','duration','start','color','icon'],LOOK_FIELDS=['style','marker','bleed'];
const written=(source,fields)=>Object.fromEntries(fields.filter(key=>source?.[key]!==undefined).map(key=>[key,structuredClone(source[key])]));
function drawnManifest(value,layout) {
  const shorthand=Array.isArray(value),events=shorthand?value:value.events,phases=layout.phases??[];
  const field=part=>part.role==='event-description'?'description':part.role;
  return {shorthand,eventCount:events.length,look:shorthand?{}:written(value,LOOK_FIELDS),events:events.map(event=>written(event,EVENT_FIELDS)),...(!shorthand&&value.columns?{columns:value.columns.length}:{}),
    parts:[...layout.parts.map(part=>({...(part.eventIndex!==undefined?{eventIndex:part.eventIndex}:{}),...(part.columnIndex!==undefined?{columnIndex:part.columnIndex}:{}),field:field(part),lines:part.fit.sourceLines.length})),
      ...phases.map(phase=>({field:'phase',from:phase.from,to:phase.to,lines:phase.label.fit.sourceLines.length}))]};
}
const whole=(value,limit)=>Number.isSafeInteger(value)&&value>=0&&value<limit;
/** The timeline of a drawn group: its texts as they are now, with what the manifest keeps. The result still has to pass the schema. */
function drawnTimeline(group,manifest,paragraphs,valueOf) {
  const {shorthand,eventCount,parts,events:said,look}=manifest,plain=entry=>entry!==null&&typeof entry==='object'&&!Array.isArray(entry);
  if(typeof shorthand!=='boolean'||!whole(eventCount-1,10000)||!Array.isArray(parts)||!parts.length||parts.length>10000||!Array.isArray(said)||said.length!==eventCount||!said.every(plain)||!plain(look)||manifest.columns!==undefined&&!whole(manifest.columns,1000))throw Error('Invalid timeline topology.');
  const lines=parts.map(part=>{if(!plain(part)||!whole(part.lines-1,10000))throw Error('Invalid timeline line count.');return Array(part.lines);}),bars=new Map();
  for(const item of group){
    if(item.ambiguous)throw Error('Multiple source identities on one timeline shape.');
    const {role,part,line,eventIndex}=item.data;
    if(role==='drawn')continue;
    if(role==='bar'){if(!whole(eventIndex,eventCount)||bars.has(eventIndex))throw Error('Ambiguous timeline bar.');bars.set(eventIndex,item);continue;}
    if(role!=='text'||!whole(part,parts.length)||!whole(line,lines[part].length)||lines[part][line])throw Error('Ambiguous timeline source line.');
    lines[part][line]=item;
  }
  const events=said.map(entry=>written(entry,EVENT_FIELDS)),metadata={},columns=Array.from({length:manifest.columns??0},()=>'');
  for(const [index,part] of parts.entries()){
    if(Array.from(lines[index]).some(line=>line===undefined))throw Error('Incomplete timeline elements.');
    // Only a label and a description may hold styled words; a date, a name, a column and a phase are plain.
    const text=['what','description'].includes(part.field)?valueOf(lines[index]):sourceLineParagraphs(lines[index],paragraphs)[0].text;
    if(['name','description'].includes(part.field)&&part.eventIndex===undefined&&!shorthand)metadata[part.field]=text;
    else if(part.field==='column'&&whole(part.columnIndex,columns.length))columns[part.columnIndex]=text;
    else if(part.field==='phase'&&whole(part.from,eventCount)&&whole(part.to,eventCount)){if(text!=='')for(let at=part.from;at<=part.to;at++)events[at].phase=text;}
    else if(['when','what','description'].includes(part.field)&&whole(part.eventIndex,eventCount)&&events[part.eventIndex][part.field]===undefined)events[part.eventIndex][part.field]=text;
    else throw Error('Invalid timeline event field.');
  }
  movedBars(bars,events);
  return shorthand?events:{...metadata,...written(look,LOOK_FIELDS),...(columns.length?{columns}:{}),events};
}
/**
 * A gantt's bars that were moved or resized in PowerPoint: the tag has the bar's place as exported, and the bars left alone give the width
 * of a column, so the new place reads as a start and a duration, in quarters of a column.
 */
function movedBars(bars,events) {
  let next=1;
  const was=events.map(event=>{const start=event.start??next,duration=event.duration??1;next=start+duration;return {start,duration};});
  const entries=[...bars].map(([index,item])=>{const frame=item.shape['p:spPr']?.['a:xfrm'],x=Number(frame?.['a:off']?.x),width=Number(frame?.['a:ext']?.cx),old=item.data.box;return Array.isArray(old)&&old.length===2&&old.every(Number.isFinite)&&Number.isFinite(x)&&Number.isFinite(width)&&width>0?{index,x,width,old}:undefined;}).filter(Boolean);
  const inset=2*2*9525,unit=Math.max(...entries.map(entry=>(entry.old[1]+inset)/was[entry.index].duration),0);
  if(!(unit>inset))return;
  const quarter=value=>Math.round(value*4)/4;
  const rtl=entries.some(one=>entries.some(other=>was[one.index].start<was[other.index].start&&one.old[0]>other.old[0]&&one.old[0]+one.old[1]>other.old[0]+other.old[1]));
  // An event without a start begins where the one before it ends: once a bar moves, those after it say where theirs is.
  const moved=entries.filter(entry=>Math.abs(entry.x-entry.old[0])>unit*.05||Math.abs(entry.width-entry.old[1])>unit*.05);
  if(!moved.length)return;
  for(const {index} of entries)if(events[index].start===undefined)events[index].start=was[index].start;
  for(const {index,x,width,old} of moved){
    const shift=rtl?old[0]+old[1]-x-width:x-old[0];
    events[index].start=Math.max(1,quarter(was[index].start+shift/unit));events[index].duration=Math.max(.25,quarter(was[index].duration+(width-old[1])/unit));
  }
}
function validateManifest(manifest) {
  if(!manifest||typeof manifest.shorthand!=='boolean'||!Number.isSafeInteger(manifest.eventCount)||manifest.eventCount<1||manifest.eventCount>10000||!Array.isArray(manifest.parts)||manifest.parts.length>10000)throw Error('Invalid timeline topology.');
  if(manifest.durations!==undefined&&(!Array.isArray(manifest.durations)||manifest.durations.length!==manifest.eventCount||manifest.durations.some(value=>value!==null&&(!Number.isFinite(value)||value<=0))||manifest.durations.every(value=>value===null)))throw Error('Invalid timeline durations.');
  if(manifest.blocks!==undefined&&(manifest.blocks!==true||!manifest.durations))throw Error('Invalid timeline blocks.');
  const keys=[],fields=new Set();let count=0;
  for(const part of manifest.parts){
    if(!part||!Number.isSafeInteger(part.lines)||part.lines<1||part.lines>10000)throw Error('Invalid timeline line count.');
    if(part.eventIndex===undefined){if(manifest.shorthand||!['name','description'].includes(part.field))throw Error('Invalid timeline metadata field.');}
    else if(!Number.isSafeInteger(part.eventIndex)||part.eventIndex<0||part.eventIndex>=manifest.eventCount||!['when','what','description'].includes(part.field))throw Error('Invalid timeline event field.');
    const key=`${part.eventIndex??'metadata'}:${part.field}`;if(fields.has(key))throw Error('Duplicated timeline field.');fields.add(key);keys.push(key);count+=part.lines;
  }
  if(count>10000)throw Error('Too many timeline source lines.');
  const expected=['name','description'].map(field=>`metadata:${field}`).filter(key=>fields.has(key));
  for(let index=0;index<manifest.eventCount;index++){
    if(!fields.has(`${index}:what`))throw Error('Missing timeline event label.');
    for(const field of ['when','what','description'])if(fields.has(`${index}:${field}`))expected.push(`${index}:${field}`);
  }
  if(JSON.stringify(keys)!==JSON.stringify(expected))throw Error('Invalid timeline source order.');
  return count;
}

// `readBody` (optional) is the native body reader: with it a label or description of runs keeps its native run formatting as TextRun[].
export function importTimelineGroups(shapes,paragraphs,relationships,entries,report,readBody,theme) {
  const groups=new Map(),consumed=new Set(),items=[];
  for(const [index,shape]of shapes.entries()){
    const tags=[];let unreadable=false;
    for(const link of array(shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])){
      const rel=relationships.get(link['r:id']);if(rel?.type!==REL||rel.targetMode==='External'||!entries[rel.path])continue;
      try{tags.push(...array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag']));}catch{unreadable=true;}
    }
    for(const tag of tags.filter(tag=>tag.name?.toUpperCase()===TAG))try{
      const data=decodeTextTag(tag.val);if(data?.v!==1||typeof data.group!=='string'||!/^\d{1,12}$/.test(data.group))throw Error('Invalid timeline identity.');
      const group=groups.get(data.group)??[];group.push({shape,index,data,ambiguous:unreadable||tags.filter(tag=>/^OPF_/i.test(tag.name)).length!==1});groups.set(data.group,group);
    }catch{report({code:'invalid-timeline-provenance',message:'Invalid timeline tags; ordinary import retains current native text.'});}
  }
  const valueOf=lines=>taggedPartValue(lines,sourceLineParagraphs(lines,paragraphs)[0].text,mappedLook(currentThemeLook(entries,cleanBase(lines[0]?.data.base)),theme),readBody,tagSeparator);
  for(const group of groups.values())try{
    const anchors=group.filter(item=>item.data.anchor!==undefined);if(anchors.length!==1)throw Error('Missing or duplicated timeline anchor.');
    const anchor=anchors[0],manifest=anchor.data.anchor;
    if(manifest?.look){
      const timeline=drawnTimeline(group,manifest,paragraphs,valueOf);
      if(!checkImportedFormat({slides:[{timeline}]}).valid)throw Error('Current native text does not form a valid timeline.');
      for(const item of group)consumed.add(item.shape);
      items.push({shapes:group.filter(item=>!item.data.bleed).map(item=>item.shape),payload:{type:'timeline',timeline}});
      if(!groupUnchanged(group,paragraphs))report({code:'timeline-import-reflow',message:'Timeline fields and current native text were recovered, and a moved bar of a gantt gave its new start and duration. Native formatting, other positions and font theme are not reconstructed; review the reflowed timeline.'});
      continue;
    }
    const count=validateManifest(manifest);
    // A current event's ring is a second native ellipse with its own tag, so the group has one more shape per ring. LH-121: the
    // progress line and the generated status words are shapes of the group too.
    const extra=group.filter(item=>item.data.role==='ring'||item.data.role==='progress'||item.data.role==='status'||item.data.role==='range'||item.data.role==='range-link').length;
    // #1304: a timeline drawn as blocks has no connector and no markers; its blocks carry the statuses.
    const total=count+(manifest.blocks?0:manifest.eventCount+1)+extra;
    if(anchor.data.role!=='text'||anchor.data.part!==0||anchor.data.line!==0||group.length!==total||new Set(group.map(item=>item.shape)).size!==total)throw Error('Incomplete or duplicated timeline elements.');
    const ordered=manifest.parts.map(part=>Array(part.lines)),markers=new Set(),rings=new Set(),ranges=new Set(),links=new Set(),statuses=new Map();let connectors=0,progress=0;
    for(const item of group){
      if(item.ambiguous)throw Error('Multiple source identities on one timeline shape.');
      // LH-121: a status word is generated text, not a source field: import reads the status from its marker and skips the word.
      if(item.data.role==='status'){if(!Number.isSafeInteger(item.data.eventIndex)||item.data.eventIndex<0||item.data.eventIndex>=manifest.eventCount)throw Error('Ambiguous timeline status word.');continue;}
      if(item.data.role==='range'||item.data.role==='range-link'){
        const index=item.data.eventIndex,known=item.data.role==='range'?ranges:links,geometry=item.data.role==='range'?'rect':'line';
        if(!manifest.durations||!Number.isSafeInteger(index)||index<0||index>=manifest.eventCount||known.has(index)||item.shape['p:spPr']?.['a:prstGeom']?.prst!==geometry||(paragraphs[item.index]??[]).some(paragraph=>paragraph.text||paragraph.bullet))throw Error('Invalid timeline duration range.');
        known.add(index);
        if(item.data.role==='range'&&item.data.status!==undefined){if(!manifest.blocks||!STATUSES.includes(item.data.status))throw Error('Invalid timeline event status.');statuses.set(index,item.data.status);}
        continue;
      }
      if(item.data.role==='progress'){if(++progress>1||item.shape['p:spPr']?.['a:prstGeom']?.prst!=='line'||(paragraphs[item.index]??[]).some(paragraph=>paragraph.text||paragraph.bullet))throw Error('Invalid timeline progress line.');continue;}
      if(item.data.role==='connector'||item.data.role==='marker'||item.data.role==='ring'){
        const expected=item.data.role==='connector'?'line':'ellipse';
        if(item.shape['p:spPr']?.['a:prstGeom']?.prst!==expected||(paragraphs[item.index]??[]).some(paragraph=>paragraph.text||paragraph.bullet))throw Error('Timeline graphic now contains different geometry or native text.');
        if(item.data.role==='connector'){if(++connectors>1)throw Error('Duplicated timeline connector.');}
        else{
          const index=item.data.eventIndex,known=item.data.role==='marker'?markers:rings;
          if(!Number.isSafeInteger(index)||index<0||index>=manifest.eventCount||known.has(index))throw Error('Ambiguous timeline marker.');
          known.add(index);
          if(item.data.role==='marker'&&item.data.status!==undefined){if(!STATUSES.includes(item.data.status))throw Error('Invalid timeline event status.');statuses.set(index,item.data.status);}
        }
        continue;
      }
      const {part,line}=item.data;
      if(item.data.role!=='text'||!Number.isSafeInteger(part)||!Number.isSafeInteger(line)||part<0||line<0||!manifest.parts[part]||line>=manifest.parts[part].lines||item.data.count!==manifest.parts[part].lines||ordered[part][line])throw Error('Ambiguous timeline source line.');
      ordered[part][line]=item;
    }
    if(manifest.durations&&ranges.size!==manifest.eventCount||(manifest.blocks?connectors||markers.size||rings.size||progress:manifest.durations&&links.size!==manifest.eventCount||connectors!==1||markers.size!==manifest.eventCount))throw Error('Incomplete timeline graphics.');
    // Only a current event has a ring, and every current event has one.
    for(const index of rings)if(statuses.get(index)!=='current')throw Error('Timeline ring without a current event.');
    for(const [index,status] of statuses)if(status==='current'&&!manifest.blocks&&!rings.has(index))throw Error('Current timeline event without its ring.');
    const result={events:Array.from({length:manifest.eventCount},()=>({}))};
    for(const [index,part]of manifest.parts.entries()){
      const text=valueOf(ordered[index]);
      if(part.eventIndex===undefined)result[part.field]=text;else result.events[part.eventIndex][part.field]=text;
    }
    for(const [index,status] of statuses)result.events[index].status=status;
    for(const [index,duration] of (manifest.durations??[]).entries())if(duration!==null)result.events[index].duration=duration;
    const timeline=manifest.shorthand?result.events:result;
    if(!checkImportedFormat({slides:[{timeline}]}).valid)throw Error('Current native text does not form a valid timeline.');
    for(const item of group)consumed.add(item.shape);
    items.push({shapes:group.map(item=>item.shape),payload:{type:'timeline',timeline}});
    if(!groupUnchanged(group,paragraphs))report({code:'timeline-import-reflow',message:'Timeline field order, source boundaries and current native text were recovered. Native formatting, positions, marker styling and font theme are not reconstructed; review the reflowed timeline.'});
  }catch(error){report({code:'invalid-timeline-provenance',message:`${error.message} Ordinary import retains current native text without restoring old source words.`});}
  return {consumed,items};
}
