/**
 * 0.38: the drawing of the map a `world` chart draws: {@link chartMapMatch}'s choice with the bundled outlines
 * (chart-map-geometry-data.ts). Kept apart from chart-map.ts so that code that only matches labels (validation) does not carry the outlines.
 */
import {type MapGeometryData, US_STATES_MAP, WORLD_COUNTRIES_MAP} from './chart-map-geometry-data.js';
import {chartMapMatch, type ChartMapId} from './chart-map.js';

export interface ChartMapRegion {
  /** A US postal code, an ISO 3166-1 alpha-2 code, or '' for an area without a code (never matched by a row). */
  id: string;
  /** The index of the data row that names the region (the first, when several do); undefined for a region no row names. */
  row?: number;
  /** The label point (the centroid of the largest ring) in map units. */
  label: [number, number];
  /** The box of the largest ring in map units: what a label has to fit. */
  labelBox: {x: number; y: number; width: number; height: number};
  /** The outline's rings as absolute points in map units. */
  rings: [number, number][][];
}

export interface ChartMapPlan {
  map: ChartMapId;
  /** The map's size in map units; a region's points are within it. */
  width: number;
  height: number;
  /** Every region of the map, in a stable order (by id). */
  regions: ChartMapRegion[];
  /** The rows whose label is not a region of the map: they are not drawn. */
  unmatched: number[];
}

const decoded = new Map<ChartMapId, Omit<ChartMapRegion, 'row'>[]>();
function regionsOf(map: ChartMapId, data: MapGeometryData): Omit<ChartMapRegion, 'row'>[] {
  let regions = decoded.get(map);
  if (!regions) {
    regions = data.regions.map(([id, labelX, labelY, encoded]) => {
      const rings = encoded.split(';').map(ring => {
        let x = 0, y = 0;
        return ring.split(' ').map((step, index): [number, number] => {
          const comma = step.indexOf(','), dx = Number(step.slice(0, comma)), dy = Number(step.slice(comma + 1));
          x = index === 0 ? dx : x + dx; y = index === 0 ? dy : y + dy;
          return [x, y];
        });
      });
      const xs = rings[0]!.map(point => point[0]), ys = rings[0]!.map(point => point[1]);
      const left = Math.min(...xs), top = Math.min(...ys);
      return {id, label: [labelX, labelY], labelBox: {x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top}, rings};
    });
    decoded.set(map, regions);
  }
  return regions;
}

/**
 * The map a `world` chart draws for its category labels, with every region's outline ({@link chartMapMatch} decides the map), or
 * undefined when the labels choose no map.
 */
export function chartMapPlan(labels: readonly unknown[], language?: string): ChartMapPlan | undefined {
  const match = chartMapMatch(labels, language);
  if (!match) return undefined;
  const data = match.map === 'us-states' ? US_STATES_MAP : WORLD_COUNTRIES_MAP;
  const rowOf = new Map<string, number>();
  match.ids.forEach((id, row) => { if (id && !rowOf.has(id)) rowOf.set(id, row); });
  return {
    map: match.map, width: data.width, height: data.height,
    regions: regionsOf(match.map, data).map(region => rowOf.has(region.id) ? {...region, row: rowOf.get(region.id)!} : {...region}),
    unmatched: match.unmatched,
  };
}

/**
 * The SVG path data of a region's outline, its map units scaled by `scale` and moved by (`dx`, `dy`), rounded to `digits` decimals.
 * Every ring is closed; the path is filled with the even-odd rule's default (non-zero) since the rings do not nest.
 */
export function chartMapRegionPath(region: Pick<ChartMapRegion, 'rings'>, scale = 1, dx = 0, dy = 0, digits = 2): string {
  const factor = 10 ** digits, n = (value: number) => String(Math.round(value * factor) / factor);
  return region.rings.map(ring => `M${ring.map(([x, y]) => `${n(x * scale + dx)} ${n(y * scale + dy)}`).join('L')}Z`).join('');
}
