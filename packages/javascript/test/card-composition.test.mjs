import assert from 'node:assert/strict';
import {test} from 'node:test';
import {composeSlide,layoutMetric,METRIC_DISPLAY_SIZES,OPFCompositionError} from '../dist/composition.js';
import {paginate} from '../dist/pagination.js';

test('cards preserve outer tracks, regions and headings while measuring a rounded inner box',()=>{
  for(const dimensions of [{width:1280,height:720},{width:540,height:960},{width:731.2345678,height:1280}]){
    const slide={title:'Unchanged title',composition:{mode:'row',weights:[2,1]},blocks:[{metric:{value:42,unit:'ms',label:'Latency',trend:'up'}},{bullets:['First','Second']}]};
    const before=structuredClone(slide),plain=composeSlide(slide,{...dimensions,fill:false}),boxed=composeSlide(slide,{...dimensions,surface:'card'});
    assert.deepEqual(boxed.flows,plain.flows);assert.deepEqual(boxed.items[0],plain.items[0]);assert.deepEqual(slide,before);
    for(const [index,item]of boxed.items.entries())if(index){
      // The card is the flow's cell (LH-52 may center the plain payload in it, so the plain item box can be shorter).
      const flow=plain.flows[0],cell={x:flow.box.x+flow.columns[index-1].offset,y:flow.box.y+flow.rows[0].offset,width:flow.columns[index-1].size,height:flow.rows[0].size};
      for(const key of ['x','y','width','height'])assert.ok(Math.abs(item.frameBox[key]-cell[key])<0.01,key);
      // A sixteenth of the card's shorter side, between 12 and CARD_INSET (24) px at 720, at most a quarter of the card; down, at most a
      // tenth of its height.
      const frame=item.frameBox,unit=Math.min(dimensions.width,dimensions.height)/720,side=Math.max(12*unit,Math.min(frame.width,frame.height)/16);
      const pad=Math.min(24*unit,side,frame.width/4,frame.height/4),down=Math.min(pad,frame.height/10);
      assert.ok(Math.abs(item.box.x-frame.x-pad)<1e-3);
      assert.ok(item.box.y-frame.y-down>-1e-3&&item.box.y+item.box.height<=frame.y+frame.height-down+1e-3);
      assert.ok(Math.abs(item.box.width+2*pad-frame.width)<1e-3);
    }
    const metric=boxed.items[1];
    // LH-112: a metric beside a list is start-aligned at display size (a band in a wide, short card, LH-15), grown against the body height.
    const band=metric.metricLayout.arrangement==='band'?{band:true}:{};
    assert.deepEqual(metric.metricLayout,layoutMetric(metric.value,metric.box,{scale:Math.min(dimensions.width,dimensions.height)/720,path:metric.path,align:'left',display:{...METRIC_DISPLAY_SIZES.one,height:boxed.contentBox.height},...band}));
    assert.ok(boxed.items[2].text.listEntries.every(entry=>entry.marker.x>=boxed.items[2].box.x&&entry.textBox.x>entry.marker.x));
    const regions={blocks:[{region:'top:start',text:'A'},{region:'bottom:end',text:'B'}]};
    // LH-69: without cards the two short texts draw as tiles, whose cards are the regions the card frames take.
    const unboxed=composeSlide(regions,dimensions),tileOf=path=>unboxed.steps?.find(step=>step.form==='tiles')?.chips.find(chip=>chip.path===path)?.box;
    assert.ok(tileOf(unboxed.items[0].path),'the short texts draw as tiles without cards');
    const near=box=>box&&Object.fromEntries(Object.entries(box).map(([key,value])=>[key,Math.round(value*1e4)/1e4]));
    assert.deepEqual(composeSlide(regions,{...dimensions,surface:'card'}).items.map(i=>near(i.frameBox)),unboxed.items.map(i=>near(tileOf(i.path)??i.box)));
  }
});

test('slide false overrides host cards; nested leaves receive one inset and preserve group geometry',()=>{
  // Explicit weights keep the column's tracks (WI-1 stacks an unweighted column at its blocks' natural heights).
  const slide={blocks:[{composition:{padding:.1,mode:'column',weights:[1,1]},blocks:[{text:'A'},{text:'B'}]}]};
  const plain=composeSlide(slide),boxed=composeSlide(slide,{surface:'card'});
  // FR-14 (owner, 2026-12-19, surface q1): on a slide that draws cards a group is one card around its box, its blocks inset once inside it
  // (they take no card of their own); the group's box and tracks are the plain slide's, its content box and rows are the card's inset smaller.
  assert.deepEqual(boxed.groups.map(g=>g.box),plain.groups.map(g=>g.box));
  assert.deepEqual(boxed.items.map(i=>i.frameBox),plain.items.map(()=>plain.groups[0].box),'one card, the group\'s box');
  const [inner]=boxed.groups,inset=inner.contentBox.x-inner.box.x-(plain.groups[0].contentBox.x-plain.groups[0].box.x);
  assert.ok(inset>0&&Math.abs(inner.contentBox.y-plain.groups[0].contentBox.y-inset)<1e-6&&Math.abs(plain.groups[0].contentBox.width-inner.contentBox.width-2*inset)<1e-6,'one inset on every side');
  assert.deepEqual(boxed.flows[0],plain.flows[0]);
  // The effective design hints differ by construction (they record which level supplied surface); the geometry must not.
  const geometry=({design,...rest})=>rest;
  assert.deepEqual(geometry(composeSlide({...slide,design:{surface:'none'}},{surface:'card'})),geometry(plain));
  assert.deepEqual(geometry(composeSlide({...slide,design:{surface:'card'}})),geometry(boxed));
  const tiny=composeSlide({composition:{mode:'row',gap:.1},blocks:Array.from({length:12},()=>({text:'Irreducible'}))},{surface:'card'});
  assert.ok(tiny.items[0].box.width>0&&tiny.items[0].box.height>0);
  assert.ok(tiny.diagnostics.some(d=>d.code==='small-cell'));
});

test('card padding participates in automatic score, strict overflow and whole-document pagination',()=>{
  const measurement={measure:(text,size)=>text.length*size*.5};
  const slide={composition:{minFontSize:18.75,overflow:'error'},text:'A'.repeat(3430)};
  const options={width:600,height:180,textMeasurement:measurement};
  assert.equal(composeSlide(slide,options).diagnostics.length,0);
  assert.throws(()=>composeSlide(slide,{...options,surface:'card'}),e=>e instanceof OPFCompositionError);
  const auto={blocks:[{text:'Long content '.repeat(50)},{text:'More content '.repeat(20)}]};
  assert.notDeepEqual(composeSlide(auto,{...options,explain:true}).explanation.decisions,composeSlide(auto,{...options,surface:'card',explain:true}).explanation.decisions);
  const document={design:{surface:'card',dimensions:{widthInches:6.25,heightInches:1.875}},slides:[{text:'Exact content and spacing.\n'.repeat(30),notes:'Source notes'}]},before=structuredClone(document);
  const result=paginate(document,{fonts:{textMeasurement:measurement},minFontSizePx:25});
  assert.ok(result.presentation.slides.length>1);assert.deepEqual(document,before);
  assert.equal(result.presentation.slides.map(s=>s.text).join(''),document.slides[0].text);
  for(const page of result.presentation.slides)assert.deepEqual(composeSlide(page,{...options,surface:'card'}).diagnostics,[]);
  assert.deepEqual(paginate(result.presentation,{fonts:{textMeasurement:measurement},minFontSizePx:25}).presentation,result.presentation);
});
