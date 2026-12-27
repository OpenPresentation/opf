import JSZip from 'jszip';import fs from 'fs';import {createRequire} from 'module';import {tex,omml} from './math.mjs';
const sharp=createRequire('/workspace/opf/packages/pptx/x.js')('sharp');
const src=fs.readFileSync('p/base.pptx');
const FX={appear:[1,0,()=>''],fade:[10,0,(s,n)=>`<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${n()}" dur="500"/>${T(s)}</p:cBhvr></p:animEffect>`],wipe:[22,8,(s,n)=>`<p:animEffect transition="in" filter="wipe(left)"><p:cBhvr><p:cTn id="${n()}" dur="500"/>${T(s)}</p:cBhvr></p:animEffect>`]};
const T=s=>`<p:tgtEl><p:spTgt spid="${s.id}">${s.sub??''}</p:spTgt></p:tgtEl>`;
const C0='<p:stCondLst><p:cond delay="0"/></p:stCondLst>';
// steps: [{effect, targets:[{id,sub?}]}]; one click each. builds: bldLst xml
export function timing(steps,builds){let i=2;const n=()=>++i;
  const step=({effect,targets})=>`<p:par><p:cTn id="${n()}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${n()}" fill="hold">${C0}<p:childTnLst>${targets.map((s,k)=>{const[id,sub,x]=FX[effect];return `<p:par><p:cTn id="${n()}" presetID="${id}" presetClass="entr" presetSubtype="${sub}" fill="hold"${s.grp===false?'':' grpId="0"'} nodeType="${k?'withEffect':'clickEffect'}">${C0}<p:childTnLst><p:set><p:cBhvr><p:cTn id="${n()}" dur="1" fill="hold">${C0}</p:cTn>${T(s)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>${x(s,n)}</p:childTnLst></p:cTn></p:par>`}).join('')}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`;
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${steps.map(step).join('')}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst><p:bldLst>${builds}</p:bldLst></p:timing>`}
const bp=(...ids)=>ids.map(i=>`<p:bldP spid="${i}" grpId="0"/>`).join('');const t=(...ids)=>ids.map(id=>({id}));
const slide=i=>`ppt/slides/slide${i}.xml`;
const edit=async(z,p,f)=>z.file(p,f(await z.file(p).async('string')));
const after=(x,add)=>x.replace(/<\/p:clrMapOvr>/,m=>m+add);
async function reveal(z){
  await edit(z,slide(1),x=>after(x,timing([3,4,5].map(i=>({effect:'fade',targets:t(i)})),bp(3,4,5))));
  await edit(z,slide(2),x=>after(x,timing([{effect:'fade',targets:t(3,4,5)},{effect:'fade',targets:t(6,7)},{effect:'fade',targets:t(8,9)}],`<p:bldP spid="3" grpId="0" animBg="1"/>`+bp(4,5,6,7,8,9))));
  const x3=await z.file(slide(3)).async('string');const ch=/<p:cNvPr id="(\d+)" name="OPF chart/.exec(x3)[1];
  const el=(s,c,b)=>`<p:graphicEl><a:chart seriesIdx="${s}" categoryIdx="${c}" bldStep="${b}"/></p:graphicEl>`;
  await edit(z,slide(3),x=>after(x,timing([0,1].map(s=>({effect:'wipe',targets:[{id:ch,sub:el(s,-3,'series')}]})),`<p:bldGraphic spid="${ch}" grpId="0"><p:bldSub><a:bldChart bld="series" animBg="0"/></p:bldSub></p:bldGraphic>`)));
  await edit(z,slide(4),x=>after(x,timing([...[3,4,5].map(i=>({effect:'appear',targets:t(i)})),{effect:'wipe',targets:t(6)}],bp(3,4,5)+`<p:bldGraphic spid="6" grpId="0"><p:bldAsOne/></p:bldGraphic>`)));
}
async function comments(z){
  const A='{CD37207E-7903-4ED4-8AE8-017538D2DF7E}',B='{0F5D33A2-52C8-4C11-8C0B-0B9B5C6E1A11}';
  z.file('ppt/authors.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p188:authorLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p188="http://schemas.microsoft.com/office/powerpoint/2018/8/main"><p188:author id="${A}" name="Dana Reyes" initials="DR" userId="Dana Reyes" providerId="None"/><p188:author id="${B}" name="Sam Okoye" initials="SO" userId="Sam Okoye" providerId="None"/></p188:authorLst>`);
  await edit(z,'[Content_Types].xml',x=>x.replace('</Types>','<Override PartName="/ppt/authors.xml" ContentType="application/vnd.ms-powerpoint.authors+xml"/>'+[1,2].map(i=>`<Override PartName="/ppt/comments/modernComment_10${i}_0.xml" ContentType="application/vnd.ms-powerpoint.comments+xml"/>`).join('')+'</Types>'));
  await edit(z,'ppt/_rels/presentation.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rIdAuthors" Type="http://schemas.microsoft.com/office/2018/10/relationships/authors" Target="authors.xml"/></Relationships>'));
  const pres=await z.file('ppt/presentation.xml').async('string'),ids=[...pres.matchAll(/<p:sldId [^>]*\bid="(\d+)"/g)].map(m=>m[1]);
  const body=s=>`<p188:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${s}</a:t></a:r></a:p></p188:txBody>`;
  const put=async(i,shape,xml)=>{const cid=1000000000+i,g=`{11111111-2222-4333-8444-00000000000${i}}`;
    z.file(`ppt/comments/modernComment_10${i}_0.xml`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p188:cmLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p188="http://schemas.microsoft.com/office/powerpoint/2018/8/main">${xml(`<ac:deMkLst xmlns:ac="http://schemas.microsoft.com/office/drawing/2013/main/command"><pc:docMk xmlns:pc="http://schemas.microsoft.com/office/powerpoint/2013/main/command"/><pc:sldMk xmlns:pc="http://schemas.microsoft.com/office/powerpoint/2013/main/command" cId="${cid}" sldId="${ids[i-1]}"/><ac:spMk id="${shape}" creationId="${g}"/></ac:deMkLst>`)}</p188:cmLst>`);
    await edit(z,`ppt/slides/_rels/slide${i}.xml.rels`,x=>x.replace('</Relationships>',`<Relationship Id="rIdCm" Type="http://schemas.microsoft.com/office/2018/10/relationships/comments" Target="../comments/modernComment_10${i}_0.xml"/></Relationships>`));
    await edit(z,slide(i),x=>x.replace('</p:cSld>',`<p:extLst><p:ext uri="{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}"><p14:creationId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="${cid}"/></p:ext></p:extLst></p:cSld>`)
      .replace(new RegExp(`(<p:cNvPr id="${shape}"[^>]*?)/>`),`$1><a:extLst><a:ext uri="{FF2B5EF4-FFF2-40B4-BE49-F238E27FC236}"><a16:creationId xmlns:a16="http://schemas.microsoft.com/office/drawing/2014/main" id="${g}"/></a:ext></a:extLst></p:cNvPr>`)
      .replace('</p:sld>',`<p:extLst><p:ext uri="{6950BFC3-D8DA-4A85-94F7-54DA5524770B}"><p188:commentRel xmlns:p188="http://schemas.microsoft.com/office/powerpoint/2018/8/main" r:id="rIdCm"/></p:ext></p:extLst></p:sld>`));};
  await put(1,3,a=>`<p188:cm id="{62A8A96D-E5A8-4BFC-B993-A6EAE3907CA1}" authorId="${B}" status="resolved" created="2026-12-20T09:00:00.000">${a}${body('Is this still true?')}</p188:cm>`);
  await put(2,6,a=>`<p188:cm id="{62A8A96D-E5A8-4BFC-B993-A6EAE3907CA2}" authorId="${A}" created="2026-12-21T09:00:00.000">${a}<p188:replyLst><p188:reply id="{62A8A96D-E5A8-4BFC-B993-A6EAE3907CA3}" authorId="${B}" created="2026-12-21T10:30:00.000">${body('Friday, from the nightly run.')}</p188:reply></p188:replyLst>${body('Where does 94% come from?')}</p188:cm>`);
}
async function math(z){
  const s='\\text{LTV}=\\sum_{t=0}^{\\infty}\\frac{m\\,(1-c)^{t}}{(1+d)^{t}}',r=await tex(s),o=omml(r.mml);
  const svg=r.svg.replace(/currentColor/g,'#10312B').replace(/width="[\d.]+ex" height="[\d.]+ex"/,m=>m);
  const png=await sharp(Buffer.from(svg),{density:600}).png().toBuffer();const m=await sharp(png).metadata();
  z.file('ppt/media/eq1.png',png);fs.writeFileSync('p/eq.svg',svg);fs.writeFileSync('p/eq.png',png);
  await edit(z,'[Content_Types].xml',x=>/Extension="png"/.test(x)?x:x.replace('<Default','<Default Extension="png" ContentType="image/png"/><Default'));
  await edit(z,'ppt/slides/_rels/slide5.xml.rels',x=>x.replace('</Relationships>','<Relationship Id="rIdEq" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/eq1.png"/></Relationships>'));
  const big=o.replace(/<a:rPr lang="en-US"/g,'<a:rPr lang="en-US" sz="4000"');
  const x0=1500000,h=1700000;
  await edit(z,slide(5),x=>{const sps=[...x.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(m=>m[0]);
    const f=sps.find(s=>s.includes('LTV =')),off=/<a:off x="(\d+)" y="(\d+)"\/><a:ext cx="(\d+)"/.exec(f);
    const xf=(cx,cy)=>`<a:off x="${off[1]}" y="${+off[2]-1700000}"/><a:ext cx="${cx}" cy="${cy}"/>`;
    const alt='LTV equals the sum over t of m times 1 minus c to the t, over 1 plus d to the t';
    const eq=`<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14"><p:sp><p:nvSpPr><p:cNvPr id="50" name="OPF math slides.4.blocks.0" descr="${alt}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm>${xf(off[3],h)}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr/><a14:m><m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>${big}</m:oMathPara></a14:m><a:endParaRPr lang="en-US" sz="4000"/></a:p></p:txBody></p:sp></mc:Choice><mc:Fallback><p:pic><p:nvPicPr><p:cNvPr id="50" name="OPF math slides.4.blocks.0" descr="${alt}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rIdEq"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm>${xf(Math.round(h*m.width/m.height),h)}</a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic></mc:Fallback></mc:AlternateContent>`;
    return x.replace(f,eq);});
  // inline: churn rate c -> c = 2/100 inside a line, with a plain-text fallback
  const inl=omml((await tex('c=\\frac{1}{50}',false)).mml).replace(/<a:rPr lang="en-US"/g,'<a:rPr lang="en-US" sz="4200"');
  await edit(z,slide(5),x=>x.replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*churn rate[\s\S]*?<\/p:sp>/,s=>{const run=/<a:r>([\s\S]*?)<a:t>([^<]*)<\/a:t><\/a:r>/.exec(s);const [l,r]=run[2].split(' c of 2%');const R=q=>`<a:r>${run[1]}<a:t>${q}</a:t></a:r>`;
    const wide=s=>s;return `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">${s.replace(run[0],R(l+' ')+`<a14:m>${inl}</a14:m>`+R(r))}</mc:Choice><mc:Fallback>${s.replace(run[0],R(l+' c = 1/50'+r))}</mc:Fallback></mc:AlternateContent>`}));
}
async function lock(z){for(const i of [1,2])await edit(z,slide(i),x=>x.replace(/<p:cNvSpPr txBox="1"\/>/g,'<p:cNvSpPr txBox="1"><a:spLocks noGrp="1" noRot="1" noMove="1" noResize="1" noEditPoints="1" noAdjustHandles="1" noChangeArrowheads="1" noChangeShapeType="1"'+(i===2?' noTextEdit="1"':'')+'/></p:cNvSpPr>'))}
for(const [n,fs_] of Object.entries({reveal:[reveal],comments:[comments],math:[math],lock:[lock],all:[reveal,comments,math,lock]})){const z=await JSZip.loadAsync(src);for(const f of fs_)await f(z);fs.writeFileSync(`p/trial-${n}.pptx`,await z.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));console.log(n)}
