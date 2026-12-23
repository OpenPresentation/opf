// opf#1701: an edit, an undo or a redo that fails while its id-addressed patches are written changes nothing: the document, the history and
// the cached snapshot stay the ones of the last good step, and no event is sent. The failure is a stand-in: no document is known to cause it.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';

const real = import.meta.resolve('@openpresentation/opf/ids');
const stand = 'opf-test:ids';
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === stand || (specifier === '@openpresentation/opf/ids' && context.parentURL !== stand)) return {url: stand, shortCircuit: true};
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url !== stand) return next(url, context);
    const source = `import * as ids from ${JSON.stringify(real)};
      export * from ${JSON.stringify(real)};
      export const toIdPatch = (...args) => { if (globalThis.failIdPatch) throw new Error('id patch failed'); return ids.toIdPatch(...args); };`;
    return {format: 'module', source, shortCircuit: true};
  }
});
const {createEditorSession} = await import('../dist/index.js');

const editor = createEditorSession({name: 'Atomic', slides: [{id: 'one', title: 'First'}]}, {catalogs: [], idPaths: true});
const events = [];
editor.subscribe(event => events.push(event.type));

function failing(action, label) {
  const before = editor.snapshot(), history = editor.exportHistory(), sent = events.length;
  globalThis.failIdPatch = true;
  assert.throws(action, /id patch failed/, label);
  globalThis.failIdPatch = false;
  assert.deepEqual(editor.presentation, before.presentation, `${label}: the document is unchanged`);
  assert.deepEqual(editor.snapshot(), before, `${label}: the snapshot is the document's`);
  assert.deepEqual(editor.exportHistory(), history, `${label}: the history is unchanged`);
  assert.equal(events.length, sent, `${label}: no event`);
}
const title = () => [editor.get('slides.0.title'), editor.snapshot().presentation.slides[0].title];

failing(() => editor.set('slides.0.title', 'Second'), 'edit');
editor.set('slides.0.title', 'Second');
assert.deepEqual(title(), ['Second', 'Second']);
failing(() => editor.undo(), 'undo');
editor.undo();
assert.deepEqual(title(), ['First', 'First']);
failing(() => editor.redo(), 'redo');
editor.redo();
assert.deepEqual(title(), ['Second', 'Second']);
assert.deepEqual(events, ['patch', 'undo', 'redo']);
console.log('ok - a failed edit, undo or redo leaves the session as it was');
