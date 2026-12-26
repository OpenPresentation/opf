import { resolveChartData } from "@openpresentation/opf";

// Use the engine's projected data for both the inspector and the source
// editor. A sunburst can highlight labels from every ring.
export function highlightChoices(chart, document) {
  const none = { series: [], categories: [] };
  let resolved;
  try { resolved = resolveChartData(chart, document); } catch { return none; }
  if (!resolved?.ok || resolved.columns.length < 2) return none;
  const categories = new Set();
  function add(cell) {
    if (cell !== null && cell !== undefined && cell !== "") categories.add(String(cell));
  }
  for (const row of resolved.rows) add(row[0]);
  for (const level of resolved.levels?.values ?? []) for (const cell of level) add(cell);
  return { series: resolved.columns.slice(resolved.hasX ? 2 : 1), categories: [...categories] };
}
