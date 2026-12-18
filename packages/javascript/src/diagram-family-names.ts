// The names of OPF's own diagram families (diagram-families.ts), apart from their reader and layout: core tells a source of one of them
// from a Mermaid source by its first line without loading the families, which a browser loads on demand. These are OPF families, not
// Mermaid diagrams: no Mermaid diagram (Mermaid 12.1's detectors, and pele's) starts with any of the four names.

/** The four families, as ComposedDiagram.type names them. */
export const OPF_DIAGRAM_FAMILIES = ['chord', 'circlepack', 'arc', 'tilemap'] as const;
export type OpfDiagramFamily = typeof OPF_DIAGRAM_FAMILIES[number];

/** The family a source's first line names (`chord`, `circlepack`, `arc` or `tilemap`, alone on the line), skipping blank lines and `%%` comments. */
export function opfFamilyOf(source: string): OpfDiagramFamily | undefined {
  for (const raw of source.split(/\r?\n/)) {
    const text = raw.trim();
    if (!text || text.startsWith('%%')) continue;
    const match = /^(chord|circlepack|arc|tilemap)$/.exec(text);
    return match ? match[1] as OpfDiagramFamily : undefined;
  }
  return undefined;
}
