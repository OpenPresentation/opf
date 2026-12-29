/**
 * OPF 0.40 (opf#1433): a theme, color scheme or font scheme that builds on another record of its kind (`extends`) and writes only what
 * differs. Catalog-free. `catalog-refs.ts` calls `completeRecord` wherever it finds a record, so every reader gets the whole record; the
 * document keeps both records as written.
 */

type Rec = Record<string, unknown>;
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The kinds of record that can build on another one. A layout is mostly a list of regions, which a small change would replace whole. */
export const EXTENDING_KINDS: readonly string[] = ['themes', 'colorSchemes', 'fontSchemes'];
/** The most records a chain can have above the first one. */
export const MAX_EXTENDS = 8;

/** What describes one record and is never taken from the record it builds on. */
const OWN_KEYS: ReadonlySet<string> = new Set(['$schema', 'id', 'name', 'summary', 'description', 'keywords', 'preview', 'extends', 'version']);
const inherited = (key: string) => !OWN_KEYS.has(key) && !key.startsWith('x-');
/** Values that are one thing, although they are objects: a fill of one kind on a fill of another would be neither. */
const WHOLE_KEYS: ReadonlySet<string> = new Set(['background', 'fill', 'gradient', 'pattern', 'shape', 'variant']);

function merge(base: Rec, top: Rec, root: boolean): Rec {
  const out: Rec = {};
  for (const [key, value] of Object.entries(base)) if (!root || inherited(key)) out[key] = value;
  for (const [key, value] of Object.entries(top)) {
    const under = out[key];
    out[key] = isRec(value) && isRec(under) && !WHOLE_KEYS.has(key) ? merge(under, value, false) : value;
  }
  return out;
}

/** The records of a chain, the extending one first, as one record. `extends` is not part of it. */
export function mergeRecords(chain: readonly Rec[]): Rec {
  const { extends: _extends, ...whole } = chain.reduceRight<Rec>((base, top) => merge(base, top, true), {});
  return whole;
}

/** The index in `chain` of the record that gives each value of the whole record, by JSON Pointer inside the record. */
export function valueSources(chain: readonly Rec[]): Map<string, number> {
  const sources = new Map<string, number>();
  const part = (key: string) => key.replaceAll('~', '~0').replaceAll('/', '~1');
  const walk = (nodes: readonly { at: number; value: Rec }[], path: string, root: boolean): void => {
    for (const key of new Set(nodes.flatMap(({ value }) => Object.keys(value)))) {
      if (root && key === 'extends') continue;
      const holders = nodes.filter(({ at, value }) => Object.hasOwn(value, key) && (!root || at === 0 || inherited(key)));
      const first = holders[0];
      if (!first) continue;
      const here = `${path}/${part(key)}`, value = first.value[key];
      if (!isRec(value) || WHOLE_KEYS.has(key)) { sources.set(here, first.at); continue; }
      const under: { at: number; value: Rec }[] = [];
      for (const holder of holders) {
        const inner = holder.value[key];
        if (!isRec(inner)) break;
        under.push({ at: holder.at, value: inner });
      }
      walk(under, here, false);
    }
  };
  walk(chain.map((value, at) => ({ at, value })), '', true);
  return sources;
}
