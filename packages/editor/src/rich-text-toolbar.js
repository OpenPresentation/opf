import {richTextContent, formatRichTextRange, replaceRichTextRange} from './rich-text.js';
import { isAuthoringColorRef } from './color-authoring.js';
import { richNodeMap } from './text-pointer.js';
import { slideLinkOptions } from './slide-link-options.js';

/** Native SVG selection stays on the exact rendered glyphs; no HTML reflow. */
export function createRichTextToolbar(root, {editor, report, beforeChange, onProperties, onTyping, validateChange, onChange}) {
  const doc = root.ownerDocument, win = doc.defaultView;
  const toolbar = doc.createElement('div');
  toolbar.className = 'opf-rich-toolbar';
  toolbar.setAttribute('role','toolbar'); toolbar.setAttribute('aria-label','Text formatting');
  toolbar.style.cssText = 'position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);display:flex;flex-wrap:wrap;gap:5px;align-items:center;padding:8px;border:1px solid #d5cde5;border-radius:8px;background:#fff;color:#332e40;box-shadow:0 4px 20px #28203922;z-index:5;font:12px/1.4 system-ui;pointer-events:auto';
  root.append(toolbar);
  let selected = null, restoring = false;
  const buttons = new Map();
  const hide = () => {selected = null; toolbar.style.display = 'none';};
  const button = (label, action) => {
    const node = doc.createElement('button'); node.type='button'; node.textContent=label;
    node.style.cssText='padding:4px 7px;border:1px solid #ded8e8;border-radius:4px;background:#faf9fc;color:inherit;cursor:pointer';
    node.addEventListener('mousedown',event=>event.preventDefault());
    node.onclick=()=>{try {action();} catch(error) {report(error);}};
    toolbar.append(node); return node;
  };
  function currentRuns() {
    if (!selected) return [];
    const value=editor.get(selected.path), result=[];let offset=0;
    for (const run of typeof value==='string'?[value]:value) {
      const text=typeof run==='string'?run:run.text;
      if (offset<selected.end && offset+text.length>selected.start) result.push(typeof run==='string'?{}:run);
      offset+=text.length;
    }
    return result;
  }
  function common(key) {
    const values=currentRuns().map(run=>run[key]);
    return values.length && values.every(value=>value===values[0]) ? values[0] : undefined;
  }
  function sync() {
    if (!selected) return;
    toolbar.style.display='flex';
    for (const [key,node] of buttons) {
      const values=currentRuns().map(run=>!!run[key]), mixed=values.some(Boolean)&&!values.every(Boolean);
      node.setAttribute('aria-pressed',mixed?'mixed':String(values.every(Boolean)));
      node.style.background=values.every(Boolean)?'#eae4fa':'#faf9fc';
    }
    color.value=common('color')??'';size.value=common('fontSize')??'';
    family.value=common('fontFamily')??'';link.value=common('link')??'';fillSlidePicker();
    weight.value=String(common('fontWeight')??'');letterSpacing.value=common('letterSpacing')??'';caps.value=common('caps')??'';
    replacement.value=richTextContent(editor.get(selected.path)).slice(selected.start,selected.end);
    status.textContent=`${selected.end-selected.start} characters selected`;
  }
  function restore() {
    if (!selected) return;
    const nodes=[...root.querySelectorAll('text[data-opf-text-start],tspan[data-opf-text-start]')].filter(node=>node.closest('[data-opf-path]')?.getAttribute('data-opf-path')===selected.path);
    const a=nodes.find(node=>+node.dataset.opfTextStart<=selected.start&&+node.dataset.opfTextEnd>selected.start);
    const b=nodes.findLast(node=>+node.dataset.opfTextStart<selected.end&&+node.dataset.opfTextEnd>=selected.end);
    if (!a?.firstChild || !b?.firstChild) return;
    const range=doc.createRange(); const source=richTextContent(editor.get(selected.path));
    range.setStart(a.firstChild,richNodeMap(a,source).indexAt(selected.start));range.setEnd(b.firstChild,richNodeMap(b,source).indexAt(selected.end-1)+1);
    const selection=win.getSelection(); selection.removeAllRanges();selection.addRange(range);
  }
  function apply(format, text) {
    if (!selected) return;
    const snapshot=selected;
    if (JSON.stringify(editor.get(snapshot.path))!==snapshot.base) {hide();throw new Error('The text changed elsewhere. Select it again before formatting.');}
    if (beforeChange && !beforeChange()) return;
    if (JSON.stringify(editor.get(snapshot.path))!==snapshot.base) {hide();throw new Error("Finish the active edit, then select text again.");}
    const value=editor.get(snapshot.path);
    const next=text===undefined ? formatRichTextRange(value,snapshot.start,snapshot.end,format) : replaceRichTextRange(value,snapshot.start,snapshot.end,text);
    validateChange?.(snapshot.path,next);
    restoring=true;
    try {
      editor.set(snapshot.path,next,{source:'canvas-rich-text',rejectInvalid:true});
      selected={...snapshot,base:JSON.stringify(editor.get(snapshot.path)),end:text===undefined?snapshot.end:snapshot.start+text.length};
      if(selected.end===selected.start) hide();else {restore();sync();}
      onChange?.(snapshot.path);
    } finally {restoring=false;}
  }
  for(const [key,label] of [['bold','Bold'],['italic','Italic'],['underline','Underline'],['strikethrough','Strike'],['superscript','Superscript'],['subscript','Subscript'],['code','Code']])
    buttons.set(key,button(label,()=>apply({[key]:!currentRuns().every(run=>!!run[key])})));
  function field(label,type='text') {
    const input=doc.createElement('input');input.type=type;input.setAttribute('aria-label',label);input.placeholder=label;
    input.style.cssText='width:90px;min-width:0;padding:4px 6px;border:1px solid #ded8e8;border-radius:4px;background:white;color:inherit;font:inherit';
    input.onkeydown=event=>{if(event.key==='Enter') {event.preventDefault();input.dispatchEvent(new win.Event('change'));}};
    toolbar.append(input);return input;
  }
  const color=field('Text color');
  color.onchange=()=>{try {if(color.value&&!isAuthoringColorRef(color.value))throw new Error('Use a hex color, scheme slot or role, or var:<id> (for example #2563eb, accent2, text, or var:risk).');apply({color:color.value||null});}catch(error){report(error);}};
  const size=field('Font size (pt)','number');size.min='0.1';size.step='0.5';size.style.width='80px';
  size.onchange=()=>{try{apply({fontSize:size.value?Number(size.value):null});}catch(error){report(error);}};
  const family=field('Font family');family.onchange=()=>{try{apply({fontFamily:family.value||null});}catch(error){report(error);}};
  // FR-13: fontWeight, capitals and letterSpacing of the selection.
  function choice(label,options) {
    const select=doc.createElement('select');select.setAttribute('aria-label',label);
    select.style.cssText='max-width:110px;padding:4px 6px;border:1px solid #ded8e8;border-radius:4px;background:white;color:inherit;font:inherit';
    for(const [value,text] of [['',label],...options]){const option=doc.createElement('option');option.value=value;option.textContent=text;select.append(option);}
    toolbar.append(select);return select;
  }
  const weight=choice('Weight',[100,200,300,400,500,600,700,800,900].map(value=>[String(value),String(value)]));
  weight.onchange=()=>{try{apply({fontWeight:weight.value?Number(weight.value):null});}catch(error){report(error);}};
  const caps=choice('Capitals',[['all','All capitals'],['small','Small capitals'],['none','As written']]);
  caps.onchange=()=>{try{apply({caps:caps.value||null});}catch(error){report(error);}};
  const letterSpacing=field('Letter spacing (em)','number');letterSpacing.min='-0.1';letterSpacing.max='0.5';letterSpacing.step='0.01';letterSpacing.style.width='80px';
  letterSpacing.onchange=()=>{try{const value=letterSpacing.value===''?null:Number(letterSpacing.value);if(value!==null&&!(value>=-0.1&&value<=0.5))throw new Error('Use a letterSpacing from -0.1 to 0.5 em.');apply({letterSpacing:value});}catch(error){report(error);}};
  const link=field('Link URL');link.onchange=()=>{try{if(link.value&&!/^(https?:\/\/|mailto:|tel:|slide:)\S+$/.test(link.value))throw new Error('Use an HTTP, HTTPS, mailto or tel link, or slide:<id>, without spaces.');apply({link:link.value||null});}catch(error){report(error);}};
  // FR-03: a slide picker beside the URL field; choosing a slide links the selection to `slide:<id>` (a slide needs an id to be named).
  const slidePick=doc.createElement('select');slidePick.setAttribute('aria-label','Link to a slide');slidePick.style.cssText='max-width:130px;padding:4px 6px;border:1px solid #ded8e8;border-radius:4px;background:white;color:inherit;font:inherit';
  toolbar.append(slidePick);
  const fillSlidePicker=()=>{
    slidePick.replaceChildren();
    const none=doc.createElement('option');none.value='';none.textContent='Link to slide…';slidePick.append(none);
    for(const entry of slideLinkOptions(editor.presentation)){const option=doc.createElement('option');option.value=entry.value;option.textContent=entry.label;if(entry.disabled){option.disabled=true;option.title=entry.title;}slidePick.append(option);}
    const current=common('link');slidePick.value=typeof current==='string'&&[...slidePick.options].some(option=>option.value===current)?current:'';
  };
  slidePick.onchange=()=>{try{if(slidePick.value){link.value=slidePick.value;apply({link:slidePick.value});}}catch(error){report(error);}};
  const language=field('Language tag');language.style.width='80px';
  language.onchange=()=>{try{if(language.value&&!/^[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*$/.test(language.value))throw new Error('Use a BCP-47 language tag such as fr-FR or ja-JP.');apply({language:language.value||null});}catch(error){report(error);}};
  const replacement=field('Selected text');replacement.style.width='160px';
  replacement.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();try{apply(null,replacement.value);}catch(error){report(error);}}};
  button('Replace text',()=>apply(null,replacement.value));
  button('Reset style',()=>apply(Object.fromEntries(['bold','italic','underline','strikethrough','superscript','subscript','code','color','fontSize','fontFamily','link','language','fontWeight','letterSpacing','caps'].map(key=>[key,null]))));
  button('Edit text',()=>{const path=selected?.path;hide();if(path)onTyping?.(path);});
  button('Edit runs',()=>{const path=selected?.path;hide();if(path)onProperties?.(path);});
  button('Done',()=>{hide();win.getSelection()?.removeAllRanges();});
  const status=doc.createElement('span');status.style.fontSize='11px';toolbar.append(status);
  toolbar.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();hide();}
    if(event.target.tagName==='BUTTON'&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
      const controls=[...toolbar.querySelectorAll('button,input')],index=controls.indexOf(event.target);
      const next=event.key==='Home'?0:event.key==='End'?controls.length-1:(index+(event.key==='ArrowRight'?1:-1)+controls.length)%controls.length;
      event.preventDefault();controls[next].focus();
    }});
  function endpoint(node,offset) {
    if(node?.nodeType!==3) return null;
    const element=node.parentElement?.closest('text[data-opf-text-start],tspan[data-opf-text-start]');
    if(!element||!root.contains(element)||element.closest('[data-opf-code-role]'))return null;
    const path=element.closest('[data-opf-path]')?.getAttribute('data-opf-path'),value=path&&editor.get(path);
    return {path,offset:richNodeMap(element,typeof value==='string'||Array.isArray(value)?richTextContent(value):'').sourceAt(offset)};
  }
  function selectionChanged() {
    if(restoring||toolbar.contains(doc.activeElement))return;
    const selection=win.getSelection();
    if(!selection?.rangeCount||selection.isCollapsed){hide();return;}
    const range=selection.getRangeAt(0),a=endpoint(range.startContainer,range.startOffset),b=endpoint(range.endContainer,range.endOffset);
    if(!a||!b||a.path!==b.path||a.offset>=b.offset){hide();return;}
    selected={path:a.path,start:a.offset,end:b.offset,base:JSON.stringify(editor.get(a.path))};sync();
  }
  doc.addEventListener('selectionchange',selectionChanged);
  const unsubscribe=editor.subscribe(()=>{if(!restoring)hide();});
  hide();
  function selectRange(path,start,end) {
    const value=editor.get(path);if(!Array.isArray(value)||start>=end)return false;
    selected={path,start,end,base:JSON.stringify(value)};restore();sync();return true;
  }
  return {hide,selectRange,selectAll(path) {
    const value=editor.get(path);if(!Array.isArray(value))return false;
    const end=richTextContent(value).length;if(!end)return false;
    selected={path,start:0,end,base:JSON.stringify(value)};restore();sync();return true;
  },destroy(){doc.removeEventListener('selectionchange',selectionChanged);unsubscribe();toolbar.remove();}};
}
