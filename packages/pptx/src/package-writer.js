// OPF's own PowerPoint package: slides, their relationships, media, notes and the parts around them (package-parts.js), from the calls
// index.js makes for each slide. It has the few methods of the vendored PptxGenJS fork that index.js uses, and its parts are
// byte-identical to the fork's (pptxgenjs-plus 4.3.4, MIT, vendor/pptxgenjs/LICENSE) after src/vendor-compat.js: the same object ids,
// relationship numbers and part names.
//
// Each object has its own writer (chart-, table-, shape- and picture-writer.js). A deck with an object that its writer does not cover is
// written by the fork as a whole: `uncovered` holds the reasons, and `replay` makes the same calls on the fork's presentation.
import {strToU8} from 'fflate';
import {chartParts, chartWriterPlan} from './chart-writer.js';
import * as parts from './package-parts.js';
import {pictureWriterPlan, pictureXml} from './picture-writer.js';
import {emu, isExtent, isPlace, shapeWriterPlan, shapeXml, textWriterPlan} from './shape-writer.js';
import {tableWriterPlan, tableXml} from './table-writer.js';
import {hasOnly, isColor, isText, solidFillXml} from './text-writer.js';
import {escapeXmlText as escape} from './xml-text.js';

/** Internal option of toPptx for the comparison tools, not public API: `{mode: 'own' | 'vendor', report}`; `mode: 'vendor'` leaves the deck to the fork, and `report` gets `{package, covered, reason}`. */
export const PACKAGE_WRITER = Symbol.for('@openpresentation/opf-pptx/package-writer');

const CHART = 'http://schemas.openxmlformats.org/drawingml/2006/chart', TABLE = 'http://schemas.openxmlformats.org/drawingml/2006/table';
const SLIDE_NAMESPACES = `${parts.NAMESPACES} xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="a14"`;
const FIRST_TABLE_ID = 1579011935;
const PICTURE = /^data:image\/(\w+);base64,/;

const bytesOf = uri => Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1).replace(/\s+/g, '')), char => char.charCodeAt(0));

class Slide {
  constructor(owner, number) {
    Object.assign(this, {owner, number, calls: [], objects: [], links: new Map(), hyperlinks: [], charts: [], media: [], paragraphs: 0, shapes: 0, notes: undefined, backgroundColor: undefined, picture: undefined, isHidden: false});
    // A property that this class does not know is an error, not lost.
    Object.preventExtensions(this);
  }

  // The slide's relationships are numbered in the order its objects need them.
  nextRelationship() { return this.hyperlinks.length + this.charts.length + this.media.length + 1; }

  // A link object used twice on a slide is one relationship.
  link(hyperlink) {
    if (!hyperlink || this.links.has(hyperlink)) return;
    const id = this.nextRelationship();
    this.links.set(hyperlink, id);
    this.hyperlinks.push(hyperlink.slide === undefined ? [id, 'hyperlink', escape(hyperlink.url), true] : [id, 'slide', `slide${hyperlink.slide}.xml`]);
  }

  image(data, name, type) {
    const [, extension] = PICTURE.exec(data), same = type !== 'image' && this.media.find(entry => entry.type === type && entry.data === data);
    const id = this.nextRelationship(), target = same ? same.target : name(this.media.length + 1, extension);
    this.media.push({id, target, type, extension, data});
    return id;
  }

  place(method, args, name, {plan, reason}, write) {
    this.calls.push([method, args]);
    this.owner.report(method, name, reason);
    if (plan) this.objects.push(write(plan));
    return this;
  }

  // A frame's box is not in the plan of its table or chart.
  frame({plan, reason}, {objectName, x, y, w, h}) {
    if (reason) return {reason};
    return isText(objectName) && [x, y].every(isPlace) && [w, h].every(value => value > 0 && isExtent(value)) ? {plan} : {reason: 'frame box'};
  }

  // The fork's color of text without one; every text here has its own.
  set color(value) { this.calls.push(['color', value]); }

  set hidden(value) {
    this.calls.push(['hidden', value]);
    this.isHidden = Boolean(value);
  }

  set background(value) {
    this.calls.push(['background', value]);
    if (hasOnly(value, 'color') && isColor(value.color)) this.backgroundColor = value.color;
    else if (hasOnly(value, 'data') && isText(value.data) && PICTURE.test(value.data)) {
      // The fork takes every background for a PNG; index.js replaces the part.
      this.picture = this.image(value.data, number => `../media/Slide-${this.number}-image-${number}.png`, 'image');
    } else this.owner.report('background', `Slide ${this.number}`, 'background of another form');
  }

  // A shape without a name takes its place among the slide's shapes and text boxes.
  addShape(shape, given) { return this.addSp('addShape', shape, given, shapeWriterPlan, 'Shape'); }
  addText(text, given) { return this.addSp('addText', text, given, textWriterPlan, 'Text'); }
  addSp(method, subject, given, planOf, kind) {
    const options = {...given, objectName: given?.objectName || `${kind} ${this.shapes}`};
    this.shapes += 1;
    return this.place(method, [subject, given], options.objectName, planOf(subject, options), plan => {
      const runs = Array.isArray(plan.text) ? plan.text : [];
      this.link(plan.options.hyperlink);
      for (const {options: {hyperlink}} of runs) this.link(hyperlink);
      this.paragraphs += Math.max(1, runs.length);
      return id => shapeXml(plan, id, hyperlink => this.links.get(hyperlink));
    });
  }

  addImage(options) {
    return this.place('addImage', [options], options.objectName, pictureWriterPlan(options), plan => {
      const type = `image/${PICTURE.exec(options.data)[1]}`, image = this.image(options.data, (number, extension) => `../media/image-${this.number}-${number}.${extension}`, type);
      this.link(plan.hyperlink);
      return id => pictureXml(plan, id, image, this.links.get(plan.hyperlink));
    });
  }

  addTable(rows, options) {
    return this.place('addTable', [rows, options], options.objectName, this.frame(tableWriterPlan(rows, options), options), plan => {
      for (const {text} of rows.flat()) if (Array.isArray(text)) for (const run of text) this.link(run.options?.hyperlink);
      const {objectName, x, y, w, h} = options, table = tableXml(plan, hyperlink => this.links.get(hyperlink));
      return id => `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="${escape(objectName)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr>  <p:nvPr><p:extLst><p:ext uri="{D42A27DB-BD31-4B8C-83A1-F6EECF244321}"><p14:modId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="${FIRST_TABLE_ID + id - 2}"/></p:ext></p:extLst></p:nvPr></p:nvGraphicFramePr>`
        + `<p:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></p:xfrm><a:graphic><a:graphicData uri="${TABLE}">${table}    </a:graphicData>  </a:graphic></p:graphicFrame>`;
    });
  }

  addChart(type, data, options) {
    // A combined chart takes its options in place of the data.
    const own = options ?? (Array.isArray(type) ? data : undefined) ?? {};
    return this.place('addChart', options === undefined ? [type, data] : [type, data, options], own.objectName, this.frame(chartWriterPlan(type, data, options), own), plan => {
      const {objectName, title, x, y, w, h} = own, relationship = this.nextRelationship(), number = this.owner.addChart(objectName, plan);
      this.charts.push([relationship, 'chart', `../charts/chart${number}.xml`, number]);
      return id => `<p:graphicFrame> <p:nvGraphicFramePr><p:cNvPr id="${id}" name="${escape(objectName)}"${title ? ` title="${escape(title)}"` : ''}/>   <p:cNvGraphicFramePr/><p:nvPr></p:nvPr> </p:nvGraphicFramePr> <p:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></p:xfrm>`
        + ` <a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">  <a:graphicData uri="${CHART}">   <c:chart r:id="rId${relationship}" xmlns:c="${CHART}"/>  </a:graphicData> </a:graphic></p:graphicFrame>`;
    });
  }

  // The notes take an object id, though they are a part of their own.
  addNotes(text) {
    this.calls.push(['addNotes', [text]]);
    this.notes = `${this.notes ?? ''}${text}`;
    this.objects.push(() => '');
    return this;
  }

  xml() {
    const fill = this.picture ? `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId${this.picture}"><a:lum/></a:blip><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill>` : this.backgroundColor ? solidFillXml(this.backgroundColor) : '';
    return `${parts.DECLARATION}<p:sld ${SLIDE_NAMESPACES}${this.isHidden ? ' show="0"' : ''}><p:cSld name="Slide ${this.number}">${fill && `<p:bg><p:bgPr>${fill}<a:effectLst/></p:bgPr></p:bg>`}<p:spTree>${parts.EMPTY_TREE}${this.objects.map((write, index) => write(index + 2)).join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }

  relationshipsXml() {
    const next = this.nextRelationship();
    return parts.relationshipsXml([...this.hyperlinks, ...this.charts.map(([id, type, target]) => [id, type, target]), ...this.media.map(({id, target}) => [id, 'image', target]),
      [next, 'slideLayout', '../slideLayouts/slideLayout1.xml'], [next + 1, 'notesSlide', `../notesSlides/notesSlide${this.number}.xml`]]);
  }
}

export class PackageWriter {
  /** `properties`: `{width, height}` in inches, `{title, subject, author, company, keywords, language}` and the theme's `{headingFont, bodyFont}`. `onObject` gets `{method, name, reason}` of each object. */
  constructor(properties, onObject) {
    Object.assign(this, {properties, onObject, slides: [], charts: [], chartPlans: new Map(), uncovered: []});
  }

  report(method, name, reason) {
    if (reason) this.uncovered.push(reason);
    this.onObject?.({method, name, reason});
  }

  addSlide() {
    this.slides.push(new Slide(this, this.slides.length + 1));
    return this.slides.at(-1);
  }

  /** `chartPlans` keeps the plans by object name, for a deck that the fork writes (attachOwnChart). */
  addChart(name, plan) {
    this.chartPlans.set(name, plan);
    return this.charts.push(plan);
  }

  /** Makes the calls of every slide on the fork's `presentation`. */
  replay(presentation) {
    for (const {calls} of this.slides) {
      const slide = presentation.addSlide();
      for (const [method, args] of calls) {
        if (Array.isArray(args)) slide[method](...args);
        else slide[method] = args;
      }
    }
  }

  /** The parts of the package, part name to bytes. `mtime` is the date of the files in a chart's workbook. */
  entries({mtime} = {}) {
    const {slides, charts, properties} = this, {width, height} = properties, count = slides.length, output = {};
    const write = (path, xml) => { output[path] = strToU8(xml); };
    // A media type beyond the standard ones is declared once.
    const standard = new Set(['image/jpeg', 'image/svg+xml', 'image/png', 'image/gif']), media = [];
    for (const {type, extension} of slides.flatMap(slide => slide.media)) if (type !== 'image' && !standard.has(type)) {
      standard.add(type);
      media.push([extension, type]);
    }
    write('[Content_Types].xml', parts.contentTypesXml({media, charts: slides.map(slide => slide.charts.map(entry => entry[3]))}));
    write('_rels/.rels', parts.ROOT_RELATIONSHIPS);
    write('docProps/app.xml', parts.appPropertiesXml({company: properties.company, slides: count, paragraphs: slides.reduce((sum, slide) => sum + slide.paragraphs, 0), hidden: slides.filter(slide => slide.isHidden).length, notes: slides.filter(slide => slide.notes !== undefined).length}));
    write('docProps/core.xml', parts.corePropertiesXml(properties));
    write('ppt/presentation.xml', parts.presentationXml({slides: count, width: emu(width), height: emu(height)}));
    write('ppt/_rels/presentation.xml.rels', parts.presentationRelationshipsXml(count));
    write('ppt/presProps.xml', parts.PRESENTATION_PROPERTIES);
    write('ppt/tableStyles.xml', parts.TABLE_STYLES);
    write('ppt/viewProps.xml', parts.VIEW_PROPERTIES);
    write('ppt/theme/theme1.xml', parts.themeXml(properties));
    write('ppt/slideMasters/slideMaster1.xml', parts.MASTER);
    write('ppt/slideMasters/_rels/slideMaster1.xml.rels', parts.MASTER_RELATIONSHIPS);
    write('ppt/slideLayouts/slideLayout1.xml', parts.LAYOUT);
    write('ppt/slideLayouts/_rels/slideLayout1.xml.rels', parts.LAYOUT_RELATIONSHIPS);
    write('ppt/notesMasters/notesMaster1.xml', parts.NOTES_MASTER);
    write('ppt/notesMasters/_rels/notesMaster1.xml.rels', parts.NOTES_MASTER_RELATIONSHIPS);
    for (const slide of slides) {
      write(`ppt/slides/slide${slide.number}.xml`, slide.xml());
      write(`ppt/slides/_rels/slide${slide.number}.xml.rels`, slide.relationshipsXml());
      write(`ppt/notesSlides/notesSlide${slide.number}.xml`, parts.notesXml(slide.notes, slide.number));
      write(`ppt/notesSlides/_rels/notesSlide${slide.number}.xml.rels`, parts.notesRelationshipsXml(slide.number));
      for (const {target, data} of slide.media) output[target.replace('..', 'ppt')] ??= bytesOf(data);
    }
    charts.forEach((plan, index) => {
      const number = index + 1, workbook = `Microsoft_Excel_Worksheet${number}.xlsx`, {chart, workbook: bytes} = chartParts(plan, {mtime});
      output[`ppt/charts/chart${number}.xml`] = chart;
      output[`ppt/embeddings/${workbook}`] = bytes;
      write(`ppt/charts/_rels/chart${number}.xml.rels`, parts.chartRelationshipsXml(workbook));
    });
    return output;
  }
}
