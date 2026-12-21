export type StudioKind = "chart" | "diagram" | "table" | "metric" | "timeline" | "quote" | "code";
export declare const studioKinds: readonly StudioKind[];
export declare function studioTitle(kind: StudioKind): string;
export declare function studioExamples(kind: StudioKind): { label: string; document: unknown }[];
