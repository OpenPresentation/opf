import '@mathjax/src/js/util/asyncLoad/esm.js';
import {mathjax} from '@mathjax/src/js/mathjax.js';
import {TeX} from '@mathjax/src/js/input/tex.js';
import {SVG} from '@mathjax/src/js/output/svg.js';
import {liteAdaptor} from '@mathjax/src/js/adaptors/liteAdaptor.js';
import {RegisterHTMLHandler} from '@mathjax/src/js/handlers/html.js';
import {SerializedMmlVisitor} from '@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js';
import {STATE} from '@mathjax/src/js/core/MathItem.js';
import '@mathjax/src/js/input/tex/ams/AmsConfiguration.js';
import {MathJaxStix2Font} from '@mathjax/mathjax-stix2-font/js/svg.js';
const adaptor=liteAdaptor();RegisterHTMLHandler(adaptor);
const svg=new SVG({fontCache:'none',fontData:MathJaxStix2Font});
const doc=mathjax.document('',{InputJax:new TeX({packages:['base','ams']}),OutputJax:svg});
const v=new SerializedMmlVisitor();
export async function tex(src,display=true){
  await svg.font.loadDynamicFiles?.().catch(()=>{});
  const mml=v.visitTree(await doc.convertPromise(src,{display,end:STATE.CONVERT}));
  const node=await doc.convertPromise(src,{display});
  return {mml,svg:adaptor.innerHTML(node)};
}
// minimal MathML -> OMML
import {XMLParser} from '/workspace/opf/node_modules/.pnpm/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/fxp.js';
const P=new XMLParser({preserveOrder:true,ignoreAttributes:false,trimValues:true});
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const RP='<a:rPr lang="en-US" i="1"><a:latin typeface="Cambria Math" panose="02040503050406030204" pitchFamily="18" charset="0"/></a:rPr>';
const run=(t,plain)=>`<m:r>${plain?'<m:rPr><m:sty m:val="p"/></m:rPr>':''}${plain?RP.replace(' i="1"',''):RP}<m:t>${esc(t)}</m:t></m:r>`;
const CP=`<m:ctrlPr>${RP}</m:ctrlPr>`;
export function omml(mml){
  const n=x=>{const k=Object.keys(x).find(k=>k!==':@');return {k,c:x[k],a:x[':@']??{}}};
  const ent=s=>s.replace(/&#x([0-9A-F]+);/gi,(_,h)=>String.fromCodePoint(parseInt(h,16)));
  const text=c=>Array.isArray(c)?c.map(y=>y['#text']??'').join(''):'';
  const all=c=>{let o='';const L=c.map(n);for(let i=0;i<L.length;i++){const e=L[i];
    if(['munderover','msubsup','munder','msub'].includes(e.k)){const b=n(e.c[0]);if(b.k==='mo'&&'∑∏∫⋃⋂'.includes(text(b.c))){
      const ch=text(b.c),sub=wrap(e.c[1]),sup=e.c[2]?wrap(e.c[2]):'';const lim=ch==='∫'?'subSup':'undOvr';
      // the operand is what follows, up to the next relation
      let j=i+1;while(j<L.length&&!(L[j].k==='mo'&&/[=+−<>≤≥]/.test(text(L[j].c))))j++;
      o+=`<m:nary><m:naryPr><m:chr m:val="${ch}"/><m:limLoc m:val="${lim}"/>${sup?'':'<m:supHide m:val="1"/>'}${CP}</m:naryPr><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup><m:e>${all(c.slice(i+1,j))}</m:e></m:nary>`;i=j-1;continue;}}
    if(e.k==='mrow'&&e.c.length>2){const f=n(e.c[0]),l=n(e.c.at(-1));if(f.k==='mo'&&l.k==='mo'&&f.a['@_data-mjx-texclass']==='OPEN'){
      o+=`<m:d><m:dPr><m:begChr m:val="${text(f.c)}"/><m:endChr m:val="${text(l.c)}"/>${CP}</m:dPr><m:e>${all(e.c.slice(1,-1))}</m:e></m:d>`;continue;}}
    o+=one(e)}return o};
  const wrap=x=>all([x]);
  const one=e=>{switch(e.k){
    case'math':case'mrow':case'mstyle':case'mpadded':case'TeXAtom':return all(e.c);
    case'mi':{const t=text(e.c);return run(t,t.length>1||e.a['@_mathvariant']==='normal');}
    case'mn':return run(text(e.c),true);case'mo':{const t=text(e.c);return t==='\u2061'?'':run(t,true);}
    case'mtext':return run(text(e.c),true);case'mspace':return '';case'#text':return '';
    case'mfrac':return `<m:f><m:fPr>${CP}</m:fPr><m:num>${wrap(e.c[0])}</m:num><m:den>${wrap(e.c[1])}</m:den></m:f>`;
    case'msqrt':return `<m:rad><m:radPr><m:degHide m:val="1"/>${CP}</m:radPr><m:deg/><m:e>${all(e.c)}</m:e></m:rad>`;
    case'msup':return `<m:sSup><m:sSupPr>${CP}</m:sSupPr><m:e>${wrap(e.c[0])}</m:e><m:sup>${wrap(e.c[1])}</m:sup></m:sSup>`;
    case'msub':return `<m:sSub><m:sSubPr>${CP}</m:sSubPr><m:e>${wrap(e.c[0])}</m:e><m:sub>${wrap(e.c[1])}</m:sub></m:sSub>`;
    case'msubsup':return `<m:sSubSup><m:sSubSupPr>${CP}</m:sSubSupPr><m:e>${wrap(e.c[0])}</m:e><m:sub>${wrap(e.c[1])}</m:sub><m:sup>${wrap(e.c[2])}</m:sup></m:sSubSup>`;
    default:throw Error('unsupported '+e.k)}};
  return `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${all(P.parse(ent(mml)))}</m:oMath>`;
}
