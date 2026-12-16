import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { gallery } from '@openpresentation/gallery';
import * as renderer from '../dist/index.js';
const ids = ['cover', 'cover-split', 'section', 'section-picture', 'agenda-beside', 'statement', 'closing', 'list-beside', 'pillars', 'comparison', 'process', 'faq', 'dashboard', 'team'];
const KEYS = ['contentAlignment', 'contentBox', 'imageFit', 'listBullet', 'listStyle', 'mirror'];
const main = Object.fromEntries(ids.map((id) => [id, JSON.parse(execSync(`git show origin/main:packages/gallery/catalog/layouts/${id}.json`, { cwd: '../..' }).toString())]));
// main's records in the 0.38 form apart from the stripped keys: take the current record and put back main's values of the six keys.
const restored = Object.fromEntries(ids.map((id) => { const now = structuredClone(gallery.layouts[id]); const old = main[id].design ?? {}; now.design = { ...(now.design ?? {}) }; for (const key of KEYS) if (old[key] !== undefined) now.design[key] = old[key]; return [id, now]; }));
const oldGallery = { ...gallery, layouts: { ...gallery.layouts, ...restored } };
const files = []; const walk = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith('.opf.json')) files.push(p); } };
walk('../../examples');
const per = Object.fromEntries(ids.map((id) => [id, { slides: 0, differ: [] }]));
for (const file of files) {
  let doc; try { doc = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { continue; }
  const picks = (doc.slides ?? []).map((slide, index) => [slide, index]).filter(([slide]) => typeof slide.layout === 'string' && ids.includes(slide.layout.replace(/^default:/, '')));
  if (!picks.length) continue;
  const design = Object.fromEntries(Object.entries(doc.design ?? {}).filter(([key]) => !KEYS.includes(key)));
  const catalogs = structuredClone(doc.catalogs ?? {}); for (const group of Object.values(catalogs)) for (const id of ids) if (group?.layouts) delete group.layouts[id];
  const input = { ...doc, design, catalogs };
  const indexes = picks.map(([, index]) => index + 1);
  let a, b;
  try { a = renderer.toSvg(input, indexes, { catalogs: [gallery] }); b = renderer.toSvg(input, indexes, { catalogs: [oldGallery] }); } catch (error) { console.log('skip', path.basename(file), error.message.slice(0, 80)); continue; }
  picks.forEach(([slide, index], n) => { const id = slide.layout.replace(/^default:/, ''); per[id].slides++; if (a[n] !== b[n]) per[id].differ.push(`${path.basename(file)}#${index}`); });
}
for (const [id, row] of Object.entries(per)) console.log(id.padEnd(16), 'slides', String(row.slides).padStart(3), 'differ', row.differ.length, row.differ.slice(0, 4).join(' '));
