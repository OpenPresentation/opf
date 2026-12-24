// opf#1306: a value between two blanks of a line without markers.
//
// A line joins neighboring values and breaks at a blank (c:dispBlanksAs gap), so a value with a blank on each side has no segment: neither
// the preview nor PowerPoint drew anything for it, and the value was missing without a word. Both engines mark such a point with the circle
// a line with markers uses (opf-render charts.js, drawLines). The export writes it as the point's own marker (c:dPt), in the
// series' paint, so an import, which reads a highlight only from a point of another color, still imports a line without markers.

/** Add the marker of each lone point to the c:lineChart series that have none. `xml` is a generated classic chart part. */
export function markLoneLinePoints(xml) {
  if (!xml.includes('<c:lineChart>') || !/<c:dispBlanksAs val="gap"\/>/.test(xml)) return xml;
  return xml.replace(/<c:lineChart>[\s\S]*?<\/c:lineChart>/g, group => group.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, ser => {
    // The series' own marker (size and paint) with the symbol off: the point takes the same one with a circle.
    const none = /<c:marker>\s*<c:symbol val="none"\/>[\s\S]*?<\/c:marker>/.exec(ser), values = /<c:val>[\s\S]*?<\/c:val>/.exec(ser)?.[0];
    if (!none || !values) return ser;
    const marker = none[0].replace('<c:symbol val="none"/>', '<c:symbol val="circle"/>');
    const rows = new Set([...values.matchAll(/<c:pt idx="(\d+)"/g)].map(([, row]) => Number(row)));
    const own = new Set([...ser.matchAll(/<c:dPt>\s*<c:idx val="(\d+)"\/>/g)].map(([, row]) => Number(row)));
    const lone = [...rows].filter(row => !rows.has(row - 1) && !rows.has(row + 1) && !own.has(row));
    const points = lone.map(row => `<c:dPt><c:idx val="${row}"/>${marker}<c:bubble3D val="0"/></c:dPt>`).join('');
    const at = none.index + none[0].length;
    return points ? ser.slice(0, at) + points + ser.slice(at) : ser;
  }));
}
