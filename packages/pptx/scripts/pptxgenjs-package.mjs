// PptxGenJS (pptxgenjs-plus 4.3.4, a development dependency) in the place of OPF's own package writer, for scripts/compare-writers.mjs
// and the tests that compare the two. toPptx takes it through the internal option PACKAGE_WRITER; no shipped code uses it.
//
// OPF's writer took over the output of PptxGenJS after the corrections below, which put a few parts of pptxgenjs-plus back to the
// PptxGenJS 4.0.1 output that the native PowerPoint, Keynote and parity evidence was gathered on (RR-17). Every rule names the upstream
// change it undoes; docs/pptxgenjs-plus-migration.md lists all output changes. The corrections that toPptx made to every file after PptxGenJS
// wrote it, and that OPF's writers now write directly, follow in `corrected`.
import PptxGenJS from 'pptxgenjs-plus';
import {unzipSync, zipSync} from 'fflate';
import {repairChartWorkbookRanges} from '../dist/chart-workbook.js';
import {MASTER, NOTES_MASTER} from '../dist/package-parts.js';
import {regularRunsStateWeight} from '../dist/template-layouts.js';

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

const escape = value => value.replace(/[&<>"'\r]/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\r': '&#13;'})[char]);
const application = xml => xml.replace(/<Application>[^<]*<\/Application>/, '<Application>OPF</Application>');
const dated = (xml, timestamp) => xml.replace(/(<dcterms:(created|modified) xsi:type="dcterms:W3CDTF">)[^<]*/g, `$1${timestamp}`);

// Chart parts and workbooks are numbered over every slide of the process; the package numbers its own from 1.
function renumbered(entries) {
  const numbers = pattern => Object.keys(entries).flatMap(part => pattern.exec(part)?.[1] ?? []).map(Number).sort((a, b) => a - b);
  const maps = [['chart', '.xml', numbers(/^ppt\/charts\/chart(\d+)\.xml$/)], ['Microsoft_Excel_Worksheet', '.xlsx', numbers(/^ppt\/embeddings\/Microsoft_Excel_Worksheet(\d+)\.xlsx$/)]];
  const rename = value => maps.reduce((result, [name, extension, ids]) => result.replace(new RegExp(`(?<=/)${name}(\\d+)\\${extension}`, 'g'), (_, id) => `${name}${ids.indexOf(Number(id)) + 1}${extension}`), value);
  return Object.fromEntries(Object.entries(entries).map(([part, bytes]) => [rename(part), /\.rels$|^\[Content_Types\]/.test(part) ? encoder.encode(rename(text(bytes))) : bytes]));
}

// PptxGenJS has no option for a header row, for regular text in one, nor for the margins and lines of cells that another one covers
// (table-writer.js `cellEdges`).
function withTableOptions(xml, tables) {
  const names = {left: 'lnL', right: 'lnR', top: 'lnT', bottom: 'lnB'};
  return xml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g, frame => {
    const options = tables.get(/name="([^"]*)"/.exec(frame)[1]);
    if (!options) return frame;
    const regular = [...options.regular];
    let row = -1;
    return frame.replace('<a:tblPr/>', `<a:tblPr firstRow="${options.firstRow ? 1 : 0}"/>`).replace(/<a:tr\b[\s\S]*?<\/a:tr>/g, rowXml => {
      row += 1;
      let column = -1;
      return rowXml.replace(/<a:tc>[\s\S]*?<\/a:tc>|<a:tc (?![^>]*Merge)[\s\S]*?<\/a:tc>/g, cell => regular.shift() ? regularRunsStateWeight(cell) : cell).replace(/<a:tcPr\b([^>]*?)(?:\/>|>([\s\S]*?)<\/a:tcPr>)/g, (cell, attributes, contents = '') => {
        column += 1;
        const {margins, lines} = options.cellEdges?.[row][column] ?? {};
        if (margins) attributes = `${attributes.replace(/ mar[LRTB]="[^"]*"/g, '')} marT="${margins[0]}" marR="${margins[1]}" marB="${margins[2]}" marL="${margins[3]}"`;
        for (const [edge, name] of Object.entries(names)) if (lines?.[edge]) {
          const {width, fill, dash} = lines[edge], line = `<a:${name} w="${width}" cap="flat" cmpd="sng" algn="ctr">${fill}<a:prstDash val="${dash}"/></a:${name}>`;
          const existing = new RegExp(`<a:${name}\\b[\\s\\S]*?</a:${name}>`);
          contents = existing.test(contents) ? contents.replace(existing, line) : contents + line;
        }
        return contents ? `<a:tcPr${attributes}>${contents}</a:tcPr>` : cell;
      });
    });
  });
}

function corrected(raw, {timestamp, workbookAuthor = 'OPF'}, {tables, notes}) {
  const entries = renumbered(raw), change = (part, rewrite) => { entries[part] = encoder.encode(rewrite(text(entries[part]))); };
  // The master's name and its bullets in the theme's font.
  entries['ppt/slideMasters/slideMaster1.xml'] = encoder.encode(MASTER);
  change('docProps/app.xml', xml => application(xml).replace(/\s*<Company><\/Company>/, ''));
  change('docProps/core.xml', xml => dated(xml, timestamp).replace(/(<dc:(title|subject|creator)>)([^<]*)/g, (_, open, _name, value) => open + value.replace(/\r/g, '&#13;')));
  // The notes master before the slides (CT_Presentation), and a standard notes page.
  change('ppt/presentation.xml', xml => {
    const list = /<p:notesMasterIdLst>[\s\S]*?<\/p:notesMasterIdLst>/.exec(xml)[0];
    return xml.replace(list, '').replace('</p:sldMasterIdLst>', `</p:sldMasterIdLst>${list}`).replace(/<p:notesSz\b[^>]*\/>/, '<p:notesSz cx="6858000" cy="9144000"/>');
  });
  // Notes with a carriage return keep it.
  for (const [part, authored] of notes) if (authored.includes('\r')) change(part, xml => xml.replace(/(type="body"[\s\S]*?<a:t>)[^<]*/, (_, before) => before + escape(authored)));
  for (const part of Object.keys(entries)) {
    if (tables.size && /^ppt\/slides\/slide\d+\.xml$/.test(part)) change(part, xml => withTableOptions(xml, tables));
    if (!part.endsWith('.xlsx')) continue;
    const workbook = repairChartWorkbookRanges(unzipSync(entries[part])), edit = (path, rewrite) => { workbook[path] = encoder.encode(rewrite(text(workbook[path]))); };
    const author = workbookAuthor.replace(/[&<>\r]/g, escape);
    edit('docProps/app.xml', application);
    edit('docProps/core.xml', xml => dated(xml, timestamp).replace(/(<(dc:creator|cp:lastModifiedBy)>)[^<]*/g, (_, open) => open + author));
    // A gap is an empty cell.
    edit('xl/worksheets/sheet1.xml', xml => xml.replace(/(<c r="[^"]*")><v>(?:null|undefined)?<\/v><\/c>/g, '$1/>'));
    entries[part] = zipSync(workbook, {level: 0});
  }
  return entries;
}

// A fixed sequence: PptxGenJS picks a random color for a line or slice past the palette.
async function withFixedRandom(callback) {
  const random = Math.random;
  let state = 1;
  Math.random = () => (state = (1664525 * state + 1013904223) >>> 0) / 0x100000000;
  try { return await callback(); } finally { Math.random = random; }
}

/** The package writer that toPptx uses for `{[PACKAGE_WRITER]: pptxgenjsPackage}`: PptxGenJS's own slides, and its parts as `entries`. */
export function pptxgenjsPackage(properties) {
  const {width, height, title, subject, author, company, keywords, language, headingFont, bodyFont} = properties;
  const pptx = new PptxGenJS();
  pptx.defineLayout({name: 'OPF', width, height});
  Object.assign(pptx, {layout: 'OPF', title, subject, author, company, revision: '1', theme: {headFontFace: headingFont, bodyFontFace: bodyFont}});
  if (keywords || language) pptx.documentProps = {...(keywords ? {keywords} : {}), ...(language ? {language} : {})};
  const tables = new Map(), notes = new Map();
  let slides = 0;
  return {
    addSlide: () => {
      const slide = pptx.addSlide(), number = slides += 1, {addTable, addNotes} = slide;
      slide.addTable = (rows, {firstRow, cellEdges, ...options}) => {
        tables.set(options.objectName, {firstRow, cellEdges, regular: rows.flat().map(cell => cell.options?.regular)});
        return addTable.call(slide, rows, options);
      };
      slide.addNotes = value => {
        notes.set(`ppt/notesSlides/notesSlide${number}.xml`, value);
        return addNotes.call(slide, value);
      };
      return slide;
    },
    entries: async () => corrected(legacyVendorOutput(unzipSync(await withFixedRandom(() => pptx.write({outputType: 'uint8array'})))), properties, {tables, notes}),
  };
}
