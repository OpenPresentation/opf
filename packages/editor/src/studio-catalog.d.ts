export type StudioKind = "chart" | "diagram" | "table" | "metric" | "timeline" | "quote" | "code" | "theme" | "font-scheme" | "color-scheme" | "typography" | "surface" | "layout";
export declare const studioDesignKeys: Readonly<{
  theme: "theme"; colorScheme: "color-scheme"; fontScheme: "font-scheme";
  title: "typography"; subtitle: "typography"; tag: "typography";
}>;
export declare function designStudy(field: keyof typeof studioDesignKeys, value: unknown): {
  name: string; language: string; design: Record<string, unknown>; slides: { title: string; blocks: Record<string, unknown>[] }[];
};
export declare const studioKinds: readonly StudioKind[];
export declare function studioTitle(kind: StudioKind): string;
export declare function studioExamples(kind: StudioKind): { label: string; document: unknown }[];
