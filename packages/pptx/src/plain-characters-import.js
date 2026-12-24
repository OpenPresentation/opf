// Characters a file writes in a way OPF's text cannot hold, read before anything else looks at the parts of an opened file.
import {isSymbolEncodedFamily, mapSymbolText} from '@openpresentation/opf/symbol-font-encodings';

const MARKUP = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'};
// The tables name Wingdings' arrows in a block few text fonts have (U+1F868 to U+1F86B); in a line of text the plain arrow says the same.
const PLAIN_ARROWS = {'\u{1f868}': '←', '\u{1f869}': '↑', '\u{1f86a}': '→', '\u{1f86b}': '↓'};
const typeface = (properties, slot) => new RegExp(`<a:${slot}\\b[^>]*?\\btypeface="([^"]*)"`).exec(properties)?.[1];

/**
 * Numeric references (`&#8217;`, which some tools write for every character outside ASCII) as the characters; controls stay references.
 * A bullet's character is left as written: OPF's exports write it as a reference, and their records hold a fingerprint of that XML.
 */
export function plainReferences(xml) {
  if (!xml.includes('&#')) return xml;
  return xml.replace(/<a:buChar\b[^>]*>|&#(x[0-9a-f]+|\d+);/gi, (reference, number) => {
    if (!number) return reference;
    const code = Number(number.replace(/^x/i, '0x'));
    if (code < 0x20 || code > 0x10ffff || code >= 0x7f && code < 0xa0 || code >= 0xd800 && code < 0xe000) return reference;
    const character = String.fromCodePoint(code);
    return MARKUP[character] ?? character;
  });
}

/**
 * PowerPoint writes a symbol typed into ordinary text ("-->" becomes an arrow) as a private-use code (U+F0xx) in a run whose `a:sym`
 * names the symbol font, while the run's own font stays a text font. OPF has one font per run, so the code would mean nothing there: it
 * becomes the Unicode character the symbol font draws for it. A run set in a symbol font keeps its codes (docs/font-fidelity.md), and so
 * does one whose code the font's table has no character for.
 */
export function unicodeSymbolRuns(xml) {
  if (!xml.includes('<a:sym')) return xml;
  return xml.replace(/(<a:rPr\b(?:[^>]*[^/])?>)([\s\S]*?)(<\/a:rPr>\s*<a:t\b[^>]*>)([^<]*)/g, (whole, open, properties, between, text) => {
    const symbol = typeface(properties, 'sym');
    if (!symbol || !isSymbolEncodedFamily(symbol) || isSymbolEncodedFamily(typeface(properties, 'latin') ?? '')) return whole;
    return open + properties + between + text.replace(/[\uf020-\uf0ff]/g, code => {
      const unicode = mapSymbolText(symbol, code)[0].unicode;
      return unicode === null ? code : MARKUP[unicode] ?? PLAIN_ARROWS[unicode] ?? unicode;
    });
  });
}

/** Applies both to the XML parts of an opened file. */
export function readPlainCharacters(entries, decode, encode) {
  for (const path of Object.keys(entries)) {
    if (!/^ppt\/.+\.xml$/.test(path)) continue;
    const xml = decode(entries[path]), read = unicodeSymbolRuns(plainReferences(xml));
    if (read !== xml) entries[path] = encode(read);
  }
}
