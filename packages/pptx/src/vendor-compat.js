// RR-17 (opf-pptx#162): opf-pptx exports through pptxgenjs-plus 4.3.4 (vendor/pptxgenjs, UPSTREAM.json), the maintained
// PptxGenJS fork. A few of its output changes are not correctness fixes for opf-pptx and would change what PowerPoint shows
// or what the exporter's own contracts guarantee; this module puts those parts back to the PptxGenJS 4.0.1 output that the
// native PowerPoint, Keynote and parity evidence was gathered on. It runs on the raw package, before any other
// normalization. Every rule names the upstream change it undoes; docs/pptxgenjs-plus-migration.md lists all output changes.
import {NOTES_MASTER} from './package-parts.js';

const decoder = new TextDecoder(), encoder = new TextEncoder();
const text = bytes => decoder.decode(bytes);

// pptxgenjs-plus genXmlTextBody writes `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang=".."/></a:p></p:txBody>`
// into every shape without text ("Shapes without text still require a <p:txBody>"); 4.0.1 wrote none. CT_Shape's txBody
// is optional (ECMA-376 Part 1, 19.3.1.43, minOccurs 0) and PowerPoint opened text-less shapes in every native check;
// an empty body would make every card frame, connector and marker an (empty) text shape for editors and importers.
const EMPTY_SHAPE_TEXT = /<p:txBody><a:bodyPr\/><a:lstStyle\/><a:p><a:endParaRPr lang="[^"]*"\/><\/a:p><\/p:txBody>(?=<\/p:sp>)/g;

/** Rewrites the raw pptxgenjs-plus entries in place (part name -> bytes). */
export function legacyVendorOutput(entries) {
  for (const part of Object.keys(entries)) {
    if (/^ppt\/slides\/slide\d+\.xml$/.test(part)) {
      const xml = text(entries[part]), output = xml.replace(EMPTY_SHAPE_TEXT, '');
      if (output !== xml) entries[part] = encoder.encode(output);
    }
  }
  // pptxgenjs-plus 2d3e872 ("emit a minimal notes master") drops the notes master's placeholders. The repair it cites came from the notes
  // master sharing the slide theme, which opf-pptx already fixes (FF-05, master-themes.js).
  if (entries['ppt/notesMasters/notesMaster1.xml']) entries['ppt/notesMasters/notesMaster1.xml'] = encoder.encode(NOTES_MASTER);
  // pptxgenjs-plus 7c92136 ("spec-valid notes theme2") gives the notes master its own default Office theme (Office colors,
  // Office font scheme). 4.0.1 pointed the notes master at theme1, and opf-pptx then gives it a copy of the finished deck
  // theme (FF-05, giveNotesMastersOwnThemes), so PowerPoint lists only the deck's fonts. Point it back at theme1 and drop
  // the vendor theme; the FF-05 copy replaces it after every theme rewrite.
  const rels = 'ppt/notesMasters/_rels/notesMaster1.xml.rels';
  if (entries[rels] && entries['ppt/theme/theme2.xml']) {
    const relsXml = text(entries[rels]);
    if (relsXml.includes('Target="../theme/theme2.xml"')) {
      entries[rels] = encoder.encode(relsXml.replace('Target="../theme/theme2.xml"', 'Target="../theme/theme1.xml"'));
      delete entries['ppt/theme/theme2.xml'];
      const types = text(entries['[Content_Types].xml']);
      entries['[Content_Types].xml'] = encoder.encode(types.replace(/<Override PartName="\/ppt\/theme\/theme2\.xml"[^>]*\/>/, ''));
    }
  }
  return entries;
}
