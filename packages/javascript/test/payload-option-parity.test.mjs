// The schema states which options belong to which kind of block (ContentPayload dependentSchemas), so any JSON Schema tool knows what
// the format check knows. This keeps the two in step: for every such option on every kind of block, the schema alone and `validate`
// agree, and a misplaced option is one finding at the option that says where it belongs, never a raw copy beside it. FR-15: `anchor` is
// no longer a shape-only option: every block takes it and it places the block in its cell (a shape block too); the shape-only
// `verticalAlign` places a shape's text (decision C, 2026-12-16). OPF 0.40: the settings of a shape and of a picture are inside `shape` and
// `image`, so none of them is an option of the block any more.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {validate} from '../dist/index.js';
const schema=JSON.parse(readFileSync(new URL('../../../spec/schemas/opf.schema.json',import.meta.url),'utf8'));
const ajv=new Ajv2020({allErrors:true,strict:false,allowUnionTypes:true});addFormats(ajv);ajv.addSchema(schema);
const payloadValid=ajv.getSchema(`${schema.$id}#/$defs/ContentPayload`);
const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const samples={align:'center',hidden:true,
 shape:'ellipse',caption:'A caption',size:{widthPx:150},icon:{chip:{shape:'roundedRectangle'}},
 // FR-13: the typography options of a block's text (fontWeight, letterSpacing, caps also of a list), and the spacing of its text.
 fontWeight:300,letterSpacing:.05,caps:'small',lineHeight:1.3,paragraphSpacing:.5,
};
// FR-12: an option that needs another key beside it is tried with that key (none today).
const companions={};
const kinds={text:{text:'Body'},list:{list:['One','Two']},image:{image:{src:image,alt:'A picture'}},shape:{shape:'roundedRectangle',text:'Plan'},chart:{chart:{type:'column',alt:'Two bars',data:{columns:['Q','A'],rows:[['Q1',1],['Q2',2]]}}},table:{table:{rows:[['a','b']]}},
 metric:{metric:{value:42,label:'Decks'}},group:{blocks:[{text:'One'},{text:'Two'}]}};
const OPTION_RULES=['opf/image-option-unsupported-payload','opf/shape-option-unsupported-payload','opf/caption-unsupported-payload','opf/text-option-unsupported-payload','opf/chip-unsupported-payload','opf/align-unsupported-payload'];
const formatErrors=block=>validate({name:'Parity',language:'en-US',slides:[{title:'Slide',blocks:[block]}]},{only:['format']}).findings.filter(f=>f.severity==='error');

test('every option the schema ties to a kind has a sample here, and the schema lists no option the check does not know',()=>{
 // OPF 0.38: an icon with no name (the look of the icons inside) is tied to its kinds by an allOf if/then (its key is shared with a group's own icon).
 const conditional=schema.$defs.ContentPayload.allOf.some(entry=>entry.then?.$ref==='#/$defs/IconLookBlockOption'&&entry.if?.required?.[0]==='icon')?['icon']:[];
 const dependent=[...Object.keys(schema.$defs.ContentPayload.dependentSchemas),...conditional].sort();
 assert.deepEqual(dependent,Object.keys(samples).sort());
});

test('the schema alone and the format check agree on every option on every kind of block',()=>{
 const disagreements=[];
 for(const [key,value] of Object.entries(samples))for(const [kind,base] of Object.entries(kinds)){
  if(key in base)continue;
  const block={...base,...(companions[key]??{}),[key]:value},schemaOk=payloadValid(block)===true,found=formatErrors(block);
  const option=found.filter(f=>f.path===`/slides/0/blocks/0/${key}`);
  if(schemaOk!==(found.length===0))disagreements.push(`${key} on ${kind}: schema ${schemaOk?'accepts':'rejects'}, validate reports ${found.length} (${found.map(f=>f.ruleId+' '+f.path).join('; ')})`);
  // A misplaced option is one finding, at the option, from the format check (its help says where the option belongs).
  if(!schemaOk){if(key==='shape'&&kind!=='image'){if(found.length!==1)disagreements.push(`shape on ${kind}: expected one finding, got ${found.length}`);continue;} // a shape is content of its own: two kinds on one block are reported at the block
  if(found.length!==1||option.length!==1||!OPTION_RULES.includes(option[0].ruleId))disagreements.push(`${key} on ${kind}: expected one located option finding, got ${found.map(f=>f.ruleId+' '+f.path+' '+f.message).join(' | ')}`);}
 }
 assert.deepEqual(disagreements,[]);
});

test('a slide caption without a captionable root payload is rejected by the schema and reported once',()=>{
 const slideValid=ajv.getSchema(`${schema.$id}#/$defs/Slide`);
 assert.equal(slideValid({title:'T',text:'Short',caption:'Not here'}),false);assert.equal(slideValid({title:'T',image:{src:image,alt:'A'},caption:'Here'}),true);
 const found=validate({name:'Parity',language:'en-US',slides:[{title:'T',text:'Short',caption:'Not here'}]},{only:['format']}).findings.filter(f=>f.severity==='error');
 assert.equal(found.length,1,JSON.stringify(found.map(f=>f.message)));assert.equal(found[0].ruleId,'opf/caption-unsupported-payload');
});

test('a picture masked by a shape takes no align, in the schema and in the check alike',()=>{
 const block={image:{ src: image, alt: 'A picture', shape: 'ellipse' },align:'center'};
 assert.equal(payloadValid(block),false);
 const errors=formatErrors(block);
 assert.equal(errors.length,1);
 assert.equal(errors[0].ruleId,'opf/align-unsupported-payload');
 assert.equal(errors[0].path,'/slides/0/blocks/0/align');
});
