import {CHIP_STYLE, LINE, isLightColor} from './canvas-look.js';
import {richTextContent, updateRichTextInput} from './rich-text.js';
import {textInputMap} from './text-input.js';
import {richNodeMap} from './text-pointer.js';

/** Native input owns keyboard/IME; caret and selection use the canonical SVG glyphs. */
export function createRichTextInput(root, overlay, {path, value, getTarget, onInput, onCommit, onCancel, onFormat, onError, selectAll=true}) {
  const doc=root.ownerDocument, win=doc.defaultView;
  const input=doc.createElement('textarea'), marks=doc.createElement('div'), actions=doc.createElement('div');
  input.className='opf-rich-input';input.value=richTextContent(value);
  input.setAttribute('aria-label','Edit rich text inline');input.spellcheck=true;
  input.style.cssText='position:absolute;width:1px;padding:0;border:0;opacity:0;pointer-events:none;resize:none;overflow:hidden;z-index:3';
  marks.className='opf-rich-selection';marks.setAttribute('aria-hidden','true');marks.style.cssText='position:absolute;inset:0;pointer-events:none';
  actions.style.cssText='position:absolute;bottom:8px;left:8px;display:flex;gap:6px;pointer-events:auto;z-index:4';
  for(const [label,action] of [['Format selection',()=>{const map=currentMap();onFormat(map.toSource(input.selectionStart),map.toSource(input.selectionEnd));}],['Done',onCommit]]) {
    const button=doc.createElement('button');button.type='button';button.textContent=label;
    button.style.cssText=CHIP_STYLE;
    button.onmousedown=event=>event.preventDefault();button.onclick=action;actions.append(button);
  }
  overlay.append(marks,input,actions);
  let current=structuredClone(value), composing=false, change=null, anchor=null, disposed=false, emptyAnchor=null, lastDown=null;
  let history=[{value:structuredClone(current),start:0,end:input.value.length}], historyIndex=0, compositionBase=null;
  const currentMap=()=>textInputMap(richTextContent(current));
  function remember() {
    history.splice(historyIndex+1);history.push({value:structuredClone(current),start:input.selectionStart,end:input.selectionEnd});historyIndex++;
  }
  function fragments() { return [...(getTarget(path())?.querySelectorAll('text[data-opf-text-start],tspan[data-opf-text-start]')??[])]; }
  // Safari gives a Range inside SVG text its left and right edges but puts it at the top of the slide (opf#930); the letter's own extent
  // has the height and the vertical place in every browser. Turned text keeps the Range, whose box covers all its letters.
  function rect(node,start,end) {
    const range=doc.createRange();range.setStart(node.firstChild,start);range.setEnd(node.firstChild,end);
    const box=range.getBoundingClientRect(),matrix=node.getScreenCTM?.();
    if(!matrix||matrix.b||matrix.c)return box;
    let letter;try{letter=node.getExtentOfChar(start);}catch{return box;}
    if(!letter.height)return box;
    const edges=[letter.y,letter.y+letter.height].map(y=>new win.DOMPoint(letter.x,y).matrixTransform(matrix).y),top=Math.min(...edges);
    return {left:box.left,right:box.right,width:box.width,top,bottom:Math.max(...edges),height:Math.abs(edges[1]-edges[0])};
  }
  function boundaries() {
    // A rich quote draws its quotation marks inside its first and last run (FA-10): they sit just outside the text, so their offsets clamp to its ends.
    const result=[],source=richTextContent(current),total=source.length,clampOffset=offset=>Math.max(0,Math.min(total,offset));
    for(const node of fragments()) {
      if(!node.firstChild)continue;
      const map=richNodeMap(node,source),text=node.textContent;
      for(const part of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text)) {
        if(map.marked(part.index))continue;
        const box=rect(node,part.index,part.index+part.segment.length),rtl=win.getComputedStyle(node).direction==='rtl';
        result.push({offset:clampOffset(map.sourceAt(part.index)),x:rtl?box.right:box.left,y:box.top,height:box.height,node});
        result.push({offset:clampOffset(map.sourceAt(part.index+part.segment.length-1)+1),x:rtl?box.left:box.right,y:box.top,height:box.height,node});
      }
    }
    const target=getTarget(path()),matrix=target?.getScreenCTM();
    if(matrix)for(const line of JSON.parse(target.dataset.opfRichLines??'[]')) {
      if(line.start!==line.end)continue;
      const point=new win.DOMPoint(line.x,line.y).matrixTransform(matrix);
      result.push({offset:line.start,x:point.x,y:point.y,height:line.height*Math.hypot(matrix.c,matrix.d)});
    }
    return result;
  }
  function update() {
    if(disposed)return;marks.replaceChildren();
    marks.toggleAttribute('data-opf-on-dark',isLightColor(getTarget(path)?.querySelector('text')?.getAttribute('fill')));
    const source=richTextContent(current),map=currentMap(),origin=root.getBoundingClientRect(),start=map.toSource(input.selectionStart),end=map.toSource(input.selectionEnd);
    const append=(box,caret=false)=>{
      const mark=doc.createElement('div');mark.className=caret?'opf-rich-caret':'opf-rich-range';
      mark.style.cssText=`position:absolute;left:${box.left-origin.left}px;top:${box.top-origin.top}px;width:${caret?1.5:box.width}px;height:${Math.max(12,box.height)}px;background:${caret?(box.color??LINE):`color-mix(in srgb,${LINE} 26%,transparent)`}`;
      marks.append(mark);
    };
    if(start!==end)for(const node of fragments()) {
      const from=Math.max(start,Number(node.dataset.opfTextStart)),to=Math.min(end,Number(node.dataset.opfTextEnd));
      if(from>=to||!node.firstChild)continue;
      const map=richNodeMap(node,source),a=map.indexAt(from),b=map.indexAt(to-1)+1;
      if(a<b)append(rect(node,a,b));
    }
    const points=boundaries();
    if(points.length)emptyAnchor=points[0];
    const offset=input.selectionDirection==='backward'?start:end;
    // Prefer the beginning of the next fragment at wrapped line boundaries.
    const point=points.findLast(p=>p.offset===offset)??points.reduce((best,p)=>!best||Math.abs(p.offset-offset)<Math.abs(best.offset-offset)?p:best,null);
    const target=emptyAnchor?{left:emptyAnchor.x,top:emptyAnchor.y,width:1,height:emptyAnchor.height}:getTarget(path())?.getBoundingClientRect();
    const box=point?{left:point.x,top:point.y,width:1,height:point.height,color:point.node?win.getComputedStyle(point.node).fill:undefined}:target;
    if(box) {
      if(start===end)append(box,true);
      input.style.left=`${box.left-origin.left}px`;input.style.top=`${box.top-origin.top}px`;input.style.height=`${Math.max(20,box.height)}px`;
      if(point?.node)input.style.font=win.getComputedStyle(point.node).font;
    }
  }
  function nearest(event) {
    return boundaries().reduce((best,p)=>{
      const vertical=Math.max(p.y-event.clientY,0,event.clientY-p.y-p.height);
      const distance=vertical*vertical*100+Math.pow(p.x-event.clientX,2);
      return !best||distance<best.distance?{...p,distance}:best;
    },null)?.offset??0;
  }
  // The pointer never reaches the hidden input, so double/triple click (word/paragraph) are counted here.
  function selectUnit(offset,count) {
    const text=input.value,at=Math.max(0,Math.min(text.length,offset));
    let a=at,b=at;
    if(count>=3){a=at>0?text.lastIndexOf('\n',at-1)+1:0;b=text.indexOf('\n',at);if(b<0)b=text.length;}
    else {
      const parts=[...new Intl.Segmenter(undefined,{granularity:'word'}).segment(text)],hit=parts.find(p=>p.index<=at&&at<p.index+p.segment.length)??parts.at(-1);
      if(hit){a=hit.index;b=hit.index+hit.segment.length;}
    }
    input.setSelectionRange(a,b,'forward');
  }
  function pointerDown(event,entry=false) {
    if(!entry&&(event.button!==0||!getTarget(path())?.contains(event.target)))return;
    event.preventDefault();event.stopPropagation();
    const map=currentMap(),repeat=!entry&&!event.shiftKey&&lastDown&&event.timeStamp-lastDown.time<500&&Math.hypot(event.clientX-lastDown.x,event.clientY-lastDown.y)<5;
    const count=repeat?lastDown.count+1:1;lastDown={time:event.timeStamp,x:event.clientX,y:event.clientY,count};
    anchor=event.shiftKey&&!entry?map.toSource(input.selectionStart):nearest(event);input.focus({preventScroll:true});
    const end=nearest(event);
    if(count>1){anchor=null;selectUnit(map.toInput(end),count);update();return;}
    input.setSelectionRange(map.toInput(Math.min(anchor,end)),map.toInput(Math.max(anchor,end)),end<anchor?'backward':'forward');
    // A press keeps extending the range while it moves; a completed click (entry from a tap or double-click) does not.
    if(event.buttons&&Number.isInteger(event.pointerId))root.setPointerCapture(event.pointerId);else anchor=null;
    update();
  }
  function pointerMove(event) {
    if(anchor===null)return;event.preventDefault();const end=nearest(event),map=currentMap();
    input.setSelectionRange(map.toInput(Math.min(anchor,end)),map.toInput(Math.max(anchor,end)),end<anchor?'backward':'forward');update();
  }
  function pointerUp(event) {if(anchor!==null){anchor=null;if(root.hasPointerCapture(event.pointerId))root.releasePointerCapture(event.pointerId);}}
  function undo(direction) {
    const next=historyIndex+direction;if(next<0||next>=history.length)return;
    historyIndex=next;const saved=history[next];current=structuredClone(saved.value);input.value=richTextContent(current);
    input.setSelectionRange(saved.start,saved.end);onInput(current);update();
  }
  input.addEventListener('beforeinput',event=>{
    if(event.inputType==='historyUndo'||event.inputType==='historyRedo'){event.preventDefault();undo(event.inputType==='historyUndo'?-1:1);return;}
    change={start:input.selectionStart,end:input.selectionEnd,inputType:event.inputType};
    if(!composing){history[historyIndex].start=input.selectionStart;history[historyIndex].end=input.selectionEnd;}
  });
  input.addEventListener('input',()=>{
    try{current=updateRichTextInput(current,input.value,change);change=null;if(!composing)remember();onInput(current);update();}
    catch(error){input.value=richTextContent(current);change=null;onError(error);}
  });
  input.addEventListener('compositionstart',()=>{composing=true;compositionBase=JSON.stringify(current);});
  input.addEventListener('compositionend',()=>{composing=false;if(JSON.stringify(current)!==compositionBase)remember();onInput(current);update();});
  input.addEventListener('keydown',event=>{
    if(event.isComposing||composing)return;
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='z'){event.preventDefault();event.stopPropagation();undo(event.shiftKey?1:-1);}
    else if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onCancel();}
    else if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();onCommit();}
  });
  input.addEventListener('select',update);input.addEventListener('keyup',update);
  input.addEventListener('blur',()=>{if(!disposed&&!composing)onCommit();});
  root.addEventListener('pointerdown',pointerDown,true);root.addEventListener('pointermove',pointerMove);root.addEventListener('pointerup',pointerUp);root.addEventListener('pointercancel',pointerUp);
  input.focus({preventScroll:true});if(selectAll)input.select();update();
  return {input,update,pointerStart:event=>pointerDown(event,true),get value(){return structuredClone(current);},get composing(){return composing;},destroy(){disposed=true;root.removeEventListener('pointerdown',pointerDown,true);root.removeEventListener('pointermove',pointerMove);root.removeEventListener('pointerup',pointerUp);root.removeEventListener('pointercancel',pointerUp);marks.remove();input.remove();actions.remove();}};
}
