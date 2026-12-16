/** Where a picture can stand on a slide. */
export type PhotoUse = 'full-bleed' | 'half' | 'band' | 'tile';
export type PhotoGroup = 'places' | 'work' | 'objects' | 'nature';
export type PhotoMood = 'bright' | 'dark' | 'warm' | 'neutral';

/** A point inside the picture, 0 to 1 from the left and from the top. */
export interface FocalPoint {
  x: number;
  y: number;
}

export interface PhotoRecord {
  /** Stable id, also the file name: `photos/<id>.jpg`. */
  id: string;
  /** Package-relative path of the JPEG. */
  file: string;
  /** SHA-256 of the file, lowercase hex. */
  sha256: string;
  bytes: number;
  width: number;
  height: number;
  group: PhotoGroup;
  mood: PhotoMood;
  uses: PhotoUse[];
  /** The point to keep in view when the picture is cut to a landscape, portrait or square frame. */
  focal: { landscape: FocalPoint; portrait: FocalPoint; square: FocalPoint };
  /** True when the picture has calm space where a title can sit. */
  titleSpace: boolean;
  /** Alternative text. */
  alt: string;
  /** Title of the original on its source page. */
  title: string;
  /** The collection the picture comes from, for example "Wikimedia Commons" or "NASA Image and Video Library". */
  source: string;
  /** The source page of the original. */
  page: string;
  /** The URL of the original file that was downloaded. */
  original: string;
  /** Author or credit, as the source states it. */
  author: string;
  /** `CC0-1.0`, or `public-domain` with its basis in `licenseBasis`. */
  license: 'CC0-1.0' | 'public-domain';
  /** Why the picture is free to use, for example "CC0 1.0 dedication by the author" or "US federal government work (NPS)". */
  licenseBasis: string;
  /** The page that shows the license. */
  evidence: string;
  /** The date the license was checked, YYYY-MM-DD. */
  checked: string;
  /** What was done to the original besides resizing and re-encoding: crops and trims. Empty when nothing was. */
  edits: string[];
}

export interface PhotoManifest {
  schema: 1;
  name: '@openpresentation/photos';
  description: string;
  /** Long side of every file in pixels. */
  longSide: number;
  photos: PhotoRecord[];
}

export declare const manifest: PhotoManifest;
export declare const photos: PhotoRecord[];
export declare function getPhoto(id: string): PhotoRecord | undefined;
export declare function photoIds(): string[];
export declare function findPhotos(filter?: { group?: PhotoGroup; mood?: PhotoMood; use?: PhotoUse; titleSpace?: boolean }): PhotoRecord[];
/** The URL of a photograph: under `base` (where the `photos/` folder is served) when given, else inside the installed package. */
export declare function photoUrl(id: string, base?: string | URL): string;
/** The package-relative path, `photos/<id>.jpg`. */
export declare function photoFile(id: string): string;
