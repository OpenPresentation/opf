// Explicit chart references. Document properties alone determine values, axes, styles and placement.
import {chartAxisFraction, chartCategorySpec, chartTextSize, stackCategoryValues, type ChartValueAxis} from './chart-axis.js';
import {chartBarGapWidth,chartBarGrouping,chartLabelFontPx} from './chart-form.js';
import {chartNumber,formatDataNumber,type ResolvedChartData} from './chart-data.js';
import {chartBarGeometry,chartBarSeriesOffset,chartLayerDataLabels,columnValueLabel,type ChartLayer} from './chart-layer.js';
import {chartLabelMarks,chartLabelText,chartOptionTarget,formatChartLabelNumber,resolveChartOptions} from './chart-options.js';
import type {ChartPlotGeometry} from './chart-plot.js';
import {CHART_REFERENCE_DASHES, CHART_REFERENCE_TYPES, chartReferencesOverlaid, type ChartReferenceDash} from './chart-reference-types.js';

export {CHART_REFERENCE_TYPES, type ChartReferenceDash};
export interface ChartReference {
  value: number;
  axis: 'value' | 'secondary';
  label?: string;
  labelPosition: 'start' | 'end';
  /** 'plot': the line crosses the whole plot instead of running between the middles of the first and the last category. */
  span?: 'plot';
  stroke: {color?: unknown; width: number; dash: ChartReferenceDash};
  /** Original authored stroke, retained only while native paint is unchanged. */
  authoredStroke?: unknown;
}
interface Box {x: number; y: number; width: number; height: number}
export interface ChartReferenceLine extends ChartReference {
  index: number;
  x1: number; y1: number; x2: number; y2: number;
  /** Slide pixels, without changing the authored reference-pixel width. */
  strokeWidth: number;
  native: boolean;
  endpoint: number;
  labelBox?: Box;
  labelSide?: 'above' | 'below' | 'left' | 'right';
  labelAlign?: 'left' | 'right' | 'center';
  /** RR-105: the label could not avoid a mark at either end, so it stands on a plate of the chart's surface color. */
  labelPlate?: boolean;
  /** opf#1931: how far the label was moved away from its line, past the value labels that take its places, in slide pixels. */
  labelShift?: number;
  /** opf#1276: how far the label was moved inwards from the edge of the plot, on an area that runs edge to edge, in slide pixels (rightwards positive). */
  labelShiftX?: number;
}
export interface ChartReferenceDiagnostic {index: number; code: 'chart-reference-label-overflow' | 'chart-reference-label-collision'; message: string}
export interface ChartLayerReferences {lines: ChartReferenceLine[]; diagnostics: ChartReferenceDiagnostic[]}
/** How finely a stacked band between two categories is measured. */
const AREA_PARTS=12;
const record=(v: unknown): v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
/** Read only explicit properties; never parse text, suppress duplicates or impose a line cap. */
export function chartReferences(chart: unknown): ChartReference[] {
  if(!record(chart)||typeof chart.type!=='string'||!CHART_REFERENCE_TYPES.has(chart.type)||!Array.isArray(chart.referenceLines))return [];
  return chart.referenceLines.flatMap((entry):ChartReference[]=>{
    if(!record(entry)||typeof entry.value!=='number'||!Number.isFinite(entry.value))return [];
    const stroke=entry.stroke==='none'?{width:0}:record(entry.stroke)?entry.stroke:{};
    // OPF 0.38: label is the text, or { text, position } (0.37: labelPosition beside it).
    const label:Record<string,unknown>=record(entry.label)?entry.label:{text:entry.label};
    return [{value:entry.value,axis:entry.axis==='secondary'?'secondary':'value',...(typeof label.text==='string'&&label.text.trim()?{label:label.text}:{}),labelPosition:label.position==='start'?'start':'end',...(entry.span==='plot'?{span:'plot' as const}:{}),stroke:{...(stroke.color!==undefined?{color:stroke.color}:{}),width:typeof stroke.width==='number'&&Number.isFinite(stroke.width)?stroke.width:4/3,dash:typeof stroke.dash==='string'&&CHART_REFERENCE_DASHES.has(stroke.dash)?stroke.dash as ChartReferenceDash:'dash'},...(entry.stroke!==undefined?{authoredStroke:entry.stroke}:{})}];
  });
}
/** The authored position (`referenceLines.<n>`) of each reference chartReferences keeps, in its order: an entry without a finite value is skipped. */
export function chartReferenceSources(chart: unknown): number[] {
  if(!record(chart)||typeof chart.type!=='string'||!CHART_REFERENCE_TYPES.has(chart.type)||!Array.isArray(chart.referenceLines))return [];
  return chart.referenceLines.flatMap((entry,index)=>record(entry)&&typeof entry.value==='number'&&Number.isFinite(entry.value)?[index]:[]);
}
/**
 * A chart with explicit references keeps its series names at regular weight even where the slide's texts focus a series: the focus
 * then only repaints the chart (its mark colors). A bold name is wider, so it would change the name gutter and with it the plot; this way
 * a title can never move a plot, and so never a reference line. No extra font face is measured or drawn.
 */
export const stableNameWidths=(chart:unknown):boolean=>chartReferences(chart).length>0;
const overlap=(a:Box,b:Box)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
const inside=(a:Box,b:Box)=>a.x>=b.x-0.01&&a.y>=b.y-0.01&&a.x+a.width<=b.x+b.width+0.01&&a.y+a.height<=b.y+b.height+0.01;
/**
 * opf#1915: the text and the place of the value label of each mark, as both engines draw them (the chart's own labels, else a small chart's
 * default ones), or undefined for a chart without labels. A combo chart's labels have a plan of their own (chart-combo-labels.ts).
 */
function valueLabels(chart:unknown,data:ResolvedChartData,layer:ChartLayer|undefined,kind:'bar'|'line',language:string|undefined):((series:number,row:number)=>{text:string;position:string}|undefined)|undefined {
  if(!data.ok||data.combo)return undefined;
  const options=chartLayerDataLabels(resolveChartOptions(chart,chartOptionTarget(record(chart)?chart.type:undefined)),layer,kind),labels=options.dataLabels;
  if(!labels)return undefined;
  const marks=chartLabelMarks(options,data);
  return (series,row)=>{
    const value=chartNumber(data.rows[row]?.[series+1]),category=data.rows[row]?.[0],format=data.formats[series+1];
    if(value===null||marks&&!marks[series]?.[row])return undefined;
    const text=chartLabelText({category:category===null||category===undefined?'':String(category),value:typeof format==='string'&&format!==''?formatDataNumber(value,format,language):formatChartLabelNumber(value,{language},language)},labels.content,labels.separator);
    return text?{text,position:labels.position??'center'}:undefined;
  };
}
/** The same category-center span for SVG and native helpers; bars and singleton categories use full-plot overlays. */
export function placeReferences(refs:readonly ChartReference[],data:ResolvedChartData,axes:{value:ChartValueAxis;secondary?:ChartValueAxis},box:Box,inset:{left:number;top:number;right:number;bottom:number},geometry:Omit<ChartPlotGeometry,'box'>&{horizontal?:boolean;chartType?:string;chart?:unknown;layer?:ChartLayer}):ChartLayerReferences|undefined {
  if(!data.ok||!refs.length)return undefined;
  const plot={x:box.x+inset.left,y:box.y+inset.top,width:box.width-inset.left-inset.right,height:box.height-inset.top-inset.bottom};
  if(!(plot.width>1&&plot.height>1))return undefined;
  const horizontal=geometry.horizontal===true,rtl=geometry.direction==='rtl',count=data.rows.length,native=!horizontal&&count>=2&&!chartReferencesOverlaid(geometry.chartType);
  // opf#1276: the marks of a stacked chart stand on the running total, those of a 100% chart on the running share.
  const spec=data.combo?undefined:chartCategorySpec(geometry.chartType??'line'),stacked=spec!==undefined&&(spec.grouping==='stacked'||spec.grouping==='percentStacked');
  const edge=geometry.layer?.stack?.edge===true&&count>=2;
  const centerOf=(index:number)=>{const slot=rtl?count-1-index:index;return edge?plot.x+slot*plot.width/(count-1):plot.x+(slot+.5)*plot.width/count;};
  const seriesValues=data.columns.slice(1).map((_,series)=>({values:data.rows.map(row=>chartNumber(row[series+1]))}));
  let running:ReturnType<typeof stackCategoryValues>|undefined;
  if(stacked)try{running=stackCategoryValues(seriesValues,count,spec!.kind,spec!.grouping,'chart',data.offset?.values);}catch{return undefined;}
  const font=chartTextSize({...box,scale:geometry.scale,minFontSizePx:geometry.minFontSizePx})*geometry.scale,lineHeight=font*1.5,gap=font*0.1;
  // opf#1915: the ink of the value labels, which a reference's name stays off where another of its places is free.
  const labelOf=geometry.chart===undefined?undefined:valueLabels(geometry.chart,data,geometry.layer,spec?.kind==='bar'?'bar':'line',geometry.language);
  // OPF 0.40: the labels may have a size of their own.
  const labelFont=chartLabelFontPx(geometry.chart,geometry.scale)??font,labelLine=labelFont*1.5;
  const values:Box[]=[],boxes:Box[]=[];
  const valueInk=(text:string,x:number,y:number)=>{const width=geometry.measure(text,labelFont);values.push({x:x-width/2,y:y-labelFont*0.45,width,height:labelFont*0.9});};
  // A label can use either adjacent side. Test actual ordinary line/marker ink as well as earlier labels.
  const segments:{x1:number;y1:number;x2:number;y2:number;pad:number}[]=[];
  if(!horizontal&&(data.combo||spec?.kind==='line'||spec?.kind==='area')){
    data.columns.slice(1).forEach((_,series)=>{
      const role=data.combo?.[series];if(role&&role.role!=='line')return;
      const axis=role?.axis==='secondary'?axes.secondary:axes.value;if(!axis)return;
      let previous:{x:number;y:number}|undefined;
      data.rows.forEach((row,index)=>{
        const cell=chartNumber(row[series+1]),value=running?running[series]![index]?.to??null:cell;if(value===null){previous=undefined;return;}
        const point={x:centerOf(index),y:plot.y+chartAxisFraction(value,axis,true)*plot.height};
        if(previous)segments.push({x1:previous.x,y1:previous.y,x2:point.x,y2:point.y,pad:4/3*geometry.scale});
        if(role||/^(?:line|stacked-line|100pct-stacked-line)-with-markers$/.test(geometry.chartType??''))segments.push({x1:point.x,y1:point.y,x2:point.x,y2:point.y,pad:4*geometry.scale});
        const label=spec?.kind==='line'?labelOf?.(series,index):undefined;
        if(label){
          const width=geometry.measure(label.text,labelFont)+labelFont*0.5,away=4*geometry.scale+labelFont*0.25,side=label.position;
          valueInk(label.text,point.x+(side==='right'?1:side==='left'?-1:0)*(away+width/2),point.y+(side==='above'?-1:side==='below'?1:0)*(away+labelLine/2));
        }
        previous=point;
      });
    });
  }
  // RR-105: the marks a label must not sit on: each bar of a column, bar or combo chart (core's bar geometry, as both engines draw it) and
  // each point of an area as the column from the axis to its value (the outline is in `segments`).
  const marks:Box[]=[];
  const barSeries=data.columns.slice(1).flatMap((_,series)=>data.combo?(data.combo[series]?.role==='bar'?[series]:[]):spec?.kind==='bar'?[series]:[]);
  if(barSeries.length){
    const grouping=chartBarGrouping(geometry.chart,spec?.grouping??'clustered');
    const axis=axes.value,band=(horizontal?plot.height:plot.width)/count,bar=chartBarGeometry(band,barSeries.length,grouping,chartBarGapWidth(geometry.chart,barSeries.length,grouping));
    const at=(value:number)=>horizontal?plot.x+chartAxisFraction(value,axis)*plot.width:plot.y+chartAxisFraction(value,axis,true)*plot.height;
    const stacks=running??stackCategoryValues(barSeries.map(series=>seriesValues[series]!),count,'bar',grouping);
    barSeries.forEach((series,j)=>{data.rows.forEach((_row,index)=>{
      const point=stacks[j]![index];if(!point)return;
      const value=point.to,from=at(Math.min(axis.max,Math.max(axis.min,point.from)));
      const slot=chartBarSeriesOffset(bar,j,barSeries.length,!horizontal&&rtl),end=at(Math.min(axis.max,Math.max(axis.min,value)));
      const start=(horizontal?plot.y:plot.x)+(horizontal||!rtl?index:count-1-index)*band+bar.offset+slot;
      marks.push(horizontal?{x:Math.min(from,end),y:start,width:Math.abs(end-from),height:bar.width}:{x:start,y:Math.min(from,end),width:bar.width,height:Math.abs(end-from)});
      const label=labelOf?.(series,index);
      if(label){
        const size=horizontal?geometry.measure(label.text,labelFont)+labelFont*0.5:labelLine,out=(end===from?(horizontal?value>=0:value<0):end>from)?1:-1;
        const along=label.position==='outside-end'?end+out*size/2:label.position==='inside-end'?end-out*size/2:label.position==='inside-base'?from+out*size/2:(end+from)/2,across=start+bar.width/2;
        valueInk(label.text,horizontal?along:across,horizontal?across:along);
      }
    });});
  }
  if(!horizontal&&spec?.kind==='area'){
    const axis=axes.value,at=(value:number)=>plot.y+chartAxisFraction(Math.min(axis.max,Math.max(axis.min,value)),axis,true)*plot.height;
    seriesValues.forEach((entry,series)=>{entry.values.forEach((cell,index)=>{
      const point=running?running[series]![index]:cell===null?null:{from:0,to:cell};if(!point)return;
      const y=at(point.to),base=at(point.from),x=centerOf(index);
      marks.push({x,y:Math.min(y,base),width:0.01,height:Math.abs(base-y)});
      // A stacked band has something under and over it all the way to the next category, so a name between two categories stands on it too.
      const after=running?.[series]?.[index+1];
      if(after)for(let part=1;part<AREA_PARTS;part++){
        const t=part/AREA_PARTS,over=y+(at(after.to)-y)*t,under=base+(at(after.from)-base)*t;
        marks.push({x:x+(centerOf(index+1)-x)*t,y:Math.min(over,under),width:0.01,height:Math.abs(under-over)});
      }
      const label=stacked&&cell!==null?labelOf?.(series,index):undefined;
      if(label)valueInk(label.text,x,(y+base)/2);
    });});
  }
  // opf#1276: the values of a stacked chart's segments, which stand inside them, and those at the ends of an area; its series names too.
  if(geometry.layer?.stack&&!labelOf&&data.ok){
    const {values:shown,ends,names}=geometry.layer.stack;
    seriesValues.forEach((entry,series)=>{entry.values.forEach((cell,index)=>{
      const point=running?.[series]?.[index];if(cell===null||!point||!shown[series]?.[index])return;
      const at=(value:number)=>chartAxisFraction(Math.min(axes.value.max,Math.max(axes.value.min,value)),axes.value,!horizontal),middle=(at(point.from)+at(point.to))/2;
      const text=columnValueLabel(data,series+1,cell,geometry.language);
      if(horizontal)valueInk(text,plot.x+middle*plot.width,plot.y+(index+.5)*plot.height/count);else valueInk(text,centerOf(index),plot.y+middle*plot.height);
    });});
    for(const end of ends??[])values.push({x:end.box.x,y:end.box.y+end.box.height/2-labelFont*0.45,width:end.box.width,height:labelFont*0.9});
    boxes.push(...(names?.entries??[]).map(entry=>entry.box));
  }
  const crosses=(segment:typeof segments[number],label:Box):boolean=>{
    const dx=segment.x2-segment.x1,dy=segment.y2-segment.y1,pad=segment.pad;
    let from=0,to=1;
    const bounds:[number,number][]=[[-dx,segment.x1-label.x+pad],[dx,label.x+label.width-segment.x1+pad],[-dy,segment.y1-label.y+pad],[dy,label.y+label.height-segment.y1+pad]];
    for(const [p,q]of bounds){
      if(p===0){if(q<0)return false;continue;}
      const t=q/p;
      if(p<0)from=Math.max(from,t);else to=Math.min(to,t);
      if(from>to)return false;
    }
    return true;
  };
  const diagnostics:ChartReferenceDiagnostic[]=[],lines:ChartReferenceLine[]=[];
  refs.forEach((ref,index)=>{
    const axis=ref.axis==='secondary'?axes.secondary:axes.value;
    if(!axis||!(axis.max>axis.min))return;
    // opf#1276: the axis of a 100% chart ends at 100%, whatever a reference says: one past it has no place (chart-data.ts reports it).
    if(spec?.grouping==='percentStacked'&&(ref.value>axis.max||ref.value<axis.min))return;
    const f=chartAxisFraction(ref.value,axis,!horizontal),position=horizontal?plot.x+f*plot.width:plot.y+f*plot.height;
    // An overlay on a line chart of two or more categories reaches as far as the native line of the other charts would.
    const reach=!horizontal&&count>=2&&!edge?plot.width/(2*count):0,a=plot.x+reach,b=plot.x+plot.width-reach;
    // The label keeps its category (the native helper's data label), whatever the line's reach.
    const [from,to]=ref.span==='plot'?[plot.x,plot.x+plot.width]:[a,b];
    const endpointOf=(end:'start'|'end')=>end==='start'?0:Math.max(0,count-1);
    const line:ChartReferenceLine={...ref,index,x1:horizontal?position:from,y1:horizontal?plot.y:position,x2:horizontal?position:to,y2:horizontal?plot.y+plot.height:position,strokeWidth:ref.stroke.width*geometry.scale,native,endpoint:endpointOf(ref.labelPosition)};
    if(ref.label!==undefined){
      const clearance=gap+line.strokeWidth/2;
      const parts=ref.label.split(/\r\n|\r|\n/u),width=Math.max(...parts.map(text=>geometry.measure(text,font)))+font*0.5,height=lineHeight*parts.length;
      // RR-105: the label's four places, in order: beside the line at the authored end (above, then below; right, then left of a bar
      // chart's line), then the same two at the other end. The first free one wins: inside the chart, off every mark, data line and earlier label,
      // and where a place allows it, off the value labels too.
      const place=(end:'start'|'end',other:boolean)=>{
        const startSide=(end==='start')!==rtl,endpointX=startSide?a:b,endpointY=end==='start'?plot.y:plot.y+plot.height;
        const labelX=native&&!edge?endpointX-width/2:startSide?endpointX:endpointX-width;
        const first:Box=horizontal?{x:position+clearance,y:end==='start'?endpointY:endpointY-height,width,height}:{x:labelX,y:position-clearance-height,width,height};
        const spot:Box=!other?first:horizontal?{...first,x:position-clearance-width}:{...first,y:position+clearance};
        return {end,box:spot,side:(horizontal?(other?'left':'right'):(other?'below':'above')) as NonNullable<ChartReferenceLine['labelSide']>,align:(!horizontal&&!native?(startSide?'left':'right'):'center') as NonNullable<ChartReferenceLine['labelAlign']>};
      };
      const otherEnd=ref.labelPosition==='start'?'end':'start';
      const candidates=[place(ref.labelPosition,false),place(ref.labelPosition,true),place(otherEnd,false),place(otherEnd,true)];
      // opf#1276: the bars of a 100% chart reach across the whole plot, so a name has room between two bars, the ones at its own end first.
      const between=horizontal&&stacked?Array.from({length:count-1},(_,gapIndex)=>ref.labelPosition==='start'?gapIndex+1:count-1-gapIndex)
        .flatMap(row=>candidates.slice(0,2).map(candidate=>({...candidate,box:{...candidate.box,y:plot.y+row*plot.height/count-height/2}}))):[];
      // opf#1862: beside a bar chart's line the letters count, not the space above and below them in their line: the gap between two bars holds
      // a label whose line is a little taller than the gap.
      const spare=horizontal?Math.max(0,lineHeight-font*1.25)/2:0;
      const onMark=(candidate:Box)=>marks.some(mark=>overlap({...candidate,y:candidate.y+spare,height:candidate.height-2*spare},mark));
      const fits=(candidate:Box)=>inside(candidate,box)&&boxes.every(other=>!overlap(candidate,other))&&segments.every(segment=>!crosses(segment,candidate))&&!onMark(candidate);
      const clear=(candidate:Box)=>fits(candidate)&&!values.some(value=>overlap(candidate,value));
      // opf#1931: where value labels take every place, the name moves away from the line past the value labels in its way, the authored end first.
      const past=candidates.flatMap(candidate=>{
        const away=candidate.side==='above'||candidate.side==='left'?-1:1,moved={...candidate.box};
        for(let pass=0;pass<4;pass++){
          const hit=values.filter(value=>overlap(moved,value));
          if(!hit.length)break;
          if(horizontal)moved.x=away<0?Math.min(...hit.map(value=>value.x))-gap-width:Math.max(...hit.map(value=>value.x+value.width))+gap;
          else moved.y=away<0?Math.min(...hit.map(value=>value.y))-gap-height:Math.max(...hit.map(value=>value.y+value.height))+gap;
        }
        const shift=Math.abs(horizontal?moved.x-candidate.box.x:moved.y-candidate.box.y);
        return shift>0&&shift<=lineHeight*2+(horizontal?width:0)?[{...candidate,box:moved,shift}]:[];
      });
      const chosen:typeof candidates[number]&{shift?:number}=candidates.find(candidate=>clear(candidate.box))??past.find(candidate=>clear(candidate.box))??candidates.find(candidate=>fits(candidate.box))??between.find(candidate=>clear(candidate.box))??candidates[0]!,labelBox=chosen.box;
      line.labelBox=labelBox;line.labelSide=chosen.side;line.labelAlign=chosen.align;line.endpoint=endpointOf(chosen.end);if(chosen.shift)line.labelShift=chosen.shift;
      if(native&&edge)line.labelShiftX=((chosen.end==='start')!==rtl?1:-1)*width/2;boxes.push(labelBox);
      // opf#1276: the marks of a 100% chart fill the whole plot, so its name on a plate is no finding.
      // A label that has to stay on a bar or an area stands on a plate of the chart's surface, so it reads against what is behind it.
      if(onMark(labelBox)){line.labelPlate=true;if(!native&&!horizontal&&count>=2)line.labelAlign='center';}
      if(!inside(labelBox,box))diagnostics.push({index,code:'chart-reference-label-overflow',message:'The explicit reference label extends beyond its chart; enlarge the chart or use a shorter label. Its value and text are retained.'});
      if(boxes.slice(0,-1).some(other=>overlap(labelBox,other))||segments.some(segment=>crosses(segment,labelBox))||onMark(labelBox)&&spec?.grouping!=='percentStacked')diagnostics.push({index,code:'chart-reference-label-collision',message:'The explicit reference label collides with another label, a data line or a mark at both ends of its line, above and below; its preferred position, text and value are retained, and it stands on a plate of the chart background.'});
    }
    lines.push(line);
  });
  return lines.length?{lines,diagnostics}:undefined;
}
