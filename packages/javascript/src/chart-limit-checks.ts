// OPF 0.40: `chart.axes` can fix the ends of an axis, but never so that a plotted value falls outside it (chart-axis.ts limitedScale).
// The validator names an end that was not used for that reason; the rest of the package draws charts without this text.
import { chartComboAxes, chartValueAxis, type ChartValueAxis } from './chart-axis.js';
import { chartNumericAxes } from './chart-numeric-axes.js';
import { chartOptionTarget, chartOptionSupport } from './chart-options.js';
import { CHART_AXIS_NAMES, chartAxisLimits, type ChartAxisName } from './chart-series.js';
import type { DataDiagnostic, ResolvedChartData } from './chart-data.js';

const BOX = { width: 1000, height: 560 };

/** A warning for each `min` or `max` that would cut off a value of the chart. `path` is the chart's JSON Pointer. */
export function chartLimitDiagnostics(chart: unknown, resolved: ResolvedChartData, path: string): DataDiagnostic[] {
  const target = resolved.ok ? chartOptionTarget((chart as { type?: unknown } | undefined)?.type) : undefined;
  if (!target || !CHART_AXIS_NAMES.some(name => Object.keys(chartAxisLimits(chart, name)).length)) return [];
  const support = chartOptionSupport(target).axisLimits;
  const geometry = { ...BOX, scale: 1 };
  const combo = chartComboAxes(chart, resolved, geometry);
  const numeric = target.kind === 'scatter' ? chartNumericAxes(chart, resolved, { box: { x: 0, y: 0, ...BOX }, scale: 1, measure: text => text.length * 10 }) : undefined;
  const drawn: Partial<Record<ChartAxisName, ChartValueAxis>> = combo ?? numeric ?? { value: chartValueAxis(chart, resolved, geometry) };
  return CHART_AXIS_NAMES.flatMap(name => {
    const axis = drawn[name], limits = support[name] ? chartAxisLimits(chart, name) : {};
    if (!axis) return [];
    return (['min', 'max'] as const).flatMap(end => {
      const authored = limits[end];
      if (authored === undefined || axis[end] === authored) return [];
      const fromZero = end === 'min' && authored > 0 && (target.kind === 'bar' || target.kind === 'area' || (target.kind === 'combo' && name === 'value'));
      return [{
        code: 'chart-option-adapted' as const,
        severity: 'warning' as const,
        path: `${path}/axes/${name}/${end}`,
        message: fromZero
          ? `The ${name} axis starts at ${authored}, but ${target.kind === 'area' ? 'areas' : 'columns and bars'} are measured from zero, so the axis keeps zero.`
          : `The ${name} axis ${end === 'min' ? 'starts' : 'ends'} at ${authored}, which would cut off a value of the chart, so the axis is drawn long enough to hold it.`,
      }];
    });
  });
}
