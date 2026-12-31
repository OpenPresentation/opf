import { fontPolicyFor } from '@openpresentation/opf';

// Keynote names a font by its PostScript name, one name for each face of a family.
const WEIGHTS = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' };
/** Families whose files OPF never holds, with the names that do not follow `Family-Style`: regular, bold, italic, bold italic. */
const FOUR = (regular, bold = `${regular}-Bold`, italic = `${regular}-Italic`, both = `${regular}-BoldItalic`) => [regular, bold, italic, both];
const NAMES = {
  Arial: FOUR('ArialMT', 'Arial-BoldMT', 'Arial-ItalicMT', 'Arial-BoldItalicMT'), 'Arial Black': FOUR('Arial-Black', 'Arial-Black', 'Arial-Black', 'Arial-Black'), 'Arial Narrow': FOUR('ArialNarrow'),
  Calibri: FOUR('Calibri'), Cambria: FOUR('Cambria'), Candara: FOUR('Candara'), Consolas: FOUR('Consolas'), Constantia: FOUR('Constantia'), Corbel: FOUR('Corbel'), Georgia: FOUR('Georgia'), Verdana: FOUR('Verdana'), Tahoma: FOUR('Tahoma'),
  'Courier New': FOUR('CourierNewPSMT', 'CourierNewPS-BoldMT', 'CourierNewPS-ItalicMT', 'CourierNewPS-BoldItalicMT'), 'Times New Roman': FOUR('TimesNewRomanPSMT', 'TimesNewRomanPS-BoldMT', 'TimesNewRomanPS-ItalicMT', 'TimesNewRomanPS-BoldItalicMT'),
  Helvetica: FOUR('Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'), 'Helvetica Neue': FOUR('HelveticaNeue'), 'Trebuchet MS': FOUR('TrebuchetMS', 'TrebuchetMS-Bold', 'TrebuchetMS-Italic', 'Trebuchet-BoldItalic'),
  Impact: FOUR('Impact', 'Impact', 'Impact', 'Impact'), 'Segoe UI': FOUR('SegoeUI'), Aptos: FOUR('Aptos'), 'Aptos Display': FOUR('Aptos-Display', 'Aptos-Display-Bold', 'Aptos-Display-Italic', 'Aptos-Display-BoldItalic'),
};
/** What stands for a code font that no Mac comes with: Keynote would set it in Helvetica, and the columns of the code would come apart. */
const CODE = FOUR('Menlo-Regular', 'Menlo-Bold', 'Menlo-Italic', 'Menlo-BoldItalic');
const isCode = (family) => /(?:^|[\s_-])(?:mono|monospace|typewriter)(?:[\s_-]|$)|mono$|^(?:consolas|fira code|source code pro|cascadia code|inconsolata|lucida console)$/i.test(family) && !fontPolicyFor(family)?.availability.includes('macos');
const known = new WeakMap();

/** The PostScript name in a font file's `name` table, or undefined. */
function postScriptName(dataUrl) {
  const start = String(dataUrl ?? '').indexOf('base64,') + 7;
  if (start < 7) return undefined;
  const read = (offset, length) => {
    const from = Math.floor(offset / 3) * 4, text = atob(dataUrl.slice(start + from, start + from + Math.ceil((length + 3) / 3) * 4)), skip = offset % 3;
    return Uint8Array.from({ length: Math.max(0, Math.min(length, text.length - skip)) }, (_, i) => text.charCodeAt(i + skip));
  };
  const u16 = (bytes, at) => bytes[at] << 8 | bytes[at + 1], u32 = (bytes, at) => (u16(bytes, at) * 65536) + u16(bytes, at + 2);
  try {
    const count = u16(read(4, 2), 0), directory = read(12, count * 16);
    for (let i = 0; i < count; i++) {
      if (String.fromCharCode(...directory.subarray(i * 16, i * 16 + 4)) !== 'name') continue;
      const at = u32(directory, i * 16 + 8), head = read(at, 6), records = read(at + 6, u16(head, 2) * 12), text = at + u16(head, 4);
      for (let r = 0; r < u16(head, 2); r++) {
        if (u16(records, r * 12 + 6) !== 6) continue;
        const name = String.fromCharCode(...read(text + u16(records, r * 12 + 10), u16(records, r * 12 + 8)).filter(Boolean));
        if (/^[\x21-\x7e]+$/.test(name)) return name;
      }
    }
  } catch { /* A file that cannot be read names nothing. */ }
  return undefined;
}

/** The face a run is drawn in: `{ font_name, bold, italic }`, with the deck's own family as `compatibility_font_name` where another one stands for it. */
export function fontOf(run, fonts, named) {
  const drawn = run.families[0] ?? 'Helvetica Neue', family = named(drawn), weight = Math.round(run.weight / 100) * 100;
  let names = fonts && known.get(fonts);
  if (fonts && !names) known.set(fonts, names = new Map());
  const key = `${family}/${weight}/${run.italic}`;
  if (names?.has(key)) return names.get(key);
  let faces = family !== drawn ? [] : (fonts?.embeddedFonts ?? []).filter((face) => face.family === family);
  if (!faces.length && family === drawn) faces = fonts?.registry?.selectEmbeddedFonts?.((face) => face.family === family)?.filter((face) => face.family === family) ?? [];
  const face = faces.find((entry) => (entry.weight ?? 400) === weight && Boolean(entry.italic) === Boolean(run.italic));
  const style = `${weight === 400 && run.italic ? '' : WEIGHTS[weight] ?? 'Regular'}${run.italic ? 'Italic' : ''}`;
  const own = NAMES[family]?.[(weight >= 600 ? 1 : 0) + (run.italic ? 2 : 0)];
  const found = { font_name: own ?? (face && postScriptName(face.dataUrl)) ?? `${family.replace(/[^\x21-\x7e]|[\s()[\]{}<>/%]/g, '')}-${style}`, bold: weight >= 700, italic: Boolean(run.italic) };
  if (isCode(family)) Object.assign(found, { font_name: CODE[(weight >= 600 ? 1 : 0) + (run.italic ? 2 : 0)], compatibility_font_name: family });
  names?.set(key, found);
  return found;
}

const BY_NAME = new Map(Object.entries(NAMES).flatMap(([family, names]) => names.map((name, i) => [name, { family, bold: i % 2 === 1, italic: i > 1 }])));
const STYLE = /^(?:(?:Extra|Ultra|Semi|Demi)?(?:Light|Bold)|Thin|Regular|Roman|Book|Medium|Heavy|Black)?(?:Italic|Oblique|It)?(?:MT)?$/i;
/** The family a PostScript name stands for, with its spaces: `RedHatDisplay-Bold` is the bold of Red Hat Display. */
export function familyOf(name) {
  const known = BY_NAME.get(name);
  if (known) return known;
  const at = name.lastIndexOf('-'), style = at > 0 ? name.slice(at + 1) : '', own = STYLE.test(style) ? name.slice(0, at) : name;
  const family = own.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([A-Za-z])-([A-Za-z])/g, '$1 $2');
  return { family, bold: own !== name && /bold|heavy|black/i.test(style), italic: own !== name && /ital|obli|it$/i.test(style) };
}
