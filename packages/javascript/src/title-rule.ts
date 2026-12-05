/**
 * FR-18: the rules a title and a block take. A title's rule (`design.titleRule`, a layout's `title` region `rule`) is 'above', 'below',
 * 'none' or `{ position, length, thickness, color, gap }`; a block's rule (`ContentPayload.rule`) is 'above', 'below' or
 * `{ position, thickness, color }`. These read a value the schema allows into one normalized form and reject anything else, so the
 * design resolution, the layout template and composition agree on what a value means.
 */

/** Where a rule stands: before the title or block ('above') or after it ('below'). */
export type RulePosition = 'above' | 'below';

/** A title's rule as composition reads it; the measures the author left out are absent (composition's TITLE_RULE_SIZE applies). */
export interface TitleRuleSpec {
  position: RulePosition;
  /** Reference pixels (at a 720 px short edge), or the heading area's whole width. */
  length?: number | 'full';
  /** Reference pixels (at a 720 px short edge). */
  thickness?: number;
  /** A ColorRef; absent, the tag's color. */
  color?: unknown;
  /** A fraction of the slide's short edge between the rule and the title; absent, half the slide's gap. */
  gap?: number;
}

/** A block's rule as composition reads it. */
export interface BlockRuleSpec {
  position: RulePosition;
  /** Reference pixels (at a 720 px short edge); absent, composition's LIST_RULE_WIDTH (the hairline between list rows). */
  thickness?: number;
  /** A ColorRef; absent, the scheme's border neutral. */
  color?: unknown;
}

/** The schema's bounds, shared by both rules where their keys are shared. */
export const RULE_BOUNDS = Object.freeze({ length: 1280, thickness: 20, gap: 0.2 });

const object = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const positionOf = (value: unknown): RulePosition | undefined => value === 'above' || value === 'below' ? value : undefined;
const measure = (value: unknown, least: number, most: number, exclusive: boolean): boolean => typeof value === 'number' && Number.isFinite(value) && (exclusive ? value > least : value >= least) && value <= most;
const colorLike = (value: unknown): boolean => typeof value === 'string' ? value.trim() !== '' : object(value) !== undefined;
const thicknessOk = (value: unknown) => value === undefined || measure(value, 0, RULE_BOUNDS.thickness, true);
const colorOk = (value: unknown) => value === undefined || colorLike(value);

/**
 * A title rule's value: the normalized rule, 'none', or undefined for a value the schema does not allow (absent included). The object
 * form needs its position; a measure out of the schema's range makes the whole value invalid, as the schema does.
 */
export function normalizeTitleRule(value: unknown): TitleRuleSpec | 'none' | undefined {
  if (value === 'none') return 'none';
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !['position', 'length', 'thickness', 'color', 'gap'].includes(key))) return undefined;
  if (entry.length !== undefined && entry.length !== 'full' && !measure(entry.length, 0, RULE_BOUNDS.length, true)) return undefined;
  if (!thicknessOk(entry.thickness) || !colorOk(entry.color)) return undefined;
  if (entry.gap !== undefined && !measure(entry.gap, 0, RULE_BOUNDS.gap, false)) return undefined;
  return {
    position: at,
    ...(entry.length !== undefined ? { length: entry.length as number | 'full' } : {}),
    ...(entry.thickness !== undefined ? { thickness: entry.thickness as number } : {}),
    ...(entry.color !== undefined ? { color: entry.color } : {}),
    ...(entry.gap !== undefined ? { gap: entry.gap as number } : {}),
  };
}

/** Whether a value is a title rule the schema allows ('above', 'below', 'none' or the object form). */
export const isTitleRule = (value: unknown): boolean => normalizeTitleRule(value) !== undefined;

/** A block rule's value, normalized; undefined for a value the schema does not allow (absent included). */
export function normalizeBlockRule(value: unknown): BlockRuleSpec | undefined {
  const position = positionOf(value);
  if (position) return { position };
  const entry = object(value);
  if (!entry) return undefined;
  const at = positionOf(entry.position);
  if (!at || Object.keys(entry).some(key => !['position', 'thickness', 'color'].includes(key))) return undefined;
  if (!thicknessOk(entry.thickness) || !colorOk(entry.color)) return undefined;
  return { position: at, ...(entry.thickness !== undefined ? { thickness: entry.thickness as number } : {}), ...(entry.color !== undefined ? { color: entry.color } : {}) };
}
