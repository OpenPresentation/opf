// RR-96: color variants. design.variant writes the master clrMap and a per-slide clrMapOvr (with accent re-mapping); scheme-derived colors
// are schemeClr (the neutrals with lumMod/lumOff); fromPptx reads the map, the override and a scheme background back into design.variant.
import assert from 'node:assert/strict';
import {strFromU8, strToU8, unzipSync, zipSync} from 'fflate';
import {normalizeColorVariant, resolveColorRoles} from '@openpresentation/opf/composition';
import {fromPptx, toPptx} from '../dist/index.js';
import {clrMapOf, colorsInXml, themeColorsOf} from './helpers/scheme-colors.mjs';
import {FORMER_COLOR_SCHEME} from './helpers/former-default.mjs';

const ACCENTS = ['accent2', 'accent1', 'accent3', 'accent4', 'accent5', 'accent6'];
const data = {columns: ['Quarter', 'A', 'B'], rows: [['Q1', 3, 5], ['Q2', 5, 2], ['Q3', 2, 7]]};
const deck = (variant, slides) => ({name: 'Variants', language: 'en-US', design: {fontScheme: 'roboto', colorScheme: FORMER_COLOR_SCHEME, ...(variant ? {variant} : {})}, slides});
const slides = [
  // LH-03: `dataLabels: 'none'` keeps the value axis and gridlines of a small chart (two series of three points), whose neutrals this checks.
  {title: 'Chart', chart: {type: 'column', data, dataLabels: 'none'}},
  {title: 'Table', table: {columns: ['A', 'B'], rows: [['1', '2'], ['3', '4']]}},
  {title: 'Light', design: {variant: 'light1'}, text: 'A light slide in a dark deck.'},
  {title: 'Second light', design: {variant: 'light2'}, text: 'Another.'},
  {title: 'Light, permuted', design: {variant: {background: 'light1', accents: ['accent3', 'accent2', 'accent1', 'accent4', 'accent5', 'accent6']}}, text: 'Own accent order.'}
];
const open = async (document) => {
  const files = unzipSync(await toPptx(document));
  const text = name => strFromU8(files[name]);
  const theme = themeColorsOf(text('ppt/theme/theme1.xml'));
  const master = clrMapOf(text('ppt/slideMasters/slideMaster1.xml'));
  const override = index => { const xml = text(`ppt/slides/slide${index}.xml`); return /<a:overrideClrMapping/.test(xml) ? clrMapOf(xml.match(/<p:clrMapOvr>[\s\S]*?<\/p:clrMapOvr>/)[0]) : undefined; };
  return {files, text, theme, master, override};
};

// 1. The master map is the deck variant's; a slide with another variant overrides it, and only that slide.
{
  const {master, override} = await open(deck('dark1', slides));
  assert.deepEqual([master.bg1, master.tx1, master.bg2, master.tx2], ['dk1', 'lt1', 'dk2', 'lt2'], 'the master carries the dark1 map');
  assert.equal(override(1), undefined, 'a slide with the deck variant inherits the master map');
  assert.deepEqual([override(3).bg1, override(3).tx1], ['lt1', 'dk1']);
  assert.equal(override(4).bg1, 'lt2', 'light2 puts the second light slot on the background');
}

// 2. Accent re-mapping: the master and an override both carry the permutation; accent roles in content follow it.
{
  const {master, override, text, theme} = await open(deck({background: 'dark1', accents: ACCENTS}, slides));
  assert.equal(master.accent1, 'accent2'); assert.equal(master.accent2, 'accent1');
  assert.equal(override(3).bg1, 'lt1');
  assert.equal(override(3).accent1, 'accent1', 'a slide variant without accents uses the default accent order');
  assert.equal(override(5).accent1, 'accent3', 'a slide variant with accents carries its own order');
  assert.equal(override(5).accent3, 'accent1');
  // LH-55: on the dark panel both scheme series are lifted to 4.5:1 and written as literals. An authored role keeps the 3:1 floor, so a chart
  // that draws its second series in slot accent1 keeps it, written as the role that holds it through the map (accent2) as a schemeClr.
  const authored = await open(deck({background: 'dark1', accents: ACCENTS}, [{title: 'Chart', chart: {type: 'column', data, colors: ['accent2', 'accent1']}}]));
  assert.match(authored.text('ppt/charts/chart1.xml'),/<c:ser>[\s\S]*?<c:ser>[\s\S]*?<c:spPr><a:solidFill><a:schemeClr val="accent2"\/>/, 'the second series is the accent2 role');
  assert.ok(theme.accent1 && theme.accent2, 'the theme still holds the accent slots');
}

// 3. Scheme-derived colors are schemeClr: backgrounds, text, table lines and chart neutrals, resolved through the map in force.
{
  const {text, theme, master, override} = await open(deck('dark1', slides));
  const dark = text('ppt/slides/slide1.xml');
  assert.doesNotMatch(dark, /<p:bg>/, 'a slide with the deck variant takes the master background');
  assert.match(text('ppt/slideMasters/slideMaster1.xml'), /<p:bg>[\s\S]*?<a:schemeClr val="bg1"/, 'the master background is bg1');
  // DD-28: the chart text, gridline, axis line and table rules lie between the text and the background: roles whose transforms give core's
  // neutrals on this map (color-map-follow.mjs checks what they give on the others).
  const drawn = (xml, map) => { assert.doesNotMatch(xml, /srgbClr/, 'a neutral is no literal'); return colorsInXml(xml, theme, map)[0].hex; };
  const neutrals = background => resolveColorRoles(FORMER_COLOR_SCHEME, {variant: {background}}).neutrals;
  const gridlines = xml => xml.match(/<c:majorGridlines>[\s\S]*?<\/c:majorGridlines>/)[0];
  const axisLine = xml => xml.match(/<c:catAx>[\s\S]*?<c:spPr>([\s\S]*?)<\/c:spPr>/)[1];
  const chart = text('ppt/charts/chart1.xml');
  assert.equal(drawn(gridlines(chart), master), neutrals('dark1').gridline.hex.slice(1), 'the dark gridline');
  assert.equal(drawn(axisLine(chart), master), neutrals('dark1').axisLine.hex.slice(1), 'the dark axis line');
  const light = await open(deck('light1', slides)), lightChart = light.text('ppt/charts/chart1.xml');
  assert.equal(drawn(gridlines(lightChart), light.master), neutrals('light1').gridline.hex.slice(1), 'the light gridline');
  assert.ok(colorsInXml(text('ppt/slides/slide2.xml'), theme, master).some(color => color.role && color.hex === neutrals('dark1').border.hex.slice(1)), 'dark table lines');
  const lightText = colorsInXml(text('ppt/slides/slide3.xml'), theme, {...master, ...override(3)}).find(color => color.role === 'tx1');
  assert.equal(lightText.hex, theme.dk1, 'on the light slide tx1 resolves to the dark text slot');
  const darkText = colorsInXml(dark, theme, master).find(color => color.role === 'tx1');
  assert.equal(darkText.hex, theme.lt1, 'on the dark slide tx1 resolves to the light text slot');
}

// 4. Literals the document wrote stay literal, and so do the background and accents of a slide with its own color scheme.
{
  const {text} = await open(deck('dark1', [{title: 'Literal', subtitle: 'Literal', text: [{text: 'Pinned', color: '#123456'}]}, {title: 'Own scheme', design: {colorScheme: {id: 'own', accent1: '#C0392B'}}, text: 'x'}]));
  assert.match(text('ppt/slides/slide1.xml'), /<a:srgbClr val="123456"\/>/, 'a literal hex color stays sRGB');
  assert.doesNotMatch(text('ppt/slides/slide2.xml'), /<a:schemeClr val="(?:bg1|accent1)"/, 'a slide with its own color scheme keeps its background and accents literal');
  assert.match(text('ppt/slides/slide2.xml'), /<a:schemeClr val="tx1"/, 'its text is the text role, so that it reads when the slide gets a background style');
}

// 5. Round trip: the deck variant, the accent order and each slide's variant come back; a deck without a variant gains none.
{
  for (const variant of ['dark1', 'dark2', 'light1', 'light2', {background: 'dark1', accents: ACCENTS}]) {
    const imported = await fromPptx(await toPptx(deck(variant, slides)));
    // I1: the stated variant returns as written, also light1, which core implies for this deck (DD-07b: the default deck background is
    // studio's light1).
    assert.deepEqual(imported.design.variant, variant, `the ${JSON.stringify(variant)} deck variant returns`);
    assert.equal(imported.slides[2].design?.variant, 'light1', 'a slide variant returns');
    assert.equal(imported.slides[3].design?.variant, 'light2', 'a stated slide variant returns, also where it equals the deck variant');
    // Without the stored records the color map is the only evidence: an implied variant is not stated, and a slide repeats no deck variant.
    const bare = await fromPptx(await toPptx(deck(variant, slides), {provenance: false}));
    assert.deepEqual(normalizeColorVariant(bare.design?.variant ?? 'light1'), normalizeColorVariant(variant), `the ${JSON.stringify(variant)} map returns without records`);
    if (variant === 'light1') assert.equal(bare.design?.variant, undefined, 'light1 is implied, so the bare import states nothing');
    assert.equal(bare.slides[3].design?.variant, variant === 'light2' ? undefined : 'light2', 'without records a slide variant equal to the deck variant is not repeated');
    assert.equal(imported.slides[0].design?.variant, undefined, 'a slide with the deck variant carries none');
    assert.deepEqual(imported.slides[4].design?.variant, {background: 'light1', accents: ['accent3', 'accent2', 'accent1', 'accent4', 'accent5', 'accent6']}, 'a slide variant with accents returns whole');
  }
  const plain = await fromPptx(await toPptx(deck(undefined, [slides[0]])));
  assert.equal(plain.design?.variant, undefined, 'a deck with no variant imports with none');
  const shorthand = await fromPptx(await toPptx(deck('dark1', [slides[0]])));
  assert.equal(shorthand.design.variant, 'dark1', 'no accent change: the string shorthand');
}

// 6. A package whose color map is not one core describes reports it and keeps the deck as it was.
{
  const files = unzipSync(await toPptx(deck(undefined, [slides[0]])));
  const master = strFromU8(files['ppt/slideMasters/slideMaster1.xml']).replace(/<p:clrMap [^>]*\/>/, '<p:clrMap bg1="accent1" tx1="accent2" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>');
  const diagnostics = [];
  const imported = await fromPptx(zipSync({...files, 'ppt/slideMasters/slideMaster1.xml': strToU8(master)}), {onDiagnostic: d => diagnostics.push(d)});
  assert.equal(imported.design?.variant, undefined);
  assert.ok(diagnostics.some(d => d.code === 'unsupported-color-map'), 'the unsupported map is reported');
}

// 7. A picture background with a tone gets the preview's scrim (core's automatic scrim, LH-02): the tone variant's background under the text, directly
// above the picture and below the content.
{
  const src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const toned = tone => deck(undefined, [{title: 'Cover', text: 'Readable', design: {background: {type: 'image', src, alt: 'A picture', ...(tone ? {appearance: tone} : {})}}}]);
  const scrim = xml => xml.match(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*name="OPF background tone[\s\S]*?<\/p:sp>/)?.[0];
  for (const [tone, slot, dark] of [['dark', 'dk1', true], ['light', 'lt1', false]]) {
    const {text, theme, override, master} = await open(toned(tone));
    const xml = text('ppt/slides/slide1.xml'), shape = scrim(xml);
    assert.ok(shape, `${tone}: the scrim shape`);
    // The picture under it keeps its colors on every background style, so the scrim and the text on it name their slots.
    assert.match(shape, new RegExp(`<a:gradFill rotWithShape="1"><a:gsLst>(<a:gs pos="\\d+"><a:schemeClr val="${slot}"><a:alpha val="\\d+"/></a:schemeClr></a:gs>)+</a:gsLst><a:lin ang="(0|5400000)" scaled="0"/></a:gradFill>`), `${tone}: a gradient of the tone's background slot with alpha stops`);
    assert.match(shape, /<a:off x="0" y="0"\/>/, `${tone}: from the slide edge`);
    // The light tone's map is the deck's own on the default light1 ground (DD-07b), so that slide needs no override.
    assert.equal((override(1) ?? master).bg1, slot, `${tone}: the slide map is the tone's`);
    assert.ok(xml.indexOf('<p:pic>') < xml.indexOf('name="OPF background tone') && xml.indexOf('name="OPF background tone') < xml.indexOf('Readable'), `${tone}: picture, scrim, then content`);
    assert.ok(dark ? theme.dk1 : theme.lt1);
    const imported = await fromPptx(await toPptx(toned(tone)));
    assert.equal(imported.slides[0].design.background.appearance, tone, `${tone}: the tone returns`);
    assert.equal(imported.slides[0].design.variant, undefined, `${tone}: the tone states the variant`);
    assert.equal(JSON.stringify(imported.slides[0]).includes('OPF background tone'), false, `${tone}: the scrim is no content`);
  }
  const own = deck(undefined, [{title: 'Cover', text: 'Readable', design: {background: {type: 'image', src, alt: 'A picture', appearance: 'dark', overlay: {color: 'dark1', opacity: 0.5}}}}]);
  assert.equal(scrim((await open(own)).text('ppt/slides/slide1.xml')), undefined, 'an overlay of its own replaces the scrim');
  assert.equal(scrim((await open(toned(undefined))).text('ppt/slides/slide1.xml')), undefined, 'no tone, no scrim');
}

console.log('color-variants passed: master map, accent re-mapping, per-slide overrides, scheme-colored neutrals, literals, round trips and an unsupported map.');
