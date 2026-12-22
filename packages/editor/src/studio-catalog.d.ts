export type DrawingKind = "shape" | "fill" | "stroke" | "effect" | "connector";
export type StructureKind = "deck" | "slide" | "composition" | "group";
export type DataKind = "dataset" | "data-source" | "variable" | "template";
export type BrandKind = "furniture" | "logo" | "watermark";
export type IconKind = "icon" | "icon-set";
export type MediaKind = "image" | "video" | "embed" | "asset";
export type IntentKind = "narrative" | "audience" | "purpose" | "tone" | "language" | "social-platform" | "reference";
export type PortabilityKind = "catalog" | "export";
export type StudioKind = "chart" | "diagram" | "table" | "metric" | "timeline" | "quote" | "code" | "theme" | "font-scheme" | "color-scheme" | "typography" | "background" | "text" | "list" | "surface" | "layout" | DrawingKind | StructureKind | DataKind | BrandKind | IconKind | MediaKind | IntentKind | PortabilityKind;
export declare const exportKey: "org.openpresentation.export";
export interface StudioExportPreferences {
  reader?: "powerpoint" | "keynote"; typefaces?: "selected" | "safe"; embedFonts?: "none" | "open";
  bodyText?: "measured" | "native"; slideNumberFields?: "live" | "static"; provenance?: "full" | "references-only" | false;
}
export declare const catalogFields: Readonly<{ themes:"theme"; colorSchemes:"colorScheme"; fontSchemes:"fontScheme"; layouts:"layout"; narratives:"narrative"; purposes:"purpose"; audiences:"audience"; tones:"tone" }>;
export declare function exportPreferences(deck:unknown):StudioExportPreferences;
export declare function withExportSettings<T>(deck:T, settings?:StudioExportPreferences):T & {extensions:Record<string,unknown>};
export declare function exportStudy(settings:StudioExportPreferences,name?:string): {name:string;language:string;slides:Record<string,unknown>[];extensions:Record<string,unknown>};
export declare function portabilityObjects(deck:unknown, family?:PortabilityKind): ({path:string;parts:string[];value:unknown} & ({family:"catalog";group:string;kind:keyof typeof catalogFields;id:string}|{family:"export"}))[];
export declare function intentObjects(deck:unknown, index:number, family?:IntentKind): {family:IntentKind; path:string; owner?:"speaker"|"organization"; platform?:string; value:unknown}[];
export declare function intentStudy(kind:IntentKind,value:unknown,name:string,owner?:"speaker"|"organization"): Record<string, unknown> & { name:string; language:unknown; slides:Record<string,unknown>[] };
export declare function mediaObjects(deck:unknown, index:number, family?:MediaKind): {family:MediaKind; path:string; parts?:string[]; owner?:string; id?:string; value:unknown}[];
export declare function studioLandscape(dusk?:boolean): {src:string; mediaType:string; alt:string; title:string};
export declare function iconObjects(deck:unknown, index:number, family?:IconKind): {family:IconKind; path:string; id?:string; role?:string; value:unknown}[];
export declare function iconSetStudy(id:string, record:Record<string,unknown>, title:string): {name:string; language:string; catalogs:Record<string,unknown>; slides:Record<string,unknown>[]};
export declare function brandObjects(deck:unknown, index:number, family?:BrandKind): {family:BrandKind; path:string; key?:"header"|"footer"|"watermark"; organization?:number; value:unknown}[];
export declare function brandStudy(key:"header"|"footer"|"logo"|"watermark", value:unknown, name:string): Record<string,unknown> & {name:string; language:string; slides:Record<string,unknown>[]};
export declare function sampleMark(name:"Orchard"|"Harbor", shape?:string, dark?:boolean): {src:string; mediaType:string; alt:string};
export declare const dataKeys: Readonly<{ datasets:"dataset"; datasources:"data-source"; variables:"variable" }>;
export declare function dataObjects(deck:unknown, family?:DataKind): {family:DataKind; id?:string; path:string; parts:string[]; value:unknown}[];
export declare function dataStudy(kind:Exclude<DataKind,"template">, id:string, value:unknown, name:string): Record<string, unknown> & { name:string; language:string; slides:Record<string,unknown>[] };
export declare function structureObjects(deck: unknown, index: number, family?: StructureKind): { path: string; value: Record<string, unknown>; family: StructureKind }[];
export declare function proseObjects(deck: unknown, index: number, kind?: "text" | "list"): { path: string; value: Record<string, unknown>; family: "text" | "list" }[];
export declare const studioDrawingKeys: Readonly<Record<string, DrawingKind>>;
export declare function drawingObjects(deck: unknown, index: number, kind?: DrawingKind): { kind: DrawingKind; path: string; value: Record<string, unknown> }[];
export declare function drawingStudy(kind: DrawingKind, value: Record<string, unknown>): {
  name: string; language: string; slides: {title: string; blocks?: Record<string, unknown>[]; shapes?: Record<string, unknown>[]}[];
};
export declare const studioDesignKeys: Readonly<{
  theme: "theme"; colorScheme: "color-scheme"; fontScheme: "font-scheme";
  title: "typography"; subtitle: "typography"; tag: "typography"; background: "background";
}>;
export declare function designStudy(field: keyof typeof studioDesignKeys, value: unknown): {
  name: string; language: string; design: Record<string, unknown>; slides: { title: string; blocks: Record<string, unknown>[] }[];
};
export declare const studioKinds: readonly StudioKind[];
export declare function studioTitle(kind: StudioKind): string;
export declare function searchStudios(query?: string): Readonly<{ family: string; kind: StudioKind; description: string }>[];
export declare function studioExamples(kind: StudioKind): { label: string; document: unknown }[];
