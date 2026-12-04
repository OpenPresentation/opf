// Scratch (FR-14, not committed): export a deck to PPTX and import it back.
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {gallery} from '@openpresentation/gallery';
import {toPptx, fromPptx} from '@openpresentation/opf-pptx';
const [file, out] = process.argv.slice(2);
const deck = JSON.parse(readFileSync(file, 'utf8'));
const dir = path.dirname(path.resolve(file));
const imageResolver = (src) => { if (typeof src !== 'string' || !src.startsWith('./')) return undefined; const bytes = readFileSync(path.join(dir, src)); return `data:${src.endsWith('.svg') ? 'image/svg+xml' : 'image/png'};base64,${bytes.toString('base64')}`; };
const bytes = await toPptx(deck, {catalogs: [gallery], imageResolver, onDiagnostic: (d) => console.log('export', d.code, d.path, d.message?.slice(0, 160))});
writeFileSync(out, bytes);
const back = await fromPptx(bytes, {catalogs: [gallery], onDiagnostic: (d) => console.log('import', d.code, d.path, d.message?.slice(0, 160))});
const show = (slide) => JSON.stringify(slide.blocks ?? slide, (k, v) => typeof v === 'string' && v.length > 80 ? v.slice(0, 40) + '...' : v);
for (const [index, slide] of back.slides.entries()) console.log(index, show(slide));
console.log('layouts', JSON.stringify(back.catalogs?.custom?.layouts?.['brief-with-panel']?.regions?.[1]?.regions?.[1]));
