// Synthetic completed-worker/observation controls only; never Office evidence.
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {digest} from './identity.mjs';
import {B07_POSTFLIGHT_POLICY,B07_COMPLETED_LIFECYCLE,assertB07PostflightReady,assertB07BoundedPostflight} from './b07-postflight.mjs';
import {windowsPowerShellEnvironment} from './windows-powershell-env.mjs';

function completed() {
  const terminal={timedOut:false,exitCode:0,cleanupConfirmed:true,lastDurableStage:'worker.complete',lastDurableStatus:'success'};
  const report={cleanupConfirmed:true,officeOperationsStopped:false,error:null,lastStage:'worker.complete',lastStatus:'success',captureTextFonts:true,readOnlySurvey:false,actionPlan:{actions:[],completed:[]},phases:{original:{},edited:{},reopened:{}}};
  const request={captureTextFonts:true,readOnlySurvey:false,actionPlan:{count:0}};
  const stages=B07_COMPLETED_LIFECYCLE.flatMap(stage=>stage.startsWith('worker.')||stage.endsWith('.cleanup')?[[stage,'success']]:[[stage,'begin'],[stage,'success']]);
  stages.splice(8,0,['synthetic.parent','begin'],['synthetic.child','begin'],['synthetic.child','success'],['synthetic.parent','success']);
  return {terminal,report,request,stages:stages.map(([stage,status],index)=>({sequence:index+1,stage,status,error:index%2?'':null,officeOperationsStopped:false,cleanupConfirmed:true,ownedPresentationPath:null}))};
}
const wire=stages=>Buffer.from('\uFEFF'+stages.map(stage=>JSON.stringify(stage)).join('\r\n')+'\r\n');
const ready=value=>assertB07PostflightReady(value.terminal,value.report,value.request,wire(value.stages));

test('B07 postflight readiness uses actual completed-worker facts, preserving nested stages and raw records',()=>{
  const value=completed(),original=structuredClone(value),bytes=wire(value.stages),before=Buffer.from(bytes);
  const result=assertB07PostflightReady(value.terminal,value.report,value.request,bytes);
  assert.equal(result.workerCleanupConfirmed,true);
  assert.equal(result.stageCount,value.stages.length);
  assert.deepEqual(result.lifecycle.map(row=>row.stage),B07_COMPLETED_LIFECYCLE);
  assert.deepEqual(value,original);assert.deepEqual(bytes,before);
});

test('a fault, incomplete lifecycle or changed raw B07 request/report cannot authorize postflight',()=>{
  const mutations=[
    value=>{value.terminal.timedOut=true;},value=>{value.terminal.exitCode='0';},value=>{value.terminal.cleanupConfirmed=false;},value=>{value.terminal.lastDurableStage='worker.failure';},
    value=>{value.report.error='';},value=>{delete value.report.error;},value=>{value.report.officeOperationsStopped=true;},value=>{value.report.cleanupConfirmed=false;},value=>{value.report.lastStatus='begin';},
    value=>{value.request.captureTextFonts=false;},value=>{value.request.readOnlySurvey=true;},value=>{value.request.actionPlan.count='0';},value=>{value.report.actionPlan.actions.push({op:'synthetic-not-admitted'});},value=>{value.report.actionPlan.completed.push({status:'success'});},value=>{delete value.report.phases.edited;},
    ...B07_COMPLETED_LIFECYCLE.map(name=>value=>{value.stages=value.stages.filter(stage=>stage.stage!==name);value.stages.forEach((stage,index)=>{stage.sequence=index+1;});}),
    value=>{value.stages.at(-2).error=' ';},value=>{value.stages.at(-2).officeOperationsStopped=true;},
    value=>{value.stages.find(stage=>stage.stage==='edited.presentation.cleanup').ownedPresentationPath='unclosed.pptx';},
    value=>{value.stages.find(stage=>stage.stage==='application.cleanup.quit'&&stage.status==='success').cleanupConfirmed=false;},
    value=>{const a=value.stages.find(stage=>stage.stage==='edited.presentation.cleanup'),b=value.stages.find(stage=>stage.stage==='reopened.presentation.cleanup');[a.stage,b.stage]=[b.stage,a.stage];},
    value=>{const stage=structuredClone(value.stages.find(stage=>stage.stage==='application.cleanup.quit'&&stage.status==='success'));value.stages.splice(-1,0,stage);value.stages.forEach((row,index)=>{row.sequence=index+1;});},
  ];
  for(const mutate of mutations){const value=completed();mutate(value);assert.throws(()=>ready(value));}
});

function observation(){
  const rows=[{schemaVersion:1,sequence:1,utc:'2026-11-10T00:00:00.000Z',elapsedMilliseconds:0,status:'observed',processIds:[12345],error:null},{schemaVersion:1,sequence:2,utc:'2026-11-10T00:00:00.100Z',elapsedMilliseconds:100,status:'observed',processIds:[],error:null}];
  const bytes=Buffer.from(rows.map(row=>JSON.stringify(row)).join('\n')+'\n');
  const postflight={policy:structuredClone(B07_POSTFLIGHT_POLICY),workerCleanupConfirmed:true,initialCount:1,finalCount:0,error:null,result:{schemaVersion:1,policy:B07_POSTFLIGHT_POLICY.observationPolicy,budgetMilliseconds:5000,intervalMilliseconds:100,maximumQueries:51,sampleCount:2,initialProcessIds:[12345],initialCount:1,finalProcessIds:[],finalCount:0,elapsedMilliseconds:100,finishedElapsedMilliseconds:101,observedZero:true,officeActions:0},identity:{path:'native/postflight.jsonl',bytes:bytes.length,sha256:digest(bytes)}};
  return {rows,bytes,postflight};
}
test('new B07 observation preserves first nonzero and reuses unchanged strict reference receipt validation',()=>{
  const {rows,bytes,postflight}=observation(),before=Buffer.from(bytes);
  assert.deepEqual(assertB07BoundedPostflight(postflight,bytes),rows);
  assert.deepEqual(postflight.result.initialProcessIds,[12345]);assert.equal(postflight.initialCount,1);assert.equal(postflight.finalCount,0);assert.deepEqual(bytes,before);
  for(const mutate of [p=>{p.identity.sha256='0'.repeat(64);},p=>{p.identity.bytes++;},p=>{p.identity.path='other.jsonl';},p=>{p.policy.budgetMilliseconds++;},p=>{p.workerCleanupConfirmed=false;},p=>{p.initialCount=0;},p=>{p.error='query fault';},p=>{p.result.finishedElapsedMilliseconds=5000;},p=>{p.result.observedZero=false;},p=>{p.result.officeActions=1;}]){const changed=structuredClone(postflight);mutate(changed);assert.throws(()=>assertB07BoundedPostflight(changed,bytes));}
  assert.throws(()=>assertB07BoundedPostflight({policy:'one-global-zero-query-after-completed-owned-quit',processIds:[],officeActions:0},bytes));
});

test('reviewed observer source remains exact and B07 source binds actual worker payloads before process observation',()=>{
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const observer=readFileSync(new URL('../../'+B07_POSTFLIGHT_POLICY.observerSource,import.meta.url));
  assert.equal(digest(observer),B07_POSTFLIGHT_POLICY.observerSourceSha256);
  assert.deepEqual(observer,execFileSync('git',['show','f3f04183c2d38ffe3e5755a23b571b6b9ce8155e:'+B07_POSTFLIGHT_POLICY.observerSource],{cwd:root}));
  // Stage 1 remains the immutable original whole worker. Stage 2 is ONLY the
  // independently reviewed strict idle function. Stage 3 adds ONLY the pinned
  // reviewed name-type diagnostic region. Stage 4 adds ONLY the pinned closed
  // reference mode in four exact regions; Stage5 renames only nine internal
  // state references, never the public parameter/request. No current-byte target.
  const worker='packages/pptx/test/native-furniture-control.ps1';
  const frozen=execFileSync('git',['show','562a04c83f0407a2c395f6a55172b1d8120bd881:'+worker],{cwd:root});
  const reviewed=execFileSync('git',['show','a06c78686c3d3f59be6e6b9e8de65bac072ea515:'+worker],{cwd:root});
  assert.equal(frozen.length,84426);assert.equal(digest(frozen),'d6b9232eb7f25ff3402ea4629345681396085b5a6c309a694099f33371910c02');
  assert.equal(reviewed.length,84855);assert.equal(digest(reviewed),'43d2742d9d680d4ccf1394849b189472f06811ed1455af9da398076acc78465d');
  const idle=bytes=>{
    const begin=Buffer.from('function Assert-FurnitureOfficeIdle {\n'),end=Buffer.from('function Stop-FurnitureLifecycle([string]$Message) {\n');
    const from=bytes.indexOf(begin),to=bytes.indexOf(end);
    assert.ok(from>=0&&to>from);assert.equal(bytes.lastIndexOf(begin),from);assert.equal(bytes.lastIndexOf(end),to);
    const body=bytes.subarray(from,to);assert.equal(bytes.indexOf(body),from);assert.equal(bytes.lastIndexOf(body),from);
    return {from,to,body};
  };
  const originalIdle=idle(frozen),strictIdle=idle(reviewed);
  assert.deepEqual(originalIdle.body,Buffer.from("function Assert-FurnitureOfficeIdle {\n    if(Get-Process -Name POWERPNT -ErrorAction SilentlyContinue) { throw 'POWERPNT.EXE is already running; do not attach to another session' }\n}\n"));
  const replace=(bytes,range,body)=>Buffer.concat([bytes.subarray(0,range.from),body,bytes.subarray(range.to)]);
  const derived=replace(frozen,originalIdle,strictIdle.body);
  assert.deepEqual(derived,reviewed,'Only the reviewed strict idle stage may change the original worker');
  assert.deepEqual(replace(reviewed,strictIdle,originalIdle.body),frozen,'Inverse derivation must preserve every original byte');
  const typeEvidence=execFileSync('git',['show','43f157dbe96c7e5b5b53db44ddbf96a124d3465a:'+worker],{cwd:root});
  assert.equal(typeEvidence.length,86566);assert.equal(digest(typeEvidence),'3d073e9f6fe0432a38e6e1edd2946f32859594f07e9a3590c9bbf5c3d66a2d32');
  const nameTypes=bytes=>{
    const begin=Buffer.from('# Bounded current native chart metadata only: no ChartData, Values setter, Excel or UI.\n'),end=Buffer.from('function Apply-FurnitureAction($Presentation,$Action,[int]$Number) {\n');
    const from=bytes.indexOf(begin),to=bytes.indexOf(end);
    assert.ok(from>=0&&to>from);assert.equal(bytes.lastIndexOf(begin),from);assert.equal(bytes.lastIndexOf(end),to);
    const body=bytes.subarray(from,to);assert.equal(bytes.indexOf(body),from);assert.equal(bytes.lastIndexOf(body),from);
    return {from,to,body};
  };
  const originalTypes=nameTypes(reviewed),observedTypes=nameTypes(typeEvidence),derivedTypes=replace(derived,originalTypes,observedTypes.body);
  assert.deepEqual(derivedTypes,typeEvidence,'Only the immutable reviewed type-observation region may change the strict-idle worker');
  assert.deepEqual(replace(typeEvidence,observedTypes,originalTypes.body),reviewed,'Type-evidence inverse must preserve every strict-idle worker byte');
  const referenceMode=execFileSync('git',['show','fdb175da1160deb9747a8bccb898d79f4dc273a6:'+worker],{cwd:root});
  assert.equal(referenceMode.length,91218);assert.equal(digest(referenceMode),'641c30e6dc9e3e89bae814c752e4fbc1bea41d8318b4f8a0af7e863434466060');
  const referenceAnchors=[
    ['param(\n',"$ErrorActionPreference='Stop'\n"],
    ['function Read-AndValidateActionPlan([string]$Path) {\n','function Get-FurnitureSurveySlideCount([string]$Path) {\n'],
    ['if(-not $Worker) {\n','function Write-FurnitureReport {\n'],
    ['# Bounded current native chart metadata only: no ChartData, Values setter, Excel or UI.\n','function Apply-FurnitureAction($Presentation,$Action,[int]$Number) {\n'],
  ];
  const referenceRange=(bytes,[a,b])=>{
    const begin=Buffer.from(a),end=Buffer.from(b),from=bytes.indexOf(begin),to=bytes.indexOf(end);
    assert.ok(from>=0&&to>from);assert.equal(bytes.lastIndexOf(begin),from);assert.equal(bytes.lastIndexOf(end),to);
    const body=bytes.subarray(from,to);assert.equal(bytes.indexOf(body),from);assert.equal(bytes.lastIndexOf(body),from);return{from,to,body};
  };
  const priorRanges=referenceAnchors.map(anchor=>referenceRange(typeEvidence,anchor)),closedRanges=referenceAnchors.map(anchor=>referenceRange(referenceMode,anchor));
  for(let index=1;index<priorRanges.length;index++){assert.ok(priorRanges[index-1].to<=priorRanges[index].from);assert.ok(closedRanges[index-1].to<=closedRanges[index].from);}
  let derivedReference=derivedTypes,inverseReference=referenceMode;
  for(let index=referenceAnchors.length-1;index>=0;index--){derivedReference=replace(derivedReference,priorRanges[index],closedRanges[index].body);inverseReference=replace(inverseReference,closedRanges[index],priorRanges[index].body);}
  assert.deepEqual(derivedReference,referenceMode,'Only the four immutable reviewed closed-reference regions may extend type diagnostics');
  assert.deepEqual(inverseReference,typeEvidence,'Fourth-stage inverse must preserve every43f type-diagnostic worker byte');
  const priorState='$script:referenceNameEdit',nextState='$script:referenceNameModeEnabled';
  assert.equal(derivedReference.toString('utf8').split(priorState).length-1,9);assert.ok(!derivedReference.includes(nextState));
  const startupState=Buffer.from(derivedReference.toString('utf8').replaceAll(priorState,nextState));
  assert.equal(startupState.length,91281);assert.equal(digest(startupState),'d8f0aa7e0b7fcf72cb2401808f45c2cdb69cd99862ad14c88103180b86278210');
  assert.deepEqual(Buffer.from(startupState.toString('utf8').replaceAll(nextState,priorState)),referenceMode,'Fifth-stage inverse restores the entire immutable closed-reference worker');
  // Stage6 is ONLY the reviewed closed prospective Name snapshot additions.
  const snapshotEdits=[
  [
    "    [switch]$ReferenceNameEdit\n",
    "    [switch]$ReferenceNameEdit,\n    [switch]$ReferenceNameSnapshots\n"
  ],
  [
    "$ErrorActionPreference='Stop'\n",
    "$ErrorActionPreference='Stop'\nif($ReferenceNameSnapshots -and -not $ReferenceNameEdit){throw 'Name snapshots require the exact closed reference-name mode'}\n"
  ],
  [
    "    if($ReferenceNameEdit){$request.referenceNameEdit=$true}",
    "    if($ReferenceNameEdit){$request.referenceNameEdit=$true}\n    if($ReferenceNameSnapshots){$request.referenceNameSnapshots=$true}"
  ],
  [
    "    if($ReferenceNameEdit){$workerArguments+='-ReferenceNameEdit'}",
    "    if($ReferenceNameEdit){$workerArguments+='-ReferenceNameEdit'}\n    if($ReferenceNameSnapshots){$workerArguments+='-ReferenceNameSnapshots'}"
  ],
  [
    "Assert-FurnitureSurvey ([bool]$ReadOnlySurvey) $actions $sourceSnapshot",
    "$script:referenceNameSnapshotsModeEnabled=$false\nif($ReferenceNameSnapshots -or $null -ne $request.PSObject.Properties['referenceNameSnapshots']){\n    if(-not $script:referenceNameModeEnabled -or -not $ReferenceNameSnapshots -or $request.referenceNameSnapshots -isnot [bool] -or -not $request.referenceNameSnapshots){throw 'Name snapshot switch differs from its closed snapshotted request'}\n    $script:referenceNameSnapshotsModeEnabled=$true\n}\nAssert-FurnitureSurvey ([bool]$ReadOnlySurvey) $actions $sourceSnapshot"
  ],
  [
    "if($script:referenceNameModeEnabled){$report.referenceNameEdit=$true}",
    "if($script:referenceNameModeEnabled){$report.referenceNameEdit=$true}\nif($script:referenceNameSnapshotsModeEnabled){$report.referenceNameSnapshots=@()}"
  ],
  [
    "function Close-OwnedFurniture([string]$Phase,[string]$ExpectedPath) {",
    "# Two closed extra copies for the prospective Name route; the old Save helper above is unchanged.\nfunction Save-OwnedReferenceNameSnapshot([string]$ExpectedPath,[string]$CopyPath,[string]$Phase) {\n    if(-not $script:referenceNameSnapshotsModeEnabled -or -not $script:referenceNameModeEnabled -or $Phase -cnotin @('before','reopened')) { Stop-FurnitureLifecycle 'Only the closed Name snapshot mode may save these two copies' }\n    $fixed=Join-Path $outputRoot ('reference-name-'+$Phase+'.pptx')\n    if($CopyPath -cne $fixed -or $CopyPath -ieq $ExpectedPath -or (Test-Path -LiteralPath $CopyPath)) { Stop-FurnitureLifecycle 'Name snapshot requires its exact fresh derivative separate from the owned input' }\n    $actual=Invoke-FurnitureCom \"reference-$Phase.presentation.fullName.get\" { $script:presentation.FullName }\n    if($actual -ine $ExpectedPath -or $script:ownedPresentationPath -ine $ExpectedPath) { Stop-FurnitureLifecycle 'Refusing to snapshot a presentation whose exact identity is not owned' }\n    Invoke-FurnitureCom \"reference-$Phase.presentation.saveCopyAs\" { $script:presentation.SaveCopyAs($CopyPath,24) }\n    $after=Invoke-FurnitureCom \"reference-$Phase.presentation.fullName.afterCopy.get\" { $script:presentation.FullName }\n    if($after -ine $ExpectedPath) { Stop-FurnitureLifecycle 'Name snapshot changed the owned input identity' }\n    $report.referenceNameSnapshots+=@([ordered]@{phase=$Phase;path=$CopyPath;sha256=(Get-FurnitureSha256 $CopyPath)})\n    Write-FurnitureReport\n}\nfunction Close-OwnedFurniture([string]$Phase,[string]$ExpectedPath) {"
  ],
  [
    "    $report.phases.original=Read-FurnitureState $script:presentation 'original'; Write-FurnitureReport",
    "    $report.phases.original=Read-FurnitureState $script:presentation 'original'; Write-FurnitureReport\n    if($script:referenceNameSnapshotsModeEnabled){Save-OwnedReferenceNameSnapshot $sourceSnapshot (Join-Path $outputRoot 'reference-name-before.pptx') 'before'}"
  ],
  [
    "    $report.phases.reopened=Read-FurnitureState $script:presentation 'reopened'; Write-FurnitureReport",
    "    $report.phases.reopened=Read-FurnitureState $script:presentation 'reopened'; Write-FurnitureReport\n    if($script:referenceNameSnapshotsModeEnabled){Save-OwnedReferenceNameSnapshot $savedPath (Join-Path $outputRoot 'reference-name-reopened.pptx') 'reopened'}"
  ]
];
  let snapshotState=startupState.toString('utf8');
  for(const [oldText,newText]of snapshotEdits){assert.equal(snapshotState.split(oldText).length-1,1);snapshotState=snapshotState.replace(oldText,newText);}
  const snapshotWorker=Buffer.from(snapshotState);assert.equal(snapshotWorker.length,93940);assert.equal(digest(snapshotWorker),"1cb61400327a06df95a03562e524c9fe4487375efd86a21dd49494b9db773870");
  let snapshotInverse=snapshotState;for(const [oldText,newText]of [...snapshotEdits].reverse()){assert.equal(snapshotInverse.split(newText).length-1,1);snapshotInverse=snapshotInverse.replace(newText,oldText);}
  assert.deepEqual(Buffer.from(snapshotInverse),startupState,'Sixth-stage inverse preserves the entire immutable startup-fixed worker');
  // Stage7 changes only three Name paths to the worker's existing canonical root.
  const workerRootEdits=[
  [
    "$fixed=Join-Path $outputRoot ('reference-name-'+$Phase+'.pptx')",
    "$fixed=Join-Path $root ('reference-name-'+$Phase+'.pptx')"
  ],
  [
    "Join-Path $outputRoot 'reference-name-before.pptx'",
    "Join-Path $root 'reference-name-before.pptx'"
  ],
  [
    "Join-Path $outputRoot 'reference-name-reopened.pptx'",
    "Join-Path $root 'reference-name-reopened.pptx'"
  ]
];
  let workerRootState=snapshotState;for(const [prior,next]of workerRootEdits){assert.equal(workerRootState.split(prior).length-1,1);workerRootState=workerRootState.replace(prior,next);}
  const currentWorker=Buffer.from(workerRootState);assert.equal(currentWorker.length,93922);assert.equal(digest(currentWorker),'21fad1db47a4194431f8750f4f117df33f718c93782eca415b3de0f6e7fca255');
  let workerRootInverse=workerRootState;for(const [prior,next]of [...workerRootEdits].reverse()){assert.equal(workerRootInverse.split(next).length-1,1);workerRootInverse=workerRootInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(workerRootInverse),snapshotWorker,'Seventh-stage inverse preserves all six immutable earlier stages');
  // Stage8 (owner-approved 2026-11-13) admits the v0.34.0 reference export as the one measured input and names its two helper series
  // as that export writes them (RR-105 Keynote fix 2). Nothing else in the worker changes.
  const measuredInputEdits=[
  [
    "if($SourceBytes -ne 129025 -or $SourceHash -cne '06c82deb1dbe067d4f097aebe760b8f1dbdcc0e2a74e95b8d1f99eeea2302a83'",
    "if($SourceBytes -ne 129055 -or $SourceHash -cne '3ec4712d167e889815f22266bd871b8ea2633974689f37ea42a089ae2976c918'"
  ],
  [
    "$name -cne ('OPF reference '+($index-1))",
    "$name -cne (@('Target 80','Floor -10')[$index-2])"
  ]
];
  let measuredInputState=workerRootState;for(const [prior,next]of measuredInputEdits){assert.equal(measuredInputState.split(prior).length-1,1);measuredInputState=measuredInputState.replace(prior,next);}
  const measuredInputWorker=Buffer.from(measuredInputState);assert.equal(measuredInputWorker.length,93931);assert.equal(digest(measuredInputWorker),'3ce6b57ca190a4c0c89b3202eeb11e2685fb2731bfc9a3a206bc3f8b022d8573');
  let measuredInputInverse=measuredInputState;for(const [prior,next]of [...measuredInputEdits].reverse()){assert.equal(measuredInputInverse.split(next).length-1,1);measuredInputInverse=measuredInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(measuredInputInverse),currentWorker,'Eighth-stage inverse preserves all seven immutable earlier stages');
  // Stage9 (owner-approved 2026-11-18, "Yes, for the plan": lock refresh for layout-record changes) admits the 0.35 reference export,
  // which differs from the stage-8 input only in layout-record tags, region-derived placeholder names and removed/renamed built-in
  // layouts; its helper series names are unchanged. Nothing else in the worker changes.
  const layoutRecordInputEdits=[
  [
    "if($SourceBytes -ne 129055 -or $SourceHash -cne '3ec4712d167e889815f22266bd871b8ea2633974689f37ea42a089ae2976c918'",
    "if($SourceBytes -ne 124993 -or $SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'"
  ]
];
  let layoutRecordInputState=measuredInputState;for(const [prior,next]of layoutRecordInputEdits){assert.equal(layoutRecordInputState.split(prior).length-1,1);layoutRecordInputState=layoutRecordInputState.replace(prior,next);}
  const layoutRecordInputWorker=Buffer.from(layoutRecordInputState);assert.equal(layoutRecordInputWorker.length,93931);assert.equal(digest(layoutRecordInputWorker),'e0db6af0c1d94948554b0e324ad32dcf6a1f95ff11c8b314b46f0463be6c8018');
  let layoutRecordInputInverse=layoutRecordInputState;for(const [prior,next]of [...layoutRecordInputEdits].reverse()){assert.equal(layoutRecordInputInverse.split(next).length-1,1);layoutRecordInputInverse=layoutRecordInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(layoutRecordInputInverse),measuredInputWorker,'Ninth-stage inverse preserves all eight immutable earlier stages');
  // Stage10 (owner-approved 2026-11-23, "keep all three together": re-measure, re-seal and this worker edit for releasing 0.35.1)
  // admits the 0.35.1 reference export, which differs from the stage-9 input only in the two-column and three-column layout-record
  // tags (the 0.35.1 column layout records); its helper series names are unchanged. Nothing else in the worker changes.
  const columnLayoutInputEdits=[
  [
    "if($SourceBytes -ne 124993 -or $SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'",
    "if($SourceBytes -ne 124991 -or $SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'"
  ]
];
  let columnLayoutInputState=layoutRecordInputState;for(const [prior,next]of columnLayoutInputEdits){assert.equal(columnLayoutInputState.split(prior).length-1,1);columnLayoutInputState=columnLayoutInputState.replace(prior,next);}
  const columnLayoutInputWorker=Buffer.from(columnLayoutInputState);assert.equal(columnLayoutInputWorker.length,93931);assert.equal(digest(columnLayoutInputWorker),'755740808d1dd28dd5a44e8720cc5d11a06bd89e5a3412a3b7bdb7458e566bad');
  let columnLayoutInputInverse=columnLayoutInputState;for(const [prior,next]of [...columnLayoutInputEdits].reverse()){assert.equal(columnLayoutInputInverse.split(next).length-1,1);columnLayoutInputInverse=columnLayoutInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(columnLayoutInputInverse),layoutRecordInputWorker,'Tenth-stage inverse preserves all nine immutable earlier stages');
  // Stage11 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for the layout-sweep fixes, LH-194 to LH-199, and the negative-bar fix)
  // admits the layout-sweep reference export, which differs from the stage-10 input only in the agenda, pillars, chart-beside, code, dashboard and team layout-record tags; its helper series names are unchanged. Nothing else in the worker changes.
  const sweepLayoutInputEdits=[
  [
    "if($SourceBytes -ne 124991 -or $SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'",
    "if($SourceBytes -ne 124991 -or $SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'"
  ]
];
  let sweepLayoutInputState=columnLayoutInputState;for(const [prior,next]of sweepLayoutInputEdits){assert.equal(sweepLayoutInputState.split(prior).length-1,1);sweepLayoutInputState=sweepLayoutInputState.replace(prior,next);}
  const sweepLayoutInputWorker=Buffer.from(sweepLayoutInputState);assert.equal(sweepLayoutInputWorker.length,93931);assert.equal(digest(sweepLayoutInputWorker),'5719ddf5ee1fb1218ce4b854ee4e3fe2ed0e133d4085358fa64d9e03db4c8cd8');
  let sweepLayoutInputInverse=sweepLayoutInputState;for(const [prior,next]of [...sweepLayoutInputEdits].reverse()){assert.equal(sweepLayoutInputInverse.split(next).length-1,1);sweepLayoutInputInverse=sweepLayoutInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(sweepLayoutInputInverse),columnLayoutInputWorker,'Eleventh-stage inverse preserves all ten immutable earlier stages');
  // Stage12 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for opf#1415, choices 1 to 3, the chart label fix and option D)
  // admits the export-matches-preview reference export, which differs from the stage-11 input only in its three chart parts (data labels written with wrap="none", choice 2); its helper series names are unchanged. Nothing else in the worker changes.
  const exportFixInputEdits=[
  [
    "if($SourceBytes -ne 124991 -or $SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'",
    "if($SourceBytes -ne 125008 -or $SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'"
  ]
];
  let exportFixInputState=sweepLayoutInputState;for(const [prior,next]of exportFixInputEdits){assert.equal(exportFixInputState.split(prior).length-1,1);exportFixInputState=exportFixInputState.replace(prior,next);}
  const exportFixInputWorker=Buffer.from(exportFixInputState);assert.equal(exportFixInputWorker.length,93931);assert.equal(digest(exportFixInputWorker),'f33af723b875f59dedbfd7fbeffe863f703abc4257a5bf0165df158defd75f08');
  let exportFixInputInverse=exportFixInputState;for(const [prior,next]of [...exportFixInputEdits].reverse()){assert.equal(exportFixInputInverse.split(next).length-1,1);exportFixInputInverse=exportFixInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(exportFixInputInverse),sweepLayoutInputWorker,'Twelfth-stage inverse preserves all eleven immutable earlier stages');
  // Stage13 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-05, the cover on the brand ground)
  // admits the cover-on-brand reference export, which differs from the stage-12 input only in ppt/slideLayouts/slideLayout2.xml (the Cover layout) and its ppt/tags/opfLayout1.xml part; its helper series names are unchanged. Nothing else in the worker changes.
  const coverBrandInputEdits=[
  [
    "if($SourceBytes -ne 125008 -or $SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'",
    "if($SourceBytes -ne 125133 -or $SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'"
  ]
];
  let coverBrandInputState=exportFixInputState;for(const [prior,next]of coverBrandInputEdits){assert.equal(coverBrandInputState.split(prior).length-1,1);coverBrandInputState=coverBrandInputState.replace(prior,next);}
  const coverBrandInputWorker=Buffer.from(coverBrandInputState);assert.equal(coverBrandInputWorker.length,93931);assert.equal(digest(coverBrandInputWorker),'e08f62dec627218f1db836a37952df717cc37a4995650a22ee4ffb24b618c2a3');
  let coverBrandInputInverse=coverBrandInputState;for(const [prior,next]of [...coverBrandInputEdits].reverse()){assert.equal(coverBrandInputInverse.split(next).length-1,1);coverBrandInputInverse=coverBrandInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(coverBrandInputInverse),exportFixInputWorker,'Thirteenth-stage inverse preserves all twelve immutable earlier stages');
  // Stage14 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-01, the reworked color schemes)
  // admits the reworked cool-horizon reference export, which differs from the stage-13 input only in color values: its three chart parts (the default reference line takes the plain tx1 slot, and its written receipt the theme's dk1), the Section layout's color map (tx2 to lt2), the two theme color schemes and the OPF document tag's native colors; its helper series names are unchanged. Nothing else in the worker changes.
  const reworkedSchemeInputEdits=[
  [
    "if($SourceBytes -ne 125133 -or $SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'",
    "if($SourceBytes -ne 125184 -or $SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'"
  ]
];
  let reworkedSchemeInputState=coverBrandInputState;for(const [prior,next]of reworkedSchemeInputEdits){assert.equal(reworkedSchemeInputState.split(prior).length-1,1);reworkedSchemeInputState=reworkedSchemeInputState.replace(prior,next);}
  const reworkedSchemeInputWorker=Buffer.from(reworkedSchemeInputState);assert.equal(reworkedSchemeInputWorker.length,93931);assert.equal(digest(reworkedSchemeInputWorker),'282d2d3b61df1664837ae238813a0542f6a7207df30535cef5bea05fc2aeb79c');
  let reworkedSchemeInputInverse=reworkedSchemeInputState;for(const [prior,next]of [...reworkedSchemeInputEdits].reverse()){assert.equal(reworkedSchemeInputInverse.split(next).length-1,1);reworkedSchemeInputInverse=reworkedSchemeInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(reworkedSchemeInputInverse),coverBrandInputWorker,'Fourteenth-stage inverse preserves all thirteen immutable earlier stages');
  // Stage15 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-09, six second-treatment layout records)
  // admits the second-treatment reference export, which differs from the stage-14 input only in its slide layouts: six added layouts (Cover split, Section picture, Agenda beside, List beside, Metrics beside, Numbers) with their OPF layout tags, the 38 existing layouts after the Cover renumbered with their tags (each part byte-identical to a stage-14 part), and the packaging parts ([Content_Types].xml, the slide master's layout list and relationships, slideLayout40's relationships and the three slides' layout relationships); no slide, chart, media or theme part changes, and its helper series names are unchanged. Nothing else in the worker changes.
  const secondTreatmentInputEdits=[
  [
    "if($SourceBytes -ne 125184 -or $SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'",
    "if($SourceBytes -ne 137452 -or $SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'"
  ]
];
  let secondTreatmentInputState=reworkedSchemeInputState;for(const [prior,next]of secondTreatmentInputEdits){assert.equal(secondTreatmentInputState.split(prior).length-1,1);secondTreatmentInputState=secondTreatmentInputState.replace(prior,next);}
  const secondTreatmentInputWorker=Buffer.from(secondTreatmentInputState);assert.equal(secondTreatmentInputWorker.length,93931);assert.equal(digest(secondTreatmentInputWorker),'2dd2f01514de6c8f104cc96a1978acbe5e9eee8c532c79ab8089336ccc6ae3c8');
  let secondTreatmentInputInverse=secondTreatmentInputState;for(const [prior,next]of [...secondTreatmentInputEdits].reverse()){assert.equal(secondTreatmentInputInverse.split(next).length-1,1);secondTreatmentInputInverse=secondTreatmentInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(secondTreatmentInputInverse),reworkedSchemeInputWorker,'Fifteenth-stage inverse preserves all fourteen immutable earlier stages');
  // Stage16 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-07a, the witness deck on studio after minimal was removed)
  // admits the studio reference export, which differs from the stage-15 input only in its theme colors: the two theme parts (theme1, theme2), the three charts' color modifiers, chart2's opf:references receipt, the OPF document tag and docProps/app.xml; its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const wave1ThemeInputEdits=[
  [
    "if($SourceBytes -ne 137452 -or $SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'",
    "if($SourceBytes -ne 137413 -or $SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'"
  ]
];
  let wave1ThemeInputState=secondTreatmentInputState;for(const [prior,next]of wave1ThemeInputEdits){assert.equal(wave1ThemeInputState.split(prior).length-1,1);wave1ThemeInputState=wave1ThemeInputState.replace(prior,next);}
  const wave1ThemeInputWorker=Buffer.from(wave1ThemeInputState);assert.equal(wave1ThemeInputWorker.length,93931);assert.equal(digest(wave1ThemeInputWorker),'9b7ed065f13a78afeec12ad5d3d2e71bf5dc430e32860481a1dae44d0e2f5a10');
  let wave1ThemeInputInverse=wave1ThemeInputState;for(const [prior,next]of [...wave1ThemeInputEdits].reverse()){assert.equal(wave1ThemeInputInverse.split(next).length-1,1);wave1ThemeInputInverse=wave1ThemeInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(wave1ThemeInputInverse),secondTreatmentInputWorker,'Sixteenth-stage inverse preserves all fifteen immutable earlier stages');
  // Stage17 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-14, block surfaces)
  // admits the block-surface reference export, which differs from the stage-16 input only in the nine ppt/tags/opfLayout*.xml parts of two-column, three-column, pillars, comparison, process, faq, scorecard, dashboard and team, each only in its OPF_LAYOUT_V1 record hash (the design.contentBox false of those records became surface "none"); its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const surfaceInputEdits=[
  [
    "if($SourceBytes -ne 137413 -or $SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'",
    "if($SourceBytes -ne 137417 -or $SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'"
  ]
];
  let surfaceInputState=wave1ThemeInputState;for(const [prior,next]of surfaceInputEdits){assert.equal(surfaceInputState.split(prior).length-1,1);surfaceInputState=surfaceInputState.replace(prior,next);}
  const surfaceInputWorker=Buffer.from(surfaceInputState);assert.equal(surfaceInputWorker.length,93931);assert.equal(digest(surfaceInputWorker),'7e5f38cec98a9628fa357a97050820e6d65fb3ed7f5d5ed65a61905925e49acc');
  let surfaceInputInverse=surfaceInputState;for(const [prior,next]of [...surfaceInputEdits].reverse()){assert.equal(surfaceInputInverse.split(next).length-1,1);surfaceInputInverse=surfaceInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(surfaceInputInverse),wave1ThemeInputWorker,'Seventeenth-stage inverse preserves all sixteen immutable earlier stages');
  // Stage18 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-17, align)
  // admits the align reference export, which differs from the stage-17 input only in the eleven ppt/tags/opfLayout*.xml parts of agenda-beside, closing, cover-split, cover, list-beside, metrics-beside, metrics, numbers, section-picture, section and statement, each only in its OPF_LAYOUT_V1 record hash (the tag stores the record's current key form: design.contentAlignment is now design.align); its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const alignInputEdits=[
  [
    "if($SourceBytes -ne 137417 -or $SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'",
    "if($SourceBytes -ne 137416 -or $SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'"
  ]
];
  let alignInputState=surfaceInputState;for(const [prior,next]of alignInputEdits){assert.equal(alignInputState.split(prior).length-1,1);alignInputState=alignInputState.replace(prior,next);}
  const alignInputWorker=Buffer.from(alignInputState);assert.equal(alignInputWorker.length,93931);assert.equal(digest(alignInputWorker),'7f9eed8c4b7030da7430af3b043e23a381539eaed93d836a7bd1c2397020f9ce');
  let alignInputInverse=alignInputState;for(const [prior,next]of [...alignInputEdits].reverse()){assert.equal(alignInputInverse.split(next).length-1,1);alignInputInverse=alignInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(alignInputInverse),surfaceInputWorker,'Eighteenth-stage inverse preserves all seventeen immutable earlier stages');
  // Stage19 (the release operator's order at FR-15's merge turn, 2026-12-16, under the standing 0.38.0 reseal yes, vetoable by the owner: reseal the pinned reference fixture for FR-15, anchors)
  // admits the anchor reference export, which differs from the stage-18 input only in the 22 ppt/tags/opfLayout*.xml parts of agenda, agenda-beside, chart-beside, closing, code, cover, cover-split, image-beside, list-beside, logos, metrics, metrics-beside, numbers, pillars, quote, scorecard, section, section-picture, statement, team, three-column and two-column, each only in its OPF_LAYOUT_V1 record hash (FR-15 converted the gallery layout records' anchors to { y }); its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const anchorInputEdits=[
  [
    "if($SourceBytes -ne 137416 -or $SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'",
    "if($SourceBytes -ne 137413 -or $SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'"
  ]
];
  let anchorInputState=alignInputState;for(const [prior,next]of anchorInputEdits){assert.equal(anchorInputState.split(prior).length-1,1);anchorInputState=anchorInputState.replace(prior,next);}
  const anchorInputWorker=Buffer.from(anchorInputState);assert.equal(anchorInputWorker.length,93931);assert.equal(digest(anchorInputWorker),'accfcdf2c2cbe792b2583572f7aad253f76d7a1bffebb71ffe3a825fe3f3830b');
  let anchorInputInverse=anchorInputState;for(const [prior,next]of [...anchorInputEdits].reverse()){assert.equal(anchorInputInverse.split(next).length-1,1);anchorInputInverse=anchorInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(anchorInputInverse),alignInputWorker,'Nineteenth-stage inverse preserves all eighteen immutable earlier stages');
  // Stage20 (the release operator's order for LH-200's reseal, 2026-12-17, under the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for LH-200, four new layout records)
  // admits the LH-200 reference export, which differs from the stage-19 input only in the gallery's slide layouts: the four new layouts (Cover top, Cover middle, Chart under title, Section centered) with their relationships and OPF_LAYOUT_V1 tags, their registration (eight content-type overrides, four sldLayoutId entries and four master relationships), the renumbering of the 44 other layouts and their tags (the three slides keep their layouts by name), and the Cover split and Section picture layouts, whose title is PowerPoint's centered title over a subtitle placeholder (LH-200's title slide rule for a record whose title region is placed by anchor.y beside media only); chart parts unchanged, compared part by part with the export of origin/main c43d5bab6, which reproduces the stage-19 input; its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const layoutInputEdits=[
  [
    "if($SourceBytes -ne 137413 -or $SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'",
    "if($SourceBytes -ne 146424 -or $SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'"
  ]
];
  let layoutInputState=anchorInputState;for(const [prior,next]of layoutInputEdits){assert.equal(layoutInputState.split(prior).length-1,1);layoutInputState=layoutInputState.replace(prior,next);}
  const layoutInputWorker=Buffer.from(layoutInputState);assert.equal(layoutInputWorker.length,93931);assert.equal(digest(layoutInputWorker),'5f8f0f1c6bca6dbaad1a86bbf16eddf748311ac2b60eafac8c4b71df39db8b50');
  let layoutInputInverse=layoutInputState;for(const [prior,next]of [...layoutInputEdits].reverse()){assert.equal(layoutInputInverse.split(next).length-1,1);layoutInputInverse=layoutInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(layoutInputInverse),anchorInputWorker,'Twentieth-stage inverse preserves all nineteen immutable earlier stages');
  // Stage21 (the release operator's order for the title keys' reseal (opf#1690), 2026-12-17, under the standing 0.38.0 reseal yes (lead, 2026-12-16) and the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for the title keys)
  // admits the title-keys reference export, which differs from the stage-20 input only in the 20 ppt/tags/opfLayout*.xml parts of agenda-beside, closing, comparison, cover, cover-middle, cover-split, cover-top, cycle, dashboard, faq, list-beside, matrix, metrics-beside, numbers, process, section, section-centered, section-picture, statement and vertical-process, each only in its OPF_LAYOUT_V1 record hash (their records carry the title keys: design.title (rule, position or align) replaces titleAlignment, titlePosition and the title region's rule, nine records gain the title slide flag, and design.surface (four records) and design.imageFit (two) are removed); compared part by part with the export of origin/main a1969ceeb, which reproduces the stage-20 input; its helper series names (Target 80, Floor -10) are unchanged. Nothing else in the worker changes.
  const titleKeysInputEdits=[
  [
    "if($SourceBytes -ne 146424 -or $SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'",
    "if($SourceBytes -ne 146431 -or $SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'"
  ]
];
  let titleKeysInputState=layoutInputState;for(const [prior,next]of titleKeysInputEdits){assert.equal(titleKeysInputState.split(prior).length-1,1);titleKeysInputState=titleKeysInputState.replace(prior,next);}
  const titleKeysInputWorker=Buffer.from(titleKeysInputState);assert.equal(titleKeysInputWorker.length,93931);assert.equal(digest(titleKeysInputWorker),'371900f304a54a66eca58420d37c3dec1f67d645e20fa4c7cb33e7ccf698cd7f');
  let titleKeysInputInverse=titleKeysInputState;for(const [prior,next]of [...titleKeysInputEdits].reverse()){assert.equal(titleKeysInputInverse.split(next).length-1,1);titleKeysInputInverse=titleKeysInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(titleKeysInputInverse),layoutInputWorker,'Twenty-first-stage inverse preserves all twenty immutable earlier stages');
  // Stage22 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes, written down in opf#1773; the release operator's order on opf#1710, 2026-12-19: chart text follows theme fonts)
  // admits the 0.38.0 batch-3 reference export (146441 B, 301d3de5...), which differs from the stage-21 input in ppt/charts/chart1.xml, chart2.xml and chart3.xml, each only in typeface="Figtree" becoming the theme slots +mn-lt/+mn-ea/+mn-cs (opf#1710), in six slideLayout parts only in their type attribute (four cust to title, two cust to secHead: the layout record's type, opf#1796) and in 20 ppt/tags/opfLayout*.xml parts only in the stored record hash; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-21 worker.
  const themeFontInputEdits=[
  [
    "if($SourceBytes -ne 146431 -or $SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'",
    "if($SourceBytes -ne 146441 -or $SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'"
  ]
];
  let themeFontInputState=titleKeysInputState;for(const [prior,next]of themeFontInputEdits){assert.equal(themeFontInputState.split(prior).length-1,1);themeFontInputState=themeFontInputState.replace(prior,next);}
  const themeFontInputWorker=Buffer.from(themeFontInputState);assert.equal(themeFontInputWorker.length,93931);assert.equal(digest(themeFontInputWorker),'79e20ab331efc28beca843b9dbfff83ca7d36e850e0ce96bd24fdb43ba7453fe');
  let themeFontInputInverse=themeFontInputState;for(const [prior,next]of [...themeFontInputEdits].reverse()){assert.equal(themeFontInputInverse.split(next).length-1,1);themeFontInputInverse=themeFontInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(themeFontInputInverse),titleKeysInputWorker,'Twenty-second-stage inverse preserves all twenty-one immutable earlier stages');
  // Stage23 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1862: wider bars and more space between columns)
  // admits the visual-review reference export (146438 B, 51e6bb8f...), which differs from the stage-22 input in ppt/charts/chart3.xml only in c:gapWidth (150 to 80) and in the slideLayout parts of Comparison, Image beside, Chart beside, Table beside and Code only in the place and width of their two columns; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-22 worker.
  const columnGapInputEdits=[
  [
    "if($SourceBytes -ne 146441 -or $SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'",
    "if($SourceBytes -ne 146438 -or $SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'"
  ]
];
  let columnGapInputState=themeFontInputState;for(const [prior,next]of columnGapInputEdits){assert.equal(columnGapInputState.split(prior).length-1,1);columnGapInputState=columnGapInputState.replace(prior,next);}
  const columnGapInputWorker=Buffer.from(columnGapInputState);assert.equal(columnGapInputWorker.length,93931);assert.equal(digest(columnGapInputWorker),'6f1f6f74cc2e1be05b78687d98fade07e204bf3bdc6f83a2c705fea865a0dcd7');
  let columnGapInputInverse=columnGapInputState;for(const [prior,next]of [...columnGapInputEdits].reverse()){assert.equal(columnGapInputInverse.split(next).length-1,1);columnGapInputInverse=columnGapInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(columnGapInputInverse),themeFontInputWorker,'Twenty-third-stage inverse preserves all twenty-two immutable earlier stages');
  // Stage24 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1981: everything follows PowerPoint's background styles)
  // admits the background-style reference export (145151 B, 6588b2b8...), which differs from the stage-23 input only in how colors are written: the muted grays of the three chart parts are shades of the background color, the 40 slide layouts with a plain background and three slides leave their plain background to the slide master, which now carries it, and the three slide tags hold the fingerprint of that; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-23 worker.
  const backgroundStyleInputEdits=[
  [
    "if($SourceBytes -ne 146438 -or $SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'",
    "if($SourceBytes -ne 145151 -or $SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'"
  ]
];
  let backgroundStyleInputState=columnGapInputState;for(const [prior,next]of backgroundStyleInputEdits){assert.equal(backgroundStyleInputState.split(prior).length-1,1);backgroundStyleInputState=backgroundStyleInputState.replace(prior,next);}
  const backgroundStyleInputWorker=Buffer.from(backgroundStyleInputState);assert.equal(backgroundStyleInputWorker.length,93931);assert.equal(digest(backgroundStyleInputWorker),'5cac4389ee99be17e54ef54bce875517b28c6a55ec89cb17efbb396c4ba92a46');
  let backgroundStyleInputInverse=backgroundStyleInputState;for(const [prior,next]of [...backgroundStyleInputEdits].reverse()){assert.equal(backgroundStyleInputInverse.split(next).length-1,1);backgroundStyleInputInverse=backgroundStyleInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(backgroundStyleInputInverse),columnGapInputWorker,'Twenty-fourth-stage inverse preserves all twenty-three immutable earlier stages');
  // Stage25 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; white cards on the light2 background)
  // admits the light-card reference export (145158 B, 865bffcc...), which differs from the stage-24 input only in the slideLayout11 and slideLayout16 parts, the two layouts drawn on light2, whose overrideClrMapping says bg2="lt1" instead of "lt2"; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-24 worker.
  const lightCardInputEdits=[
  [
    "if($SourceBytes -ne 145151 -or $SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'",
    "if($SourceBytes -ne 145158 -or $SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'"
  ]
];
  let lightCardInputState=backgroundStyleInputState;for(const [prior,next]of lightCardInputEdits){assert.equal(lightCardInputState.split(prior).length-1,1);lightCardInputState=lightCardInputState.replace(prior,next);}
  const lightCardInputWorker=Buffer.from(lightCardInputState);assert.equal(lightCardInputWorker.length,93931);assert.equal(digest(lightCardInputWorker),'b6abe8c96449408e1bd88c75c5c987d4c21ddf3a8296bed2d1b2ced8544f5f4d');
  let lightCardInputInverse=lightCardInputState;for(const [prior,next]of [...lightCardInputEdits].reverse()){assert.equal(lightCardInputInverse.split(next).length-1,1);lightCardInputInverse=lightCardInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(lightCardInputInverse),backgroundStyleInputWorker,'Twenty-fifth-stage inverse preserves all twenty-four immutable earlier stages');
  // Stage26 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1957: eight list diagram layouts in the gallery)
  // admits the reference export with 58 slide layouts (160771 B, 6b8916d2...), which differs from the stage-25 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-25 worker.
  const listDiagramInputEdits=[
  [
    "if($SourceBytes -ne 145158 -or $SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'",
    "if($SourceBytes -ne 160771 -or $SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'"
  ]
];
  let listDiagramInputState=lightCardInputState;for(const [prior,next]of listDiagramInputEdits){assert.equal(listDiagramInputState.split(prior).length-1,1);listDiagramInputState=listDiagramInputState.replace(prior,next);}
  const listDiagramInputWorker=Buffer.from(listDiagramInputState);assert.equal(listDiagramInputWorker.length,93931);assert.equal(digest(listDiagramInputWorker),'8dc1d9091c62dafe58469d8500e51107481f41d8d8e87d04b01f3e4fc4dd8975');
  let listDiagramInputInverse=listDiagramInputState;for(const [prior,next]of [...listDiagramInputEdits].reverse()){assert.equal(listDiagramInputInverse.split(next).length-1,1);listDiagramInputInverse=listDiagramInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(listDiagramInputInverse),lightCardInputWorker,'The stage-26 inverse preserves all twenty-five immutable earlier stages');
  // Stage27 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1959 to 1961: the board and tiles layouts and the closing layout without its own alignment)
  // admits the reference export with 60 slide layouts (164885 B, c2a933c9...), which differs from the stage-26 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-26 worker.
  const boardLayoutInputEdits=[
  [
    "if($SourceBytes -ne 160771 -or $SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'",
    "if($SourceBytes -ne 164885 -or $SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'"
  ]
];
  let boardLayoutInputState=listDiagramInputState;for(const [prior,next]of boardLayoutInputEdits){assert.equal(boardLayoutInputState.split(prior).length-1,1);boardLayoutInputState=boardLayoutInputState.replace(prior,next);}
  const boardLayoutInputWorker=Buffer.from(boardLayoutInputState);assert.equal(boardLayoutInputWorker.length,93931);assert.equal(digest(boardLayoutInputWorker),'c4c7911d7f921e22228251dd16072b831e75247fd4430a53b069fdca05f8b66a');
  let boardLayoutInputInverse=boardLayoutInputState;for(const [prior,next]of [...boardLayoutInputEdits].reverse()){assert.equal(boardLayoutInputInverse.split(next).length-1,1);boardLayoutInputInverse=boardLayoutInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(boardLayoutInputInverse),listDiagramInputWorker,'The stage-27 inverse preserves all twenty-six immutable earlier stages');
  // Stage28 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1536: a chart that hides its legend and category labels gives their room to the plot)
  // admits the reference export with the measured plot of such a chart (164982 B, 6b33830e...), which differs from the stage-27 input only in chart1, chart2 and chart3 (a label offset of 0 for hidden category labels, and the plot layout of chart3); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-27 worker.
  const hiddenLabelInputEdits=[
  [
    "if($SourceBytes -ne 164885 -or $SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'",
    "if($SourceBytes -ne 164982 -or $SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'"
  ]
];
  let hiddenLabelInputState=boardLayoutInputState;for(const [prior,next]of hiddenLabelInputEdits){assert.equal(hiddenLabelInputState.split(prior).length-1,1);hiddenLabelInputState=hiddenLabelInputState.replace(prior,next);}
  const hiddenLabelInputWorker=Buffer.from(hiddenLabelInputState);assert.equal(hiddenLabelInputWorker.length,93931);assert.equal(digest(hiddenLabelInputWorker),'c57a284139d1703e7e71f2866c0b5b68956e7c1cbff9d5729eea73ed8d80ef4c');
  let hiddenLabelInputInverse=hiddenLabelInputState;for(const [prior,next]of [...hiddenLabelInputEdits].reverse()){assert.equal(hiddenLabelInputInverse.split(next).length-1,1);hiddenLabelInputInverse=hiddenLabelInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(hiddenLabelInputInverse),boardLayoutInputWorker,'The stage-28 inverse preserves all twenty-seven immutable earlier stages');
  // Stage29 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1317: the end mark of a title, cover line or quote has the face of its text)
  // admits the reference export with that end mark (164989 B, 5a51381b...), which differs from the stage-28 input only in the end mark of the heading of slide3; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-28 worker.
  const titleEndMarkInputEdits=[
  [
    "if($SourceBytes -ne 164982 -or $SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'",
    "if($SourceBytes -ne 164989 -or $SourceHash -cne '5a51381b4084c70d21164b634a10f5bf9b495e7be965de2427942e73b6a67b89'"
  ]
];
  let titleEndMarkInputState=hiddenLabelInputState;for(const [prior,next]of titleEndMarkInputEdits){assert.equal(titleEndMarkInputState.split(prior).length-1,1);titleEndMarkInputState=titleEndMarkInputState.replace(prior,next);}
  const titleEndMarkInputWorker=Buffer.from(titleEndMarkInputState);assert.equal(titleEndMarkInputWorker.length,93931);assert.equal(digest(titleEndMarkInputWorker),'8ecb24f116e3157e2173a69bb5717f71124f32472706a89f468b611292018ac0');
  let titleEndMarkInputInverse=titleEndMarkInputState;for(const [prior,next]of [...titleEndMarkInputEdits].reverse()){assert.equal(titleEndMarkInputInverse.split(next).length-1,1);titleEndMarkInputInverse=titleEndMarkInputInverse.replace(next,prior);}
  assert.deepEqual(Buffer.from(titleEndMarkInputInverse),hiddenLabelInputWorker,'The stage-29 inverse preserves all twenty-eight immutable earlier stages');
  assert.deepEqual(readFileSync(new URL('../../'+worker,import.meta.url)),titleEndMarkInputWorker);
  for(const name of ['packages/pptx/test/native-process.ps1','scripts/native-acceptance/reference-chart-worker.ps1'])assert.deepEqual(readFileSync(new URL('../../'+name,import.meta.url)),execFileSync('git',['show','562a04c83f0407a2c395f6a55172b1d8120bd881:'+name],{cwd:root}));
  const runner=readFileSync(new URL('./run-b07-current-profile.ps1',import.meta.url),'utf8');
  assert.ok(runner.indexOf('if(-not $RunOffice)')<runner.indexOf('$checked=& $node $validator verify-postflight'));
  assert.ok(runner.indexOf('$checked=& $node $validator verify-postflight')<runner.indexOf('$postflightResult=Invoke-ReferenceWitnessPostflight'));
  assert.ok(runner.indexOf('Assert-NativeFileRecords $output $postflightBinding.rows')<runner.indexOf('$postflightResult=Invoke-ReferenceWitnessPostflight'));
  assert.ok(!runner.includes('Stop-Process')&&!runner.includes('New-Object -ComObject'));
});

test('actual Windows AST-only B07 adapter and reviewed observer use injected process/clock callbacks', {skip:process.platform!=='win32'},()=>{
  const script=fileURLToPath(new URL('./b07-postflight-self-test.ps1',import.meta.url));
  const child=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-NonInteractive','-File',script],{env:windowsPowerShellEnvironment(process.env),windowsHide:true,encoding:'utf8',timeout:15000});
  assert.equal(child.status,0,child.stdout+child.stderr);
  const result=JSON.parse(child.stdout.replace(/^\uFEFF/u,'').trim());assert.equal(result.officeActivated,false);assert.equal(result.processQueriesAreInjected,true);assert.ok(result.guardRefusals>=20);assert.ok(result.scenarios>=6);
});
