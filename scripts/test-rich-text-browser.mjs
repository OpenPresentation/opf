import {createCanvasEditor} from '../packages/editor/src/canvas.js';
import {createEditorSession} from '../packages/editor/src/index.js';
import {loadFonts} from '../packages/render/src/fonts-browser.js';
import {richTextContent} from '../packages/editor/src/rich-text.js';
const out=document.querySelector('#results'),host=document.querySelector('#canvas');let checks=0;
const check=(condition,message)=>{if(!condition)throw new Error(message);out.textContent+=`PASS ${message}\n`;checks++;};
const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const text=[{text:'Select these words to format them. ',fontSize:30}, {text:'Keep this link',bold:true,link:'https://example.org',fontSize:30},' and the final sentence.'];
// The slide's own variant keeps it on the deck's plain surface: its body is one short message, which LH-164 would otherwise draw on the
// accent surface, where a run color that does not read 4.5:1 (this file's #2563eb on the blue accent) is drawn in its legible tint.
const original={design:{fontScheme:'roboto'},slides:[{title:'Rich text, on the slide',text,notes:'Keep these notes',design:{variant:'light1'}},{title:'A plain field',metric:{value:42,unit:'ms',label:'Median latency'}}]};
const fonts=await loadFonts({faces:(await fetch('./fonts.json').then(r=>r.json())).filter(f=>['Roboto','Roboto Mono'].includes(f.family)&&[400,700].includes(f.weight)).map(f=>({...f,data:Uint8Array.from(atob(f.dataUrl.split(',')[1]),c=>c.charCodeAt(0))}))});
const estimated=new URLSearchParams(location.search).has('estimated')||location.pathname.includes('rich-text-estimated');
const canvasFonts=estimated?{}:{fonts};
const editor=createEditorSession(original,{rejectInvalid:true});let errors=[], commits=0;
const canvas=createCanvasEditor(host,{editor,...canvasFonts,onCommit:()=>commits++,onError:error=>errors.push(error.message)});
const button=name=>[...host.querySelectorAll('.opf-rich-toolbar button')].find(b=>b.textContent===name);
const input=name=>host.querySelector(`.opf-rich-toolbar input[aria-label="${name}"]`);
const nodes=()=>[...host.querySelectorAll('text[data-opf-text-start],tspan[data-opf-text-start]')];
async function select(start,end,reverse=false) {
 const a=nodes().find(n=>+n.dataset.opfTextStart<=start&&+n.dataset.opfTextEnd>start),b=nodes().findLast(n=>+n.dataset.opfTextStart<end&&+n.dataset.opfTextEnd>=end);
 const selection=window.getSelection();selection.removeAllRanges();
 if(reverse)selection.setBaseAndExtent(b.firstChild,end-Number(b.dataset.opfTextStart),a.firstChild,start-Number(a.dataset.opfTextStart));
 else{const range=document.createRange();range.setStart(a.firstChild,start-Number(a.dataset.opfTextStart));range.setEnd(b.firstChild,end-Number(b.dataset.opfTextStart));selection.addRange(range);}
 await paint();
}
// The drawn fill of every traced fragment, and the fragments inside or wholly outside a source range.
const fills=()=>nodes().map(n=>({start:+n.dataset.opfTextStart,end:+n.dataset.opfTextEnd,fill:n.getAttribute('fill')}));
const fillAt=(drawn,offset)=>drawn.find(part=>part.start<=offset&&offset<part.end)?.fill;
const inRange=(start,end)=>nodes().filter(n=>+n.dataset.opfTextStart>=start&&+n.dataset.opfTextEnd<=end);
const outOfRange=(start,end)=>nodes().filter(n=>+n.dataset.opfTextEnd<=start||+n.dataset.opfTextStart>=end);
function change(name,value){const node=input(name);node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}));}
try {
 await canvas.ready;
 check(nodes().length>2,'rich fragments expose source offsets');
 for(const node of nodes())check(node.textContent===richTextContent(text).slice(+node.dataset.opfTextStart,+node.dataset.opfTextEnd),'fragment trace matches source text');
 await select(7,18);check(button('Bold')&&host.querySelector('.opf-rich-toolbar').style.display==='flex','native SVG selection opens formatting controls');
 button('Bold').click();check(editor.get('slides.0.text').some(r=>r.text==='these words'&&r.bold),'selection formatting splits the selected run');
 check(editor.get('slides.0.text').some(r=>r.link==='https://example.org'&&r.bold),'formatting preserves the other linked run');
 check(window.getSelection().toString()==='these words','selection restored after the shared renderer reflows');
 check(editor.get('slides.0.notes')==='Keep these notes','unrelated metadata preserved');
 button('Italic').click();check(editor.get('slides.0.text').some(r=>r.text==='these words'&&r.bold&&r.italic),'repeated style changes retain the same range');
 editor.undo();check(editor.get('slides.0.text').some(r=>r.text==='these words'&&r.bold&&!r.italic),'one undo removes one formatting action');
 editor.undo();check(JSON.stringify(editor.get('slides.0.text'))===JSON.stringify(text),'undo restores original run boundaries');
 await select(7,40,true);let drawnBefore=fills();change('Text color','#2563eb');check(inRange(7,40).every(n=>n.getAttribute('fill')==='#2563eb')&&outOfRange(7,40).every(n=>n.getAttribute('fill')===fillAt(drawnBefore,+n.dataset.opfTextStart)),'reverse cross-run selection colors only the range');
 change('Font size (pt)','24');check(editor.get('slides.0.text').filter(r=>r.color==='#2563eb').every(r=>r.fontSize===24),'point size applies to all selected runs');
 change('Link URL','javascript:alert(1)');check(errors.at(-1)?.includes('HTTP'),'unsafe link entry rejected');errors=[];
 if(!estimated){const beforeMissingFont=JSON.stringify(editor.presentation);change('Font family','Definitely Missing OPF Test Font');check(JSON.stringify(editor.presentation)===beforeMissingFont&&errors.at(-1)?.includes('font'),'missing font fails before changing the document');errors=[];}
 change('Link URL','https://openpresentation.org');check(editor.get('slides.0.text').some(r=>r.link==='https://openpresentation.org'),'safe hyperlink stored');
 input('Selected text').value='replacement';button('Replace text').click();check(richTextContent(editor.get('slides.0.text'))===richTextContent(text).slice(0,7)+'replacement'+richTextContent(text).slice(40),'selected text replacement preserves the suffix');
 button('Superscript').click();check(editor.get('slides.0.text').some(r=>r.text==='replacement'&&r.superscript&&!r.subscript),'superscript uses exclusive script state');
 button('Subscript').click();check(editor.get('slides.0.text').some(r=>r.text==='replacement'&&r.subscript&&!r.superscript),'subscript clears superscript');
 button('Reset style').click();check(editor.get('slides.0.text').some(r=>r.text==='replacement'&&!r.fontSize&&!r.link&&!r.subscript),'reset removes selected overrides');
 editor.set('slides.0.text',text);canvas.beginEdit('slides.0.text');check(host.querySelector('.opf-rich-input')?.value===richTextContent(text),'keyboard entry opens native rich typing');
 [...host.querySelectorAll('button')].find(b=>b.textContent==='Format selection').click();
 button('Edit runs').click();check(!!host.querySelector('form[aria-label="Content properties"]'),'structured run editor remains accessible');canvas.cancel();
 await select(0,6);editor.set('slides.0.text',['External edit']);check(host.querySelector('.opf-rich-toolbar').style.display==='none','external edits invalidate stale formatting selection');
 editor.set('slides.0.text','Plain text');canvas.beginEdit('slides.0.text');
 const format=[...host.querySelectorAll('button')].find(b=>b.textContent==='Format text');check(!!format,'plain text exposes the formatting entry');format.click();button('Bold').click();
 check(editor.get('slides.0.text').some(r=>r.text==='Plain text'&&r.bold),'plain text can become formatted runs on the canvas');
 // FA-10: titles accept string | TextRun[], so a plain title offers the rich conversion the schema allows.
 canvas.beginEdit('slides.0.title');check([...host.querySelectorAll('button')].some(b=>b.textContent==='Format text'),'a plain title offers the rich conversion its schema allows');canvas.cancel();
 // FA-18: metric.unit is a plain string in the schema, so editing it on the canvas never offers the rich conversion; metric.label takes runs.
 canvas.setSlide(1);await paint();canvas.beginEdit('slides.1.metric.label');check(canvas.slideIndex===1,'the metric slide is showing');
 check([...host.querySelectorAll('button')].some(b=>b.textContent==='Format text'),'a metric label offers the rich conversion its schema allows');canvas.cancel();
 canvas.beginEdit('slides.1.metric.unit');check(!!host.querySelector('.opf-inline-input'),'a string-only field (metric unit) opens a plain input');
 check(![...host.querySelectorAll('button')].some(b=>b.textContent==='Format text'),'a string-only field (metric unit) offers no rich conversion');canvas.cancel();canvas.setSlide(0);await paint();
 editor.set('slides.0.text',[{text:'Hello ',bold:true},{text:'world',italic:true}]);
 canvas.beginEdit('slides.0.text');
 let native=host.querySelector('.opf-rich-input');
 const type=async(start,end,replacement,inputType='insertText')=>{
   native.setSelectionRange(start,end);
   native.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType,data:replacement}));
   native.setRangeText(replacement,start,end,'end');
   native.dispatchEvent(new InputEvent('input',{bubbles:true,inputType,data:replacement}));await paint();
 };
 await type(6,6,'brave ');
 check(richTextContent(editor.get('slides.0.text'))==='Hello world','rich typing remains an isolated draft');
 check(host.querySelector('.opf-canvas-preview').textContent.includes('brave'),'rich typing renders a live draft');
 check(!!host.querySelector('.opf-rich-caret'),'collapsed native selection has an SVG-aligned caret');
 native.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));await paint();
 check(native.value==='Hello world','draft undo restores text before typing');
 native.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}));await paint();
 check(native.value==='Hello brave world','draft redo restores typed text');
 editor.set('slides.0.notes','Concurrent notes');await paint();
 check(canvas.commit()&&richTextContent(editor.get('slides.0.text'))==='Hello brave world','rich typing commits with an unrelated concurrent edit');
 check(editor.get('slides.0.text')[0].bold&&editor.get('slides.0.text')[1].italic,'typing preserves mixed styles');
 editor.undo();check(richTextContent(editor.get('slides.0.text'))==='Hello world'&&editor.get('slides.0.notes')==='Concurrent notes','one session undo restores rich text and preserves unrelated edits');
 canvas.beginEdit('slides.0.text');native=host.querySelector('.opf-rich-input');await type(0,5,'Changed');canvas.cancel();
 check(richTextContent(editor.get('slides.0.text'))==='Hello world','cancel discards rich typing');
 canvas.beginEdit('slides.0.text');native=host.querySelector('.opf-rich-input');await type(0,5,'Changed');
 editor.set('slides.0.text',[{text:'Newer external text',underline:true}]);await paint();
 check(!host.querySelector('.opf-rich-input')&&richTextContent(editor.get('slides.0.text'))==='Newer external text','same-field concurrent edit cancels rich typing');errors=[];
 editor.set('slides.0.text',[{text:'Hello ',bold:true},{text:'world',italic:true}]);canvas.beginEdit('slides.0.text');native=host.querySelector('.opf-rich-input');
 native.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));await type(6,11,'café','insertCompositionText');
 check(canvas.commit()===false,'IME composition cannot commit midway');
 native.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'café'}));await paint();
 check(canvas.commit()&&richTextContent(editor.get('slides.0.text'))==='Hello café','composition commits intact after completion');
 canvas.beginEdit('slides.0.text');native=host.querySelector('.opf-rich-input');await type(0,native.value.length,'','deleteContentBackward');
 check(!!host.querySelector('.opf-rich-caret'),'empty rich text keeps a visible insertion caret');
 await type(0,0,'\n\n');
 const blankLines=JSON.parse(host.querySelector('[data-opf-rich-lines]').dataset.opfRichLines);
 const blankCaret=host.querySelector('.opf-rich-caret').getBoundingClientRect();
 const svg=host.querySelector('svg'),matrix=svg.getScreenCTM();
 const expected=new DOMPoint(blankLines.at(-1).x,blankLines.at(-1).y).matrixTransform(matrix);
 check(Math.abs(blankCaret.top-expected.y)<1,'trailing blank lines place the caret on their measured line');
 await type(0,native.value.length,'','deleteContentBackward');
 await type(0,0,'Again');check(canvas.commit()&&editor.get('slides.0.text')[0].bold,'deleting and retyping all text preserves insertion style');
 canvas.beginEdit('slides.0.text');canvas.cancel();
 check(commits>0,'formatting notifies canvas commit callbacks');check(host.querySelector('[role="status"]').hidden,'successful edits clear prior formatting errors');
 check(errors.length===0,'no unexpected canvas errors');
 canvas.destroy();check(!host.children.length,'destroy cleans up canvas and toolbar');
 // LH-164: without its own variant the slide's one short message takes the accent surface. The document keeps the authored color on exactly
 // the range; the range is drawn in one legible tint of it (#2563eb does not read 4.5:1 on the blue accent), and the text outside keeps its fill.
 const {design:_plainSurface,...messageSlide}=original.slides[0];
 const surfaceEditor=createEditorSession({...original,slides:[messageSlide,original.slides[1]]},{rejectInvalid:true});
 const surfaceCanvas=createCanvasEditor(host,{editor:surfaceEditor,...canvasFonts,onError:error=>errors.push(error.message)});await surfaceCanvas.ready;
 await select(7,40,true);drawnBefore=fills();change('Text color','#2563eb');
 check(surfaceEditor.get('slides.0.text').filter(r=>r.color==='#2563eb').map(r=>r.text).join('')===richTextContent(text).slice(7,40),'on the accent surface the document keeps the authored color on the range');
 const tints=new Set(inRange(7,40).map(n=>n.getAttribute('fill'))),tint=[...tints][0],surface=host.querySelector('rect[data-opf-path="slides.0.design.background"]')?.getAttribute('fill');
 const luminance=hex=>[1,3,5].map(at=>Number.parseInt(hex.slice(at,at+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
 const contrast=(a,b)=>{const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+.05)/(lo+.05);};
 check(/^#[0-9a-f]{6}$/i.test(surface??'')&&contrast('#2563eb',surface)<4.5,'the message slide is on the accent surface, where #2563eb does not read');
 check(tints.size===1&&/^#[0-9a-f]{6}$/i.test(tint??'')&&tint.toLowerCase()!=='#2563eb'&&contrast(tint,surface)>=4.5,'on the accent surface the range draws in one legible tint of the authored color');
 check(outOfRange(7,40).every(n=>n.getAttribute('fill')===fillAt(drawnBefore,+n.dataset.opfTextStart)),'on the accent surface the text outside the range keeps its fill');
 check(errors.length===0,'no canvas errors on the accent surface');
 surfaceCanvas.destroy();check(!host.children.length,'destroy cleans up the accent-surface canvas');
 out.textContent+=`\n${checks} checks passed`;document.title=`PASS ${checks} rich text canvas checks`;
 // Leave an interactive specimen after verification.
 const demo=createCanvasEditor(host,{presentation:original,...canvasFonts});await demo.ready;
}catch(error){out.textContent+=`FAIL ${error.stack}`;document.title='FAIL rich text canvas checks';throw error;}
