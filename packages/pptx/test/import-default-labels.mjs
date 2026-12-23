// opf#1431. Compare the complete import with main's result, including key order.
// Count the importer's calls to core, independently of the speed of the machine.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';

const core = JSON.stringify(import.meta.resolve('@openpresentation/opf/composition'));
const wrapper = 'data:text/javascript,' + encodeURIComponent(`
  export * from ${core};
  import {composeSlide as compose} from ${core};
  export const layouts = [];
  export function composeSlide(slide, options) {
    layouts.push(options.slideIndex);
    return compose(slide, options);
  }
`);
const entry = new URL('../dist/index.js', import.meta.url).href;
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === entry && specifier === '@openpresentation/opf/composition') return {url: wrapper, shortCircuit: true};
    return next(specifier, context);
  },
});
const {toPptx, fromPptx} = await import(entry);
hooks.deregister();
const {layouts} = await import(wrapper);

test('hidden labels keep exact import output and only uncertain defaults need both layouts', async () => {
  const columns = ['Team', 'Orders'];
  const slide = rows => ({blocks: [
    {type: 'chart', chart: {type: 'column', data: {columns, rows}, dataLabels: 'none'}},
    {type: 'table', table: {columns, rows: [['North', '6']]}},
  ]});
  const deck = {slides: [slide([['East', 12], ['West', 8]]), slide(Array.from({length: 20}, (_, i) => [String(i), i + 1]))]};
  const expected = structuredClone(deck);
  // The first chart would display values. The second has too many points to do so.
  delete expected.slides[1].blocks[0].chart.dataLabels;
  const bytes = await toPptx(deck);
  layouts.length = 0;
  const diagnostics = [];
  const imported = await fromPptx(bytes, {onDiagnostic: diagnostic => diagnostics.push(diagnostic)});
  assert.equal(JSON.stringify({imported, diagnostics}), JSON.stringify({imported: expected, diagnostics: []}));
  assert.deepEqual(layouts, [0, 1, 1]);
});
