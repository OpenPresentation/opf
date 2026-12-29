import {XMLParser} from './xml.js';
import {checkImportedFormat} from './format-check.js';
import {authoredAlt,logoAlt,photoAlt} from './default-alt.js';
import {attachTextTags,decodeTextTag,groupUnchanged} from './code-provenance.js';
import {sourceLineParagraphs} from './text-provenance.js';
import {cleanBase,headingValue,joinRichLines,mappedLook,plainText,sliceRuns,taggedPartValue,tagSeparator,unwrapQuoteRuns} from './rich-heading.js';
import {currentThemeLook} from './document-provenance.js';
import {unwrapQuoteMarks,QUOTE_MARKS,ASCII_QUOTE_MARKS,QUOTE_PULL_PREFIX,QUOTE_PULL_ROLE_SEPARATOR} from '@openpresentation/opf/composition';

// FF-57: a `quote` payload exports as native text lines (a body part and an optional footer part). Each line shape carries an
// OPF_QUOTE_V1 tag, so an unchanged export imports back as {quote: ...} instead of loose text blocks. Like timelines, only topology
// and line boundaries are stored: every word comes from the current native text, so a cleared or edited quote cannot bring back
// old words, and a group that no longer matches its manifest degrades to ordinary text blocks with a diagnostic.
// FA-12: a quote with a `photo` also exports one native picture (an ellipse), tagged with the same group; import restores `photo` from
// that picture's current bytes and description, and `role` from the footer.
const TAG='OPF_QUOTE_V1',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
// Core joins the source with an en dash (WI-4); a file exported before then holds a hyphen, which import still reads.
const SEPARATOR=' \u2013 ',LEGACY_SEPARATOR=' - ',FIELDS=['attribution','role','source'];
// Every non-empty footer field list, in core's order (attribution, role, source).
const FOOTERS=['["attribution"]','["role"]','["source"]','["attribution","role"]','["attribution","source"]','["role","source"]','["attribution","role","source"]'];
// Core joins the role to the line above with a line break and the source with " \u2013 ". A pull line (LH-114) is one caption that
// opens with QUOTE_PULL_PREFIX and joins the role with QUOTE_PULL_ROLE_SEPARATOR.
const separatorBefore=(field,pull)=>field==='role'?pull?QUOTE_PULL_ROLE_SEPARATOR:'\n':SEPARATOR;
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false});
const decoder=new TextDecoder('utf-8',{fatal:true}),array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
export const attachQuoteTags=(entries,records)=>attachTextTags(entries,records,TAG,'opfQuote','quote',{pictures:true,signed:true});
export const quotePhotoName=group=>`OPF quote photo ${group}`;
export const quoteLogoName=group=>`OPF quote logo ${group}`;

// The manifest rides on the first body line. `footer` lists which fields the footer part joins (core writes the attribution, the role
// on its own line and the source after " \u2013 ", skipping an absent field) and, from two fields on, where each separator starts, so an
// unchanged footer splits back exactly. `photo` records that a headshot picture belongs to the quote; `pull` that it is a pull line
// (LH-114), whose caption opens with the prefix and whose accent rule is a tagged rectangle of the group; `portrait` the quote's own
// `portrait` (LH-132), which only the author sets. OPF 0.40: `logo` records the organization's logo picture, `marks` and `order` what the author wrote.
const QUOTE_STYLES={marks:['inline','none','large'],order:['quote-first','credit-first']};
export function quoteManifest(value,layout) {
  const shorthand=typeof value==='string',fields=shorthand?[]:FIELDS.filter(field=>plainText(value[field])),pull=!!layout.rule;
  const splits=[];let length=pull&&fields.length?QUOTE_PULL_PREFIX.length:0;
  for(const [index,field] of fields.entries()){
    if(index>0){splits.push(length);length+=separatorBefore(field,pull).length;}
    length+=plainText(value[field]).length;
  }
  return {shorthand,...(fields.length?{footer:{fields,...(fields.length>1?{splits}:{})}}:{}),...(layout.photo?{photo:true}:{}),...(layout.photo&&(value.portrait==='side'||value.portrait==='avatar')?{portrait:value.portrait}:{}),...(pull?{pull:true}:{}),...(layout.logo?{logo:true}:{}),...(!shorthand&&QUOTE_STYLES.marks.includes(value.marks)?{marks:value.marks}:{}),...(!shorthand&&QUOTE_STYLES.order.includes(value.order)?{order:value.order}:{}),...(layout.mark?{mark:true,...(layout.mark.hidden?{hiddenOpen:true}:{})}:{}),
    // A rich body (FA-10) has richLines instead of sourceLines; both write one native shape per fitted line.
    parts:layout.parts.map(part=>({role:part.role,lines:(part.fit.sourceLines??part.fit.lines).length}))};
}
function validateManifest(manifest) {
  if(!manifest||typeof manifest.shorthand!=='boolean'||!Array.isArray(manifest.parts)||manifest.parts.length<1||manifest.parts.length>2)throw Error('Invalid quote topology.');
  const roles=manifest.parts.map(part=>part?.role);
  if(roles[0]!=='body'||(roles.length===2&&roles[1]!=='footer'))throw Error('Invalid quote parts.');
  let count=0;
  for(const part of manifest.parts){
    if(!Number.isSafeInteger(part.lines)||part.lines<1||part.lines>10000)throw Error('Invalid quote line count.');
    count+=part.lines;
  }
  if(count>10000)throw Error('Too many quote source lines.');
  if(manifest.photo!==undefined&&(manifest.photo!==true||manifest.shorthand))throw Error('Invalid quote photo.');
  if(manifest.pull!==undefined&&(manifest.pull!==true||manifest.photo))throw Error('Invalid quote pull line.');
  if(manifest.mark!==undefined&&(manifest.mark!==true||manifest.pull))throw Error('Invalid quote mark.');
  if(manifest.hiddenOpen!==undefined&&(manifest.hiddenOpen!==true||!manifest.mark))throw Error('Invalid quote mark.');
  if(manifest.portrait!==undefined&&(!manifest.photo||!['side','avatar'].includes(manifest.portrait)))throw Error('Invalid quote portrait.');
  if(manifest.logo!==undefined&&(manifest.logo!==true||manifest.shorthand))throw Error('Invalid quote logo.');
  for(const key of ['marks','order'])if(manifest[key]!==undefined&&(manifest.shorthand||!QUOTE_STYLES[key].includes(manifest[key])))throw Error(`Invalid quote ${key}.`);
  const footer=manifest.footer;
  if(roles.length===2){
    if(manifest.shorthand||!footer||!FOOTERS.includes(JSON.stringify(footer.fields)))throw Error('Invalid quote footer fields.');
    const splits=footer.splits;
    if(footer.fields.length>1?!Array.isArray(splits)||splits.length!==footer.fields.length-1||splits.some(at=>!Number.isSafeInteger(at)||at<0):splits!==undefined)throw Error('Invalid quote footer split.');
  }else if(footer!==undefined)throw Error('Invalid quote footer.');
  return count;
}

const unwrap=unwrapQuoteMarks;
// The opening mark of a pair by its closing mark (LH-78): the first pair of core's table that has it; unwrapping removes any pair's marks alike.
const OPENING_OF=new Map([...[...Object.values(QUOTE_MARKS),ASCII_QUOTE_MARKS].map(pair=>[pair.close,pair.open])].reverse());
// Split the current footer text back into fields. A separator whose recorded position no longer matches is searched for from the end of
// the previous field; a footer with a missing separator keeps everything as the attribution. `value` is the footer's text, or its runs.
function footerFields(value,footer,report,pull) {
  const text=plainText(value);
  const {fields}=footer;
  // A pull line's caption opens with the prefix core wrote; a caption whose prefix was deleted keeps all of its text.
  const start=pull&&text.startsWith(QUOTE_PULL_PREFIX)?QUOTE_PULL_PREFIX.length:0;
  if(fields.length===1)return {[fields[0]]:sliceRuns(value,start,text.length)};
  const out={};let from=start;
  for(let index=1;index<fields.length;index++){
    const separator=separatorBefore(fields[index],pull),recorded=footer.splits[index-1];
    const legacy=separator===SEPARATOR?LEGACY_SEPARATOR:separator,both=[separator,legacy];
    const found=both.find(candidate=>recorded>=from&&text.startsWith(candidate,recorded));
    const at=found!==undefined?recorded:Math.min(...both.map(candidate=>text.indexOf(candidate,from)).filter(position=>position>=0),Infinity);
    if(at===Infinity){
      report({code:'quote-footer-merged',message:'The quote footer no longer separates its attribution, role and source; the current text is kept as the attribution.'});
      return {attribution:value};
    }
    out[fields[index-1]]=sliceRuns(value,from,at);from=at+separator.length;
  }
  out[fields.at(-1)]=sliceRuns(value,from,text.length);
  return out;
}

/** The authored words of a quote body; `hiddenOpen` when its opening mark is drawn as decoration. */
export const unwrapQuote=(text,hiddenOpen)=>unwrap(hiddenOpen&&OPENING_OF.has(text.at(-1))?OPENING_OF.get(text.at(-1))+text:text);

// `pictures` and `readPicture` (the ordinary picture importer) restore the headshot of a quote with a photo.
// `readBody` (optional) is the native body reader: with it the quote text keeps its native run formatting as TextRun[] (FA-10).
export function importQuoteGroups(shapes,paragraphs,relationships,entries,report,pictures=[],readPicture=()=>undefined,readBody,theme) {
  const groups=new Map(),consumed=new Set(),consumedPictures=new Set(),items=[];
  const candidates=[...shapes.map((shape,index)=>({index,shape,container:shape['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']})),
    ...pictures.map((picture,index)=>({index,picture,container:picture['p:nvPicPr']?.['p:nvPr']?.['p:custDataLst']}))];
  for(const {index,shape,picture,container}of candidates){
    const tags=[];let unreadable=false;
    for(const link of array(container?.['p:tags'])){
      const rel=relationships.get(link['r:id']);if(rel?.type!==REL||rel.targetMode==='External'||!entries[rel.path])continue;
      try{tags.push(...array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag']));}catch{unreadable=true;}
    }
    for(const tag of tags.filter(tag=>tag.name?.toUpperCase()===TAG))try{
      const data=decodeTextTag(tag.val);if(data?.v!==1||typeof data.group!=='string'||!/^\d{1,12}$/.test(data.group))throw Error('Invalid quote identity.');
      const group=groups.get(data.group)??[];group.push({shape,picture,index,data,ambiguous:unreadable||tags.filter(tag=>/^OPF_/i.test(tag.name)).length!==1});groups.set(data.group,group);
    }catch{report({code:'invalid-quote-provenance',message:'Invalid quote tags; ordinary import retains current native text.'});}
  }
  for(const members of groups.values())try{
    const group=members.filter(item=>!item.picture&&item.data.role!=='rule'&&item.data.role!=='mark'),photos=members.filter(item=>item.picture&&item.data.role!=='logo'),logos=members.filter(item=>item.picture&&item.data.role==='logo'),rules=members.filter(item=>!item.picture&&item.data.role==='rule'),markers=members.filter(item=>!item.picture&&item.data.role==='mark');
    const anchors=group.filter(item=>item.data.anchor!==undefined);if(anchors.length!==1)throw Error('Missing or duplicated quote anchor.');
    const anchor=anchors[0],manifest=anchor.data.anchor,count=validateManifest(manifest);
    if(anchor.data.role!=='text'||anchor.data.part!==0||anchor.data.line!==0||group.length!==count||new Set(group.map(item=>item.shape)).size!==count)throw Error('Incomplete or duplicated quote lines.');
    // LH-114: a pull line's accent rule is one rectangle with no text.
    if(rules.length>(manifest.pull?1:0)||rules.some(item=>item.ambiguous||item.shape['p:spPr']?.['a:prstGeom']?.prst!=='rect'||(paragraphs[item.index]??[]).some(paragraph=>paragraph.text||paragraph.bullet)))throw Error('Invalid quote rule.');
    // LH-78: a quote card's decorative mark is one text box holding the glyph the preview drew; it is decoration, so it never joins the quote's text.
    if(markers.length>(manifest.mark?1:0)||markers.some(item=>item.ambiguous))throw Error('Invalid quote mark.');
    if(photos.length>(manifest.photo?1:0)||photos.some(item=>item.ambiguous||item.data.role!=='photo'||item.picture['p:nvPicPr']?.['p:cNvPr']?.name!==quotePhotoName(anchor.data.group)))throw Error('Invalid quote photo identity.');
    if(logos.length>(manifest.logo?1:0)||logos.some(item=>item.ambiguous||item.picture['p:nvPicPr']?.['p:cNvPr']?.name!==quoteLogoName(anchor.data.group)))throw Error('Invalid quote logo identity.');
    const ordered=manifest.parts.map(part=>Array(part.lines));
    for(const item of group){
      if(item.ambiguous)throw Error('Multiple source identities on one quote shape.');
      const {part,line}=item.data;
      if(item.data.role!=='text'||!Number.isSafeInteger(part)||!Number.isSafeInteger(line)||part<0||line<0||!manifest.parts[part]||line>=manifest.parts[part].lines||item.data.count!==manifest.parts[part].lines||ordered[part][line])throw Error('Ambiguous quote source line.');
      ordered[part][line]=item;
    }
    const [body,footer]=ordered.map(lines=>sourceLineParagraphs(lines,paragraphs)[0].text),local=[];
    // LH-78: a quote card's mark stands for the quote's own opening mark, which the export did not write (hiddenOpen): the body starts after it, so a
    // mark of the pair its closing mark belongs to is put back before the body is unwrapped, and the authored text comes back as written.
    const restoreOpen=text=>manifest.hiddenOpen&&typeof text==='string'&&text&&OPENING_OF.has(text.at(-1))?OPENING_OF.get(text.at(-1))+text:text;
    let quote={text:unwrap(restoreOpen(body))};
    // The body lines are one logical text: rich runs when any word is formatted differently from the rest.
    // Only a rich export records the body's own look (tag.base); a plain string quote stays a string.
    const base=mappedLook(currentThemeLook(entries,cleanBase(ordered[0][0]?.data.base)),theme);
    const richParts=base?joinRichLines(ordered[0],readBody,tagSeparator):undefined;
    if(richParts&&manifest.hiddenOpen){const last=richParts.at(-1),close=typeof last==='string'?last.at(-1):last?.text?.at(-1);if(OPENING_OF.has(close))richParts.unshift(OPENING_OF.get(close));}
    const rich=richParts?unwrapQuoteRuns(headingValue(richParts,base)):undefined;
    // Only when it reads as the same words as the plain path (the native text is authoritative).
    if(Array.isArray(rich)&&rich.map(run=>typeof run==='string'?run:run.text).join('')===quote.text)quote={text:rich};
    if(footer)quote={...quote,...footerFields(taggedPartValue(ordered[1],footer,mappedLook(currentThemeLook(entries,cleanBase(ordered[1][0]?.data.base)),theme),readBody,tagSeparator),manifest.footer,diagnostic=>local.push(diagnostic),manifest.pull===true)};
    // The headshot is the current native picture; a deleted or unreadable one is reported, never invented.
    if(manifest.photo){
      let image=photos[0]?readPicture(photos[0].picture)?.payload?.image:undefined;
      // RR-105 (#1290): the description export generates from the attribution ("Photo of ...") is not an alt (src/default-alt.js).
      if(image&&typeof image==='object'&&typeof image.alt==='string'){if(authoredAlt(image.alt,photoAlt(plainText(quote.attribution)))===undefined){const {alt:_generated,...rest}=image;image=rest;}}
      if(image)quote={...quote,photo:image,...(manifest.portrait?{portrait:manifest.portrait}:{})};
      else local.push({code:'quote-photo-missing',message:"The quote's headshot picture is missing or unreadable; the quote is imported without a photo."});
    }
    // OPF 0.40: the logo is the current native picture too, without the name export gave it when it had none.
    if(manifest.logo){
      let image=logos[0]?readPicture(logos[0].picture)?.payload?.image:undefined;
      if(image&&typeof image==='object'&&authoredAlt(image.alt,logoAlt(undefined))===undefined){const {alt:_generated,...rest}=image;image=rest;}
      if(image)quote={...quote,logo:image};
      else local.push({code:'quote-logo-missing',message:"The quote's logo picture is missing or unreadable; the quote is imported without a logo."});
    }
    for(const key of ['marks','order'])if(manifest[key]!==undefined)quote={...quote,[key]:manifest[key]};
    if(manifest.shorthand&&Object.keys(quote).length===1)quote=quote.text;
    if(!checkImportedFormat({slides:[{quote}]}).valid)throw Error('Current native text does not form a valid quote.');
    for(const item of [...group,...rules,...markers])consumed.add(item.shape);
    for(const item of [...photos,...logos])consumedPictures.add(item.picture);
    items.push({shapes:[...group,...rules,...markers].map(item=>item.shape),pictures:[...photos,...logos].map(item=>item.picture),payload:{type:'quote',quote}});
    for(const diagnostic of local)report(diagnostic);
    if(!groupUnchanged(group,paragraphs))report({code:'quote-import-reflow',message:'Quote text, attribution, role, source and photo were recovered from the current native text and picture. Native formatting, positions and font theme are not reconstructed; review the reflowed quote.'});
  }catch(error){report({code:'invalid-quote-provenance',message:`${error.message} Ordinary import retains current native text without restoring old source words.`});}
  return {consumed,consumedPictures,items};
}
