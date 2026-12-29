/** Loads the equation engine once and gives it to layout and drawing. Call it before `toSvg` when no fonts handle prepares the deck. */
export function loadMath(): Promise<void>;
/** `loadMath`, when the deck holds an equation (`fonts.ensure(deck)` calls it). Returns whether it does. */
export function loadMathFor(presentation: unknown): Promise<boolean>;
