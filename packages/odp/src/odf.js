// The OpenDocument side of toOdp: lengths, escaping, automatic styles (one per look, shared) and the package itself.
import { strToU8, zipSync } from 'fflate';

export const NAMESPACES = Object.entries({
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0', style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0', text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  xlink: 'http://www.w3.org/1999/xlink', dc: 'http://purl.org/dc/elements/1.1/', meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0', number: 'urn:oasis:names:tc:opendocument:xmlns:datastyle:1.0',
  svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0', chart: 'urn:oasis:names:tc:opendocument:xmlns:chart:1.0', dr3d: 'urn:oasis:names:tc:opendocument:xmlns:dr3d:1.0',
  presentation: 'urn:oasis:names:tc:opendocument:xmlns:presentation:1.0', smil: 'urn:oasis:names:tc:opendocument:xmlns:smil-compatible:1.0', anim: 'urn:oasis:names:tc:opendocument:xmlns:animation:1.0', chartooo: 'http://openoffice.org/2010/chart', loext: 'urn:org:documentfoundation:names:experimental:office:xmlns:loext:1.0',
}).map(([prefix, uri]) => `xmlns:${prefix}="${uri}"`).join(' ');

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
// Characters XML 1.0 cannot hold are left out.
// eslint-disable-next-line no-control-regex
export const escapeXml = (value) => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (character) => ENTITIES[character]);

const trim = (value) => String(Number(value.toFixed(3)));
/** Canvas pixels (96 to an inch) as centimetres, the unit LibreOffice itself writes. */
export const cm = (px) => `${trim(px * 2.54 / 96)}cm`;
export const pt = (px) => `${trim(px * 0.75)}pt`;
export const percent = (value) => `${trim(value * 100)}%`;

export const attributes = (values) => Object.entries(values).filter(([, value]) => value !== undefined).map(([key, value]) => ` ${key}="${escapeXml(value)}"`).join('');
export const element = (name, values = {}, children = '') => (children ? `<${name}${attributes(values)}>${children}</${name}>` : `<${name}${attributes(values)}/>`);

/** `#abc` or `#aabbcc` as OpenDocument takes a color, or undefined. */
export function color(value) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value ?? '')?.[1];
  if (!hex) return undefined;
  return `#${hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex}`.toLowerCase();
}

/** The styles of one document part: each distinct look is written once and named in the order it was first used. */
export class Styles {
  #names = new Map();
  #counts = new Map();
  xml = '';
  shared = '';
  fonts = new Map();

  /** The name of the automatic style with this content. */
  style(prefix, family, properties, values = {}) {
    const body = Object.entries(properties).filter(([, value]) => value && Object.values(value).some((entry) => entry !== undefined))
      .map(([kind, value]) => element(`style:${kind}-properties`, value)).join('');
    return this.add(prefix, (name) => `<style:style${attributes({ 'style:name': name, 'style:family': family, ...values })}>${body}</style:style>`, family + JSON.stringify(values) + body);
  }

  /** The name of a definition `write(name)` makes, in the automatic styles or (`shared`) the common ones. */
  add(prefix, write, key, shared = false) {
    const id = prefix + key, known = this.#names.get(id);
    if (known) return known;
    const count = (this.#counts.get(prefix) ?? 0) + 1, name = `${prefix}${count}`;
    this.#counts.set(prefix, count);
    this.#names.set(id, name);
    if (shared) this.shared += write(name);
    else this.xml += write(name);
    return name;
  }

  /** The font face declaration of a family; its name is the family's. */
  font(family) {
    if (family) this.fonts.set(family, `<style:font-face${attributes({ 'style:name': family, 'svg:font-family': /[^A-Za-z0-9-]/.test(family) ? `'${family.replaceAll("'", '')}'` : family })}/>`);
    return family;
  }

  get fontFaces() { return `<office:font-face-decls>${[...this.fonts.keys()].sort().map((family) => this.fonts.get(family)).join('')}</office:font-face-decls>`; }
}

const TYPE = 'application/vnd.oasis.opendocument.presentation';
/** One moment for every member, so the same deck always gives the same bytes. */
const MTIME = new Date(1980, 0, 1);

/** The .odp package: `mimetype` first and stored, as OpenDocument asks, then the parts and the manifest that lists them. */
export function writePackage(parts) {
  const entries = [['/', TYPE], ...parts.map(({ path, type }) => [path, type]), ...new Map(parts.filter((part) => part.folder).map((part) => [part.folder, part.folderType]))];
  const manifest = `<?xml version="1.0" encoding="UTF-8"?>\n<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">${entries
    .map(([path, type]) => element('manifest:file-entry', { 'manifest:full-path': path, 'manifest:version': path === '/' ? '1.3' : undefined, 'manifest:media-type': type })).join('')}</manifest:manifest>`;
  const files = { mimetype: [strToU8(TYPE), { level: 0, mtime: MTIME }] };
  for (const { path, data, stored } of parts) files[path] = [typeof data === 'string' ? strToU8(data) : data, { level: stored ? 0 : 6, mtime: MTIME }];
  files['META-INF/manifest.xml'] = [strToU8(manifest), { level: 6, mtime: MTIME }];
  return zipSync(files);
}
