// usage: node metrics.mjs <repo dir> <out.json>: vertical metrics of the policy's families installed on this computer
import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
const [,,repo,out]=process.argv,fontkit=createRequire(path.resolve(repo,'packages/render/package.json'))('fontkit');
const want=new Set(JSON.parse(fs.readFileSync(path.join(repo,'spec/reference/font-policy.json'),'utf8')).families.map(f=>f.family.toLowerCase()));
const L=process.env.LOCALAPPDATA??os.homedir(),dirs=['C:/Windows/Fonts',L+'/Microsoft/Windows/Fonts',L+'/Microsoft/FontCache/4/CloudFonts',...process.argv.slice(4)];const res={};
const walk=d=>fs.existsSync(d)?fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]):[];
for(const f of dirs.flatMap(walk))if(/\.(ttf|otf|ttc)$/i.test(f))try{const o=fontkit.openSync(f);for(const x of o.fonts??[o]){const n=x.name?.records??{},fam=[n.fontFamily?.en,n.preferredFamily?.en,x.familyName,x.fullName].filter(Boolean).find(v=>want.has(v.toLowerCase()));if(!fam)continue;const style=(n.fontSubfamily?.en??'')+'';if(!/regular|normal|^$|light|semi/i.test(style)&&res[fam])continue;
 const u=x.unitsPerEm,h=x.hhea,w=x['OS/2'],r=v=>+(v/u).toFixed(4);res[fam]={style,file:path.basename(f),hhea:[r(h.ascent),r(-h.descent),r(h.lineGap)],typo:[r(w.typoAscender),r(-w.typoDescender),r(w.typoLineGap)],win:[r(w.winAscent),r(w.winDescent)],useTypo:!!w.fsSelection?.useTypoMetrics,cap:r(w.capHeight??0)};}}catch(e){}
fs.writeFileSync(out,JSON.stringify(res));console.log(Object.keys(res).length);
