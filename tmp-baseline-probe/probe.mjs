// usage: node probe.mjs <repo dir> build|measure <dir>
import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
const [,,repo,step,dir]=process.argv,req=createRequire(path.resolve(repo,'packages/pptx/package.json')),reqR=createRequire(path.resolve(repo,'packages/render/package.json'));
const policy=JSON.parse(fs.readFileSync(path.join(repo,'spec/reference/font-policy.json'),'utf8'));
const faces=[...new Set(policy.families.map(f=>f.family).filter(f=>!/symbol|wingdings|webdings|emoji|marlett/i.test(f)))];
const S=60,W=93,P=v=>`<a:lnSpc><a:spcPts val="${Math.round(v*S*100)}"/></a:lnSpc>`,Q=v=>`<a:lnSpc><a:spcPct val="${Math.round(v*100000)}"/></a:lnSpc>`;
// name, spacing, lines, options
const V=[['s100',Q(1)],['x100',P(1)],['x110',P(1.1)],['x115',P(1.15)],['x120',P(1.2)],['x122',P(1.22)],['x128',P(1.28)],['x135',P(1.35)],['x150',P(1.5)],['x180',P(1.8)],
['s90',Q(.9)],['s122',Q(1.22)],['s150',Q(1.5)],['s100two',Q(1),{two:1}],['x122two',P(1.22),{two:1}],['s100endImpact',Q(1),{end:'Impact'}],['x122endImpact',P(1.22),{end:'Impact'}],['s100bold',Q(1),{b:1}],['s100endBig',Q(1),{endSize:80}],['s100mixArial',Q(1),{mix:'Arial'}]];
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
const slide=face=>{const rp=(tag,f,size=S,b=0)=>`<a:${tag} lang="en-US" sz="${size*100}" b="${b}" dirty="0"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="${esc(f)}"/><a:ea typeface="${esc(f)}"/><a:cs typeface="${esc(f)}"/></a:${tag}>`;
 const sp=V.map(([name,sp,o={}],i)=>{const x=15+(i%10)*W,y=i<10?40:240,r=`<a:r>${rp('rPr',face,S,o.b??0)}<a:t>H</a:t></a:r>${o.mix?`<a:r>${rp('rPr',o.mix)}<a:t>H</a:t></a:r>`:''}`;
 const para=`<a:p><a:pPr marL="0" indent="0">${sp}<a:spcBef><a:spcPts val="0"/></a:spcBef><a:buNone/></a:pPr>${r}${o.two?`<a:br>${rp('rPr',face)}</a:br>${r}`:''}${rp('endParaRPr',o.end??face,o.endSize??S)}</a:p>`;
 return `<p:sp><p:nvSpPr><p:cNvPr id="${i+2}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x*12700}" y="${y*12700}"/><a:ext cx="${(W-3)*12700}" cy="${180*12700}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/>${para}</p:txBody></p:sp>`}).join('');
 return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${sp}</p:spTree></p:cSld></p:sld>`};
if(step==='build'){const {unzipSync,zipSync,strToU8,strFromU8}=req('fflate'),files=unzipSync(fs.readFileSync(path.join(dir,'base.pptx')));
 const base={file(n,v){if(v===undefined)return strFromU8(files[n]);files[n]=strToU8(v)}};
 // base: any one-slide file written by OPF supplies master, layout and theme
 const pres=base.file('ppt/presentation.xml'),rels=base.file('ppt/_rels/presentation.xml.rels'),ct=base.file('[Content_Types].xml'),srel=base.file('ppt/slides/_rels/slide1.xml.rels');
 const layout=srel.match(/Target="(\.\.\/slideLayouts\/[^"]+)"/)[1];
 const R='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 faces.forEach((f,i)=>{base.file(`ppt/slides/slide${i+1}.xml`,slide(f));base.file(`ppt/slides/_rels/slide${i+1}.xml.rels`,`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/slideLayout" Target="${layout}"/></Relationships>`)});
 base.file('[Content_Types].xml',ct.replace('</Types>',faces.slice(1).map((f,i)=>`<Override PartName="/ppt/slides/slide${i+2}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')+'</Types>'));
 base.file('ppt/_rels/presentation.xml.rels',rels.replace('</Relationships>',faces.slice(1).map((f,i)=>`<Relationship Id="rIdP${i+2}" Type="${R}/slide" Target="slides/slide${i+2}.xml"/>`).join('')+'</Relationships>'));
 base.file('ppt/presentation.xml',pres.replace('</p:sldIdLst>',faces.slice(1).map((f,i)=>`<p:sldId id="${5000+i}" r:id="rIdP${i+2}"/>`).join('')+'</p:sldIdLst>').replace(/<p:extLst>[\s\S]*?<\/p:extLst>/,''));
 fs.writeFileSync(path.join(dir,'probe.pptx'),zipSync(files));console.log(faces.length,'slides');
}else{const sharp=req('sharp');
 const out={};let n=0;
 const work=faces.map((f,i)=>[f,i]);const one=async([f,i])=>{const file=path.join(dir,'png',`${i+1}.png`);if(!fs.existsSync(file))return;
  const {data,info}=await sharp(file).greyscale().raw().toBuffer({resolveWithObject:true}),k=info.width/960,row={};
  V.forEach(([name,,o={}],c)=>{const x0=Math.round((15+(c%10)*W)*k),x1=Math.round(x0+(W-3)*k*(o.mix?.42:1)),y0=Math.round((c<10?20:200)*k),y1=Math.round((c<10?200:520)*k),top=(c<10?40:240)*k;
   const bands=[];let on=false;for(let y=y0;y<y1;y++){let ink=0;for(let x=x0;x<x1;x++)if(data[y*info.width+x]<128)ink++;const has=ink>k*2;if(has&&!on)bands.push([y,y]);if(has)bands.at(-1)[1]=y+1;on=has}
   row[name]=bands.map(b=>+((b[1]-top)/k/S).toFixed(4));if(name==='s100')row.cap=bands[0]?+((bands[0][1]-bands[0][0])/k/S).toFixed(4):0});
  out[f]=row;n++};
 for(let i=0;i<work.length;i+=8)await Promise.all(work.slice(i,i+8).map(one));
 fs.writeFileSync(path.join(dir,'measured.json'),JSON.stringify(out));console.log(n,JSON.stringify(out.Aptos));}
