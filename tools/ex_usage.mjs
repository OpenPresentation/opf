import fs from 'fs'; import path from 'path';
const root=process.argv[2];
function walk(d){return fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):e.name.endsWith('.opf.json')?[path.join(d,e.name)]:[])}
const files=walk(path.join(root,'examples')).sort();
const rows=[];
for(const f of files){
  const d=JSON.parse(fs.readFileSync(f,'utf8'));
  const des=d.design||{};
  const id=v=>v==null?null:(typeof v==='string'?v:v.id||'(inline)');
  const imgAssets=new Set(Object.entries(d.assets||{}).filter(([k,a])=>{const t=(a.mediaType||'')+(a.src||'');return /^image\//.test(a.mediaType||'')||/^data:image/.test(a.src||'')||/\.(png|jpe?g|svg|webp|gif)$/i.test(a.src||'')}).map(([k])=>k));
  const layouts={}; let slidePics=0, bgPics=0; const kinds={};
  const slides=d.slides||[];
  const picSlides=new Set();
  slides.forEach((s,i)=>{
    if(s.layout)layouts[s.layout]=(layouts[s.layout]||0)+1;
    const js=JSON.stringify(s);
    let pic=false;
    // image payload keys
    const walkv=(v,key)=>{ if(v&&typeof v==='object'){ if(Array.isArray(v))v.forEach(x=>walkv(x,key)); else for(const [k,x] of Object.entries(v)){ if(k==='image'||k==='images'||k==='gallery'||k==='picture'||k==='background'&&x&&typeof x==='object'&&(x.image||x.src)) {pic=true;} if(k==='type'&&x==='image')pic=true; walkv(x,k)} } else if(typeof v==='string'){ const m=v.match(/^asset:(.+)$/); if(m&&imgAssets.has(m[1]))pic=true; if(/^data:image/.test(v)||/\.(png|jpe?g|webp|gif)$/i.test(v))pic=true; } };
    walkv(s);
    if(pic)picSlides.add(i);
  });
  const dm=d.design||{};
  rows.push({f:path.relative(root,f),group:f.split('/')[f.split('/').length-2]==='technical'?'technical':f.split('/')[f.split('/').length-2],top:f.split('/')[1],n:slides.length,theme:id(dm.theme),cs:id(dm.colorScheme),fs:id(dm.fontScheme),variant:dm.variant||null,layouts,hasImgAsset:imgAssets.size>0,picSlides:picSlides.size,lang:d.language||null,narr:id(d.narrative),bytes:fs.statSync(f).size,hasDataUri:/data:image/.test(JSON.stringify(d.assets||{}))});
}
fs.writeFileSync(process.argv[3],JSON.stringify(rows,null,1));
console.log(rows.length);
