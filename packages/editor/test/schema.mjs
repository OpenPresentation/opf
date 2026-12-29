import assert from 'node:assert/strict';
import {schemas,validate} from '@openpresentation/opf';
import {schemaAtPath,schemaVariants,activeSchema,createSchemaValue,listSchemaFields} from '../src/schema.js';
import {createEditorSession} from '../src/index.js';
const deck={slides:[{title:'Hello',text:[{text:'bold',bold:true}],blocks:[{composition:{mode:'row'},blocks:[{text:'Nested'}]}]}]};
assert.equal(schemaAtPath(deck,'/slides/0/text/0/bold').type,'boolean');
assert.equal(schemaAtPath(deck,'/slides/0/blocks/0/blocks/0/text').oneOf.length,2);
assert.equal(schemaAtPath(deck,'/slides/0/top:start').$ref,undefined);
// Five strings (a hex color, three kinds of color name, an image source) and six objects: a color lighter, darker or see-through, a gradient, a pattern, a picture.
assert.equal(schemaVariants(schemaAtPath(deck,'/slides/0/design/background')).length,11);
for(const key of ['color','gradient','image','pattern']){
 const schema=schemaVariants(schemaAtPath(deck,'/design/background')).find(s=>s.required?.includes(key));
 const value=createSchemaValue(schema);
 assert.ok(Object.hasOwn(value,key));
 assert.equal(activeSchema(schemaAtPath(deck,'/design/background'),value).required.includes(key),true);
 assert.equal(validate({slides:[{title:'Background'}],design:{background:value}}, { only: ["format"] }).valid,true,JSON.stringify(value));
}
// An embedded record (catalogs.<group>.<kind>.<id>) is described by its catalog record schema.
assert.ok(schemaAtPath(deck,'/catalogs/custom/layouts/mine').properties.regions,'an embedded layout record');
assert.ok(schemaAtPath(deck,'/catalogs/acme/themes/brand').properties.colorScheme,'an embedded theme record');
const fields=listSchemaFields();assert.ok(fields.length>600);
for(const [name,schema]of Object.entries(schemas))for(const key of Object.keys(schema.properties??{}))assert.ok(fields.some(f=>f.schema===name&&f.path===`/properties/${key.replace(/~/g,'~0').replace(/\//g,'~1')}`));
for(const [name,schema]of Object.entries(schemas.presentation.$defs))for(const key of Object.keys(schema.properties??{}))assert.ok(fields.some(f=>f.schema==='presentation'&&f.path===`/$defs/${name}/properties/${key}`));
assert.equal(new Set(fields.map(f=>`${f.schema}:${f.path}`)).size,fields.length);
console.log(`Schema controls: ${fields.length} documented fields, nested paths, catalog records, background forms, required defaults passed.`);

assert.deepEqual(schemaVariants({type:['string','number']}).map(s=>s.type),['string','number']);

// FA-11: the schema inspector (the generic form) offers a timeline event's status as a menu of done, current and planned.
{
  const deck = { slides: [{ title: 'Roadmap', timeline: [{ when: 'Q1', what: 'Pilot' }] }, { timeline: { events: [{ what: 'Scale' }] } }] };
  for (const path of ['/slides/0/timeline/0', '/slides/1/timeline/events/0']) {
    const event = schemaAtPath(deck, path), status = event.properties.status;
    assert.deepEqual(status.enum, ['done', 'current', 'planned'], path);
    assert.equal(event.required.includes('status'), false, 'status is optional: an event may have none');
    assert.equal(createSchemaValue(status), 'done');
  }
  assert.ok(listSchemaFields().some(field => field.name === 'status' && field.values?.join() === 'done,current,planned'));
  const session = createEditorSession(deck);
  session.set('/slides/0/timeline/0/status', 'current');
  assert.equal(session.presentation.slides[0].timeline[0].status, 'current');
  assert.throws(() => session.set('/slides/0/timeline/0/status', 'blocked', { rejectInvalid: true }));
}
