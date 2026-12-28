// Registry comparison input selection only; no document migration or library alias.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fileAtRef,isVersion} from './registry-consumer.mjs';
export const DEVELOPER_QUICKSTART_FILE='docs/quickstart/developer-quickstart.opf.json';
export const QUICKSTART_033=Object.freeze({version:'0.33.0',gitHead:'26fd4de9cee7e57f9e0620eddcad2dcef04e00e3',bytes:5615,sha256:'0e1d13c2fa5de7d9392f4d8748899f00a7ca1273305a0ef5872808799381ba97'});
// The published packages read the quickstart deck of their own release commit: this checkout's deck may already use names that
// only the next release knows (0.39 renamed `tags` and `items`, which 0.38.4 rejects).
export function developerQuickstartInput(plan,{cwd,readRelease=(ref,file)=>fileAtRef(ref,file,{cwd})}={}){
 const selected=plan?.packages?.filter(item=>item.name==='@openpresentation/opf');assert.ok(selected?.length===1,'Exactly one actual registry core version required');const version=selected[0].version;assert.ok(typeof version==='string'&&isVersion(version),'Exact registry core release version required');const gitHead=plan.verificationRefs?.opf;assert.match(gitHead??'',/^[a-f0-9]{40}$/u,'Actual registry-plan release ref required');
 if(version===QUICKSTART_033.version)assert.equal(gitHead,QUICKSTART_033.gitHead,'Published033 input must retain the verified release identity');
 const bytes=Buffer.from(readRelease(gitHead,DEVELOPER_QUICKSTART_FILE)),sha256=createHash('sha256').update(bytes).digest('hex');
 if(version===QUICKSTART_033.version){assert.equal(bytes.length,QUICKSTART_033.bytes);assert.equal(sha256,QUICKSTART_033.sha256,'Published033 input bytes must remain immutable');}
 return{bytes,provenance:{kind:'registry-release-input',version,registryGitHead:gitHead,sourceRef:gitHead,path:DEVELOPER_QUICKSTART_FILE,bytes:bytes.length,sha256}};
}
