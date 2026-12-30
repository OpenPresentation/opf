// What saving a deck needs before a slide is drawn, whatever the file format: the options, the text a drawn path names, links
// and the files clips play.
import { assetSource, clipValue } from '@openpresentation/opf';
import { mathToText, parseMath } from '@openpresentation/opf/composition';
import { CLIPS } from './pictures.js';
import { readMp4 } from './mp4.js';

const OPTIONS = new Set(['fonts', 'catalogs', 'imageResolver', 'clipResolver', 'models', 'pictureLuminance', 'pictureSizes', 'variables', 'date', 'strictAssets', 'strictReferences', 'textRasterPadding', 'glyphFallback', 'onDiagnostic', 'rasterize', 'chartMode']);
/** Throws, through `fail(message, details)`, what is wrong with the options of `name`; `more` names the options only that format has, each true or false. */
export function checkOptions(options, name, fail, more = []) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) fail(`${name} options must be an object.`);
  for (const key of Object.keys(options)) if (!OPTIONS.has(key) && !more.includes(key)) fail(`${name} has no option "${key}".`, { option: key });
  for (const key of ['onDiagnostic', 'rasterize', 'imageResolver', 'clipResolver']) if (options[key] !== undefined && typeof options[key] !== 'function') fail(`${name} ${key} must be a function.`, { option: key });
  for (const key of more) if (options[key] !== undefined && typeof options[key] !== 'boolean') fail(`${name} ${key} must be true or false.`, { option: key });
  if (options.chartMode !== undefined && !['native', 'shapes'].includes(options.chartMode)) fail(`${name} chartMode must be "native" or "shapes".`, { option: 'chartMode' });
}

/** The authored value a drawn path names (`slides.0.blocks.1.list.2.text`), as one string, or undefined. */
export function textAt(presentation, path) {
  let value = presentation;
  for (const key of String(path ?? '').split('.')) {
    if (value === null || typeof value !== 'object') return undefined;
    value = value[key];
  }
  const flat = (entry) => (typeof entry === 'string' ? entry : typeof entry === 'number' ? String(entry) : Array.isArray(entry) ? (entry.every((run) => typeof run === 'string' || typeof run?.text === 'string') ? entry.map(flat).join('') : undefined) : entry && typeof entry === 'object' && entry.text !== undefined ? flat(entry.text) : undefined);
  return flat(value);
}

/** The name a deck gives a font that is drawn with another: the file names the deck's font, as its reader may have it. */
export const authoredNames = (fonts) => (family) => fonts?.substitutions?.find((entry) => entry.substitute && entry.resolvedFamily === family)?.requestedFamily ?? family;

/** A web, mail or phone address; other links do not open from a file. */
export const webLink = (href) => (/^(https?:|mailto:|tel:)/i.test(href ?? '') ? href : undefined);

/**
 * The file a clip plays: `{ bytes, type, source, clip, movie }`, or undefined, and it is then drawn as its picture. `movie` is
 * its length and size when it is an MP4.
 */
export async function clipFile(item, { presentation, clipResolver, diagnose }) {
  const clip = clipValue(item.value ?? item.payload?.video);
  if (!clip || !clipResolver) return undefined;
  const source = assetSource(presentation, clip.src);
  let bytes, reason;
  try { bytes = await clipResolver(source, { presentation, path: item.path }); } catch (error) {
    if (error?.name === 'AbortError') throw error;
    reason = error instanceof Error ? error.message : String(error);
  }
  const movie = bytes && readMp4(bytes), type = movie ? 'video/mp4' : clip.mediaType ?? { webm: 'video/webm', ogv: 'video/ogg', mov: 'video/quicktime' }[/\.([a-z0-9]+)(?:[?#]|$)/i.exec(source)?.[1]?.toLowerCase()];
  if (bytes && CLIPS[type]) return { bytes, type, source, clip, movie };
  if (bytes || reason) diagnose({ code: 'clip-not-embedded', path: item.path, message: `${reason ?? 'The clip is not an MP4, WebM, Ogg or QuickTime file.'} Its picture stands for it.` });
  return undefined;
}

/** The equations in a value of the deck, in order: `{ tex, display }`. */
function equationsIn(value, found = []) {
  if (Array.isArray(value)) for (const entry of value) equationsIn(entry, found);
  else if (value && typeof value === 'object') {
    if (typeof value.math === 'string') found.push({ tex: value.math, display: false });
    else for (const entry of Object.values(value)) equationsIn(entry, found);
  }
  return found;
}

/** The equation a drawn one stands for: `path` names the value it is in, `label` is what it says in words. */
export function equationAt(presentation, path, label) {
  let value = presentation;
  for (const key of String(path ?? '').split('.')) value = value?.[key];
  const found = typeof value === 'string' && /\.math$/.test(path) ? [{ tex: value, display: true }] : equationsIn(value);
  return found.find(({ tex }) => mathToText(parseMath(tex).node) === label) ?? (found.length === 1 ? found[0] : undefined);
}
