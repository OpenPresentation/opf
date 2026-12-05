// RR-89: chart series colors as theme colors.
//
// Core's chartSeriesPalette gives series i the deck scheme's accent (i + 1) for the first six series, or the chart's own
// `chart.colors` entry. When the chart panel keeps that color exactly (chartPaletteForFill only adjusts a color that falls short of 3:1
// contrast), the series is written as `<a:schemeClr val="accentN"/>` so re-theming the deck in PowerPoint recolors the chart, as
// chart-highlight.js does for the highlight accent. A hex entry, a tint (series 7 to 12) and an adjusted color stay `srgbClr`.
const hex6 = value => String(value).replace(/^#/, '').toUpperCase();

/**
 * The scheme value (`accent1`, `tx2`, ...) of each palette color that may be written as a theme color, or undefined.
 * `colors` is the chart's authored `colors`, `preferred` and `adjusted` the palette before and after the panel adjustment, `schemeFor`
 * maps a color reference and its resolved hex to a scheme value when the deck theme holds that color (theme-colors.js). A color the
 * panel adjusted, a hex or variable entry and a tint (series 7 to 12) have none.
 */
export function chartPaletteSchemes(colors, preferred, adjusted, schemeFor, accents, soft) {
  const authored = Array.isArray(colors) ? colors : [];
  return preferred.map((color, index) => {
    if (hex6(color) !== hex6(adjusted[index])) return undefined;
    const entry = typeof authored[index] === 'string' ? authored[index].trim() : undefined;
    // RR-96: series i is the slot the variant's accent order puts at position i (accent i + 1 by default), and schemeFor names the role that slot has.
    // An entry that does not resolve keeps the scheme color of its position (core softens it as a scheme series, `soft`).
    const slot = () => index < 6 ? schemeFor(accents?.[index] ?? `accent${index + 1}`, hex6(color)) : undefined;
    const value = entry !== undefined ? (/^[A-Za-z]/.test(entry) ? schemeFor(entry, hex6(color)) : undefined) ?? (soft?.[index] ? slot() : undefined) : slot();
    // LH-105: `adjusted` is the full-strength palette and `soft` core's chartSoftColors; a softened accent is its slot with core's transforms.
    const transforms = soft?.[index];
    if (!transforms) return value;
    return value ? {val: value, satMod: transforms.satMod, ...(transforms.lumMod !== undefined ? {lumMod: transforms.lumMod} : {}), ...(transforms.lumOff !== undefined ? {lumOff: transforms.lumOff} : {})} : undefined;
  });
}

/**
 * The DrawingML of a palette scheme value: a slot name (`accent1`), or LH-105's softened accent `{val, satMod, lumMod, lumOff}`: the slot
 * with the HSL transforms core's softenChartPalette applied, so re-theming the deck in PowerPoint keeps the series soft.
 */
export function schemeColorXml(scheme) {
  if (typeof scheme === 'string') return `<a:schemeClr val="${scheme}"/>`;
  const transforms = ['satMod', 'lumMod', 'lumOff'].filter(name => scheme[name] !== undefined).map(name => `<a:${name} val="${scheme[name]}"/>`).join('');
  return `<a:schemeClr val="${scheme.val}">${transforms}</a:schemeClr>`;
}

const srgbIn = (block, hex, scheme) => block.replace(new RegExp(`<a:srgbClr val="${hex}"\\s*/>`, 'gi'), () => schemeColorXml(scheme));

/**
 * Rewrite the series fills of a generated classic chart part to scheme colors. Series are matched to the palette by position (the
 * generated part has one c:ser per plotted series in palette order; pie, doughnut and similar charts color category i, one c:dPt each).
 * Only series and point shape properties (c:spPr, and the marker's) are touched, never text properties.
 */
export function applyChartSchemeColors(xml, palette, schemes, {circular = false} = {}) {
  if (!schemes?.some(Boolean)) return xml;
  let seriesIndex = 0;
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const index = seriesIndex++;
    const rewrite = (block, colorIndex) => {
      const scheme = schemes[colorIndex], hex = palette[colorIndex];
      return scheme && hex ? block.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/g, properties => srgbIn(properties, hex6(hex), scheme)) : block;
    };
    if (circular) {
      return ser.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, point => rewrite(point, Number(/<c:idx val="(\d+)"\/>/.exec(point)?.[1])));
    }
    // The series' own shape properties and markers, then its points (a bar series with several colors carries c:dPt).
    return rewrite(ser, index);
  });
}

/**
 * FR-20 (E5): the alpha (DrawingML thousandths of a percent, 0 to 100000) of each palette color written with an alpha byte (#RRGGBBAA),
 * undefined for an opaque color; undefined when no color has alpha.
 */
export function chartPaletteAlphas(palette) {
  const alphas = palette.map(color => {
    const match = /^#?[0-9a-f]{6}([0-9a-f]{2})$/i.exec(String(color ?? '').trim());
    return match ? Math.round(Number.parseInt(match[1], 16) / 255 * 100000) : undefined;
  });
  return alphas.some(alpha => alpha !== undefined && alpha < 100000) ? alphas : undefined;
}

/**
 * FR-20 (E5): a series (or, by category, a point) whose palette color has alpha gets `<a:alpha>` on its fill and line colors, so a
 * transparent series ('#FFFFFF00', the offset of a floating bar) stays invisible in PowerPoint as in the preview. Matched by position like
 * {@link applyChartSchemeColors}; only shape properties (c:spPr) are touched.
 */
export function applyChartSeriesAlpha(xml, palette, alphas, {byPoint = false} = {}) {
  if (!alphas) return xml;
  let seriesIndex = 0;
  const withAlpha = (block, colorIndex) => {
    const alpha = alphas[colorIndex], hex = palette[colorIndex];
    if (alpha === undefined || alpha >= 100000 || !hex) return block;
    const color = new RegExp(`<a:srgbClr val="${hex6(hex).slice(0, 6)}"\\s*/>`, 'gi');
    return block.replace(/<c:spPr>[\s\S]*?<\/c:spPr>/g, properties => properties.replace(color, match => `${match.replace(/\s*\/>$/, '>')}<a:alpha val="${alpha}"/></a:srgbClr>`));
  };
  return xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    const index = seriesIndex++;
    if (byPoint) return ser.replace(/<c:dPt>[\s\S]*?<\/c:dPt>/g, point => withAlpha(point, Number(/<c:idx val="(\d+)"\/>/.exec(point)?.[1])));
    return withAlpha(ser, index);
  });
}
