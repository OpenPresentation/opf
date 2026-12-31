// A line of text with equations in it, which a file holds as separate objects side by side, as one text again.

/**
 * The pieces of a text with equations in it, which stand in a group beside one another, as one text: `items` are what the group holds.
 * Undefined for any other group.
 */
export function sentenceOf(items, name) {
  if (items.length < 2 || !items.some(({ kind }) => kind === 'math') || !items.some(({ kind }) => kind === 'text')) return undefined;
  if (!items.every((item) => item.box && !item.box.rotation && (item.kind === 'math' || (item.kind === 'text' && !item.cls && !item.look.fill && !item.look.stroke && item.paragraphs.length === 1 && !item.paragraphs[0].list)))) return undefined;
  // Lines of text first; an equation is on the line whose middle is nearest.
  const middle = ({ box }) => box.y + box.height / 2, lines = [];
  for (const item of items.filter(({ kind }) => kind === 'text').sort((a, b) => middle(a) - middle(b))) {
    const last = lines.at(-1);
    if (last && Math.abs(last.middle - middle(item)) < item.box.height / 2) last.items.push(item);
    else lines.push({ middle: middle(item), height: item.box.height, items: [item] });
  }
  for (const item of items.filter(({ kind }) => kind === 'math')) {
    const line = lines.reduce((best, entry) => (Math.abs(entry.middle - middle(item)) < Math.abs(best.middle - middle(item)) ? entry : best));
    if (Math.abs(line.middle - middle(item)) > line.height && (middle(item) < line.middle || line === lines.at(-1))) lines.push({ middle: middle(item), height: item.box.height, items: [item] });
    else line.items.push(item);
  }
  const runs = [];
  lines.sort((a, b) => a.middle - b.middle).forEach((line, at) => {
    line.items.sort((a, b) => a.box.x - b.box.x).forEach((item, i) => {
      const last = runs.at(-1), own = item.kind === 'math' ? [{ text: item.words, math: item.tex, format: {} }] : item.paragraphs[0].runs, before = line.items[i - 1];
      // The gap between two pieces says whether there is a space between them, where neither of them does. A new line of the text is one too.
      const apart = before ? before.paragraphs?.[0].ends || item.paragraphs?.[0].starts || item.box.x - before.box.x - before.box.width > line.height * 0.15 : at > 0;
      if (last && own.length && apart) { if (!last.math) last.text += ' '; else if (own[0].math) runs.push({ text: ' ', format: {} }); else own[0] = { ...own[0], text: ` ${own[0].text}` }; }
      for (const run of own) {
        const open = runs.at(-1);
        if (open && !open.math && !run.math && !open.link && !run.link && JSON.stringify(open.format) === JSON.stringify(run.format)) open.text += run.text;
        else runs.push({ ...run });
      }
    });
  });
  const boxes = items.map(({ box }) => box), x = Math.min(...boxes.map((box) => box.x)), y = Math.min(...boxes.map((box) => box.y)), first = items.find(({ kind }) => kind === 'text');
  return { ...first, cls: name === 'Title' ? 'title' : undefined, ids: items.flatMap(({ ids = [] }) => ids), box: { x, y, width: Math.max(...boxes.map((box) => box.x + box.width)) - x, height: Math.max(...boxes.map((box) => box.y + box.height)) - y, rotation: 0 }, paragraphs: [{ ...first.paragraphs[0], runs }] };
}
