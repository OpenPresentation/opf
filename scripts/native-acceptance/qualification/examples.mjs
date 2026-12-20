import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';

const REF = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/iu;
const exampleId = (source) => `example-${createHash('sha256').update(source).digest('hex').slice(0, 24)}`;

/** An example build record has the same source and ID that the builder derives. */
export function isExampleBuild({ id, source }) {
  const ref = /^examples\/(.+)\.opf\.json$/u.exec(source)?.[1];
  return !!ref && REF.test(ref) && id === exampleId(source);
}

/** Resolve the exact JSON example named by a changelog fragment. */
export function resolveExample(root, manifest, ref) {
  if (typeof ref !== 'string' || !REF.test(ref)) {
    throw new Error('expected a relative example path');
  }
  const source = `examples/${ref}.opf.json`;
  const expected = path.join(realpathSync(root), source);
  if (realpathSync(expected) !== expected) throw new Error(`expected the exact file ${source}`);
  const { slides } = JSON.parse(readFileSync(expected, 'utf8'));
  if (!Array.isArray(slides) || slides.length === 0 || slides.some((slide) => !slide || typeof slide !== 'object' || Array.isArray(slide))) {
    throw new Error(`${source} has no valid slides array`);
  }
  const existing = manifest.decks.find((deck) => deck.source === source);
  if (existing) return { deck: existing, slideCount: slides.length };
  const id = exampleId(source);
  if (manifest.decks.some((deck) => deck.id === id)) throw new Error(`example ID ${id} conflicts with the manifest`);
  return { deck: { id, source }, slideCount: slides.length };
}
