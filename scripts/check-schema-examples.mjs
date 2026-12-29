/** Validate positive JSON Schema examples at their declaring schema node, plus embedded catalog records.
 * Run without arguments for the checkout, or --preview-index <candidate index.json> to check a packed gallery candidate. */
import {readFile,readdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(new URL('../packages/javascript/package.json',import.meta.url));
const Ajv=require('ajv/dist/2020.js').default;
const formats=require('ajv-formats').default;
const kinds={layouts:'layout',themes:'theme',colorSchemes:'color-scheme',fontSchemes:'font-scheme',narratives:'narrative',audiences:'audience',purposes:'purpose',tones:'tone'};
const pointerEscape=value=>value.replaceAll('~','~0').replaceAll('/','~1');
// DD-07: an example of a catalog reference names a record that exists in the gallery (packages/gallery/catalog/<kind>/<id>.json),
// word for word. Keyed by schema node; the value is the gallery folder. A 'name:id' example in another catalog (acme:brand) is not
// checked; 'default:id' is. An object example is checked by its id. Free-form fields (a deck's audience or purpose) are not listed.
export const CATALOG_REFERENCE_EXAMPLES={
  'audience.schema.json#/properties/id':'audiences','chart-type.schema.json#/properties/id':'chart-types',
  'color-scheme.schema.json#/properties/id':'color-schemes','font-scheme.schema.json#/properties/id':'font-schemes',
  'icon-set.schema.json#/properties/id':'icon-sets','language.schema.json#/properties/id':'languages',
  'language.schema.json#/properties/fontScheme':'font-schemes','layout.schema.json#/properties/id':'layouts',
  'narrative.schema.json#/$defs/Beat/properties/layout':'layouts','purpose.schema.json#/properties/id':'purposes',
  'social-platform.schema.json#/properties/id':'social-platforms','theme.schema.json#/properties/id':'themes',
  'theme.schema.json#/properties/colorScheme':'color-schemes','theme.schema.json#/properties/fontScheme':'font-schemes',
  'theme.schema.json#/properties/extends':'themes','color-scheme.schema.json#/properties/extends':'color-schemes','font-scheme.schema.json#/properties/extends':'font-schemes',
  'tone.schema.json#/properties/id':'tones','opf.schema.json#/properties/narrative':'narratives',
  'opf.schema.json#/$defs/Audience/properties/id':'audiences','opf.schema.json#/$defs/Purpose/properties/id':'purposes',
  'opf.schema.json#/$defs/Tone/properties/id':'tones','opf.schema.json#/$defs/Design/properties/theme':'themes',
  'opf.schema.json#/$defs/Design/properties/colorScheme':'color-schemes','opf.schema.json#/$defs/Design/properties/fontScheme':'font-schemes',
  'opf.schema.json#/$defs/ColorScheme/properties/id':'color-schemes','opf.schema.json#/$defs/FontScheme/properties/id':'font-schemes',
  'opf.schema.json#/$defs/Slide/properties/layout':'layouts','opf.schema.json#/properties/tone':'tones',
  'opf.schema.json#/properties/audience':'audiences','opf.schema.json#/properties/purpose':'purposes',
  'language.schema.json#/properties/googleFontScheme':'font-schemes',
};
// A node with examples that is a catalog reference (it refers to CatalogReference or carries its pattern) but names no single kind, with the
// reason it is not checked. Any other such node must be listed above, so a new reference field cannot be skipped without a word.
export const NOT_CHECKED={
  'opf.schema.json#/$defs/CatalogReference':'the reference type itself, of no single kind: its examples show the forms (a bare id, name:id, default:id)',
};
const REFERENCE_PATTERN='^(?:[a-z][a-z0-9-]*:)?[a-z][a-z0-9-]*$';
const isReference=node=>[node,...(node.oneOf??[]),...(node.anyOf??[])].some(part=>part&&typeof part==='object'&&(String(part.$ref??'').endsWith('/$defs/CatalogReference')||part.pattern===REFERENCE_PATTERN));
export async function checkCatalogReferenceExamples({schemaRoot=path.join(root,'spec/schemas'),galleryRoot=path.join(root,'packages/gallery/catalog')}={}){
  const failures=[];let references=0;const ids=new Map();
  const has=async(kind,id)=>{if(!ids.has(kind))ids.set(kind,new Set((await readdir(path.join(galleryRoot,kind))).filter(file=>file.endsWith('.json')&&file!=='index.json').map(file=>file.slice(0,-5))));return ids.get(kind).has(id);};
  for(const [key,kind] of Object.entries(CATALOG_REFERENCE_EXAMPLES)){
    const [file,pointer]=key.split('#');
    let node=JSON.parse(await readFile(path.join(schemaRoot,file),'utf8'));
    for(const part of pointer.split('/').slice(1))node=node?.[part.replaceAll('~1','/').replaceAll('~0','~')];
    if(!Array.isArray(node?.examples)){failures.push(`${key}: no examples (update CATALOG_REFERENCE_EXAMPLES)`);continue;}
    for(const value of node.examples.flat()){
      const reference=typeof value==='string'?value:value&&typeof value==='object'?value.id:undefined;
      if(typeof reference!=='string'||!new RegExp(REFERENCE_PATTERN).test(reference))continue;
      const [catalog,id]=reference.includes(':')?reference.split(':'):['default',reference];
      if(catalog!=='default')continue;
      references++;
      if(!(await has(kind,id)))failures.push(`${key}: the example ${JSON.stringify(reference)} names no record in packages/gallery/catalog/${kind}`);
    }
  }
  for(const file of (await readdir(schemaRoot)).filter(name=>name.endsWith('.schema.json'))){
    const walk=(node,pointer)=>{
      if(!node||typeof node!=='object')return;
      const key=`${file}#${pointer}`;
      if(Array.isArray(node.examples)&&isReference(node)&&!(key in CATALOG_REFERENCE_EXAMPLES)&&!(key in NOT_CHECKED))failures.push(`${key}: a catalog-reference field with examples is not in CATALOG_REFERENCE_EXAMPLES`);
      for(const [name,value] of Object.entries(node))if(!['examples','default','const','enum'].includes(name))walk(value,`${pointer}/${pointerEscape(name)}`);
    };
    walk(JSON.parse(await readFile(path.join(schemaRoot,file),'utf8')),'');
  }
  return {references,failures};
}
export async function checkSchemaExamples({schemaRoot=path.join(root,'spec/schemas'),previewIndex}={}){
  const schemas=new Map();const ajv=new Ajv({strict:false,allErrors:true,allowUnionTypes:true});formats(ajv);
  for(const file of (await readdir(schemaRoot)).filter(file=>file.endsWith('.schema.json'))){
    const schema=JSON.parse(await readFile(path.join(schemaRoot,file),'utf8'));schemas.set(file,schema);ajv.addSchema(schema);
  }
  const failures=[];let examples=0,records=0;
  const check=(ref,value,where)=>{if(!ajv.validate({$ref:ref},value))failures.push(`${where}: ${ajv.errorsText(ajv.errors,{separator:'; '})}`);};
  const checkGroup=(group,where)=>{
    if(!group||typeof group!=='object'||Array.isArray(group))return;
    for(const [kind,values] of Object.entries(group)){
      const companion=schemas.get(`${kinds[kind]}.schema.json`);if(!companion||!values||typeof values!=='object'||Array.isArray(values))continue;
      for(const [id,record] of Object.entries(values)){
        records++;
        if(record&&typeof record==='object'&&Object.keys(record).some(key=>key==='id'||key==='$schema'||key.startsWith('x-')))failures.push(`${where}/${kind}/${id}: embedded identity/display metadata must be omitted`);
        check(companion.$id,{$schema:companion.$id,id,...record},`${where}/${kind}/${id}`);
      }
    }
  };
  const checkCatalogs=(value,where)=>{if(value&&typeof value==='object')for(const [id,group] of Object.entries(value))checkGroup(group,`${where}/${id}`);};
  const embedded=(value,where)=>{
    if(!value||typeof value!=='object')return;
    if(value.catalogs)checkCatalogs(value.catalogs,`${where}/catalogs`);
    for(const [key,item] of Object.entries(value))embedded(item,`${where}/${pointerEscape(key)}`);
  };
  for(const [file,schema] of schemas){
    const walk=(node,pointer)=>{
      if(!node||typeof node!=='object')return;
      if(Array.isArray(node.examples))for(const [index,value] of node.examples.entries()){
        const where=`${file}#${pointer}/examples/${index}`;examples++;
        check(`${schema.$id}#${pointer}`,value,where);embedded(value,where);
        if(pointer==='/$defs/Catalogs')checkCatalogs(value,where);
        if(pointer==='/$defs/CatalogGroup'||pointer==='/$defs/Catalogs/properties/default')checkGroup(value,where);
      }
      const schemaMap=['properties','patternProperties','$defs','definitions','dependentSchemas'].some(key=>pointer.endsWith(`/${key}`));
      for(const [key,value] of Object.entries(node))if(schemaMap||!['examples','default','const','enum'].includes(key))walk(value,`${pointer}/${pointerEscape(key)}`);
    };
    walk(schema,'');
  }
  if(previewIndex){
    const index=JSON.parse(await readFile(previewIndex,'utf8'));
    check(schemas.get('layout-preview-index.schema.json').$id,index,previewIndex);
    const catalogPath=path.resolve(path.dirname(previewIndex),'../../catalog/layouts/index.json');
    const catalog=JSON.parse(await readFile(catalogPath,'utf8'));
    if(JSON.stringify(index.records?.map(record=>record.id))!==JSON.stringify(catalog.records.map(record=>record.id)))failures.push(`${previewIndex}: previews must match catalog layout ids in catalog order`);
    for(const record of index.records??[]){
      if(record.file!==`${record.id}.svg`){failures.push(`${previewIndex}: ${record.id} must name its matching SVG file`);continue;}
      const content=await readFile(path.join(path.dirname(previewIndex),record.file),'utf8');
      if(Buffer.byteLength(content,'utf8')!==record.bytes)failures.push(`${previewIndex}: ${record.file} byte length differs`);
      if(!/^<svg(?:\s|>)/u.test(content.trimStart()))failures.push(`${previewIndex}: ${record.file} is not a self-contained SVG`);
    }
  }
  const named=await checkCatalogReferenceExamples({schemaRoot});failures.push(...named.failures);
  return {valid:failures.length===0,schemas:schemas.size,examples,embeddedRecords:records,catalogReferences:named.references,failures};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const flag=process.argv.indexOf('--preview-index');
  const report=await checkSchemaExamples({previewIndex:flag===-1?path.join(root,'packages/gallery/previews/layouts/index.json'):process.argv[flag+1]});
  console.log(JSON.stringify(report,null,2));if(!report.valid)process.exitCode=1;
}
