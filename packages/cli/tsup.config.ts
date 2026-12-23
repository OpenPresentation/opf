import { defineConfig } from "tsup";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const manifest = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
function skillFiles(directory:string,prefix=''):Record<string,string>{
  return Object.fromEntries(readdirSync(directory,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(entry=>{
    const file=path.join(directory,entry.name),relative=prefix+entry.name;
    if(entry.isDirectory())return Object.entries(skillFiles(file,relative+'/'));
    if(!entry.isFile())throw new Error('Bundled skills cannot contain symlinks or special files');
    return [[relative,readFileSync(file,'utf8').replaceAll('\r\n','\n')]];
  }));
}
const skillRoot=fileURLToPath(new URL('../../skills/',import.meta.url));
const skills=Object.fromEntries(['opf-author','opf-layout','opf-presets','opf-edit','opf-export','opf-inspect'].map(name=>[name,skillFiles(path.join(skillRoot,name))]));

// `index` is the `opf` executable: it only turns on Node's compile cache and loads `main`, the command, which must be a file of its own
// so the cache covers it. Core (`@openpresentation/opf`) is a regular dependency and stays external, so the command runs core's own
// engine (`@openpresentation/opf/internal/engine`, behind the `node` condition) and an application beside it runs the same single copy.
// The `#!` line is in src/index.ts.
export default defineConfig({
  entry: { index: "src/index.ts", main: "src/main.ts" },
  format: ["esm"],
  external: ["./main.js"],
  define: { CLI_VERSION: JSON.stringify(manifest.version), OPF_SKILLS:JSON.stringify(skills) },
  sourcemap: true,
  clean: true,
  splitting: false,
  target: "node24",
  platform: "node",
});
