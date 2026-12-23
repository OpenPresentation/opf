// CE-01: validates the edge corpus with the package's browser build in this process and writes the results to a JSON file:
//   [OPF_EDGE_LIMIT=<documents>] node [--conditions=workerd] [--disallow-code-generation-from-strings] test/support/edge-run.mjs <out.json> [ajv|ajv-precompiled]
// The optional second argument runs the engine of the `browser` condition (Ajv) instead of Node's; `ajv-precompiled` then imports
// `@openpresentation/opf/precompiled` first, as a page under a strict Content-Security-Policy does. Not a test; test/precompiled-validators.test.mjs starts it once per way of choosing an engine and compares the files.
import { writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { corpus } from './edge-corpus.mjs';
import { evaluate } from './edge-evaluate.mjs';

// Node resolves a package's imports with its own condition always on, so the browsers' engine is named here.
if (process.argv[3]?.startsWith('ajv')) registerHooks({ resolve: (specifier, context, next) => next(specifier === '#schema-engine' ? new URL('../../dist/schema-engine-ajv.js', import.meta.url).href : specifier, context) });
if (process.argv[3] === 'ajv-precompiled') await import('../../dist/precompiled.js');
const opf = await import('../../dist/browser.js');
// A run that is expected to fail on every document (Ajv with code generation disallowed) logs the whole generated function each time.
const limit = Number(process.env.OPF_EDGE_LIMIT) || Infinity;
const results = Object.fromEntries(await Promise.all(corpus().slice(0, limit).map(async (document) => [document.id, await evaluate(opf, document)])));
writeFileSync(process.argv[2], JSON.stringify(results));
console.log(`${Object.keys(results).length} documents`);
