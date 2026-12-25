import {XMLParser} from './xml.js';
import {resolveScriptFonts} from '@openpresentation/opf/composition';
import {LEFT_TO_RIGHT_MARK,withoutLineMarks} from './line-mark.js';
import {attachTextTags,decodeTextTag,nativeTextHash} from './code-provenance.js';

export const NATIVE_LANGUAGE_TAG='OPF_NATIVE_LANGUAGE_V1';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const parser=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false});
const ordered=new XMLParser({ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,trimValues:false,preserveOrder:true});
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).map(([key,item])=>[key,key===':@'?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a<b?-1:a>b?1:0)):canonical(item)])):value;
export const nativeLatinParagraphFingerprint=(value,binding)=>nativeTextHash(JSON.stringify([canonical(ordered.parse(value)),binding]));
// Full ordered run properties, with only the direct CS font slot removed.
// Attribute order is syntax; child/operator order and all other properties remain significant.
export const nativeLatinMemberProperties=value=>JSON.stringify(canonical(ordered.parse(value).map(node=>Array.isArray(node['a:rPr'])?{...node,'a:rPr':node['a:rPr'].filter(child=>!Object.hasOwn(child,'a:cs'))}:node)));
const slotOwnedName=value=>/^OPF (?:list|text|heading|native body) /.test(value);
const runPattern=/<a:r>([\s\S]*?)<a:t>([\s\S]*?)<\/a:t><\/a:r>/g;
const escapeXml=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const decoder=new TextDecoder('utf-8',{fatal:true}),encoder=new TextEncoder();
const array=value=>value===undefined?[]:Array.isArray(value)?value:[value];
const attribute=(value,name)=>new RegExp('\\s'+name+'="([^"]*)"').exec(value)?.[1];
const decode=value=>String(parser.parse('<t>'+value+'</t>').t??'');
const paragraphText=value=>[...value.matchAll(/<a:t>([^<]*)<\/a:t>|<a:br\b/g)].map(m=>m[1]===undefined?'\n':decode(m[1])).join('');
const ownedName=value=>/^OPF (?:list|text) /.test(value);
// Imported files name these tags (altLang), so the cache holds only a language-tag shape of at most RTL_TAG_LENGTH characters and at
// most RTL_TAG_CACHE entries (the oldest goes first); any other value is not right to left and is never resolved or kept.
const RTL_TAG_LENGTH=35,RTL_TAG_CACHE=64,LANGUAGE_TAG=/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;
const rtlTags=new Map();
export const rtlLanguage=value=>{
 if(typeof value!=='string'||value.length>RTL_TAG_LENGTH||!LANGUAGE_TAG.test(value))return false;
 if(!rtlTags.has(value)){
  let rtl=false;try{rtl=resolveScriptFonts({language:value}).rtl===true;}catch{/* Unknown native tags remain observed. */}
  if(rtlTags.size>=RTL_TAG_CACHE)rtlTags.delete(rtlTags.keys().next().value);
  rtlTags.set(value,rtl);
  return rtl;
 }
 return rtlTags.get(value);
};
/** How many language tags the cache holds (a test reads it). */
export const rtlLanguageCacheSize=()=>rtlTags.size;
// Latin text, with or without digits, punctuation, symbols and spaces and with no letter of another script (opf#1873: a line without a digit
// kept the deck's language, and PowerPoint drew its words from right to left).
export const latinText=value=>{
 if(typeof value!=='string')return false;
 // Normalize only the eligibility probe; native/source characters stay exact.
 const normalized=value.normalize('NFC');
 return /\p{Script=Latin}/u.test(normalized)&&/^[\p{Script=Latin}0-9\p{P}\p{S}\p{Z}]*$/u.test(normalized);
};
const pairBase=properties=>attribute(properties,'lang')==='en-US'&&attribute(properties,'altLang')!=='en-US'&&rtlLanguage(attribute(properties,'altLang'))?attribute(properties,'altLang'):undefined;

// Another part this exporter names: a heading, metric, quote, caption, timeline or code line, or a table's frame.
const partName=value=>/^OPF /.test(value)&&!ownedName(value);
const latinLine=paragraph=>attribute(paragraph.match(/<a:pPr\b[^>]*>/)?.[0]??'','rtl')==='0'&&latinText(paragraphText(paragraph));

// Only inherited proofing on the shapes and table frames this exporter names (OPF ...) is adapted: a left-to-right paragraph of Latin text is
// written as English beside the deck's language (altLang), since PowerPoint orders the words of a run by the run's language. Explicit run
// languages have altLang already, including an explicit choice of the base.
export function protectNativeLatinText(xml,base){
 return xml.replace(/<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g,shape=>{
  if(!/^OPF /.test(attribute(shape.match(/<p:cNvPr\b[^>]*>/)?.[0]??'','name')??''))return shape;
  return shape.replace(/<a:p>[\s\S]*?<\/a:p>/g,paragraph=>!latinLine(paragraph)?paragraph
   :paragraph.replace(/<a:rPr\b[^>]*>/g,properties=>attribute(properties,'altLang')!==undefined?properties:properties.replace(/\slang="[^"]*"/,' lang="en-US" altLang="'+base+'"')));
 });
}

// The read side of the parts without a record of their own: their name and a Latin line's pair say that its English is the exporter's.
const restorePart=(shape,left)=>shape.replace(/<a:p>[\s\S]*?<\/a:p>/g,paragraph=>!latinLine(paragraph)?paragraph
 :paragraph.replace(/<a:rPr\b[^>]*>/g,run=>{const base=pairBase(run);return base&&!left(base)?run.replace(/\slang="en-US"/,' lang="'+base+'"').replace(/\saltLang="[^"]*"/,''):run;}));
// A deck whose text was set to English in PowerPoint has left its language: no run carries it any more, and words that did are plain English.
const leftLanguage=(entries,paths)=>{
 const known=new Map();let runs;
 return base=>{
  if(!known.has(base)){
   runs??=paths.flatMap(path=>[...decoder.decode(entries[path]).matchAll(/<a:r><a:rPr\b([^>]*)>(?:(?!<\/a:r>)[\s\S])*?<a:t>([^<]*)<\/a:t>/g)]);
   known.set(base,!runs.some(([,run])=>attribute(run,'lang')===base)&&runs.some(([,run,text])=>attribute(run,'lang')==='en-US'&&attribute(run,'altLang')===undefined&&/\p{L}/u.test(decode(text))));
  }
  return known.get(base);
 };
};

// Hebrew and Arabic phrases of a left-to-right deck: from the first letter to the last letter or number, with what stands between them.
const PHRASE=/[\p{Script=Hebrew}\p{Script=Arabic}](?:[^\p{L}\n]*(?:[\p{Script=Hebrew}\p{Script=Arabic}]|\p{Nd}[%٪‰°]?))*\p{M}*/gu;
const phraseLanguage=text=>/^\p{Script=Hebrew}/u.test(text)?'he-IL':'ar-SA';
const RTL_LETTER=/[\p{Script=Hebrew}\p{Script=Arabic}]/u;
const plainRun=/<a:r>(<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*[^/]>[\s\S]*?<\/a:rPr>)<a:t>([^<]*)<\/a:t><\/a:r>|<a:br\b/g;
// PowerPoint orders the words of a run by the run's language, and guesses the direction of a paragraph that states none. So a left-to-right
// paragraph with such a phrase says rtl="0", and the phrase is a run of its own language. Its altLang repeats that language: no authored
// run does, so the import knows the split is the exporter's. Keynote ignores rtl="0" and guesses the direction from the first letter, so a
// line that starts with a phrase and goes on after it begins with a left-to-right mark, which neither app shows; line-mark.js takes it out
// on import. A line that is one phrase reads the same either way.
export function markRightToLeftPhrases(xml){
 if(!RTL_LETTER.test(xml))return xml;
 return xml.replace(/<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g,shape=>{
  if(!RTL_LETTER.test(shape)||!/^OPF /.test(attribute(shape.match(/<p:cNvPr\b[^>]*>/)?.[0]??'','name')??''))return shape;
  return shape.replace(/<a:p>([\s\S]*?)<\/a:p>/g,(paragraph,body)=>{
   const pieces=[...body.matchAll(plainRun)].map(match=>match[2]===undefined?'\n':decode(match[2])),text=pieces.join('');
   const phrases=[...text.matchAll(PHRASE)].map(match=>({from:match.index,to:match.index+match[0].length,lang:phraseLanguage(match[0])}));
   if(!phrases.length||/^\s*<a:pPr\b[^>]*\srtl="/.test(body))return paragraph;
   const guess=phrases[0].to-phrases[0].from<text.length?/[\p{L}\u200E\u200F\u061C]/u.exec(text)?.index:undefined;
   let piece=0,at=0;
   const split=body.replace(plainRun,(run,properties)=>{
    const value=pieces[piece++],start=at,end=at+value.length;at=end;
    if(properties===undefined||attribute(properties.match(/<a:rPr\b[^>]*>/)[0],'altLang')!==undefined)return run;
    const parts=[];let cursor=start;
    const make=(from,to,lang)=>{if(to>from)parts.push('<a:r>'+(lang?properties.replace(/\slang="[^"]*"/,' lang="'+lang+'" altLang="'+lang+'"'):properties)+'<a:t>'+(lang&&from===guess?LEFT_TO_RIGHT_MARK:'')+escapeXml(text.slice(from,to))+'</a:t></a:r>');};
    for(const {from,to,lang}of phrases){
     const left=Math.max(from,start),right=Math.min(to,end);
     if(left>=right)continue;
     make(cursor,left);make(left,right,lang);cursor=right;
    }
    if(cursor===start)return run;
    make(cursor,end);return parts.join('');
   });
   return '<a:p>'+(/^\s*<a:pPr\b/.test(split)?split.replace(/<a:pPr\b/,'<a:pPr rtl="0"'):'<a:pPr rtl="0"/>'+split)+'</a:p>';
  });
 });
}
// The read side: such a run has its paragraph's language again and joins the runs beside it that look the same.
const phraseRun=properties=>{const lang=attribute(properties,'lang');return lang!==undefined&&attribute(properties,'altLang')===lang&&rtlLanguage(lang);};
const joinPhrases=xml=>!/\saltLang="(?:he-IL|ar-SA)"/.test(xml)?xml:xml.replace(/<a:p>[\s\S]*?<\/a:p>/g,paragraph=>{
 const runs=[...paragraph.matchAll(/<a:rPr\b[^>]*>/g)].map(([properties])=>properties);
 if(attribute(paragraph.match(/<a:pPr\b[^>]*>/)?.[0]??'','rtl')!=='0'||!runs.some(phraseRun))return paragraph;
 const base=attribute(paragraph.match(/<a:endParaRPr\b[^>]*>/)?.[0]??'','lang')??runs.map(properties=>attribute(properties,'altLang')===undefined?attribute(properties,'lang'):undefined).find(Boolean)??'en-US';
 const restored=[];let last;
 const joined=paragraph.replace(/<a:r>(<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*[^/]>[\s\S]*?<\/a:rPr>)<a:t>([^<]*)<\/a:t><\/a:r>|<a:(?:br|fld)\b/g,(run,properties,text)=>{
  if(properties===undefined){last=undefined;return run;}
  const phrase=phraseRun(properties.match(/<a:rPr\b[^>]*>/)[0]),own=phrase?properties.replace(/\slang="[^"]*"/,' lang="'+base+'"').replace(/\saltLang="[^"]*"/,''):properties;
  if(last&&last.properties===own&&(phrase||last.phrase)){last.text+=text;last.phrase=phrase;return '';}
  last={properties:own,text,phrase};restored.push(last);
  return '\u0000'+(restored.length-1)+'\u0000';
 });
 return joined.replace(/\u0000(\d+)\u0000/g,(_,index)=>'<a:r>'+restored[index].properties+'<a:t>'+restored[index].text+'</a:t></a:r>').replace(/(<a:pPr\b[^>]*?)\srtl="0"/,'$1');
});

export function attachNativeLanguageTags(entries,slotGroups=new Map(),excludedNames=new Set()){
 const records=new Map();
 for(const path of Object.keys(entries).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p))){
  const xml=decoder.decode(entries[path]);
  for(const [shape]of xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)){
   const name=attribute(shape.match(/<p:cNvPr\b[^>]*>/)?.[0]??'','name');
   if(excludedNames.has(decode(name??'')))continue;
   const slots=slotGroups.get(decode(name??'')),slideIndex=Number(/slide(\d+)\.xml$/.exec(path)?.[1])-1;
   const validSlots=slots?.slideIndex===slideIndex&&slotOwnedName(decode(name??''))?slots.paragraphs:undefined;
   if(!ownedName(name??'')&&!validSlots?.length)continue;
   const paragraphs=[];
   for(const [index,match]of [...shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].entries()){
    const text=paragraphText(match[0]);
    const bases=[...new Set([...match[0].matchAll(/<a:rPr\b[^>]*>/g)].map(([p])=>pairBase(p)).filter(Boolean))];
    if(bases.length===1&&latinText(text))paragraphs.push({index,text,base:bases[0]});
   }
   if(paragraphs.length||validSlots?.length)records.set(name,{v:1,name:decode(name),paragraphs,...(validSlots?.length?{latinSlots:validSlots}:{})});
  }
 }
 attachTextTags(entries,records,NATIVE_LANGUAGE_TAG,'opfNativeLanguage','automatic native language');
}

// Return a read view only: existing native/provenance fingerprint checks must
// retain the original ZIP parts. A pair by itself never erases foreign language.
export function nativeLanguageReadView(entries,parseRelationships,report=()=>{},excludedNames=new Map()){
 const result=new Map(),paths=Object.keys(entries).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)),left=leftLanguage(entries,paths);
 for(const path of paths){
  const source=decoder.decode(entries[path]),xml=joinPhrases(withoutLineMarks(source)),rels=parseRelationships(entries,path);
  const normalized=xml.replace(/<p:(sp|graphicFrame)>[\s\S]*?<\/p:\1>/g,shape=>{
   if(partName(attribute(shape.match(/<p:cNvPr\b[^>]*>/)?.[0]??'','name')??''))return restorePart(shape,left);
   if(shape.startsWith('<p:graphicFrame>'))return shape;
   if(excludedNames.get(path)?.size&&excludedNames.get(path).has(parser.parse(shape)['p:sp']?.['p:nvSpPr']?.['p:cNvPr']?.name))return shape;
   const parsed=parser.parse(shape)['p:sp'],tags=[];
   for(const link of array(parsed?.['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])){
    const rel=rels.get(link['r:id']);
    if(rel?.type!==REL||rel.targetMode==='External'||!entries[rel.path])continue;
    try{tags.push(...array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag']).filter(t=>String(t.name).toUpperCase()===NATIVE_LANGUAGE_TAG));}catch{/* Unreadable records never authorize normalization. */}
   }
   const hasPair=[...shape.matchAll(/<a:rPr\b[^>]*>/g)].some(([p])=>pairBase(p));
   if(!tags.length){if(hasPair)report({code:'native-language-unowned',path,message:'Native English proofing with an alternate RTL language has no automatic-language ownership proof; its current language is retained.'});return shape;}
   try{
    if(tags.length!==1)throw Error('Duplicate automatic-language records.');
    const record=decodeTextTag(tags[0].val),name=parsed?.['p:nvSpPr']?.['p:cNvPr']?.name;
    if(record?.v!==1||record.name!==name||!Array.isArray(record.paragraphs)||record.paragraphs.length>1000||(!record.paragraphs.length&&!record.latinSlots?.length)||(record.paragraphs.length&&!ownedName(name??''))||(record.latinSlots!==undefined&&(!slotOwnedName(name??'')||!Array.isArray(record.latinSlots)||!record.latinSlots.length||record.latinSlots.length>1000)))throw Error('Invalid automatic-language identity.');
    const paragraphs=[...shape.matchAll(/<a:p>[\s\S]*?<\/a:p>/g)].map(m=>m[0]),seen=new Set();
    let generatedSpans=0;
    for(const group of record.latinSlots??[]){
     generatedSpans+=Array.isArray(group?.spans)?group.spans.length:1001;
     if(generatedSpans>1000)throw Error('Native Latin source span budget exceeded.');
    }
    for(const group of record.latinSlots??[]){
     if(!group||typeof group!=='object'||Object.keys(group).some(key=>!['index','count','hash','spans'].includes(key))||!Number.isSafeInteger(group.index)||group.index<0||group.index>=paragraphs.length||seen.has(group.index)||!Number.isSafeInteger(group.count)||group.count<2||group.count>10000||typeof group.hash!=='string'||!/^[0-9a-f]{14}$/.test(group.hash)||!Array.isArray(group.spans)||!group.spans.length||group.spans.length>1000)throw Error('Invalid native Latin source spans.');
     seen.add(group.index);
     const current=paragraphs[group.index],runs=[...current.matchAll(runPattern)];
     if(runs.length!==group.count||nativeLatinParagraphFingerprint(current,{name,index:group.index,count:group.count,spans:group.spans})!==group.hash)throw Error('Current native Latin span text, properties or structure changed.');
     const replacements=new Map();let lastEnd=0;
     for(const span of group.spans){
      if(!span||typeof span!=='object'||Object.keys(span).some(key=>!['start','count'].includes(key))||!Number.isSafeInteger(span.start)||!Number.isSafeInteger(span.count)||span.start<lastEnd||span.count<2||span.start+span.count>runs.length)throw Error('Invalid native Latin span boundary.');
      const members=runs.slice(span.start,span.start+span.count),style=nativeLatinMemberProperties(members[0][1]);
      if(members.some(run=>nativeLatinMemberProperties(run[1])!==style))throw Error('Current native Latin span styles differ.');
      replacements.set(span.start,{count:span.count,xml:'<a:r>'+members[0][1]+'<a:t>'+escapeXml(members.map(run=>decode(run[2])).join(''))+'</a:t></a:r>'});lastEnd=span.start+span.count;
     }
     let index=0,skipUntil=0;paragraphs[group.index]=current.replace(runPattern,whole=>{const position=index++;if(position<skipUntil)return '';const replacement=replacements.get(position);if(!replacement)return whole;skipUntil=position+replacement.count;return replacement.xml;});
    }
    seen.clear();
    for(const p of record.paragraphs){
     if(!Number.isSafeInteger(p.index)||p.index<0||p.index>=paragraphs.length||seen.has(p.index)||typeof p.text!=='string'||p.text.length>16000||!latinText(p.text)||!rtlLanguage(p.base))throw Error('Invalid automatic-language paragraph.');
     seen.add(p.index);
     const current=paragraphs[p.index];
     if(paragraphText(current)!==p.text||attribute(current.match(/<a:pPr\b[^>]*>/)?.[0]??'','rtl')!=='0'||![...current.matchAll(/<a:rPr\b[^>]*>/g)].some(([r])=>pairBase(r)===p.base))throw Error('Current text, direction or proofing language changed.');
     paragraphs[p.index]=current.replace(/<a:rPr\b[^>]*>/g,r=>pairBase(r)===p.base?r.replace(/\slang="en-US"/,' lang="'+p.base+'"').replace(/\saltLang="[^"]*"/,''):r);
    }
    let index=0;return shape.replace(/<a:p>[\s\S]*?<\/a:p>/g,()=>paragraphs[index++]);
   }catch(error){report({code:'native-language-reference-changed',path,message:error.message+' Current native proofing language is retained.'});return shape;}
  });
  if(normalized!==source)result.set(path,encoder.encode(normalized));
 }
 return result;
}
// This semantic marker owns no body content. It must not disable the ordinary
// rich reader as content-recovery tags do, even when its proof is stale.
export function onlyNativeLanguageTags(shape,relationships,entries){
 const links=array(shape?.['p:nvSpPr']?.['p:nvPr']?.['p:custDataLst']?.['p:tags']);
 return links.length>0&&links.every(link=>{
  const rel=relationships.get(link['r:id']);
  if(rel?.type!==REL||rel.targetMode==='External'||!entries[rel.path])return false;
  try{const tags=array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag']);return tags.length>0&&tags.every(t=>String(t.name).toUpperCase()===NATIVE_LANGUAGE_TAG);}catch{return false;}
 });
}
