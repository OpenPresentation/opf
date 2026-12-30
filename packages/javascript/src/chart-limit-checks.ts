// OPF 0.40: `chart.axes` can fix the ends of an axis, but never so that a plotted value falls outside it (chart-axis.ts limitedScale).
// The validator names an end that was not used for that reason; the rest of the package draws charts without this text.
import { chartComboAxes, chartValueAxis, type ChartValueAxis } from './chart-axis.js';
import { chartNumericAxes } from './chart-numeric-axes.js';
import { chartOptionTarget, chartOptionSupport } from './chart-options.js';
import { chartTrendlineGaps } from './chart-trendlines.js';
import { chartAxisLogged } from './chart-style.js';
import { CHART_AXIS_NAMES, chartAxisLimits, type ChartAxisName } from './chart-series.js';
import type { DataDiagnostic, ResolvedChartData } from './chart-data.js';

const BOX = { width: 1000, height: 560 };

/** A warning for each `trendline` the series' values allow no line for. */
export function chartTrendlineDiagnostics(chart: unknown, resolved: ResolvedChartData, path: string): DataDiagnostic[] {
  const entries = (chart as { series?: { name?: unknown }[] } | undefined)?.series;
  if (!Array.isArray(entries)) return [];
  return chartTrendlineGaps(chart, resolved).map(({ name, reason }) => ({
    code: 'chart-option-adapted' as const, severity: 'warning' as const, path: `${path}/series/${entries.findIndex(entry => entry?.name === name)}/trendline`,
    message: `This trendline ${reason}, so the series '${name}' draws none.`,
  }));
}

/** A warning for each `min` or `max` that would cut off a value of the chart, and for a `scale: "log"` its values do not allow. `path` is the chart's JSON Pointer. */
export function chartLimitDiagnostics(chart: unknown, resolved: ResolvedChartData, path: string): DataDiagnostic[] {
  const target = resolved.ok ? chartOptionTarget((chart as { type?: unknown } | undefined)?.type) : undefined;
  if (!target || !CHART_AXIS_NAMES.some(name => Object.keys(chartAxisLimits(chart, name)).length || chartAxisLogged(chart, name))) return [];
  const support = chartOptionSupport(target).axisLimits;
  const geometry = { ...BOX, scale: 1 };
  const combo = chartComboAxes(chart, resolved, geometry);
  const numeric = target.kind === 'scatter' ? chartNumericAxes(chart, resolved, { box: { x: 0, y: 0, ...BOX }, scale: 1, measure: text => text.length * 10 }) : undefined;
  const drawn: Partial<Record<ChartAxisName, ChartValueAxis>> = combo ?? numeric ?? { value: chartValueAxis(chart, resolved, geometry) };
  return CHART_AXIS_NAMES.flatMap(name => {
    const axis = drawn[name], limits = support[name] ? chartAxisLimits(chart, name) : {};
    if (!axis) return [];
    const plain = chartAxisLogged(chart, name) && !axis.log ? [{
      code: 'chart-option-adapted' as const,
      severity: 'warning' as const,
      path: `${path}/axes/${name}/scale`,
      message: `The ${name} axis holds a value of zero or less, which an axis in powers of ten cannot show, so it counts in even steps.`,
    }] : [];
    return [...plain, ...(['min', 'max'] as const).flatMap(end => {
      const authored = limits[end];
      if (authored === undefined || axis[end] === authored) return [];
      const fromZero = !axis.log && end === 'min' && authored > 0 && (target.kind === 'bar' || target.kind === 'area' || (target.kind === 'combo' && name === 'value'));
      return [{
        code: 'chart-option-adapted' as const,
        severity: 'warning' as const,
        path: `${path}/axes/${name}/${end}`,
        message: fromZero
          ? `The ${name} axis starts at ${authored}, but ${target.kind === 'area' ? 'areas' : 'columns and bars'} are measured from zero, so the axis keeps zero.`
          : `The ${name} axis ${end === 'min' ? 'starts' : 'ends'} at ${authored}, which ${axis.log && authored <= 0 ? 'an axis in powers of ten cannot reach, so it starts at the power of ten below the data' : 'would cut off a value of the chart, so the axis is drawn long enough to hold it'}.`,
      }];
    })];
  });
}
