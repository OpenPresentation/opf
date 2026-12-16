// @openpresentation/gallery/previews: SVG previews of every layout, for layout pickers.
//
// Each preview is a self-contained <svg> element with a 16:9 viewBox, keyed by the layout id (`pillars`,
// `chart-beside`, ...): the layout's sample slide drawn by the @openpresentation/opf-render this package pins
// (scripts/render-previews.mjs) with nothing set but the theme and the layout. Every layout has two: on the default theme
// (studio, light) and on the dark theme (night), with the same invented content. Scale a preview to any thumbnail; inline it
// in HTML or serve it as image/svg+xml. A preview of a picture layout embeds a small photograph (see PHOTOS.md).

/** The ground a preview is drawn on: `light` is the default theme (studio), `dark` the dark theme (night). */
export type LayoutPreviewGround = "light" | "dark";

/** One preview of the index. */
export interface LayoutPreviewRecord {
  /** The layout id. */
  readonly id: string;
  /** The file name the preview was rendered to. */
  readonly file: string;
  /** UTF-8 byte length of the SVG file. */
  readonly bytes: number;
}

/** The preview index (schema https://openpresentation.org/schema/opf-layout-preview-index/v1, version "2"). */
export interface LayoutPreviewIndex {
  readonly $schema: string;
  readonly version: string;
  readonly description: string;
  readonly records: readonly LayoutPreviewRecord[];
}

/** A photograph the previews embed: its status and where it came from (the manifest of OPF's default photograph set). */
export interface LayoutPreviewPhoto {
  /** `CC0-1.0` or `public-domain`. */
  readonly license: string;
  /** Why the license holds (the author's CC0 dedication, or the U.S. federal agency whose work it is). */
  readonly licenseBasis: string;
  readonly author: string;
  /** The site the photograph was taken from. */
  readonly source: string;
  /** The page that shows the photograph and its license. */
  readonly page: string;
}

/** What the previews' sample slides are. */
export interface LayoutPreviewSamples {
  readonly description: string;
  /** The invented subject of the sample slides. */
  readonly subject: string;
  /** The theme each ground is drawn on, and its folder under previews/. */
  readonly grounds: Readonly<Record<LayoutPreviewGround, { readonly theme: string; readonly directory: string }>>;
  /** By layout id: the ids of the photographs its sample shows, in slide order (empty when it shows none). */
  readonly layouts: Readonly<Record<string, { readonly photos: readonly string[] }>>;
  /** By photograph id: its license, author and source. */
  readonly photos: Readonly<Record<string, LayoutPreviewPhoto>>;
}

/** The SVG preview of each layout on the default theme (studio, light), keyed by the layout id. */
export declare const layoutPreviews: Readonly<Record<string, string>>;
/** The preview index, in catalog order. */
export declare const layoutPreviewIndex: LayoutPreviewIndex;
/** The same samples on the dark theme (night), keyed by the layout id. */
export declare const darkLayoutPreviews: Readonly<Record<string, string>>;
/** The index of the dark previews, in catalog order. */
export declare const darkLayoutPreviewIndex: LayoutPreviewIndex;
/** What the samples are: the subject, each ground's theme, and the photographs each layout's sample shows. */
export declare const layoutPreviewSamples: LayoutPreviewSamples;
/** The id of every layout that ships a preview, sorted. */
export declare const layoutPreviewSlugs: readonly string[];
/** Whether a preview exists for the layout id. */
export declare function hasLayoutPreview(slug: string): boolean;
/** The SVG preview of a layout id on a ground (`light` by default), or undefined when none ships (fall back to a generic thumbnail). */
export declare function getLayoutPreview(slug: string, ground?: LayoutPreviewGround): string | undefined;
