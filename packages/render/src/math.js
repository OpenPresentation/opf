// opf#509: the engine that draws equations. It is large (about 0.8 MB compressed), so nothing loads it but a deck that holds an equation:
// `fonts.ensure(deck)` calls `loadMathFor`, and a host that draws without a fonts handle awaits `loadMath` itself.
import { hasMath, mathEngine, registerMathEngine } from "@openpresentation/opf/composition";

let loading;
/** Loads the equation engine once and gives it to layout and drawing. */
export async function loadMath() {
	if (mathEngine()) return;
	loading ??= import("./math-engine.js");
	try { registerMathEngine((await loading).engine); } catch (error) { loading = undefined; throw error; }
}
/** `loadMath`, when the deck holds an equation. Returns whether it does. */
export async function loadMathFor(presentation) {
	if (!hasMath(presentation)) return false;
	await loadMath();
	return true;
}
/** `["math"]` while a deck holds an equation and its engine is not loaded: what the `pending` of a fonts handle adds to its list. */
export const mathPending = (presentation) => (mathEngine() || !hasMath(presentation) ? [] : ["math"]);
