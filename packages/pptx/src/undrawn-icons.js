// opf#1307: an icon the export does not draw (its set is not registered, the name is unknown, or its block has no room for the chip) has no
// native shape an import could read it from. It is stored in the slide's OPF_SLIDE_V1 record (`full` provenance only):
//
//   undrawnIcons = [[path, field, fingerprints, icons], ...]
//     path         the payload, relative to the slide: '' for the slide itself, else 'blocks.1', 'blocks.0.blocks.2' (the authored form)
//     field        'icon' (the payload's own icon) | 'metric' (its metric's icon) | 'items' (the icons of its list items)
//     fingerprints one hash per list item, in order, as entryIds stores them (src/entry-ids.js); empty for 'icon' and 'metric'
//     icons        one per list item, in order: the icon as authored, or null; one icon for 'icon' and 'metric'
//
// Import restores an icon under the rules of the entry ids: while the slide's native structure and content topology match the export, and
// for a list item while the item is still recognizable. A deck whose icons are all drawn records nothing.
import {alignEntries, entryText, fingerprint, MAX_ENTRIES, MAX_ENTRY_LISTS, payloadAt} from './entry-ids.js';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const MAX_ICON_LENGTH = 1024;
const FIELDS = ['icon', 'metric', 'items'];
const validIcon = value => (typeof value === 'string' && value !== '' || object(value)) && JSON.stringify(value).length <= MAX_ICON_LENGTH;

/** The record of one slide (as composed): the icons for which `undrawn(path)` is true, `path` relative to the slide ('blocks.0.items.1.icon'). */
export function undrawnIconRecord(slide, undrawn) {
  if (!object(slide)) return undefined;
  const rows = [];
  const walk = (node, path) => {
    const at = field => path === '' ? field : `${path}.${field}`;
    const missing = (icon, field) => icon !== undefined && validIcon(icon) && undrawn(at(field));
    if (missing(node.icon, 'icon')) rows.push([path, 'icon', [], [node.icon]]);
    if (object(node.metric) && missing(node.metric.icon, 'metric.icon')) rows.push([path, 'metric', [], [node.metric.icon]]);
    if (Array.isArray(node.items) && node.items.length <= MAX_ENTRIES) {
      const icons = node.items.map((entry, index) => object(entry) && missing(entry.icon, `items.${index}.icon`) ? entry.icon : null);
      if (icons.some(icon => icon !== null)) rows.push([path, 'items', node.items.map(entry => fingerprint(entryText('items', entry))), icons]);
    }
    if (Array.isArray(node.blocks)) node.blocks.forEach((block, index) => { if (object(block)) walk(block, at(`blocks.${index}`)); });
  };
  walk(slide, '');
  return rows.length && rows.length <= MAX_ENTRY_LISTS ? rows : undefined;
}

/** Throws when `value` is not a well-formed record of undrawn icons (untrusted input). Returns it otherwise. */
export function validateUndrawnIconRecord(value) {
  if (!Array.isArray(value) || !value.length || value.length > MAX_ENTRY_LISTS) throw Error('Invalid undrawn icon record.');
  const seen = new Set();
  let total = 0;
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 4) throw Error('Invalid undrawn icon record row.');
    const [path, field, prints, icons] = row;
    if (typeof path !== 'string' || path.length > 512 || !/^(blocks\.\d{1,5}(\.blocks\.\d{1,5})*)?$/.test(path)) throw Error('Invalid undrawn icon record path.');
    if (!FIELDS.includes(field) || seen.has(`${path}:${field}`)) throw Error('Invalid undrawn icon record field.');
    seen.add(`${path}:${field}`);
    if (!Array.isArray(prints) || !Array.isArray(icons) || prints.length !== (field === 'items' ? icons.length : 0) || !icons.length || icons.length > (field === 'items' ? MAX_ENTRIES : 1)) throw Error('Invalid undrawn icon record entries.');
    total += icons.length;
    if (total > MAX_ENTRIES * 4) throw Error('Undrawn icon record too large.');
    if (!prints.every(print => typeof print === 'string' && /^[0-9a-f]{8}$/.test(print))) throw Error('Invalid undrawn icon fingerprint.');
    if (!icons.every(icon => (icon === null && field === 'items') || validIcon(icon)) || icons.every(icon => icon === null)) throw Error('Invalid undrawn icons.');
  }
  return value;
}

/** Give the imported slide its undrawn icons back; `changed` as in restoreEntryIds. Returns the number of icons that were not restored. */
export function restoreUndrawnIcons(slide, record, {changed}) {
  const stored = record.reduce((sum, [, , , icons]) => sum + icons.filter(icon => icon !== null).length, 0);
  if (changed || !object(slide)) return stored;
  let restored = 0;
  for (const [path, field, prints, icons] of record) {
    const node = payloadAt(slide, path);
    if (!object(node)) continue;
    if (field === 'items') {
      if (!Array.isArray(node.items)) continue;
      alignEntries(prints, node.items.map(entry => fingerprint(entryText('items', entry)))).forEach((from, index) => {
        const icon = from < 0 ? null : icons[from], entry = node.items[index];
        if (icon === null) return;
        // Another record of the slide may already have returned the entry with its icon.
        if (!object(entry) || entry.icon === undefined) node.items[index] = object(entry) ? {...entry, icon} : {text: entry, icon};
        restored += 1;
      });
      continue;
    }
    const owner = field === 'metric' ? node.metric : node;
    if (!object(owner)) continue;
    if (owner.icon === undefined) owner.icon = icons[0];
    restored += 1;
  }
  return stored - restored;
}
