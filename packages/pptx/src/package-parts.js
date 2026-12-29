/*! The XML of the package around the slides is adapted from PptxGenJS (https://github.com/gitbrent/PptxGenJS), Copyright (c) 2015-2022 Brent Ely, Copyright (c) 2026 lofcz, MIT License. */
// The parts of a PowerPoint package around its slides: properties, presentation, theme, master, layout and notes. Their text, white space
// included, is that of PptxGenJS (pptxgenjs-plus 4.3.4; see DEPENDENCY-NOTES.md), which wrote them before. index.js then writes what depends
// on the finished slides (theme colors, layouts, color maps) and adds masters, layouts and themes to the one of each that a deck starts with.
import {escapeXmlText as escape} from './xml-text.js';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
/** The XML declaration of most parts. */
export const DECLARATION = `${HEAD}\r\n`;
const DRAWING = 'http://schemas.openxmlformats.org/drawingml/2006/main', PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
export const OFFICE_RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
/** The namespaces of a presentation part's root element. */
export const NAMESPACES = `xmlns:a="${DRAWING}" xmlns:r="${OFFICE_RELATIONSHIPS}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"`;
/** The start of every shape tree. */
export const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const WHITE = '<p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>';
const COLOR_MAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const CREATION_ID = '<p:extLst><p:ext uri="{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}"><p14:creationId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="1024086991"/></p:ext></p:extLst>';

/** The application that wrote the file, and the author of a deck without one. */
export const APPLICATION_NAME = 'OPF';
/** Text whose carriage returns survive reading: XML reads a bare one as a line feed. */
const withReturns = value => escape(value).replace(/\r/g, '&#13;');

/** A relationships part: `[id number, type, target, external?]` each; a type is one of Office's unless it is a URL. */
export const relationshipsXml = entries => `${DECLARATION}<Relationships xmlns="${PACKAGE}/relationships">${entries.map(([id, type, target, external]) => `<Relationship Id="rId${id}" Type="${OFFICE_RELATIONSHIPS}/${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`).join('')}</Relationships>`;

/** A chart's workbook. */
export const chartRelationshipsXml = workbook => relationshipsXml([[1, 'package', `../embeddings/${workbook}`]]).replace('\r\n', '');

export const ROOT_RELATIONSHIPS = `${DECLARATION}<Relationships xmlns="${PACKAGE}/relationships">
		<Relationship Id="rId1" Type="${OFFICE_RELATIONSHIPS}/extended-properties" Target="docProps/app.xml"/>
		<Relationship Id="rId2" Type="${PACKAGE}/relationships/metadata/core-properties" Target="docProps/core.xml"/>
		<Relationship Id="rId3" Type="${OFFICE_RELATIONSHIPS}/officeDocument" Target="ppt/presentation.xml"/>
		</Relationships>`;

/** `media` holds the media types beyond the standard ones as `[extension, type]`; `charts` the chart numbers of each slide. */
export function contentTypesXml({media, charts}) {
  const byExtension = (extension, type) => `<Default Extension="${extension}" ContentType="${type}"/>`, part = (path, type) => `<Override PartName="/${path}" ContentType="application/vnd.openxmlformats-${type}+xml"/>`;
  const office = (path, type) => part(path, `officedocument.presentationml.${type}`);
  return `${DECLARATION}<Types xmlns="${PACKAGE}/content-types">`
    + [['xml', 'application/xml'], ['rels', 'application/vnd.openxmlformats-package.relationships+xml'], ['jpeg', 'image/jpeg'], ['jpg', 'image/jpeg'], ['svg', 'image/svg+xml'], ['png', 'image/png'], ['gif', 'image/gif'], ['m4v', 'video/mp4'], ['mp4', 'video/mp4'], ...media,
      ['vml', 'application/vnd.openxmlformats-officedocument.vmlDrawing'], ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']].map(entry => byExtension(...entry)).join('')
    + office('ppt/presentation.xml', 'presentation.main') + office('ppt/notesMasters/notesMaster1.xml', 'notesMaster') + office('ppt/slideMasters/slideMaster1.xml', 'slideMaster')
    + charts.map((numbers, index) => office(`ppt/slides/slide${index + 1}.xml`, 'slide') + numbers.map(number => part(`ppt/charts/chart${number}.xml`, 'officedocument.drawingml.chart')).join('')).join('')
    + office('ppt/presProps.xml', 'presProps') + office('ppt/viewProps.xml', 'viewProps') + part('ppt/theme/theme1.xml', 'officedocument.theme') + office('ppt/tableStyles.xml', 'tableStyles') + office('ppt/slideLayouts/slideLayout1.xml', 'slideLayout')
    + charts.map((_, index) => office(`ppt/notesSlides/notesSlide${index + 1}.xml`, 'notesSlide')).join('')
    + ` ${part('docProps/core.xml', 'package.core-properties')} ${part('docProps/app.xml', 'officedocument.extended-properties')}</Types>`;
}

export function appPropertiesXml({company, paragraphs, slides, hidden, notes}) {
  const variant = (type, value) => `\t\t\t<vt:variant><vt:${type}>${value}</vt:${type}></vt:variant>\n`;
  return `${DECLARATION}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
	
	
	<TotalTime>0</TotalTime>
	<Words>0</Words>
	<Application>${APPLICATION_NAME}</Application>
	<PresentationFormat>On-screen Show (16:9)</PresentationFormat>
	<Paragraphs>${paragraphs}</Paragraphs>
	<Slides>${slides}</Slides>
	<Notes>${notes}</Notes>
	<HiddenSlides>${hidden}</HiddenSlides>
	<MMClips>0</MMClips>
	<ScaleCrop>false</ScaleCrop>
	<HeadingPairs>
		<vt:vector size="6" baseType="variant">
${variant('lpstr', 'Fonts Used')}${variant('i4', 2)}${variant('lpstr', 'Theme')}${variant('i4', 1)}${variant('lpstr', 'Slide Titles')}${variant('i4', slides)}		</vt:vector>
	</HeadingPairs>
	<TitlesOfParts>
		<vt:vector size="${slides + 3}" baseType="lpstr">
			<vt:lpstr>Arial</vt:lpstr>
			<vt:lpstr>Calibri</vt:lpstr>
			<vt:lpstr>Office Theme</vt:lpstr>
			${Array.from({length: slides}, (_, index) => `<vt:lpstr>Slide ${index + 1}</vt:lpstr>`).join('')}
		</vt:vector>
	</TitlesOfParts>${company ? `\n\t<Company>${escape(company)}</Company>` : ''}
	<LinksUpToDate>false</LinksUpToDate>
	<SharedDoc>false</SharedDoc>
	
	<HyperlinksChanged>false</HyperlinksChanged>
	<AppVersion>16.0000</AppVersion>
	</Properties>`;
}

/** `timestamp` is the date the file was created and changed. */
export function corePropertiesXml({title, subject, author, keywords, language, timestamp}) {
  return `${HEAD}
	<cp:coreProperties xmlns:cp="${PACKAGE}/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
		<dc:title>${withReturns(title)}</dc:title>
		<dc:subject>${withReturns(subject)}</dc:subject>
		
		${keywords ? `<cp:keywords>${escape(keywords)}</cp:keywords>` : ''}
		
		
		
		${language ? `<dc:language>${escape(language)}</dc:language>` : ''}
		
		
		<dc:creator>${withReturns(author)}</dc:creator>
		<cp:lastModifiedBy>${escape(author)}</cp:lastModifiedBy>
		<cp:revision>1</cp:revision>
		<dcterms:created xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:created>
		<dcterms:modified xsi:type="dcterms:W3CDTF">${timestamp}</dcterms:modified>
	</cp:coreProperties>`;
}

// A paragraph style of one level: `head` holds the attributes before a:defTabSz, `lead` the elements before a:defRPr.
const levelXml = (level, head, size, {lead = '', font = 'mn'} = {}) => `<a:lvl${level}pPr ${head} defTabSz="914400" rtl="0" eaLnBrk="1" latinLnBrk="0" hangingPunct="1">${lead}<a:defRPr sz="${size}" kern="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+${font}-lt"/><a:ea typeface="+${font}-ea"/><a:cs typeface="+${font}-cs"/></a:defRPr></a:lvl${level}pPr>`;
const LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9], plainLevel = size => level => levelXml(level, `marL="${(level - 1) * 457200}" algn="l"`, size);

// The notes page is 7.5 x 10 in, portrait, as PowerPoint writes it; the notes master's placeholders are placed on it.
const NOTES_PAGE = '<p:notesSz cx="6858000" cy="9144000"/>';

/**
 * The first slide has relationship 2, after the master; the notes master follows the slides. Its list stands before the slides' (the order of
 * CT_Presentation): PowerPoint reads a list out of order as no notes master, and lists a font of its default theme among the deck's.
 */
export const presentationXml = ({slides, width, height}) => `${DECLARATION}<p:presentation ${NAMESPACES} firstSlideNum="1"  saveSubsetFonts="1" autoCompressPictures="0"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>`
  + `<p:notesMasterIdLst><p:notesMasterId r:id="rId${slides + 2}"/></p:notesMasterIdLst><p:sldIdLst>${Array.from({length: slides}, (_, index) => `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`).join('')}</p:sldIdLst>`
  + `<p:sldSz cx="${width}" cy="${height}"/>${NOTES_PAGE}<p:defaultTextStyle>${LEVELS.map(plainLevel(1800)).join('')}</p:defaultTextStyle></p:presentation>`;

export const presentationRelationshipsXml = slides => relationshipsXml([[1, 'slideMaster', 'slideMasters/slideMaster1.xml'], ...Array.from({length: slides}, (_, index) => [index + 2, 'slide', `slides/slide${index + 1}.xml`]),
  ...[['notesMaster', 'notesMasters/notesMaster1.xml'], ['presProps', 'presProps.xml'], ['viewProps', 'viewProps.xml'], ['theme', 'theme/theme1.xml'], ['tableStyles', 'tableStyles.xml']].map((entry, index) => [slides + 2 + index, ...entry])]);

export const PRESENTATION_PROPERTIES = `${DECLARATION}<p:presentationPr ${NAMESPACES}></p:presentationPr>`;
/** ppt/tableStyles.xml with the `styles` (a:tblStyle elements) of the package's tables. */
export const tableStylesPart = styles => `${DECLARATION}<a:tblStyleLst xmlns:a="${DRAWING}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"${styles ? `>${styles}</a:tblStyleLst>` : '/>'}`;
export const VIEW_PROPERTIES = `${DECLARATION}<p:viewPr ${NAMESPACES}><p:normalViewPr horzBarState="maximized"><p:restoredLeft sz="15611"/><p:restoredTop sz="94610"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr snapToGrid="0" snapToObjects="1"><p:cViewPr varScale="1"><p:scale><a:sx n="136" d="100"/><a:sy n="136" d="100"/></p:scale><p:origin x="216" y="312"/></p:cViewPr><p:guideLst/></p:cSldViewPr></p:slideViewPr><p:notesTextViewPr><p:cViewPr><p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:notesTextViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`;

// Office's fonts for each script, as [heading, body] where they differ.
const SCRIPT_FONTS = {
  Jpan: ['游ゴシック Light', '游ゴシック'], Hang: '맑은 고딕', Hans: ['等线 Light', '等线'], Hant: '新細明體', Arab: ['Times New Roman', 'Arial'],
  Hebr: ['Times New Roman', 'Arial'], Thai: ['Angsana New', 'Cordia New'], Ethi: 'Nyala', Beng: 'Vrinda', Gujr: 'Shruti',
  Khmr: ['MoolBoran', 'DaunPenh'], Knda: 'Tunga', Guru: 'Raavi', Cans: 'Euphemia', Cher: 'Plantagenet Cherokee', Yiii: 'Microsoft Yi Baiti',
  Tibt: 'Microsoft Himalaya', Thaa: 'MV Boli', Deva: 'Mangal', Telu: 'Gautami', Taml: 'Latha', Syrc: 'Estrangelo Edessa', Orya: 'Kalinga',
  Mlym: 'Kartika', Laoo: 'DokChampa', Sinh: 'Iskoola Pota', Mong: 'Mongolian Baiti', Viet: ['Times New Roman', 'Arial'], Uigh: 'Microsoft Uighur',
  Geor: 'Sylfaen', Armn: 'Arial', Bugi: 'Leelawadee UI', Bopo: 'Microsoft JhengHei', Java: 'Javanese Text', Lisu: 'Segoe UI', Mymr: 'Myanmar Text',
  Nkoo: 'Ebrima', Olck: 'Nirmala UI', Osma: 'Ebrima', Phag: 'Phagspa', Syrn: 'Estrangelo Edessa', Syrj: 'Estrangelo Edessa', Syre: 'Estrangelo Edessa',
  Sora: 'Nirmala UI', Tale: 'Microsoft Tai Le', Talu: 'Microsoft New Tai Lue', Tfng: 'Ebrima',
};
const FORMAT_SCHEME = `<a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:lumMod val="110000"/><a:satMod val="105000"/><a:tint val="67000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="103000"/><a:tint val="73000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="105000"/><a:satMod val="109000"/><a:tint val="81000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:satMod val="103000"/><a:lumMod val="102000"/><a:tint val="94000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:satMod val="110000"/><a:lumMod val="100000"/><a:shade val="100000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:lumMod val="99000"/><a:satMod val="120000"/><a:shade val="78000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/><a:miter lim="800000"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst><a:outerShdw blurRad="57150" dist="19050" dir="5400000" algn="ctr" rotWithShape="0"><a:srgbClr val="000000"><a:alpha val="63000"/></a:srgbClr></a:outerShdw></a:effectLst></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="93000"/><a:satMod val="150000"/><a:shade val="98000"/><a:lumMod val="102000"/></a:schemeClr></a:gs><a:gs pos="50000"><a:schemeClr val="phClr"><a:tint val="98000"/><a:satMod val="130000"/><a:shade val="90000"/><a:lumMod val="103000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="63000"/><a:satMod val="120000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="5400000" scaled="0"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme>`;

export function themeXml({headingFont, bodyFont}) {
  const slots = {dk2: '44546A', lt2: 'E7E6E6', accent1: '4472C4', accent2: 'ED7D31', accent3: 'A5A5A5', accent4: 'FFC000', accent5: '5B9BD5', accent6: '70AD47', hlink: '0563C1', folHlink: '954F72'};
  const colors = Object.entries(slots).map(([slot, hex]) => `<a:${slot}><a:srgbClr val="${hex}"/></a:${slot}>`).join('');
  const fonts = (latin, index) => `<a:latin typeface="${escape(latin)}"/><a:ea typeface=""/><a:cs typeface=""/>${Object.entries(SCRIPT_FONTS).map(([script, font]) => `<a:font script="${script}" typeface="${typeof font === 'string' ? font : font[index]}"/>`).join('')}`;
  return `${HEAD}<a:theme xmlns:a="${DRAWING}" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>${colors}</a:clrScheme>`
    + `<a:fontScheme name="Office"><a:majorFont>${fonts(headingFont, 0)}</a:majorFont><a:minorFont>${fonts(bodyFont, 1)}</a:minorFont></a:fontScheme>${FORMAT_SCHEME}</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/>`
    + '<a:extLst><a:ext uri="{05A4C25C-085E-4340-85A3-A5531E510DB2}"><thm15:themeFamily xmlns:thm15="http://schemas.microsoft.com/office/thememl/2012/main" name="Office Theme" id="{62F939B6-93AF-4DB8-9C6B-D6C7DFDC589F}" vid="{4A3C46E8-61CC-4603-A589-7422A47A8E4A}"/></a:ext></a:extLst></a:theme>';
}

// The body levels of the master: left margin, first-line indent, bullet and size.
const BODY_LEVELS = [[342900, -342900, '•', 3200], [742950, -285750, '–', 2800], [1143000, -228600, '•', 2400], [1600200, -228600, '–', 2000], [2057400, -228600, '»', 2000], [2514600, -228600, '•', 2000], [2971800, -228600, '•', 2000], [3429000, -228600, '•', 2000], [3886200, -228600, '•', 2000]];
const before = percent => `<a:spcBef><a:spcPct val="${percent}"/></a:spcBef>`;
// The master's name; its bullets take the theme's body font, as its text does.
export const MASTER = `${DECLARATION}<p:sldMaster ${NAMESPACES}><p:cSld name="pptx.gallery"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld>${COLOR_MAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:hf sldNum="0" hdr="0" ftr="0" dt="0"/>`
  + `<p:txStyles> <p:titleStyle>  ${levelXml(1, 'algn="ctr"', 4400, {lead: `${before(0)}<a:buNone/>`, font: 'mj'})} </p:titleStyle>`
  + ` <p:bodyStyle>${BODY_LEVELS.map(([margin, indent, bullet, size], index) => `  ${levelXml(index + 1, `marL="${margin}" indent="${indent}" algn="l"`, size, {lead: `${before(20000)}<a:buFont typeface="+mn-lt"/><a:buChar char="${bullet}"/>`})}`).join('')} </p:bodyStyle>`
  + ` <p:otherStyle>  <a:defPPr><a:defRPr lang="en-US"/></a:defPPr>${LEVELS.map(level => `  ${plainLevel(1800)(level)}`).join('')} </p:otherStyle></p:txStyles></p:sldMaster>`;
export const MASTER_RELATIONSHIPS = relationshipsXml([[1, 'slideLayout', '../slideLayouts/slideLayout1.xml'], [2, 'theme', '../theme/theme1.xml']]);

export const LAYOUT = `${HEAD}
		<p:sldLayout ${NAMESPACES} preserve="1">
		<p:cSld name="DEFAULT">${WHITE}<p:spTree>${EMPTY_TREE}</p:spTree></p:cSld>
		<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
export const LAYOUT_RELATIONSHIPS = relationshipsXml([[1, 'slideMaster', '../slideMasters/slideMaster1.xml']]);

// The notes master of PptxGenJS 4.0.1 with its header, date, slide image, body, footer and slide number placeholders. pptxgenjs-plus drops
// them, which sets the notes page layout in PowerPoint (Notes Page view, printing); PowerPoint opened this one in every native check.
export const NOTES_MASTER = `${DECLARATION}<p:notesMaster ${NAMESPACES}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr><p:sp><p:nvSpPr><p:cNvPr id="2" name="Header Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="hdr" sz="quarter"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="2971800" cy="458788"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle><a:lvl1pPr algn="l"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Date Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="dt" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="3884613" y="0"/><a:ext cx="2971800" cy="458788"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle><a:lvl1pPr algn="r"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:fld id="{5282F153-3F37-0F45-9E97-73ACFA13230C}" type="datetimeFigureOut"><a:rPr lang="en-US"/><a:t>7/23/19</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="4" name="Slide Image Placeholder 3"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="5" name="Notes Placeholder 4"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0"/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p><a:p><a:pPr lvl="1"/><a:r><a:rPr lang="en-US"/><a:t>Second level</a:t></a:r></a:p><a:p><a:pPr lvl="2"/><a:r><a:rPr lang="en-US"/><a:t>Third level</a:t></a:r></a:p><a:p><a:pPr lvl="3"/><a:r><a:rPr lang="en-US"/><a:t>Fourth level</a:t></a:r></a:p><a:p><a:pPr lvl="4"/><a:r><a:rPr lang="en-US"/><a:t>Fifth level</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="6" name="Footer Placeholder 5"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="ftr" sz="quarter" idx="4"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="0" y="8685213"/><a:ext cx="2971800" cy="458787"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="b"/><a:lstStyle><a:lvl1pPr algn="l"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp><p:sp><p:nvSpPr><p:cNvPr id="7" name="Slide Number Placeholder 6"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldNum" sz="quarter" idx="5"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="3884613" y="8685213"/><a:ext cx="2971800" cy="458787"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr vert="horz" lIns="91440" tIns="45720" rIns="91440" bIns="45720" rtlCol="0" anchor="b"/><a:lstStyle><a:lvl1pPr algn="r"><a:defRPr sz="1200"/></a:lvl1pPr></a:lstStyle><a:p><a:fld id="{CE5E9CC1-C706-0F49-92D6-E571CC5EEA8F}" type="slidenum"><a:rPr lang="en-US"/><a:t>‹#›</a:t></a:fld><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp></p:spTree><p:extLst><p:ext uri="{BB962C8B-B14F-4D97-AF65-F5344CB8AC3E}"><p14:creationId xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" val="1024086991"/></p:ext></p:extLst></p:cSld>${COLOR_MAP}<p:notesStyle>${LEVELS.map(plainLevel(1200)).join('')}</p:notesStyle></p:notesMaster>`;
/** index.js gives the notes master its own copy of the finished theme (master-themes.js). */
export const NOTES_MASTER_RELATIONSHIPS = `${DECLARATION}<Relationships xmlns="${PACKAGE}/relationships">
		<Relationship Id="rId1" Type="${OFFICE_RELATIONSHIPS}/theme" Target="../theme/theme1.xml"/>
		</Relationships>`;

/** The notes of slide `number`; a slide without notes has an empty page. */
export function notesXml(text, number) {
  const run = text ? `<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${text.includes('\r') ? withReturns(text) : escape(text.replace(/\n/g, '\r\n'))}</a:t></a:r>` : '';
  const placeholder = (id, name, locks, type, body = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name} Placeholder ${id - 1}"/><p:cNvSpPr><a:spLocks noGrp="1"${locks}/></p:cNvSpPr><p:nvPr><p:ph type="${type}/></p:nvPr></p:nvSpPr><p:spPr/>${body && `<p:txBody><a:bodyPr/><a:lstStyle/><a:p>${body}</a:p></p:txBody>`}</p:sp>`;
  return `${DECLARATION}<p:notes ${NAMESPACES}><p:cSld><p:spTree>${EMPTY_TREE}${placeholder(2, 'Slide Image', ' noRot="1" noChangeAspect="1"', 'sldImg"')}${placeholder(3, 'Notes', '', 'body" idx="1"', `${run}<a:endParaRPr lang="en-US" dirty="0"/>`)}`
    + `${placeholder(4, 'Slide Number', '', 'sldNum" sz="quarter" idx="10"', `<a:fld id="{F7021451-1387-4CA6-816F-3879F97B5CBC}" type="slidenum"><a:rPr lang="en-US"/><a:t>${number}</a:t></a:fld><a:endParaRPr lang="en-US"/>`)}</p:spTree>${CREATION_ID}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}
export const notesRelationshipsXml = number => `${HEAD}
		<Relationships xmlns="${PACKAGE}/relationships">
			<Relationship Id="rId1" Type="${OFFICE_RELATIONSHIPS}/notesMaster" Target="../notesMasters/notesMaster1.xml"/>
			<Relationship Id="rId2" Type="${OFFICE_RELATIONSHIPS}/slide" Target="../slides/slide${number}.xml"/>
		</Relationships>`;
