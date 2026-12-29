/**
 * FR-18 in the title keys (OPF 0.38): the rule a title or a subtitle takes, `design.title.rule`, `design.titleSlide.title.rule` and
 * `design.subtitle.rule`: 'above', 'below', 'none' or `{ position, length, width, color, gap }`. These read a value the schema allows
 * into one normalized form and reject anything else, so the design resolution and composition agree on what a value means. FR-18: a block's
 * rule (`ContentPayload.rule`, BlockRule) is 'above', 'below', on a group 'between' (OPF 0.40), or `{ position, width, color }`, with the title rule's bounds. OPF 0.38 (A5): a rule's thickness is `width`, as a line's is everywhere.
 */

/** Where a rule stands: before the text ('above') or after it ('below'). */
export type RulePosition = 'above' | 'below';
/** Where a block's rule stands: a title rule's places, or (OPF 0.40) in the gaps between the blocks of a group. */
export type BlockRulePosition = RulePosition | 'between';

/** A title's or subtitle's rule as composition reads it; the measures the author left out are absent (composition's TITLE_RULE_SIZE applies). */
export interface TitleRuleSpec {
  position: RulePosition;
  /** Reference pixels (at a 720 px short edge), or the heading area's whole width. */
  length?: number | 'full';
  /** The bar's thickness, in reference pixels (at a 720 px short edge). */
  width?: number;
  /** A ColorRef; absent, the tag's color. */
  color?: unknown;
  /** Reference pixels (at a 720 px short edge) between the rule and the text; absent, half the slide's gap. */
  gap?: number;
}

/** A block's rule as composition reads it (FR-18). */
export interface BlockRuleSpec {
  position: BlockRulePosition;
  /** The rule's thickness, in reference pixels (at a 720 px short edge); absent, composition's LIST_RULE_WIDTH (the hairline between list rows). */
  width?: number;
  /** A ColorRef; absent, the scheme's border neutral. */
  color?: unknown;
}

/** The schema's bounds (BlockRule takes TitleRule's width bound). */
export const RULE_BOUNDS = Object.freeze({ length: 1280, width: 20, gap: 144 });
const RULE_KEYS = ['position', 'length', 'width', 'color', 'gap'];

const object = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const positionOf = (value: unknown): RulePosition | undefined => value === 'above' || value === 'below' ? value : undefined;
const measure = (value: unknown, least: number, most: number, exclusive: boolean): boolean => typeof value === 'number' && Number.isFinite(value) && (exclusive ? value > least : value >= least) && value <= most;
const colorLike = (value: unknown): boolean => typeof value === 'string' ? value.trim() !== '' : object(value) !== undefined;

/**
 * OPF 0.38 (A7): one level's rule as written, its short form expanded ('above' is { position: 'above' }): its fields, 'none', or undefined
 * for a value the schema does not allow (absent included). The object form may leave out any field, its position too (a nearer level's
 * color over a farther level's position); it needs one field. A measure out of the schema's range makes the whole value invalid.
 */
export function titleRuleLevel(value: unknown): Partial<TitleRuleSpec> | 'none' | undefined {
  if (value === 'none') return 'none';
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry || !Object.keys(entry).length) return undefined;
  if (Object.keys(entry).some(key => !RULE_KEYS.includes(key)) || (entry.position !== undefined && !positionOf(entry.position))) return undefined;
  const at = positionOf(entry.position);
  if (entry.length !== undefined && entry.length !== 'full' && !measure(entry.length, 0, RULE_BOUNDS.length, true)) return undefined;
  if (entry.width !== undefined && !measure(entry.width, 0, RULE_BOUNDS.width, true)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  if (entry.gap !== undefined && !measure(entry.gap, 0, RULE_BOUNDS.gap, false)) return undefined;
  return {
    ...(at ? { position: at } : {}),
    ...(entry.length !== undefined ? { length: entry.length as number | 'full' } : {}),
    ...(entry.width !== undefined ? { width: entry.width as number } : {}),
    ...(entry.color !== undefined ? { color: entry.color } : {}),
    ...(entry.gap !== undefined ? { gap: entry.gap as number } : {}),
  };
}

/**
 * A rule's resolved value: the normalized rule, 'none', or undefined for a value that draws nothing or the schema does not allow (absent
 * included, and a rule without a position: no level said where it stands).
 */
export function normalizeTitleRule(value: unknown): TitleRuleSpec | 'none' | undefined {
  const level = titleRuleLevel(value);
  if (level === 'none') return 'none';
  return level?.position ? level as TitleRuleSpec : undefined;
}

/**
 * OPF 0.38 (A7): the rule the levels resolve to, nearest first, field by field: each field from the nearest level that sets it. 'none'
 * switches the rule off where no nearer level has set its position: a nearer level draws one again only by setting `position`.
 */
export function mergeTitleRules(levels: readonly unknown[]): Partial<TitleRuleSpec> | 'none' | undefined {
  const merged: Record<string, unknown> = {};
  for (const value of levels) {
    const level = titleRuleLevel(value);
    if (level === undefined) continue;
    if (level === 'none') return merged.position === undefined ? 'none' : merged as Partial<TitleRuleSpec>;
    for (const [field, own] of Object.entries(level)) if (!(field in merged)) merged[field] = own;
  }
  return Object.keys(merged).length ? merged as Partial<TitleRuleSpec> : undefined;
}

/** Whether a value is a rule the schema allows at one level ('above', 'below', 'none' or the object form, its position optional). */
export const isTitleRule = (value: unknown): boolean => titleRuleLevel(value) !== undefined;

const blockPositionOf = (value: unknown): BlockRulePosition | undefined => value === 'between' ? value : positionOf(value);
const BLOCK_RULE_KEYS = ['position', 'width', 'color'];

/** A block rule's value, normalized; undefined for a value the schema does not allow (absent included). */
export function normalizeBlockRule(value: unknown): BlockRuleSpec | undefined {
  const position = blockPositionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = blockPositionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !BLOCK_RULE_KEYS.includes(key))) return undefined;
  if (entry.width !== undefined && !measure(entry.width, 0, RULE_BOUNDS.width, true)) return undefined;
  if (entry.color !== undefined && !colorLike(entry.color)) return undefined;
  return { position: at, ...(entry.width !== undefined ? { width: entry.width as number } : {}), ...(entry.color !== undefined ? { color: entry.color } : {}) };
}
