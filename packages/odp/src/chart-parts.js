// What stands around a chart and belongs to it. toOdp and toKeyx write a chart's legend, axis names, names at the ends of lines, scale and
// grid as texts, small shapes and lines beside the chart object, where OPF drew them. Read as they are, they would be loose pieces on the
// slide. A chart whose file gives it no legend takes them back here as its own `legend` and `axisTitles`, which OPF then draws again.
// The chart then takes the room of all its pieces, so its plot stands where it stood, and so does what the slide draws over it.

const SWATCH = 24, NEAR = 75;
const NUMBER = /^[^\p{L}\d]{0,3}[-−]?\d[\d.,\s]*\s?[%\p{L}]{0,3}$/u;
const wordsOf = (item) => (item.kind === 'text' && (item.paragraphs?.length ?? 0) === 1 && !item.paragraphs[0].list ? item.paragraphs[0].runs.map((run) => run.text).join('').replace(/\s+/g, ' ').trim() : '');
const boxOf = (item) => item.box ?? (item.kind === 'line' ? { x: Math.min(item.x1, item.x2), y: Math.min(item.y1, item.y2), width: Math.abs(item.x2 - item.x1), height: Math.abs(item.y2 - item.y1) } : undefined);
const right = (box) => box.x + box.width, bottom = (box) => box.y + box.height, middle = (box) => box.y + box.height / 2, center = (box) => box.x + box.width / 2;
const meet = (a, b) => a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y;
const apart = (a, b) => Math.hypot(Math.max(0, a.x - right(b), b.x - right(a)), Math.max(0, a.y - bottom(b), b.y - bottom(a)));
const union = (boxes) => {
  const x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y));
  return { x, y, width: Math.max(...boxes.map(right)) - x, height: Math.max(...boxes.map(bottom)) - y };
};
/** The box a turned text covers. */
const upright = (box) => (Math.abs(((box.rotation ?? 0) % 180) - 90) < 1 ? { x: center(box) - box.height / 2, y: middle(box) - box.width / 2, width: box.height, height: box.width } : box);

/** Whether bars float: stacked on a first series that is not painted, which says where each bar starts. */
export function floats({ kind, seriesKinds, stacked, series, paint }) {
  const clear = (points) => points.every((point) => point.clear);
  return kind === 'bar' && series.every((_, i) => (seriesKinds[i] ?? kind) === 'bar') && stacked && series.length > 1 && paint?.length === series.length && clear(paint[0]) && !paint.slice(1).some(clear);
}

/** The slide's items with each chart's own pieces taken into it, and whether words were left standing at a chart. */
export function withChartParts(items) {
  let left = items, beside = false, taken = false;
  for (const item of items.filter(({ kind, box }) => kind === 'chart' && box)) {
    // On a slide of several charts, a piece belongs to the chart it is nearest to.
    const others = items.filter((entry) => entry !== item && entry.kind === 'chart' && entry.box), own = others.length ? left.filter((entry) => { const box = boxOf(entry); return !box || entry === item || others.every((other) => apart(box, item.box) <= apart(box, other.box)); }) : left;
    const found = item.chart.legend === 'none' && partsOf(item, own);
    taken ||= Boolean(found);
    if (found) left = left.filter((entry) => !found.used.has(entry)).map((entry) => (entry === item ? found.item : entry));
    beside ||= left.some((entry) => { const box = entry.kind === 'text' && !entry.cls && wordsOf(entry).length < 40 && wordsOf(entry) && upright(entry.box ?? item.box); return box && meet(box, { x: item.box.x - NEAR, y: item.box.y - NEAR, width: item.box.width + 2 * NEAR, height: item.box.height + 2 * NEAR }); });
  }
  return { items: left, beside, taken };
}

/** The plainest number within `room` of a value: a place on the slide is read as the number it stands for. */
function plainest(value, room) {
  for (let digits = -6; digits < 8; digits += 1) {
    const step = 10 ** -digits, found = Number((Math.round(value / step) * step).toFixed(Math.max(digits, 0)));
    if (Math.abs(found - value) <= room) return found;
  }
  return value;
}
/** The number a label ends with or holds ("Target 95", "Margin 25%"). */
const numberIn = (words) => { const found = /[-−]?\d[\d,]*(?:\.\d+)?(?=\s*(%?)[^\d]*$)/.exec(words); return found && Number(found[0].replace(/,/g, '').replace('−', '-')) / (found[1] ? 100 : 1); };

/** Target lines of a chart of horizontal bars, which run down its plot, each with its label at one end. */
function acrossBars({ scale: { min, max }, plot }, items, free) {
  const used = [], lines = items.filter((entry) => entry.kind === 'line' && Math.abs(entry.x1 - entry.x2) < 0.5 && boxOf(entry).height > plot.height * 0.6 && entry.x1 > plot.x + 1 && entry.x1 < right(plot) - 1);
  const read = lines.map((entry) => {
    const line = boxOf(entry), value = min + ((line.x - plot.x) / plot.width) * (max - min), room = (0.75 / plot.width) * (max - min);
    const label = free().find(({ entry: text, box }) => !used.includes(text) && line.x > box.x - 24 && line.x < right(box) + 24 && [line.y, bottom(line)].some((end) => end > box.y - 12 && end < bottom(box) + 12)), said = label && numberIn(label.words);
    used.push(entry, ...(label ? [label.entry] : []));
    return { value: typeof said === 'number' && Math.abs(said - value) <= 2 * room ? said : plainest(value, room), ...(label ? { label: middle(label.box) < middle(line) ? { text: label.words, position: 'start' } : label.words } : {}), ...(line.height > plot.height - 2 ? { span: 'plot' } : {}) };
  });
  return { used, out: read.length ? { referenceLines: read } : {} };
}

/** Ranges and target lines drawn across a plot whose value axis runs up it, as OPF `bands` and `referenceLines`. */
function marksOf({ chart }, plot, items, free, names) {
  const { scale, second } = chart, used = [], out = {};
  if (!scale || !(scale.max > scale.min)) return { used, out };
  if (chart.horizontal) return acrossBars({ scale, plot }, items, free);
  const at = (y, { min, max } = scale) => max - ((y - plot.y) / plot.height) * (max - min), room = ({ min, max } = scale) => (0.75 / plot.height) * (max - min), wide = (box) => Math.abs(box.x - plot.x) < 2 && Math.abs(box.width - plot.width) < 2;
  const ranges = items.filter((entry) => entry.kind === 'shape' && entry.box && entry.fill && !entry.stroke && wide(entry.box) && entry.box.y > plot.y - 1 && bottom(entry.box) < bottom(plot) + 1).sort((a, b) => b.box.y - a.box.y);
  // OPF's bands start at the foot of the plot and stand on one another.
  if (ranges.length && ranges.length < 7 && Math.abs(bottom(ranges[0].box) - bottom(plot)) < 1 && ranges.every((entry, i) => !i || Math.abs(bottom(entry.box) - ranges[i - 1].box.y) < 1)) {
    const taken = new Set(), label = (entry) => {
      const mark = items.find((other) => other.kind === 'shape' && other.box && other.box.width <= SWATCH && other.box.height <= SWATCH && other.fill === entry.fill && other !== entry), beside = mark && free().find(({ box }) => Math.abs(middle(box) - middle(mark.box)) < box.height / 2 && box.x - right(mark.box) >= -1 && box.x - right(mark.box) < SWATCH);
      if (beside && !names.includes(beside.words)) { used.push(mark, beside.entry); taken.add(beside); return beside.words; }
      // Beside its range, or in the corner of it.
      const level = free().find((text) => !taken.has(text) && !names.includes(text.words) && (text.box.x > right(plot) - 1 ? Math.abs(middle(text.box) - middle(entry.box)) < Math.max(4, entry.box.height * 0.1) : right(plot) - right(text.box) < 16 && right(text.box) < right(plot) + 1 && Math.abs(text.box.y - entry.box.y) < 8));
      if (level) { used.push(level.entry); taken.add(level); }
      return level?.words;
    };
    out.bands = ranges.map((entry) => { const words = label(entry); return { to: plainest(at(entry.box.y), room()), ...(words ? { label: words } : {}) }; });
    used.push(...ranges);
  }
  const lines = items.filter((entry) => entry.kind === 'line' && Math.abs(entry.y1 - entry.y2) < 0.5 && boxOf(entry).width > plot.width * 0.6 && boxOf(entry).x > plot.x - 2 && right(boxOf(entry)) < right(plot) + 2 && entry.y1 > plot.y + 1 && entry.y1 < bottom(plot) - 1);
  const read = lines.map((entry) => {
    const line = boxOf(entry), near = free().filter(({ entry: text, box }) => !used.includes(text) && Math.abs(middle(box) - entry.y1) < box.height && [line.x, right(line)].some((end) => end > box.x - 24 && end < right(box) + 24));
    const fits = (axis, words) => axis && typeof numberIn(words) === 'number' && Math.abs(at(entry.y1, axis) - numberIn(words)) <= 2 * room(axis);
    // The label that names the line's own value is its label, else the nearest one.
    const [label] = near.sort((a, b) => Number(Boolean(fits(scale, b.words) || fits(second, b.words))) - Number(Boolean(fits(scale, a.words) || fits(second, a.words))) || Math.abs(middle(a.box) - entry.y1) - Math.abs(middle(b.box) - entry.y1));
    const main = Boolean(label && fits(scale, label.words)), secondary = Boolean(!main && label && fits(second, label.words));
    used.push(entry, ...(label ? [label.entry] : []));
    return { value: secondary || main ? numberIn(label.words) : plainest(at(entry.y1), room()), ...(secondary ? { axis: 'secondary' } : {}), ...(label ? { label: center(label.box) < center(line) ? { text: label.words, position: 'start' } : label.words } : {}), ...(line.width > plot.width - 2 && chart.kind !== 'line' ? { span: 'plot' } : {}) };
  });
  if (read.length) out.referenceLines = read;
  return { used, out };
}

/** Where a chart's plot stands: a file may name it inside the chart's box. */
const plotOf = ({ box, chart: { area } }) => (area && area.x + area.width < box.width + 2 && area.y + area.height < box.height + 2 ? { x: box.x + area.x, y: box.y + area.y, width: area.width, height: area.height } : box);

function partsOf(item, items) {
  const { chart } = item, plot = plotOf(item), round = chart.kind === 'pie' || chart.kind === 'doughnut', used = new Set(), take = (entries) => entries.forEach((entry) => used.add(entry));
  const names = round ? chart.labels.map(String) : chart.series.slice(chart.skip ?? 0).map((series) => series.name);
  const texts = items.filter((entry) => entry.box && !entry.cls && wordsOf(entry) && middle(upright(entry.box)) > plot.y - NEAR && middle(upright(entry.box)) < bottom(plot) + NEAR).map((entry) => ({ entry, box: upright(entry.box), words: wordsOf(entry), turned: upright(entry.box) !== entry.box }));
  const flat = texts.filter(({ turned }) => !turned), result = {}, titles = { ...chart.axisTitles };

  // The legend: every name once, each with its swatch.
  const named = names.map((name) => flat.find(({ words }) => words === name));
  const swatches = ({ box }) => items.filter((entry) => {
    const mark = boxOf(entry);
    if (!mark || (entry.kind !== 'line' && (entry.kind !== 'shape' || entry.paragraphs?.some((paragraph) => paragraph.runs.length))) || mark.width > SWATCH || mark.height > SWATCH || Math.abs(middle(mark) - middle(box)) > box.height / 2) return false;
    return (right(mark) <= box.x + 1 && box.x - right(mark) < SWATCH) || (mark.x >= right(box) - 1 && mark.x - right(box) < SWATCH);
  });
  const marks = named.map((text) => (text ? swatches(text) : [])), legend = names.length > 1 && named.every(Boolean) && marks.every((found) => found.length);
  if (legend) {
    take([...named.map(({ entry }) => entry), ...marks.flat()]);
    const box = union(named.map((text) => text.box));
    result.legend = middle(box) < plot.y ? 'top' : middle(box) > bottom(plot) ? 'bottom' : center(box) < center(plot) ? 'left' : 'right';
  }
  // Names at the ends of the lines ("21 Revenue") or beside the slices ("EMEA, 42%").
  const ended = names.map((name) => flat.find(({ entry, words }) => !used.has(entry) && words !== name && words.includes(name) && NUMBER.test(words.replace(name, '').replace(/^[\s,:]+|[\s,:]+$/g, '')) || (!legend && words === name && !used.has(entry))));
  const direct = ended.every(Boolean) && new Set(ended).size === names.length && (round || chart.kind === 'line');
  if (direct) {
    take(ended.map(({ entry }) => entry));
    if (round) result.labels = { marks: 'all', content: ended.every(({ words }) => words.includes('%')) ? ['category', 'percent'] : ended.every(({ words }, i) => words === names[i]) ? ['category'] : ['category', 'value'] };
  }

  // The grid: level lines of one length, and the numbers of the scale beside them.
  const level = items.filter((entry) => entry.kind === 'line' && Math.abs(entry.y1 - entry.y2) < 0.5 && Math.abs(entry.x2 - entry.x1) >= plot.width * 0.9 && entry.y1 > plot.y - 3 && entry.y1 < bottom(plot) + 3);
  const grid = level.filter((line) => Math.abs(boxOf(line).x - boxOf(level[0]).x) < 1 && Math.abs(boxOf(line).width - boxOf(level[0]).width) < 1);
  if (grid.length > 2) {
    const area = union(grid.map(boxOf)), scale = flat.filter(({ entry, box, words }) => !used.has(entry) && NUMBER.test(words) && (Math.abs(right(box) - area.x) < 20 || Math.abs(box.x - right(area)) < 20) && grid.some((line) => Math.abs(line.y1 - middle(box)) < 4));
    if (scale.length > 1) take([...grid, ...scale.map(({ entry }) => entry), ...items.filter((entry) => entry.kind === 'line' && Math.abs(entry.x1 - entry.x2) < 0.5 && Math.abs(boxOf(entry).height - area.height) < 3 && (Math.abs(entry.x1 - area.x) < 1 || Math.abs(entry.x1 - right(area)) < 1))]);
  }

  // The axis lines at the foot and the sides of the plot.
  take(items.filter((entry) => {
    if (entry.kind !== 'line' || round) return false;
    const line = boxOf(entry);
    return line.height < 0.5 ? Math.abs(line.y - bottom(plot)) < 1 && line.width >= plot.width * 0.9 : line.width < 0.5 && line.height >= plot.height * 0.9 && (Math.abs(line.x - plot.x) < NEAR || Math.abs(line.x - right(plot)) < NEAR) && (line.x <= plot.x + 1 || line.x >= right(plot) - 1);
  }));
  const marked = round ? { used: [], out: {} } : marksOf(item, plot, items.filter((entry) => !used.has(entry)), () => flat.filter(({ entry }) => !used.has(entry)), names);
  take(marked.used);

  // The axis names: turned beside the plot, or level under all of it.
  const side = texts.filter(({ turned, box }) => turned && middle(box) > plot.y && middle(box) < bottom(plot));
  const [start] = side.filter(({ box }) => center(box) < plot.x + 1), [end] = side.filter(({ box }) => center(box) > right(plot) - 1);
  if (!titles.y && start) { titles.y = start.words; take([start.entry]); }
  if (!titles.second && end && chart.secondary?.some(Boolean)) { titles.second = end.words; take([end.entry]); }
  if (used.size && !round) {
    const under = flat.find(({ entry, box, words }) => !used.has(entry) && !titles.x && box.y > bottom(plot) - 4 && box.y < bottom(plot) + NEAR && box.width > plot.width * 0.9 && Math.abs(center(box) - center(plot)) < plot.width * 0.05 && words.length < 40 && /\p{L}/u.test(words) && !/[.:]/.test(words));
    if (under) { titles.x = under.words; take([under.entry]); }
  }
  // The line OPF heads a chart with: "$M by quarter". It names what the categories are.
  const drawn = floats(chart) ? chart.series.slice(1) : chart.series, subject = titles.y ?? (drawn.length === 1 ? drawn[0].name : undefined), head = subject && !round && flat.find(({ entry, box, words }) => !used.has(entry) && bottom(box) < plot.y + 1 && words.startsWith(`${subject} by `));
  if (head) {
    take([head.entry]);
    const name = head.words.slice(subject.length + 4);
    result.categories = titles.x?.toLowerCase() === name ? titles.x : name.charAt(0).toUpperCase() + name.slice(1);
  }
  if (!used.size) return undefined;
  const box = union([item.box, ...[...used].map((entry) => (entry.box ? upright(entry.box) : boxOf(entry)))]);
  // Words or lines among the pieces are something OPF does not draw by itself: then all of it stays where it is, but the line at its head.
  if (items.some((entry) => entry !== item && !used.has(entry) && !entry.cls && (entry.kind === 'line' || wordsOf(entry)) && meet(upright(boxOf(entry)), box))) return head && { used: new Set([head.entry]), item: { ...item, box: union([item.box, head.box]), chart: { ...chart, categories: result.categories } } };
  // Where OPF puts a legend by itself it is left to OPF.
  const own = legend && !round && (result.legend === 'top' || (result.legend === 'right' && chart.stacked)) && names.length < 5 && !['line', 'scatter', 'radar', 'filled-radar'].includes(chart.kind);
  return { used, item: { ...item, box, chart: { ...chart, marks: marked.out, categories: result.categories, axisTitles: titles, legend: legend ? (own ? undefined : result.legend) : direct && !round ? undefined : chart.legend, ends: direct && !round, partLabels: result.labels } } };
}
