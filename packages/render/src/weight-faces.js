import { FONT_POLICY } from "@openpresentation/opf/font-policy";

// FR-13 (the owner's choice C for 0.38, fr13-typography Q8): PowerPoint has some weights only as a face of its own name ("Arial Black" is
// Arial at 900), and the PPTX writes that face for an author's weight (opf-pptx font-weights.js weightFace, the same rule over the same
// policy rows). The preview draws the same face: the face itself where it is loaded (a system font), else the stand-in the font policy
// declares for it at its weight (Arial Black: Montserrat 900, about as wide), which svg.js reports by name (font-weight-substituted with
// `standIn`). A policy family "<base> <one weight word>" whose weight (its replacement's, else the word's) is a step other than 400 and 700.
const WEIGHT_WORDS = new Map([["thin",100],["hairline",100],["extralight",200],["ultralight",200],["light",300],["semilight",350],["demilight",350],["medium",500],["semibold",600],["demibold",600],["extrabold",800],["ultrabold",800],["black",900],["heavy",900]]);
const POLICY_WEIGHT_FACES = FONT_POLICY.families.flatMap(row => {
  const space = row.family.lastIndexOf(" "), word = WEIGHT_WORDS.get(row.family.slice(space + 1).toLowerCase());
  if (space < 1 || word === undefined) return [];
  const weight = row.replacement?.weight ?? word;
  return weight % 100 === 0 && weight !== 400 && weight !== 700 ? [{face: row.family, family: row.family.slice(0, space).toLowerCase(), weight}] : [];
});
export const hasPolicyWeightFaces = family => typeof family === "string" && POLICY_WEIGHT_FACES.some(entry => entry.family === family.trim().toLowerCase());
/** The policy's named face of `family` at `weight` ({face, weight}), or undefined. */
export function policyWeightFace(family, weight) {
  if (typeof family !== "string") return undefined;
  const base = family.trim().toLowerCase();
  return POLICY_WEIGHT_FACES.find(entry => entry.family === base && entry.weight === weight);
}
