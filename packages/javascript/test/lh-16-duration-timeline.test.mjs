import assert from 'node:assert/strict';
import test from 'node:test';
import {layoutTimeline, composeSlide, snapFontSizeDown, LONE_DISPLAY_SIZES, OPFCompositionError} from '../dist/composition.js';
import {fromMarkdown, toMarkdown} from '../dist/markdown.js';
import {convertContent} from '../dist/convert.js';
import {check} from './support/validation.mjs';

const events=[{when:'Week 1',what:'Scope',duration:1,status:'done'},{when:'Weeks 2–5',what:'Build',duration:4,status:'current'},{when:'Week 6',what:'Launch',status:'planned'}];
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7, `${a} = ${b}`);

test('duration is a positive numeric period, not a guessed display label',()=>{
  assert.equal(check({slides:[{timeline:events}]}).valid,true);
  for(const duration of [0,-1,null,'4',NaN,Infinity])assert.equal(check({slides:[{timeline:[{what:'Build',duration}]}]}).valid,false,String(duration));
  for(const duration of [0,-1,NaN,Infinity])assert.throws(()=>layoutTimeline([{what:'Build',duration}],{x:0,y:0,width:800,height:400}),/finite positive/);
  // A schema-valid extreme ratio is not an error: the tiny range takes the minimum share (see timeline-duration-extremes.test.mjs).
});

test('horizontal and vertical ranges preserve 1:4:1 in both directions and at every canvas scale',()=>{
  for(const scale of [.5,1,2])for(const direction of ['ltr','rtl'])for(const dimensions of [[1200,500],[300,700]]){
    const box={x:13,y:27,width:dimensions[0]*scale,height:dimensions[1]*scale},before=structuredClone(events);
    const out=layoutTimeline(events,box,{scale,direction,statusWords:true});
    assert.equal(out.overflow,false);assert.deepEqual(events,before);
    const axis=out.arrangement==='vertical'?'height':'width',ranges=out.ranges;
    assert.equal(ranges.length,3);near(ranges[1].box[axis],4*ranges[0].box[axis]);near(ranges[2].box[axis],ranges[0].box[axis]);
    assert.deepEqual(out.parts.map(part=>part.text),events.flatMap(event=>[event.when,event.what]));
    for(const part of out.parts)assert.ok(part.fit.fontSize>=part.requestedFontSize,'a readable arrangement keeps the requested type');
    assert.deepEqual(ranges.map(range=>range.status),['done','current','planned']);assert.equal(out.statusLabels.length,3);
    // #1304: blocks stand for the events, so there are no markers and no line; every name is on its block.
    assert.deepEqual(out.markers,[]);assert.equal(out.connector,undefined);assert.equal(out.progress,undefined);
    for(const part of out.parts){
      assert.equal(!!part.onBlock,part.role==='what');if(!part.onBlock)continue;const range=ranges[part.eventIndex].box;
      assert.ok(part.box.x>range.x&&part.box.x+part.box.width<range.x+range.width&&part.box.y>range.y&&part.box.y+part.box.height<range.y+range.height);
    }
    const across=out.arrangement==='vertical'?'width':'height';assert.ok(ranges[1].box[across]>ranges[0].box[across],'the current block is thicker');
    for(const {box:r} of ranges)assert.ok(r.x>=box.x-1e-7&&r.y>=box.y-1e-7&&r.x+r.width<=box.x+box.width+1e-7&&r.y+r.height<=box.y+box.height+1e-7);
    if(out.arrangement!=='vertical')assert.equal(ranges[0].box.x<ranges[1].box.x,direction==='ltr');
  }
});

test('one through nine periods keep every label and the exact duration proportions',()=>{
  for(let count=1;count<=9;count++)for(const direction of ['ltr','rtl']){
    const value=Array.from({length:count},(_,index)=>({what:`Phase ${index+1}`,duration:index%3+1}));
    const out=layoutTimeline(value,{x:0,y:0,width:1200,height:1600},{direction});
    assert.equal(out.overflow,false);assert.equal(out.ranges.length,count);
    const axis=out.arrangement==='vertical'?'height':'width';
    for(let index=0;index<count;index++)near(out.ranges[index].box[axis]/out.ranges[0].box[axis],value[index].duration/value[0].duration);
    assert.deepEqual(out.parts.map(part=>part.text),value.map(event=>event.what));
  }
});

test('omitted durations retain ordinary milestone output and arbitrary time labels',()=>{
  const value=events.map(({duration,...event})=>event),box={x:0,y:0,width:1200,height:500};
  const ordinary=layoutTimeline(value,box),explicitUndefined=layoutTimeline(value.map(event=>({...event,duration:undefined})),box);
  assert.deepEqual(ordinary,explicitUndefined);assert.equal(ordinary.ranges,undefined);
  assert.equal(layoutTimeline([{when:'Weeks 2–5',what:'Build'},{when:'Week 1',what:'Scope'}],box).ranges,undefined);
});

test('intrinsic measurement stays finite while retaining relative vertical periods',()=>{
  const out=layoutTimeline(events,{x:0,y:0,width:180,height:1e6},{intrinsic:true});
  assert.equal(out.arrangement,'vertical');assert.equal(out.overflow,false);assert.ok(out.bounds.height<1000);
  near(out.ranges[1].box.height,4*out.ranges[0].box.height);
});

// RR-105: a period too short for its marker is a short period (timeline-period-short), not text overflow: no size changes it, so a strict
// composition reports it and does not refuse the timeline.
test('an unreadable proportional interval is reported as a short period instead of dropping content or changing its duration',()=>{
  const value=[{when:'Brief',what:'All of these source words remain here',duration:.001},{when:'Long',what:'Build',duration:100}],before=structuredClone(value),box={x:0,y:0,width:280,height:160};
  const out=layoutTimeline(value,box);
  assert.ok(out.diagnostics.some(entry=>entry.code==='timeline-period-short'&&entry.reason==='event-space'));assert.deepEqual(value,before);
  assert.equal(out.overflow,out.diagnostics.some(entry=>entry.code!=='timeline-period-short'));
  assert.deepEqual(out.parts.map(part=>part.text),value.flatMap(event=>[event.when,event.what]));
  if(out.overflow)assert.throws(()=>layoutTimeline(value,box,{overflow:'error'}),OPFCompositionError);
  else assert.doesNotThrow(()=>layoutTimeline(value,box,{overflow:'error'}));
});

test('placed ranged labels never shrink even when a compacting hint requests a negative offset',()=>{
  const out=layoutTimeline(events,{x:0,y:0,width:1200,height:500},{sizeOffset:-1000});
  for(const part of out.parts)assert.ok(part.fit.fontSize>=part.requestedFontSize);
});

test('Markdown uses a lossless embedded block for numeric periods',()=>{
  const deck={slides:[{timeline:events}]},text=toMarkdown(deck).markdown;
  assert.deepEqual(fromMarkdown(text).presentation.slides[0].timeline,events);
});

test('conversions without numeric periods report their loss explicitly',()=>{
  for(const kind of ['list','text','table'])assert.ok(convertContent({timeline:events},kind).loss.includes('timeline event duration'),kind);
  for(const kind of ['list','text','table'])assert.ok(!convertContent({timeline:[{what:'A'}]},kind).loss.includes('timeline event duration'),kind);
});

test('a roomy portrait duration timeline grows to the existing body display scale rather than only spreading small labels',()=>{
  const slide={timeline:events.map(({description,...event})=>event)},options={width:540,height:960},scale=540/720;
  const out=composeSlide(slide,options).items.find(item=>item.timelineLayout).timelineLayout;
  assert.equal(out.arrangement,'vertical');assert.equal(out.overflow,false);
  for(const part of out.parts.filter(part=>part.role==='what'))assert.equal(part.fit.fontSize,snapFontSizeDown(LONE_DISPLAY_SIZES.text*scale));
  const capped=composeSlide({...slide,composition:{maxFontSize:27.75}},options).items.find(item=>item.timelineLayout).timelineLayout;
  assert.ok(Math.max(...capped.parts.map(part=>part.fit.fontSize))<=37*scale+.001);
  for(const [index,part]of out.parts.entries())assert.ok(part.fit.fontSize>=capped.parts[index].fit.fontSize);
  near(out.ranges[1].box.height,4*out.ranges[0].box.height);
});

test('#1304: a name longer than its block stands under it, tied to it by a straight line when it takes a lower row',()=>{
  const value=[['Jan 5','Kick-off workshop',1],['Jan 12','Requirements and interviews',3],['Feb 2','Architecture review',1],['Feb 9','Implementation',8],['Apr 6','Acceptance testing',2],['Apr 20','General availability',1]].map(([when,what,duration])=>({when,what,duration}));
  for(const direction of ['ltr','rtl']){
    const out=layoutTimeline(value,{x:20,y:10,width:1160,height:500},{direction});
    assert.equal(out.overflow,false);assert.equal(out.arrangement,'band');
    assert.deepEqual(out.parts.filter(part=>part.role==='what').map(part=>!!part.onBlock),[false,true,false,true,false,false]);
    assert.ok(out.rangeLinks.length>0);
    for(const link of out.rangeLinks){
      const range=out.ranges[link.eventIndex].box;
      assert.equal(link.x1,link.x2);assert.ok(link.x1>=range.x-1e-7&&link.x1<=range.x+range.width+1e-7&&link.y1>=range.y+range.height-1e-7&&link.y2>link.y1);
      for(const {box} of out.parts)assert.ok(link.x1<=box.x+.51||link.x1>=box.x+box.width-.51||link.y2<=box.y+.01||link.y1>=box.y+box.height,'no line passes through a text');
    }
    for(const a of out.parts)for(const b of out.parts)if(a!==b)assert.ok(a.box.x+a.box.width<=b.box.x+.01||b.box.x+b.box.width<=a.box.x+.01||a.box.y+a.box.height<=b.box.y+.01||b.box.y+b.box.height<=a.box.y+.01,`${a.text} / ${b.text}`);
  }
});

test('#1304: labels of a vertical bar move apart, in order, when their blocks are too short for them',()=>{
  const value=[1,1,1,12].map((duration,index)=>({when:`Week ${index+1}`,what:`A longer name for phase ${index+1}`,duration}));
  const out=layoutTimeline(value,{x:0,y:0,width:360,height:640});
  assert.equal(out.overflow,false);assert.equal(out.arrangement,'vertical');
  const beside=out.parts.filter(part=>!part.onBlock).sort((a,b)=>a.box.y-b.box.y);
  assert.deepEqual(beside.map(part=>part.eventIndex),beside.map(part=>part.eventIndex).toSorted());
  for(const [index,part] of beside.entries())if(index)assert.ok(part.box.y>=beside[index-1].box.y+beside[index-1].box.height-.01);
});
