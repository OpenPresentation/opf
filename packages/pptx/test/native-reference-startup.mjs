import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {scanPowerShellSource} from './powershell-scan.mjs';
import {windowsPowerShellEnvironment} from '../../../scripts/native-acceptance/windows-powershell-env.mjs';
const worker=new URL('./native-furniture-control.ps1',import.meta.url),checker=new URL('./native-reference-startup-check.ps1',import.meta.url),sha=b=>createHash('sha256').update(b).digest('hex');
test('reference startup retains exact immutable stages with fixed hashes and no Git/history requirement',()=>{
 const source=readFileSync(worker);assert.equal(source.length,93931);assert.equal(sha(source),'8ecb24f116e3157e2173a69bb5717f71124f32472706a89f468b611292018ac0');
 // Stage29 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1317: the end mark of a title, cover line or quote has the face of its text)
 // admits the reference export with that end mark (164989 B, 5a51381b...), which differs from the stage-28 input only in the end mark of the heading of slide3; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-28 worker.
 const titleEndMarkInputEdits=[
  [
    "if($SourceBytes -ne 164982 -or $SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'",
    "if($SourceBytes -ne 164989 -or $SourceHash -cne '5a51381b4084c70d21164b634a10f5bf9b495e7be965de2427942e73b6a67b89'"
  ]
];
 let titleEndMarkInputInverse=source.toString('utf8');for(const [prior,next]of [...titleEndMarkInputEdits].reverse()){assert.equal(titleEndMarkInputInverse.split(next).length-1,1);titleEndMarkInputInverse=titleEndMarkInputInverse.replace(next,prior);}
 const stage28=Buffer.from(titleEndMarkInputInverse);assert.equal(stage28.length,93931);assert.equal(sha(stage28),'c57a284139d1703e7e71f2866c0b5b68956e7c1cbff9d5729eea73ed8d80ef4c');
 let titleEndMarkInputForward=titleEndMarkInputInverse;for(const [prior,next]of titleEndMarkInputEdits){assert.equal(titleEndMarkInputForward.split(prior).length-1,1);titleEndMarkInputForward=titleEndMarkInputForward.replace(prior,next);}assert.deepEqual(Buffer.from(titleEndMarkInputForward),source,'Only the measured input extends the twenty-eight prior immutable stages');
 // Stage28 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1536: a chart that hides its legend and category labels gives their room to the plot)
 // admits the reference export with the measured plot of such a chart (164982 B, 6b33830e...), which differs from the stage-27 input only in chart1, chart2 and chart3 (a label offset of 0 for hidden category labels, and the plot layout of chart3); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-27 worker.
 const hiddenLabelInputEdits=[
  [
    "if($SourceBytes -ne 164885 -or $SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'",
    "if($SourceBytes -ne 164982 -or $SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'"
  ]
];
 let hiddenLabelInputInverse=stage28.toString('utf8');for(const [prior,next]of [...hiddenLabelInputEdits].reverse()){assert.equal(hiddenLabelInputInverse.split(next).length-1,1);hiddenLabelInputInverse=hiddenLabelInputInverse.replace(next,prior);}
 const stage27=Buffer.from(hiddenLabelInputInverse);assert.equal(stage27.length,93931);assert.equal(sha(stage27),'c4c7911d7f921e22228251dd16072b831e75247fd4430a53b069fdca05f8b66a');
 let hiddenLabelInputForward=hiddenLabelInputInverse;for(const [prior,next]of hiddenLabelInputEdits){assert.equal(hiddenLabelInputForward.split(prior).length-1,1);hiddenLabelInputForward=hiddenLabelInputForward.replace(prior,next);}assert.deepEqual(Buffer.from(hiddenLabelInputForward),stage28,'Only the measured input extends the twenty-seven prior immutable stages');
 // Stage27 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1959 to 1961: the board and tiles layouts and the closing layout without its own alignment)
 // admits the reference export with 60 slide layouts (164885 B, c2a933c9...), which differs from the stage-26 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-26 worker.
 const boardLayoutInputEdits=[
  [
    "if($SourceBytes -ne 160771 -or $SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'",
    "if($SourceBytes -ne 164885 -or $SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'"
  ]
];
 let boardLayoutInputInverse=stage27.toString('utf8');for(const [prior,next]of [...boardLayoutInputEdits].reverse()){assert.equal(boardLayoutInputInverse.split(next).length-1,1);boardLayoutInputInverse=boardLayoutInputInverse.replace(next,prior);}
 const stage26=Buffer.from(boardLayoutInputInverse);assert.equal(stage26.length,93931);assert.equal(sha(stage26),'8dc1d9091c62dafe58469d8500e51107481f41d8d8e87d04b01f3e4fc4dd8975');
 let boardLayoutInputForward=boardLayoutInputInverse;for(const [prior,next]of boardLayoutInputEdits){assert.equal(boardLayoutInputForward.split(prior).length-1,1);boardLayoutInputForward=boardLayoutInputForward.replace(prior,next);}assert.deepEqual(Buffer.from(boardLayoutInputForward),stage27,'Only the measured input extends the twenty-six prior immutable stages');
 // Stage26 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1957: eight list diagram layouts in the gallery)
 // admits the reference export with 58 slide layouts (160771 B, 6b8916d2...), which differs from the stage-25 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-25 worker.
 const listDiagramInputEdits=[
  [
    "if($SourceBytes -ne 145158 -or $SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'",
    "if($SourceBytes -ne 160771 -or $SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'"
  ]
];
 let listDiagramInputInverse=stage26.toString('utf8');for(const [prior,next]of [...listDiagramInputEdits].reverse()){assert.equal(listDiagramInputInverse.split(next).length-1,1);listDiagramInputInverse=listDiagramInputInverse.replace(next,prior);}
 const stage25=Buffer.from(listDiagramInputInverse);assert.equal(stage25.length,93931);assert.equal(sha(stage25),'b6abe8c96449408e1bd88c75c5c987d4c21ddf3a8296bed2d1b2ced8544f5f4d');
 let listDiagramInputForward=listDiagramInputInverse;for(const [prior,next]of listDiagramInputEdits){assert.equal(listDiagramInputForward.split(prior).length-1,1);listDiagramInputForward=listDiagramInputForward.replace(prior,next);}assert.deepEqual(Buffer.from(listDiagramInputForward),stage26,'Only the measured input extends the twenty-five prior immutable stages');
 // Stage25 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; white cards on the light2 background)
 // admits the light-card reference export (145158 B, 865bffcc...), which differs from the stage-24 input only in the slideLayout11 and slideLayout16 parts, the two layouts drawn on light2, whose overrideClrMapping says bg2="lt1" instead of "lt2"; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-24 worker.
 const lightCardInputEdits=[
  [
    "if($SourceBytes -ne 145151 -or $SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'",
    "if($SourceBytes -ne 145158 -or $SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'"
  ]
];
 let lightCardInverse=stage25.toString('utf8');for(const [prior,next]of [...lightCardInputEdits].reverse()){assert.equal(lightCardInverse.split(next).length-1,1);lightCardInverse=lightCardInverse.replace(next,prior);}
 const stage24=Buffer.from(lightCardInverse);assert.equal(stage24.length,93931);assert.equal(sha(stage24),'5cac4389ee99be17e54ef54bce875517b28c6a55ec89cb17efbb396c4ba92a46');
 let lightCardForward=lightCardInverse;for(const [prior,next]of lightCardInputEdits){assert.equal(lightCardForward.split(prior).length-1,1);lightCardForward=lightCardForward.replace(prior,next);}assert.deepEqual(Buffer.from(lightCardForward),stage25,'Only the measured light-card input extends the twenty-four prior immutable stages');
 // Stage24 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1981: everything follows PowerPoint's background styles)
 // admits the background-style reference export (145151 B, 6588b2b8...), which differs from the stage-23 input only in how colors are written: the muted grays of the three chart parts are shades of the background color, the 40 slide layouts with a plain background and three slides leave their plain background to the slide master, which now carries it, and the three slide tags hold the fingerprint of that; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-23 worker.
 const backgroundStyleInputEdits=[
  [
    "if($SourceBytes -ne 146438 -or $SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'",
    "if($SourceBytes -ne 145151 -or $SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'"
  ]
];
 let backgroundStyleInverse=stage24.toString('utf8');for(const [prior,next]of [...backgroundStyleInputEdits].reverse()){assert.equal(backgroundStyleInverse.split(next).length-1,1);backgroundStyleInverse=backgroundStyleInverse.replace(next,prior);}
 const stage23=Buffer.from(backgroundStyleInverse);assert.equal(stage23.length,93931);assert.equal(sha(stage23),'6f1f6f74cc2e1be05b78687d98fade07e204bf3bdc6f83a2c705fea865a0dcd7');
 let backgroundStyleForward=backgroundStyleInverse;for(const [prior,next]of backgroundStyleInputEdits){assert.equal(backgroundStyleForward.split(prior).length-1,1);backgroundStyleForward=backgroundStyleForward.replace(prior,next);}assert.deepEqual(Buffer.from(backgroundStyleForward),stage24,'Only the measured background-style input extends the twenty-three prior immutable stages');
 // Stage23 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1862: wider bars and more space between columns)
 // admits the visual-review reference export (146438 B, 51e6bb8f...), which differs from the stage-22 input in ppt/charts/chart3.xml only in c:gapWidth (150 to 80) and in the slideLayout parts of Comparison, Image beside, Chart beside, Table beside and Code only in the place and width of their two columns; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-22 worker.
 const columnGapInputEdits=[
  [
    "if($SourceBytes -ne 146441 -or $SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'",
    "if($SourceBytes -ne 146438 -or $SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'"
  ]
];
 let columnGapInverse=stage23.toString('utf8');for(const [prior,next]of [...columnGapInputEdits].reverse()){assert.equal(columnGapInverse.split(next).length-1,1);columnGapInverse=columnGapInverse.replace(next,prior);}
 const stage22=Buffer.from(columnGapInverse);assert.equal(stage22.length,93931);assert.equal(sha(stage22),'79e20ab331efc28beca843b9dbfff83ca7d36e850e0ce96bd24fdb43ba7453fe');
 let columnGapForward=columnGapInverse;for(const [prior,next]of columnGapInputEdits){assert.equal(columnGapForward.split(prior).length-1,1);columnGapForward=columnGapForward.replace(prior,next);}assert.deepEqual(Buffer.from(columnGapForward),stage23,'Only the measured column-gap input extends the twenty-two prior immutable stages');
 // Stage22 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes, written down in opf#1773; the release operator's order on opf#1710, 2026-12-19: chart text follows theme fonts)
 // admits the 0.38.0 batch-3 reference export (146441 B, 301d3de5...), which differs from the stage-21 input in ppt/charts/chart1.xml, chart2.xml and chart3.xml, each only in typeface="Figtree" becoming the theme slots +mn-lt/+mn-ea/+mn-cs (opf#1710), in six slideLayout parts only in their type attribute (four cust to title, two cust to secHead: the layout record's type, opf#1796) and in 20 ppt/tags/opfLayout*.xml parts only in the stored record hash; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-21 worker.
 const themeFontInputEdits=[
  [
    "if($SourceBytes -ne 146431 -or $SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'",
    "if($SourceBytes -ne 146441 -or $SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'"
  ]
];
 let themeFontInverse=stage22.toString('utf8');for(const [prior,next]of [...themeFontInputEdits].reverse()){assert.equal(themeFontInverse.split(next).length-1,1);themeFontInverse=themeFontInverse.replace(next,prior);}
 const stage21=Buffer.from(themeFontInverse);assert.equal(stage21.length,93931);assert.equal(sha(stage21),'371900f304a54a66eca58420d37c3dec1f67d645e20fa4c7cb33e7ccf698cd7f');
 let themeFontForward=themeFontInverse;for(const [prior,next]of themeFontInputEdits){assert.equal(themeFontForward.split(prior).length-1,1);themeFontForward=themeFontForward.replace(prior,next);}assert.deepEqual(Buffer.from(themeFontForward),stage22,'Only the measured theme-font input extends the twenty-one prior immutable stages');
 // Stage21 (the release operator's order for the title keys' reseal (opf#1690), 2026-12-17, under the standing 0.38.0 reseal yes (lead, 2026-12-16) and the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for the title keys)
 // admits the title-keys reference export, which differs from the stage-20 input only in the 20 ppt/tags/opfLayout*.xml parts of agenda-beside, closing, comparison, cover, cover-middle, cover-split, cover-top, cycle, dashboard, faq, list-beside, matrix, metrics-beside, numbers, process, section, section-centered, section-picture, statement and vertical-process, each only in its OPF_LAYOUT_V1 record hash (their records carry the title keys: design.title (rule, position or align) replaces titleAlignment, titlePosition and the title region's rule, nine records gain the title slide flag, and design.surface (four records) and design.imageFit (two) are removed); compared part by part with the export of origin/main a1969ceeb, which reproduces the stage-20 input; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-20 worker.
 const titleKeysInputEdits=[
  [
    "if($SourceBytes -ne 146424 -or $SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'",
    "if($SourceBytes -ne 146431 -or $SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'"
  ]
];
 let titleKeysInverse=stage21.toString('utf8');for(const [prior,next]of [...titleKeysInputEdits].reverse()){assert.equal(titleKeysInverse.split(next).length-1,1);titleKeysInverse=titleKeysInverse.replace(next,prior);}
 const stage20=Buffer.from(titleKeysInverse);assert.equal(stage20.length,93931);assert.equal(sha(stage20),'5f8f0f1c6bca6dbaad1a86bbf16eddf748311ac2b60eafac8c4b71df39db8b50');
 let titleKeysForward=titleKeysInverse;for(const [prior,next]of titleKeysInputEdits){assert.equal(titleKeysForward.split(prior).length-1,1);titleKeysForward=titleKeysForward.replace(prior,next);}assert.deepEqual(Buffer.from(titleKeysForward),stage21,'Only the measured title-keys input extends the twenty prior immutable stages');
 // Stage20 (the release operator's order for LH-200's reseal, 2026-12-17, under the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for LH-200, four new layout records)
 // admits the LH-200 reference export, which differs from the stage-19 input only in the gallery's slide layouts: the four new layouts (Cover top, Cover middle, Chart under title, Section centered) with their relationships and OPF_LAYOUT_V1 tags, their registration (eight content-type overrides, four sldLayoutId entries and four master relationships), the renumbering of the 44 other layouts and their tags (the three slides keep their layouts by name), and the Cover split and Section picture layouts, whose title is PowerPoint's centered title over a subtitle placeholder (LH-200's title slide rule for a record whose title region is placed by anchor.y beside media only); chart parts unchanged, compared part by part with the export of origin/main c43d5bab6, which reproduces the stage-19 input; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-19 worker.
 const layoutInputEdits=[
  [
    "if($SourceBytes -ne 137413 -or $SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'",
    "if($SourceBytes -ne 146424 -or $SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'"
  ]
];
 let layoutInverse=stage20.toString('utf8');for(const [prior,next]of [...layoutInputEdits].reverse()){assert.equal(layoutInverse.split(next).length-1,1);layoutInverse=layoutInverse.replace(next,prior);}
 const stage19=Buffer.from(layoutInverse);assert.equal(stage19.length,93931);assert.equal(sha(stage19),'accfcdf2c2cbe792b2583572f7aad253f76d7a1bffebb71ffe3a825fe3f3830b');
 let layoutForward=layoutInverse;for(const [prior,next]of layoutInputEdits){assert.equal(layoutForward.split(prior).length-1,1);layoutForward=layoutForward.replace(prior,next);}assert.deepEqual(Buffer.from(layoutForward),stage20,'Only the measured LH-200 input extends the nineteen prior immutable stages');
 // Stage19 (the release operator's order at FR-15's merge turn, 2026-12-16, under the standing 0.38.0 reseal yes, vetoable by the owner: reseal the pinned reference fixture for FR-15, anchors)
 // admits the anchor reference export, which differs from the stage-18 input only in the 22 ppt/tags/opfLayout*.xml parts of agenda, agenda-beside, chart-beside, closing, code, cover, cover-split, image-beside, list-beside, logos, metrics, metrics-beside, numbers, pillars, quote, scorecard, section, section-picture, statement, team, three-column and two-column, each only in its OPF_LAYOUT_V1 record hash (FR-15 converted the gallery layout records' anchors to { y }); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-18 worker.
 const anchorInputEdits=[
  [
    "if($SourceBytes -ne 137416 -or $SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'",
    "if($SourceBytes -ne 137413 -or $SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'"
  ]
];
 let anchorInverse=stage19.toString('utf8');for(const [prior,next]of [...anchorInputEdits].reverse()){assert.equal(anchorInverse.split(next).length-1,1);anchorInverse=anchorInverse.replace(next,prior);}
 const stage18=Buffer.from(anchorInverse);assert.equal(stage18.length,93931);assert.equal(sha(stage18),'7f9eed8c4b7030da7430af3b043e23a381539eaed93d836a7bd1c2397020f9ce');
 let anchorForward=anchorInverse;for(const [prior,next]of anchorInputEdits){assert.equal(anchorForward.split(prior).length-1,1);anchorForward=anchorForward.replace(prior,next);}assert.deepEqual(Buffer.from(anchorForward),stage19,'Only the measured anchor input extends the eighteen prior immutable stages');
 // Stage18 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-17, align)
 // admits the align reference export, which differs from the stage-17 input only in the eleven ppt/tags/opfLayout*.xml parts of agenda-beside, closing, cover-split, cover, list-beside, metrics-beside, metrics, numbers, section-picture, section and statement, each only in its OPF_LAYOUT_V1 record hash (the tag stores the record's current key form: design.contentAlignment is now design.align); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-17 worker.
 const alignInputEdits=[
  [
    "if($SourceBytes -ne 137417 -or $SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'",
    "if($SourceBytes -ne 137416 -or $SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'"
  ]
];
 let alignInverse=stage18.toString('utf8');for(const [prior,next]of [...alignInputEdits].reverse()){assert.equal(alignInverse.split(next).length-1,1);alignInverse=alignInverse.replace(next,prior);}
 const stage17=Buffer.from(alignInverse);assert.equal(stage17.length,93931);assert.equal(sha(stage17),'7e5f38cec98a9628fa357a97050820e6d65fb3ed7f5d5ed65a61905925e49acc');
 let alignForward=alignInverse;for(const [prior,next]of alignInputEdits){assert.equal(alignForward.split(prior).length-1,1);alignForward=alignForward.replace(prior,next);}assert.deepEqual(Buffer.from(alignForward),stage18,'Only the measured align input extends the seventeen prior immutable stages');
 // Stage17 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-14, block surfaces)
 // admits the block-surface reference export, which differs from the stage-16 input only in the nine ppt/tags/opfLayout*.xml parts of two-column, three-column, pillars, comparison, process, faq, scorecard, dashboard and team, each only in its OPF_LAYOUT_V1 record hash (the design.contentBox false of those records became surface "none"); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-16 worker.
 const surfaceInputEdits=[
  [
    "if($SourceBytes -ne 137413 -or $SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'",
    "if($SourceBytes -ne 137417 -or $SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'"
  ]
];
 let surfaceInverse=stage17.toString('utf8');for(const [prior,next]of [...surfaceInputEdits].reverse()){assert.equal(surfaceInverse.split(next).length-1,1);surfaceInverse=surfaceInverse.replace(next,prior);}
 const stage16=Buffer.from(surfaceInverse);assert.equal(stage16.length,93931);assert.equal(sha(stage16),'9b7ed065f13a78afeec12ad5d3d2e71bf5dc430e32860481a1dae44d0e2f5a10');
 let surfaceForward=surfaceInverse;for(const [prior,next]of surfaceInputEdits){assert.equal(surfaceForward.split(prior).length-1,1);surfaceForward=surfaceForward.replace(prior,next);}assert.deepEqual(Buffer.from(surfaceForward),stage17,'Only the measured block-surface input extends the sixteen prior immutable stages');
 // Stage16 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-07a, the witness deck on studio after minimal was removed)
 // admits the studio reference export, which differs from the stage-15 input only in its theme colors: the two theme parts (theme1, theme2), the three charts' color modifiers, chart2's opf:references receipt, the OPF document tag and docProps/app.xml; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-15 worker.
 const wave1ThemeInputEdits=[
  [
    "if($SourceBytes -ne 137452 -or $SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'",
    "if($SourceBytes -ne 137413 -or $SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'"
  ]
];
 let wave1ThemeInverse=stage16.toString('utf8');for(const [prior,next]of [...wave1ThemeInputEdits].reverse()){assert.equal(wave1ThemeInverse.split(next).length-1,1);wave1ThemeInverse=wave1ThemeInverse.replace(next,prior);}
 const stage15=Buffer.from(wave1ThemeInverse);assert.equal(stage15.length,93931);assert.equal(sha(stage15),'2dd2f01514de6c8f104cc96a1978acbe5e9eee8c532c79ab8089336ccc6ae3c8');
 let wave1ThemeForward=wave1ThemeInverse;for(const [prior,next]of wave1ThemeInputEdits){assert.equal(wave1ThemeForward.split(prior).length-1,1);wave1ThemeForward=wave1ThemeForward.replace(prior,next);}assert.deepEqual(Buffer.from(wave1ThemeForward),stage16,'Only the measured wave-1 theme input extends the fifteen prior immutable stages');
 // Stage15 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-09, six second-treatment layout records)
 // admits the second-treatment reference export, which differs from the stage-14 input only in its slide layouts: six added layouts (Cover split, Section picture, Agenda beside, List beside, Metrics beside, Numbers) with their OPF layout tags, the 38 existing layouts after the Cover renumbered with their tags (each part byte-identical to a stage-14 part), and the packaging parts ([Content_Types].xml, the slide master's layout list and relationships, slideLayout40's relationships and the three slides' layout relationships); no slide, chart, media or theme part changes, and its helper series names are unchanged. Its inverse is the exact stage-14 worker.
 const secondTreatmentInputEdits=[
  [
    "if($SourceBytes -ne 125184 -or $SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'",
    "if($SourceBytes -ne 137452 -or $SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'"
  ]
];
 let secondTreatmentInverse=stage15.toString('utf8');for(const [prior,next]of [...secondTreatmentInputEdits].reverse()){assert.equal(secondTreatmentInverse.split(next).length-1,1);secondTreatmentInverse=secondTreatmentInverse.replace(next,prior);}
 const stage14=Buffer.from(secondTreatmentInverse);assert.equal(stage14.length,93931);assert.equal(sha(stage14),'282d2d3b61df1664837ae238813a0542f6a7207df30535cef5bea05fc2aeb79c');
 let secondTreatmentForward=secondTreatmentInverse;for(const [prior,next]of secondTreatmentInputEdits){assert.equal(secondTreatmentForward.split(prior).length-1,1);secondTreatmentForward=secondTreatmentForward.replace(prior,next);}assert.deepEqual(Buffer.from(secondTreatmentForward),stage15,'Only the measured second-treatment input extends the fourteen prior immutable stages');
 // Stage14 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-01, the reworked color schemes)
 // admits the reworked cool-horizon reference export, which differs from the stage-13 input only in color values: its three chart parts (the default reference line takes the plain tx1 slot, and its written receipt the theme's dk1), the Section layout's color map (tx2 to lt2), the two theme color schemes and the OPF document tag's native colors; its helper series names are unchanged. Its inverse is the exact stage-13 worker.
 const reworkedSchemeInputEdits=[
  [
    "if($SourceBytes -ne 125133 -or $SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'",
    "if($SourceBytes -ne 125184 -or $SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'"
  ]
];
 let reworkedSchemeInverse=stage14.toString('utf8');for(const [prior,next]of [...reworkedSchemeInputEdits].reverse()){assert.equal(reworkedSchemeInverse.split(next).length-1,1);reworkedSchemeInverse=reworkedSchemeInverse.replace(next,prior);}
 const stage13=Buffer.from(reworkedSchemeInverse);assert.equal(stage13.length,93931);assert.equal(sha(stage13),'e08f62dec627218f1db836a37952df717cc37a4995650a22ee4ffb24b618c2a3');
 let reworkedSchemeForward=reworkedSchemeInverse;for(const [prior,next]of reworkedSchemeInputEdits){assert.equal(reworkedSchemeForward.split(prior).length-1,1);reworkedSchemeForward=reworkedSchemeForward.replace(prior,next);}assert.deepEqual(Buffer.from(reworkedSchemeForward),stage14,'Only the measured reworked-scheme input extends the thirteen prior immutable stages');
 // Stage13 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-05, the cover on the brand ground)
 // admits the cover-on-brand reference export, which differs from the stage-12 input only in ppt/slideLayouts/slideLayout2.xml (the Cover layout) and its ppt/tags/opfLayout1.xml part; its helper series names are unchanged. Its inverse is the exact stage-12 worker.
 const coverBrandInputEdits=[
  [
    "if($SourceBytes -ne 125008 -or $SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'",
    "if($SourceBytes -ne 125133 -or $SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'"
  ]
];
 let coverBrandInverse=stage13.toString('utf8');for(const [prior,next]of [...coverBrandInputEdits].reverse()){assert.equal(coverBrandInverse.split(next).length-1,1);coverBrandInverse=coverBrandInverse.replace(next,prior);}
 const stage12=Buffer.from(coverBrandInverse);assert.equal(stage12.length,93931);assert.equal(sha(stage12),'f33af723b875f59dedbfd7fbeffe863f703abc4257a5bf0165df158defd75f08');
 let coverBrandForward=coverBrandInverse;for(const [prior,next]of coverBrandInputEdits){assert.equal(coverBrandForward.split(prior).length-1,1);coverBrandForward=coverBrandForward.replace(prior,next);}assert.deepEqual(Buffer.from(coverBrandForward),stage13,'Only the measured cover-on-brand input extends the twelve prior immutable stages');
 // Stage12 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for opf#1415, choices 1 to 3, the chart label fix and option D)
 // admits the export-matches-preview reference export, which differs from the stage-11 input only in its three chart parts (data labels written with wrap="none", choice 2); its helper series names are unchanged. Its inverse is the exact stage-11 worker.
 const exportFixInputEdits=[
  [
    "if($SourceBytes -ne 124991 -or $SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'",
    "if($SourceBytes -ne 125008 -or $SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'"
  ]
];
 let exportFixInverse=stage12.toString('utf8');for(const [prior,next]of [...exportFixInputEdits].reverse()){assert.equal(exportFixInverse.split(next).length-1,1);exportFixInverse=exportFixInverse.replace(next,prior);}
 const stage11=Buffer.from(exportFixInverse);assert.equal(stage11.length,93931);assert.equal(sha(stage11),'5719ddf5ee1fb1218ce4b854ee4e3fe2ed0e133d4085358fa64d9e03db4c8cd8');
 let exportFixForward=exportFixInverse;for(const [prior,next]of exportFixInputEdits){assert.equal(exportFixForward.split(prior).length-1,1);exportFixForward=exportFixForward.replace(prior,next);}assert.deepEqual(Buffer.from(exportFixForward),stage12,'Only the measured export-matches-preview input extends the eleven prior immutable stages');
 // Stage11 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for the layout-sweep fixes, LH-194 to LH-199, and the negative-bar fix)
 // admits the layout-sweep reference export, which differs from the stage-10 input only in the agenda, pillars, chart-beside, code, dashboard and team layout-record tags; its helper series names are unchanged. Its inverse is the exact stage-10 worker.
 const sweepLayoutInputEdits=[
  [
    "if($SourceBytes -ne 124991 -or $SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'",
    "if($SourceBytes -ne 124991 -or $SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'"
  ]
];
 let sweepLayoutInverse=stage11.toString('utf8');for(const [prior,next]of [...sweepLayoutInputEdits].reverse()){assert.equal(sweepLayoutInverse.split(next).length-1,1);sweepLayoutInverse=sweepLayoutInverse.replace(next,prior);}
 const stage10=Buffer.from(sweepLayoutInverse);assert.equal(stage10.length,93931);assert.equal(sha(stage10),'755740808d1dd28dd5a44e8720cc5d11a06bd89e5a3412a3b7bdb7458e566bad');
 let sweepLayoutForward=sweepLayoutInverse;for(const [prior,next]of sweepLayoutInputEdits){assert.equal(sweepLayoutForward.split(prior).length-1,1);sweepLayoutForward=sweepLayoutForward.replace(prior,next);}assert.deepEqual(Buffer.from(sweepLayoutForward),stage11,'Only the measured layout-sweep input extends the ten prior immutable stages');
 // Stage10 (owner-approved 2026-11-23, "keep all three together": re-measure, re-seal and this worker edit for releasing 0.35.1) admits
 // the 0.35.1 reference export, which differs from the stage-9 input only in the two-column and three-column layout-record tags (the
 // 0.35.1 column layout records); its helper series names are unchanged. Its inverse is the exact stage-9 worker.
 const columnLayoutInputEdits=[
  [
    "if($SourceBytes -ne 124993 -or $SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'",
    "if($SourceBytes -ne 124991 -or $SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'"
  ]
];
 let columnLayoutInverse=stage10.toString('utf8');for(const [prior,next]of [...columnLayoutInputEdits].reverse()){assert.equal(columnLayoutInverse.split(next).length-1,1);columnLayoutInverse=columnLayoutInverse.replace(next,prior);}
 const stage9=Buffer.from(columnLayoutInverse);assert.equal(stage9.length,93931);assert.equal(sha(stage9),'e0db6af0c1d94948554b0e324ad32dcf6a1f95ff11c8b314b46f0463be6c8018');
 let columnLayoutForward=columnLayoutInverse;for(const [prior,next]of columnLayoutInputEdits){assert.equal(columnLayoutForward.split(prior).length-1,1);columnLayoutForward=columnLayoutForward.replace(prior,next);}assert.deepEqual(Buffer.from(columnLayoutForward),stage10,'Only the measured 0.35.1 input extends the nine prior immutable stages');
 // Stage9 (owner-approved 2026-11-18, "Yes, for the plan": lock refresh for layout-record changes) admits the 0.35 reference export,
 // which differs from the stage-8 input only in layout-record tags, region-derived placeholder names and removed/renamed built-in
 // layouts; its helper series names are unchanged. Its inverse is the exact stage-8 worker.
 const layoutRecordInputEdits=[
  [
    "if($SourceBytes -ne 129055 -or $SourceHash -cne '3ec4712d167e889815f22266bd871b8ea2633974689f37ea42a089ae2976c918'",
    "if($SourceBytes -ne 124993 -or $SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'"
  ]
];
 let layoutRecordInverse=stage9.toString('utf8');for(const [prior,next]of [...layoutRecordInputEdits].reverse()){assert.equal(layoutRecordInverse.split(next).length-1,1);layoutRecordInverse=layoutRecordInverse.replace(next,prior);}
 const stage8=Buffer.from(layoutRecordInverse);assert.equal(stage8.length,93931);assert.equal(sha(stage8),'3ce6b57ca190a4c0c89b3202eeb11e2685fb2731bfc9a3a206bc3f8b022d8573');
 let layoutRecordForward=layoutRecordInverse;for(const [prior,next]of layoutRecordInputEdits){assert.equal(layoutRecordForward.split(prior).length-1,1);layoutRecordForward=layoutRecordForward.replace(prior,next);}assert.deepEqual(Buffer.from(layoutRecordForward),stage9,'Only the measured 0.35 input extends the eight prior immutable stages');
 // Stage8 (owner-approved 2026-11-13): the worker admits the v0.34.0 reference export as the one measured input and names its two helper
 // series as that export writes them. Its inverse is the exact stage-7 worker, from which the earlier stages derive as before.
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
 let measuredInverse=stage8.toString('utf8');for(const [prior,next]of [...measuredInputEdits].reverse()){assert.equal(measuredInverse.split(next).length-1,1);measuredInverse=measuredInverse.replace(next,prior);}
 const stage7=Buffer.from(measuredInverse);assert.equal(stage7.length,93922);assert.equal(sha(stage7),'21fad1db47a4194431f8750f4f117df33f718c93782eca415b3de0f6e7fca255');
 let measuredForward=measuredInverse;for(const [prior,next]of measuredInputEdits){assert.equal(measuredForward.split(prior).length-1,1);measuredForward=measuredForward.replace(prior,next);}assert.deepEqual(Buffer.from(measuredForward),stage8,'Only the measured input and its helper names extend the seven prior immutable stages');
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
 let rootInverse=stage7.toString('utf8');for(const [prior,next]of [...workerRootEdits].reverse()){assert.equal(rootInverse.split(next).length-1,1);rootInverse=rootInverse.replace(next,prior);}
 const snapshotSource=Buffer.from(rootInverse);assert.equal(snapshotSource.length,93940);assert.equal(sha(snapshotSource),'1cb61400327a06df95a03562e524c9fe4487375efd86a21dd49494b9db773870');
 let forward=rootInverse;for(const [prior,next]of workerRootEdits){assert.equal(forward.split(prior).length-1,1);forward=forward.replace(prior,next);}assert.deepEqual(Buffer.from(forward),stage7,'Only three worker-root paths extend the six prior immutable stages');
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
 let inverse=snapshotSource.toString('utf8');for(const [prior,next]of [...snapshotEdits].reverse()){assert.equal(inverse.split(next).length-1,1);inverse=inverse.replace(next,prior);}
 const stage5=Buffer.from(inverse);assert.equal(stage5.length,91281);assert.equal(sha(stage5),'d8f0aa7e0b7fcf72cb2401808f45c2cdb69cd99862ad14c88103180b86278210');
 const old='$script:referenceNameEdit',next='$script:referenceNameModeEnabled';assert.equal(inverse.split(next).length-1,9);assert.ok(!inverse.includes(old));const stage4=Buffer.from(inverse.replaceAll(next,old));assert.equal(stage4.length,91218);assert.equal(sha(stage4),'641c30e6dc9e3e89bae814c752e4fbc1bea41d8318b4f8a0af7e863434466060');assert.deepEqual(Buffer.from(stage4.toString('utf8').replaceAll(old,next)),stage5);
 for(const file of [worker,checker])assert.deepEqual(scanPowerShellSource(readFileSync(file,'utf8')).issues,[]);assert.match(source.toString('utf8'),/\[switch\]\$ReferenceNameEdit/);assert.match(source.toString('utf8'),/\$request\.referenceNameEdit -isnot \[bool\]/);
});
test('actual Windows PS5 executes the real main parameter and startup handshake, old fails/new passes without Office',{skip:process.platform!=='win32'},()=>{
 const artifacts=fileURLToPath(new URL('../../../artifacts/',import.meta.url));mkdirSync(artifacts,{recursive:true});const output=mkdtempSync(path.join(artifacts,'native-reference-startup-')),report=path.join(output,'report.json');
 const result=spawnSync(path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-File',fileURLToPath(checker),'-ScriptPath',fileURLToPath(worker),'-ReportPath',report],{env:windowsPowerShellEnvironment(process.env),encoding:'utf8',windowsHide:true,timeout:15000});writeFileSync(path.join(output,'stdout.log'),result.stdout??'');writeFileSync(path.join(output,'stderr.log'),result.stderr??'');assert.equal(result.status,0,result.error?.message??result.stdout+result.stderr);
 const data=JSON.parse(readFileSync(report,'utf8').replace(/^\uFEFF/u,''));assert.equal(data.powerShellEdition,'Desktop');assert.match(data.powerShellVersion,/^5\.1\./u);assert.equal(data.genuineArchive,false);assert.equal(data.earlierFullSourceBootstrapExercised,false);assert.equal(data.officeConstructed,false);assert.equal(data.processQueries,0);assert.equal(data.observerIO,0);assert.equal(data.workerSha256,'8ecb24f116e3157e2173a69bb5717f71124f32472706a89f468b611292018ac0');assert.deepEqual(data.titleEndMarkInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'c57a284139d1703e7e71f2866c0b5b68956e7c1cbff9d5729eea73ed8d80ef4c',forwardExact:true});assert.deepEqual(data.hiddenLabelInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'c4c7911d7f921e22228251dd16072b831e75247fd4430a53b069fdca05f8b66a',forwardExact:true});assert.deepEqual(data.boardLayoutInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'8dc1d9091c62dafe58469d8500e51107481f41d8d8e87d04b01f3e4fc4dd8975',forwardExact:true});assert.deepEqual(data.listDiagramInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'b6abe8c96449408e1bd88c75c5c987d4c21ddf3a8296bed2d1b2ced8544f5f4d',forwardExact:true});assert.deepEqual(data.lightCardInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'5cac4389ee99be17e54ef54bce875517b28c6a55ec89cb17efbb396c4ba92a46',forwardExact:true});assert.deepEqual(data.backgroundStyleInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'6f1f6f74cc2e1be05b78687d98fade07e204bf3bdc6f83a2c705fea865a0dcd7',forwardExact:true});assert.deepEqual(data.columnGapInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'79e20ab331efc28beca843b9dbfff83ca7d36e850e0ce96bd24fdb43ba7453fe',forwardExact:true});assert.deepEqual(data.themeFontInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'371900f304a54a66eca58420d37c3dec1f67d645e20fa4c7cb33e7ccf698cd7f',forwardExact:true});assert.deepEqual(data.titleKeysInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'5f8f0f1c6bca6dbaad1a86bbf16eddf748311ac2b60eafac8c4b71df39db8b50',forwardExact:true});assert.deepEqual(data.layoutInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'accfcdf2c2cbe792b2583572f7aad253f76d7a1bffebb71ffe3a825fe3f3830b',forwardExact:true});assert.deepEqual(data.anchorInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'7f9eed8c4b7030da7430af3b043e23a381539eaed93d836a7bd1c2397020f9ce',forwardExact:true});assert.deepEqual(data.alignInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'7e5f38cec98a9628fa357a97050820e6d65fb3ed7f5d5ed65a61905925e49acc',forwardExact:true});assert.deepEqual(data.surfaceInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'9b7ed065f13a78afeec12ad5d3d2e71bf5dc430e32860481a1dae44d0e2f5a10',forwardExact:true});assert.deepEqual(data.wave1ThemeInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'2dd2f01514de6c8f104cc96a1978acbe5e9eee8c532c79ab8089336ccc6ae3c8',forwardExact:true});assert.deepEqual(data.secondTreatmentInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'282d2d3b61df1664837ae238813a0542f6a7207df30535cef5bea05fc2aeb79c',forwardExact:true});assert.deepEqual(data.reworkedSchemeInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'e08f62dec627218f1db836a37952df717cc37a4995650a22ee4ffb24b618c2a3',forwardExact:true});assert.deepEqual(data.coverBrandInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'f33af723b875f59dedbfd7fbeffe863f703abc4257a5bf0165df158defd75f08',forwardExact:true});assert.deepEqual(data.exportFixInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'5719ddf5ee1fb1218ce4b854ee4e3fe2ed0e133d4085358fa64d9e03db4c8cd8',forwardExact:true});assert.deepEqual(data.sweepLayoutInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'755740808d1dd28dd5a44e8720cc5d11a06bd89e5a3412a3b7bdb7458e566bad',forwardExact:true});assert.deepEqual(data.columnLayoutInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'e0db6af0c1d94948554b0e324ad32dcf6a1f95ff11c8b314b46f0463be6c8018',forwardExact:true});assert.deepEqual(data.layoutRecordInputDerivation,{edits:1,workerBytes:93931,inverseBytes:93931,inverseSha256:'3ce6b57ca190a4c0c89b3202eeb11e2685fb2731bfc9a3a206bc3f8b022d8573',forwardExact:true});assert.deepEqual(data.measuredInputDerivation,{edits:2,workerBytes:93931,inverseBytes:93922,inverseSha256:'21fad1db47a4194431f8750f4f117df33f718c93782eca415b3de0f6e7fca255',forwardExact:true});assert.equal(data.oldInverseSha256,'4fc89960c8b1e777d7ccc5d9f8f54e9f9dddb9ca1ca864b4bb9cf9ac881ff6fa');assert.deepEqual(data.workerRootDerivation,{edits:3,workerBytes:93922,inverseBytes:93940,inverseSha256:'1cb61400327a06df95a03562e524c9fe4487375efd86a21dd49494b9db773870',forwardExact:true});assert.deepEqual(data.cases.map(r=>r.scenario),['valid','old-collision','disabled','missing-switch','missing-request','false-request','nonboolean-request','wrong-source']);for(const row of data.cases)assert.equal(row.passed,true,row.scenario);assert.equal(data.cases[0].publicSwitch,true);assert.equal(data.cases[0].internalEnabled,true);assert.equal(data.cases[1].refusal,'Reference-name switch differs from its snapshotted request');
});
