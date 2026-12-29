/**
 * FR-15: the static cases where a container's `distribute` or `tracks`, or a block's `anchor`, has no effect (validation warnings
 * `opf/distribute-ignored`, `opf/tracks-ignored`, `opf/anchor-ignored`). Each finding names the key that would work.
 */
import { isPlacedPicture } from "./block-settings.js";
import { isRecord } from "./content-walk.js";

export type BlockPlaceFindingCode = "anchor-ignored" | "distribute-ignored" | "tracks-ignored";
/** One finding: the code, the keys below the payload it points at, the message and its parameters (the case). */
export interface BlockPlaceFinding { code: BlockPlaceFindingCode; keys: string[]; message: string; params: Record<string, unknown> }

/** The findings of one payload: a slide (its own root payload) or a block. */
export function blockPlaceFindings(payload: Record<string, unknown>): BlockPlaceFinding[] {
  const findings: BlockPlaceFinding[] = [];
  const composition = isRecord(payload.composition) ? payload.composition : undefined, blocks = Array.isArray(payload.blocks) ? payload.blocks : undefined;
  if (composition?.distribute !== undefined) {
    const weighted = Array.isArray(composition.weights) && composition.weights.length > 0, columns = typeof composition.columns === "number" ? composition.columns : undefined;
    if (composition.mode === "column" && weighted)
      findings.push({ code: "distribute-ignored", keys: ["composition", "distribute"], message: "composition.distribute has no effect in a column with weights: the weights set the heights. Remove weights to let distribute spread the height left over, or remove distribute.", params: { case: "weights" } });
    else if (composition.mode === "grid" && columns !== 1 && !(columns !== undefined && blocks !== undefined && columns >= blocks.length))
      findings.push({ code: "distribute-ignored", keys: ["composition", "distribute"], message: "composition.distribute has no effect in a grid of several rows and columns: the grid keeps its cells. Use mode column or row to distribute the blocks, or remove distribute.", params: { case: "grid" } });
  }
  // A distribute and an anchor that claim the same direction: distribute places the blocks, so the anchor there has no effect. Found here
  // where the mode says the direction (a column without weights: y; a single row: x); composition finds it in an automatic arrangement.
  const along = composition?.distribute !== undefined ? distributeAxis(composition, blocks) : undefined;
  if (along) {
    const anchor = isRecord(composition!.anchor) ? composition!.anchor : undefined;
    if (anchor?.[along] !== undefined) findings.push({ code: "anchor-ignored", keys: ["composition", "anchor", along], message: distributeWins(`composition.anchor.${along}`, along), params: { case: "distribute", axis: along } });
    (blocks ?? []).forEach((block, index) => {
      if (isRecord(block) && isRecord(block.anchor) && block.anchor[along] !== undefined && block.anchor[along] !== "stretch")
        findings.push({ code: "anchor-ignored", keys: ["blocks", String(index), "anchor", along], message: distributeWins(`anchor.${along}`, along, true), params: { case: "distribute", axis: along } });
    });
  }
  if (composition?.tracks === "shared" && !(blocks ?? []).some(block => isRecord(block) && Array.isArray(block.blocks)))
    findings.push({ code: "tracks-ignored", keys: ["composition", "tracks"], message: "composition.tracks: shared has no effect without child groups: it lines up the blocks of groups side by side. Put each card's blocks in a group (a block with blocks), or remove tracks.", params: {} });
  const anchor = isRecord(payload.anchor) ? payload.anchor : undefined;
  if (anchor && isPlacedPicture(payload))
    findings.push({ code: "anchor-ignored", keys: ["anchor"], message: "anchor has no effect on a picture with placement, which bleeds it to a slide edge outside the cells. Remove placement to place the picture in its cell, or remove anchor.", params: { case: "placement" } });
  return findings;
}

/** The direction `distribute` places a container's blocks in, when its mode says it: y down a column without weights, x across a single row. */
function distributeAxis(composition: Record<string, unknown>, blocks: unknown[] | undefined): "x" | "y" | undefined {
  const weighted = Array.isArray(composition.weights) && composition.weights.length > 0, columns = typeof composition.columns === "number" ? composition.columns : undefined;
  if (composition.mode === "column") return weighted ? undefined : "y";
  if (composition.mode === "row") return "x";
  if (composition.mode === "grid" && columns === 1) return "y";
  if (composition.mode === "grid" && columns !== undefined && blocks !== undefined && blocks.length > 1 && columns >= blocks.length) return "x";
  return undefined;
}
/** FR-15: the message of an anchor that `distribute` overrides in the same direction (opf/anchor-ignored, case distribute). */
export function distributeWins(key: string, axis: "x" | "y", own = false): string {
  const way = axis === "y" ? "up and down this column" : "side to side in this row";
  return own
    ? `${key} has no effect here: the group's composition.distribute places its blocks ${way}, and distribute wins over an anchor in the same direction. Remove ${key}, or remove the group's distribute.`
    : `${key} has no effect here: composition.distribute places the blocks ${way}, and distribute wins over an anchor in the same direction. Remove ${key}, or remove distribute to place the blocks together with the anchor.`;
}
