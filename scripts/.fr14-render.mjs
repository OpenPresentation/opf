// Scratch (FR-14, not committed): validate a deck and render its slides to PNG.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {gallery} from '@openpresentation/gallery';
import {validate} from '@openpresentation/opf';
import {toPng, toSvg} from '@openpresentation/opf-render';
const [file, out, prefix = ''] = process.argv.slice(2);
const deck = JSON.parse(readFileSync(file, 'utf8'));
const result = await validate(deck, {catalogs: [gallery]});
console.log('validate', Object.keys(result), result.valid);
for (const finding of (Array.isArray(result) ? result : result.findings ?? result.errors ?? [])) console.log(finding.severity, finding.code ?? finding.rule, finding.path, finding.message);
mkdirSync(out, {recursive: true});
const dir = path.dirname(path.resolve(file));
const imageResolver = (src) => { if (typeof src !== 'string' || !src.startsWith('./')) return undefined; const bytes = readFileSync(path.join(dir, src)); const type = src.endsWith('.svg') ? 'image/svg+xml' : src.endsWith('.jpg') ? 'image/jpeg' : 'image/png'; return `data:${type};base64,${bytes.toString('base64')}`; };
const svgs = toSvg(deck, {catalogs: [gallery], imageResolver, baseDir: path.dirname(path.resolve(file)), onDiagnostic: (d) => console.log('diag', d.code, d.path, d.message)});
for (const [index, svg] of svgs.entries()) writeFileSync(path.join(out, `${prefix}${deck.slides[index].id ?? index}.png`), await toPng(svg, {scale: 1}));
console.log(`${svgs.length} slides -> ${out}`);
