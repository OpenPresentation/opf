// FR-14 (OPF 0.38): the drawing of a block's, group's or layout region's `surface`.
//
// The exporter draws each authored surface behind its content as native shapes: a preset (`card`, `emphasis`) as one rounded frame named
// `OPF surface <path>`, a SurfaceStyle as a shape block (`OPF shape <path>.surface`, and `OPF shape <path>.surface.scrim` for a picture's
// scrim, `OPF shape <path>.surface.bar` for its bar) and a picture (`OPF surface <path> picture`). Each carries one OPF_SURFACE_V1 tag `{v: 1, path, role}` (role `card`, `emphasis`,
// `frame`, `scrim`, `bar` or `picture`). The surface itself returns with the content structure (the block's or group's `surface` in the slide's
// OPF_SLIDE_V1 record; a region's in the layout record), so import consumes these shapes as its drawing, not as content: the name must be
// the one the exporter gives that role and path, and the tag the shape's only OPF tag. An edited fill or frame is not read back (the
// stored surface wins); a shape whose tag or name does not match is imported as an ordinary shape and reported.
import {XMLParser} from './xml.js';
import {attachTextTags, decodeTextTag} from './code-provenance.js';

const TAG = 'OPF_SURFACE_V1', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/tags';
const ROLES = new Set(['card', 'emphasis', 'frame', 'scrim', 'bar', 'picture']);
const parser = new XMLParser({ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, trimValues: false});
const decoder = new TextDecoder('utf-8', {fatal: true}), array = value => value === undefined ? [] : Array.isArray(value) ? value : [value];

/** The object name of a surface's preset frame (`OPF surface <path>`) or of its picture (`OPF surface <path> picture`). */
export const surfaceName = (path, role) => `OPF surface ${path}${role === 'picture' ? ' picture' : ''}`;

// The name the exporter gives a surface shape of `role` at `path`.
const expectedName = (path, role) => role === 'frame' ? `OPF shape ${path}.surface` : role === 'scrim' || role === 'bar' ? `OPF shape ${path}.surface.${role}` : surfaceName(path, role);

/** Tag every drawn surface shape and picture (records: object name to `{v, path, role}`). */
export function attachSurfaceTags(entries, records) {
  attachTextTags(entries, records, TAG, 'opfSurface', 'surface', {pictures: true});
}

/**
 * The surface drawings of one slide's shapes and pictures: `{shapes, pictures}`, Sets of the indexes (in `shapes` and `pictures`) that are a
 * surface's drawing and no content. A shape with an OPF_SURFACE_V1 tag that is ambiguous, beside another OPF tag or on a shape of another name
 * is left to ordinary import and reported (`invalid-surface-provenance`).
 */
export function importSurfaceShapes({shapes = [], pictures = []}, relationships, entries, report = () => {}) {
  const read = (node, properties) => {
    const tags = [];
    let unreadable = false;
    for (const link of array(node?.[properties]?.['p:nvPr']?.['p:custDataLst']?.['p:tags'])) {
      const rel = relationships.get(link['r:id']);
      if (rel?.type !== REL || rel.targetMode === 'External' || !entries[rel.path]) { unreadable = true; continue; }
      try { tags.push(...array(parser.parse(decoder.decode(entries[rel.path]))['p:tagLst']?.['p:tag'])); } catch { unreadable = true; }
    }
    const own = tags.filter(tag => String(tag.name).toUpperCase() === TAG);
    if (!own.length) return undefined;
    try {
      if (unreadable || own.length !== 1 || tags.some(tag => /^OPF_/i.test(tag.name) && String(tag.name).toUpperCase() !== TAG)) throw Error('Ambiguous surface identity.');
      const manifest = decodeTextTag(own[0].val);
      if (manifest?.v !== 1 || typeof manifest.path !== 'string' || !manifest.path.startsWith('slides.') || !ROLES.has(manifest.role)) throw Error('Invalid surface identity.');
      if (node[properties]?.['p:cNvPr']?.name !== expectedName(manifest.path, manifest.role) || (properties === 'p:nvPicPr') !== (manifest.role === 'picture')) throw Error('Surface shape renamed.');
      return true;
    } catch {
      report({code: 'invalid-surface-provenance', message: 'A tagged OPF surface shape was edited, renamed or is ambiguous, so it was imported as an ordinary shape; the block keeps the surface its stored structure names.'});
      return false;
    }
  };
  const consumed = {shapes: new Set(), pictures: new Set()};
  shapes.forEach((shape, index) => { if (read(shape, 'p:nvSpPr')) consumed.shapes.add(index); });
  pictures.forEach((picture, index) => { if (read(picture, 'p:nvPicPr')) consumed.pictures.add(index); });
  return consumed;
}
