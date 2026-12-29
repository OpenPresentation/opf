// The pictures of an .odp: each distinct one once under Pictures/, with the size a crop is counted in.

const EXTENSION = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/bmp': 'bmp' };
const bytesOf = (base64) => { const text = atob(base64), out = new Uint8Array(text.length); for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i); return out; };

/** The bytes and media type of a `data:` URI, or undefined. */
export function dataUri(uri) {
  const match = /^data:([^;,]+)((?:;[^;,]*)*),([\s\S]*)$/.exec(uri ?? '');
  if (!match) return undefined;
  const type = match[1].toLowerCase();
  try { return { type, bytes: /;base64$/i.test(match[2]) ? bytesOf(match[3].replace(/\s+/g, '')) : new TextEncoder().encode(decodeURIComponent(match[3])) }; } catch { return undefined; }
}

/** A picture's size in pixels and how many canvas pixels LibreOffice counts for one of them (its resolution). */
export function pictureSize(bytes, type) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), ascii = (at, length) => String.fromCharCode(...bytes.subarray(at, at + length));
  try {
    if (type === 'image/png') {
      let unit = 1;
      for (let at = 8; at + 12 <= bytes.length;) {
        const length = view.getUint32(at), name = ascii(at + 4, 4);
        if (name === 'pHYs' && bytes[at + 16] === 1 && view.getUint32(at + 8) > 0) unit = 96 / (view.getUint32(at + 8) * 0.0254);
        if (name === 'IDAT') break;
        at += length + 12;
      }
      return { width: view.getUint32(16), height: view.getUint32(20), unit };
    }
    if (type === 'image/gif') return { width: view.getUint16(6, true), height: view.getUint16(8, true), unit: 1 };
    if (type === 'image/jpeg') {
      let unit = 1;
      for (let at = 2; at + 9 < bytes.length;) {
        if (bytes[at] !== 0xff) { at++; continue; }
        const marker = bytes[at + 1];
        if (marker === 0xff || (marker >= 0xd0 && marker <= 0xd9)) { at += marker === 0xff ? 1 : 2; continue; }
        const length = view.getUint16(at + 2);
        if (marker === 0xe0 && ascii(at + 4, 4) === 'JFIF') { const kind = bytes[at + 11], density = view.getUint16(at + 12); if (density > 1 && kind === 1) unit = 96 / density; else if (density > 1 && kind === 2) unit = 96 / (density * 2.54); }
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5), unit };
        at += length + 2;
      }
    }
    if (type === 'image/webp') {
      const kind = ascii(12, 4);
      if (kind === 'VP8X') return { width: 1 + (view.getUint32(24, true) & 0xffffff), height: 1 + (bytes[27] | bytes[28] << 8 | bytes[29] << 16), unit: 1 };
      if (kind === 'VP8 ') return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, unit: 1 };
      if (kind === 'VP8L') { const bits = view.getUint32(21, true); return { width: 1 + (bits & 0x3fff), height: 1 + (bits >> 14 & 0x3fff), unit: 1 }; }
    }
    if (type === 'image/svg+xml') {
      const open = /<svg\b[^>]*>/i.exec(new TextDecoder().decode(bytes.subarray(0, 65536)))?.[0] ?? '', length = (key) => { const found = new RegExp(`\\s${key}\\s*=\\s*["']([\\d.]+)(?:px)?["']`).exec(open); return found ? Number(found[1]) : undefined; };
      const box = /\sviewBox\s*=\s*["']([^"']+)/.exec(open)?.[1].trim().split(/[\s,]+/).map(Number);
      const width = length('width') ?? box?.[2], height = length('height') ?? box?.[3];
      if (width && height) return { width, height, unit: 1 };
    }
  } catch { /* A picture that cannot be measured is drawn into its box. */ }
  return {};
}

/** The clips LibreOffice plays, by media type. */
export const CLIPS = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/ogg': 'ogv', 'video/quicktime': 'mov' };
export class Pictures {
  #known = new Map();
  #clips = 0;
  parts = [];

  add(bytes, type, key) {
    const known = this.#known.get(key);
    if (known) return known;
    const extension = EXTENSION[type];
    if (!extension) return undefined;
    const path = `Pictures/${String(this.parts.length + 1).padStart(4, '0')}.${extension}`, entry = { path, type, ...pictureSize(bytes, type) };
    this.parts.push({ path, type, data: bytes, stored: extension !== 'svg' });
    this.#known.set(key, entry);
    return entry;
  }

  /** A clip's file; equal files are one part. */
  clip(bytes, type, key) {
    const known = this.#known.get(key);
    if (known) return known;
    const entry = { path: `Media/clip${this.#clips += 1}.${CLIPS[type]}`, type };
    this.parts.push({ path: entry.path, type, data: bytes, stored: true });
    this.#known.set(key, entry);
    return entry;
  }

  embedded(uri) {
    const known = this.#known.get(uri);
    if (known) return known;
    const data = dataUri(uri);
    return data && this.add(data.bytes, data.type, uri);
  }
}

const escape = (value) => String(value).replace(/[&<>"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[character]);
/**
 * A drawing inside the drawing (the renderer's cropped picture) as a moved group with a clip. Where it fills `box` the edge of the new drawing crops it, and
 * it gets no clip: LibreOffice 26.8 leaves a picture inside two clips out of a PDF.
 */
function flattened(body, box) {
  let count = 0;
  return body.replace(/<svg\b([^>]*)>/g, (_, text) => {
    const at = (name) => Number(new RegExp(`\\s${name}="([^"]*)"`).exec(text)?.[1] ?? 0), move = `<g transform="translate(${at('x')} ${at('y')})">`;
    if (['x', 'y', 'width', 'height'].every((name) => Math.abs(at(name) - box[name]) < 0.01)) return `${move}<g>`;
    const id = `crop-${count += 1}`;
    return `${move}<clipPath id="${id}"><rect x="0" y="0" width="${at('width')}" height="${at('height')}"/></clipPath><g clip-path="url(#${id})">`;
  }).replace(/<\/svg>/g, '</g></g>');
}

/** Elements of the slide's drawing as an SVG of their own, cropped to `box`, with the definitions they use. */
export function regionSvg(tree, nodes, box) {
  const used = new Map(), collect = (text) => {
    for (const [, id] of text.matchAll(/(?:href="#|url\(#)([^")]+)/g)) {
      const node = tree.definitions.get(id);
      if (!node || used.has(id)) continue;
      const source = tree.source.slice(node.start, node.end);
      used.set(id, source);
      collect(source);
    }
  };
  const body = nodes.map((node) => {
    const source = tree.source.slice(node.start, node.end), parent = node.parent;
    collect(source);
    const style = Object.entries(parent.style).map(([key, value]) => ` ${key}="${escape(value)}"`).join('');
    return `<g transform="matrix(${parent.matrix.join(' ')})"${parent.opacity < 1 ? ` opacity="${parent.opacity}"` : ''}${style}>${source}</g>`;
  }).join('');
  const n = (value) => String(Number(value.toFixed(3)));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${n(box.width)}" height="${n(box.height)}" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}"><defs>${[...used.values()].join('')}</defs>${flattened(body.replace(/\sdata-opf-[\w-]+="[^"]*"/g, ''), box)}</svg>`;
}

