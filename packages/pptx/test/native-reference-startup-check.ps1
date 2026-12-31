param([Parameter(Mandatory=$true)][string]$ScriptPath,[Parameter(Mandatory=$true)][string]$ReportPath)
$ErrorActionPreference='Stop'
if($PSVersionTable.PSEdition -cne 'Desktop' -or $PSVersionTable.PSVersion.Major -ne 5 -or $PSVersionTable.PSVersion.Minor -ne 1){throw 'Actual Windows PowerShell5.1 required'}
if(Test-Path -LiteralPath $ReportPath){throw 'Preserve prior startup controls'}
$root=$ReportPath+'.startup';if(Test-Path -LiteralPath $root){throw 'Preserve prior startup fixture'};[void](New-Item -ItemType Directory -Path $root)
$before=(Get-FileHash -LiteralPath $ScriptPath -Algorithm SHA256).Hash.ToLowerInvariant()
if((Get-Item -LiteralPath $ScriptPath).Length -ne 93931 -or $before -cne '8ecb24f116e3157e2173a69bb5717f71124f32472706a89f468b611292018ac0'){throw 'Exact reviewed startup worker required'}
$source=[IO.File]::ReadAllText($ScriptPath)
# Stage29 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1317: the end mark of a title, cover line or quote has the face of its text)
# admits the reference export with that end mark (164989 B, 5a51381b...), which differs from the stage-28 input only in the end mark of the heading of slide3; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-28 worker.
# It accepts only the current worker, then proves the exact stage-28 worker before the earlier derivations.
$titleEndMarkInputEdits=@(
 ,@("if(`$SourceBytes -ne 164982 -or `$SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'","if(`$SourceBytes -ne 164989 -or `$SourceHash -cne '5a51381b4084c70d21164b634a10f5bf9b495e7be965de2427942e73b6a67b89'")
)
$stage28Source=$source
foreach($pair in $titleEndMarkInputEdits){$at=$stage28Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage28Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-ninth-stage input inverse required'};$stage28Source=$stage28Source.Replace($pair[1],$pair[0])}
$stage28Bytes=[Text.Encoding]::UTF8.GetBytes($stage28Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage28Hash=([BitConverter]::ToString($sha.ComputeHash($stage28Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage28Bytes.Length -ne 93931 -or $stage28Hash -cne 'c57a284139d1703e7e71f2866c0b5b68956e7c1cbff9d5729eea73ed8d80ef4c'){throw 'Exact stage-28 worker inverse required'}
$titleEndMarkInputForward=$stage28Source
foreach($pair in $titleEndMarkInputEdits){$at=$titleEndMarkInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $titleEndMarkInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-ninth-stage input forward required'};$titleEndMarkInputForward=$titleEndMarkInputForward.Replace($pair[0],$pair[1])}
if($titleEndMarkInputForward -cne $source){throw 'Stage-29 input forward differs'}
# Stage28 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1536: a chart that hides its legend and category labels gives their room to the plot)
# admits the reference export with the measured plot of such a chart (164982 B, 6b33830e...), which differs from the stage-27 input only in chart1, chart2 and chart3 (a label offset of 0 for hidden category labels, and the plot layout of chart3); its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-27 worker.
# It accepts only the current worker, then proves the exact stage-27 worker before the earlier derivations.
$hiddenLabelInputEdits=@(
 ,@("if(`$SourceBytes -ne 164885 -or `$SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'","if(`$SourceBytes -ne 164982 -or `$SourceHash -cne '6b33830e773a094374b531d3541872ead9f1c52791fe1f8f700520cea9fd5e56'")
)
$stage27Source=$stage28Source
foreach($pair in $hiddenLabelInputEdits){$at=$stage27Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage27Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-eighth-stage input inverse required'};$stage27Source=$stage27Source.Replace($pair[1],$pair[0])}
$stage27Bytes=[Text.Encoding]::UTF8.GetBytes($stage27Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage27Hash=([BitConverter]::ToString($sha.ComputeHash($stage27Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage27Bytes.Length -ne 93931 -or $stage27Hash -cne 'c4c7911d7f921e22228251dd16072b831e75247fd4430a53b069fdca05f8b66a'){throw 'Exact stage-27 worker inverse required'}
$hiddenLabelInputForward=$stage27Source
foreach($pair in $hiddenLabelInputEdits){$at=$hiddenLabelInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $hiddenLabelInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-eighth-stage input forward required'};$hiddenLabelInputForward=$hiddenLabelInputForward.Replace($pair[0],$pair[1])}
if($hiddenLabelInputForward -cne $stage28Source){throw 'Stage-28 input forward differs'}
# Stage27 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1959 to 1961: the board and tiles layouts and the closing layout without its own alignment)
# admits the reference export with 60 slide layouts (164885 B, c2a933c9...), which differs from the stage-26 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-26 worker.
# It accepts only the current worker, then proves the exact stage-26 worker before the earlier derivations.
$boardLayoutInputEdits=@(
 ,@("if(`$SourceBytes -ne 160771 -or `$SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'","if(`$SourceBytes -ne 164885 -or `$SourceHash -cne 'c2a933c9b7b9127f412a1e6aa2c1112552d8e874f1da80014803697f1071d654'")
)
$stage26Source=$stage27Source
foreach($pair in $boardLayoutInputEdits){$at=$stage26Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage26Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-seventh-stage input inverse required'};$stage26Source=$stage26Source.Replace($pair[1],$pair[0])}
$stage26Bytes=[Text.Encoding]::UTF8.GetBytes($stage26Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage26Hash=([BitConverter]::ToString($sha.ComputeHash($stage26Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage26Bytes.Length -ne 93931 -or $stage26Hash -cne '8dc1d9091c62dafe58469d8500e51107481f41d8d8e87d04b01f3e4fc4dd8975'){throw 'Exact stage-26 worker inverse required'}
$boardLayoutInputForward=$stage26Source
foreach($pair in $boardLayoutInputEdits){$at=$boardLayoutInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $boardLayoutInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-seventh-stage input forward required'};$boardLayoutInputForward=$boardLayoutInputForward.Replace($pair[0],$pair[1])}
if($boardLayoutInputForward -cne $stage27Source){throw 'Stage-27 input forward differs'}
# Stage26 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1957: eight list diagram layouts in the gallery)
# admits the reference export with 58 slide layouts (160771 B, 6b8916d2...), which differs from the stage-25 input only in the layout parts, their tags and the numbers that point to them; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-25 worker.
# It accepts only the current worker, then proves the exact stage-25 worker before the earlier derivations.
$listDiagramInputEdits=@(
 ,@("if(`$SourceBytes -ne 145158 -or `$SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'","if(`$SourceBytes -ne 160771 -or `$SourceHash -cne '6b8916d28ffc07116694527bef7c6ef91a0e05d6ac301312d90e914a9f5787d7'")
)
$stage25Source=$stage26Source
foreach($pair in $listDiagramInputEdits){$at=$stage25Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage25Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-sixth-stage input inverse required'};$stage25Source=$stage25Source.Replace($pair[1],$pair[0])}
$stage25Bytes=[Text.Encoding]::UTF8.GetBytes($stage25Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage25Hash=([BitConverter]::ToString($sha.ComputeHash($stage25Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage25Bytes.Length -ne 93931 -or $stage25Hash -cne 'b6abe8c96449408e1bd88c75c5c987d4c21ddf3a8296bed2d1b2ced8544f5f4d'){throw 'Exact stage-25 worker inverse required'}
$listDiagramInputForward=$stage25Source
foreach($pair in $listDiagramInputEdits){$at=$listDiagramInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $listDiagramInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-sixth-stage input forward required'};$listDiagramInputForward=$listDiagramInputForward.Replace($pair[0],$pair[1])}
if($listDiagramInputForward -cne $stage26Source){throw 'Stage-26 input forward differs'}
# Stage25 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; white cards on the light2 background)
# admits the light-card reference export (145158 B, 865bffcc...), which differs from the stage-24 input only in the slideLayout11 and slideLayout16 parts, the two layouts drawn on light2, whose overrideClrMapping says bg2="lt1" instead of "lt2"; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-24 worker.
# It accepts only the current worker, then proves the exact stage-24 worker before the earlier derivations.
$lightCardInputEdits=@(
 ,@("if(`$SourceBytes -ne 145151 -or `$SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'","if(`$SourceBytes -ne 145158 -or `$SourceHash -cne '865bffcce7d227bc863eac86d814ccffd03e32991421290bd8146c98c7e9f965'")
)
$stage24Source=$stage25Source
foreach($pair in $lightCardInputEdits){$at=$stage24Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage24Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-fifth-stage light-card input inverse required'};$stage24Source=$stage24Source.Replace($pair[1],$pair[0])}
$stage24Bytes=[Text.Encoding]::UTF8.GetBytes($stage24Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage24Hash=([BitConverter]::ToString($sha.ComputeHash($stage24Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage24Bytes.Length -ne 93931 -or $stage24Hash -cne '5cac4389ee99be17e54ef54bce875517b28c6a55ec89cb17efbb396c4ba92a46'){throw 'Exact twenty-fourth-stage worker inverse required'}
$lightCardInputForward=$stage24Source
foreach($pair in $lightCardInputEdits){$at=$lightCardInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $lightCardInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-fifth-stage light-card input forward required'};$lightCardInputForward=$lightCardInputForward.Replace($pair[0],$pair[1])}
if($lightCardInputForward -cne $stage25Source){throw 'Twenty-fifth-stage light-card input forward differs'}
# Stage24 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1981: everything follows PowerPoint's background styles)
# admits the background-style reference export (145151 B, 6588b2b8...), which differs from the stage-23 input only in how colors are written: the muted grays of the three chart parts are shades of the background color, the 40 slide layouts with a plain background and three slides leave their plain background to the slide master, which now carries it, and the three slide tags hold the fingerprint of that; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-23 worker.
# It accepts only the current worker, then proves the exact stage-23 worker before the earlier derivations.
$backgroundStyleInputEdits=@(
 ,@("if(`$SourceBytes -ne 146438 -or `$SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'","if(`$SourceBytes -ne 145151 -or `$SourceHash -cne '6588b2b812c13e3cfbfa9e2d7375e66945e0e78e5aa8673f58c9fe20f87f9ad3'")
)
$stage23Source=$stage24Source
foreach($pair in $backgroundStyleInputEdits){$at=$stage23Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage23Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-fourth-stage background-style input inverse required'};$stage23Source=$stage23Source.Replace($pair[1],$pair[0])}
$stage23Bytes=[Text.Encoding]::UTF8.GetBytes($stage23Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage23Hash=([BitConverter]::ToString($sha.ComputeHash($stage23Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage23Bytes.Length -ne 93931 -or $stage23Hash -cne '6f1f6f74cc2e1be05b78687d98fade07e204bf3bdc6f83a2c705fea865a0dcd7'){throw 'Exact twenty-third-stage worker inverse required'}
$backgroundStyleInputForward=$stage23Source
foreach($pair in $backgroundStyleInputEdits){$at=$backgroundStyleInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $backgroundStyleInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-fourth-stage background-style input forward required'};$backgroundStyleInputForward=$backgroundStyleInputForward.Replace($pair[0],$pair[1])}
if($backgroundStyleInputForward -cne $stage24Source){throw 'Twenty-fourth-stage background-style input forward differs'}
# Stage23 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes; opf#1862: wider bars and more space between columns)
# admits the visual-review reference export (146438 B, 51e6bb8f...), which differs from the stage-22 input in ppt/charts/chart3.xml only in c:gapWidth (150 to 80) and in the slideLayout parts of Comparison, Image beside, Chart beside, Table beside and Code only in the place and width of their two columns; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-22 worker.
# It accepts only the current worker, then proves the exact stage-22 worker before the earlier derivations.
$columnGapInputEdits=@(
 ,@("if(`$SourceBytes -ne 146441 -or `$SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'","if(`$SourceBytes -ne 146438 -or `$SourceHash -cne '51e6bb8fa3577310b6e2c04cff857a6c2fe2b2acdd25534f3580c317f041758c'")
)
$stage22Source=$stage23Source
foreach($pair in $columnGapInputEdits){$at=$stage22Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage22Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-third-stage column-gap input inverse required'};$stage22Source=$stage22Source.Replace($pair[1],$pair[0])}
$stage22Bytes=[Text.Encoding]::UTF8.GetBytes($stage22Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage22Hash=([BitConverter]::ToString($sha.ComputeHash($stage22Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage22Bytes.Length -ne 93931 -or $stage22Hash -cne '79e20ab331efc28beca843b9dbfff83ca7d36e850e0ce96bd24fdb43ba7453fe'){throw 'Exact twenty-second-stage worker inverse required'}
$columnGapInputForward=$stage22Source
foreach($pair in $columnGapInputEdits){$at=$columnGapInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $columnGapInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-third-stage column-gap input forward required'};$columnGapInputForward=$columnGapInputForward.Replace($pair[0],$pair[1])}
if($columnGapInputForward -cne $stage23Source){throw 'Twenty-third-stage column-gap input forward differs'}
# Stage22 (the owner's standing approval of 2026-12-19 for sealed-file refreshes that an intended export change causes, written down in opf#1773; the release operator's order on opf#1710, 2026-12-19: chart text follows theme fonts)
# admits the 0.38.0 batch-3 reference export (146441 B, 301d3de5...), which differs from the stage-21 input in ppt/charts/chart1.xml, chart2.xml and chart3.xml, each only in typeface="Figtree" becoming the theme slots +mn-lt/+mn-ea/+mn-cs (opf#1710), in six slideLayout parts only in their type attribute (four cust to title, two cust to secHead: the layout record's type, opf#1796) and in 20 ppt/tags/opfLayout*.xml parts only in the stored record hash; its helper series names (Target 80, Floor -10) are unchanged. Its inverse is the exact stage-21 worker.
# It accepts only the current worker, then proves the exact stage-21 worker before the earlier derivations.
$themeFontInputEdits=@(
 ,@("if(`$SourceBytes -ne 146431 -or `$SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'","if(`$SourceBytes -ne 146441 -or `$SourceHash -cne '301d3de5ca7034d73383b55030c64878b9cf08ff1082ca1b9a1254ee3950ab43'")
)
$stage21Source=$stage22Source
foreach($pair in $themeFontInputEdits){$at=$stage21Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage21Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-second-stage theme-font input inverse required'};$stage21Source=$stage21Source.Replace($pair[1],$pair[0])}
$stage21Bytes=[Text.Encoding]::UTF8.GetBytes($stage21Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage21Hash=([BitConverter]::ToString($sha.ComputeHash($stage21Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage21Bytes.Length -ne 93931 -or $stage21Hash -cne '371900f304a54a66eca58420d37c3dec1f67d645e20fa4c7cb33e7ccf698cd7f'){throw 'Exact twenty-first-stage worker inverse required'}
$themeFontInputForward=$stage21Source
foreach($pair in $themeFontInputEdits){$at=$themeFontInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $themeFontInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-second-stage theme-font input forward required'};$themeFontInputForward=$themeFontInputForward.Replace($pair[0],$pair[1])}
if($themeFontInputForward -cne $stage22Source){throw 'Twenty-second-stage theme-font input forward differs'}
# Stage21 (the release operator's order for the title keys' reseal (opf#1690), 2026-12-17, under the standing 0.38.0 reseal yes (lead, 2026-12-16) and the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for the title keys)
# admits the title-keys reference export, which differs from the stage-20 input only in the 20 ppt/tags/opfLayout*.xml parts of agenda-beside, closing, comparison, cover, cover-middle, cover-split, cover-top, cycle, dashboard, faq, list-beside, matrix, metrics-beside, numbers, process, section, section-centered, section-picture, statement and vertical-process, each only in its OPF_LAYOUT_V1 record hash (their records carry the title keys: design.title (rule, position or align) replaces titleAlignment, titlePosition and the title region's rule, nine records gain the title slide flag, and design.surface (four records) and design.imageFit (two) are removed); compared part by part with the export of origin/main a1969ceeb, which reproduces the stage-20 input; its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-20 worker before the earlier derivations.
$titleKeysInputEdits=@(
 ,@("if(`$SourceBytes -ne 146424 -or `$SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'","if(`$SourceBytes -ne 146431 -or `$SourceHash -cne 'bafa90d0c7bc77246cdd3eb78580e2dec66ec8a0b1888602168aea97dc807d9a'")
)
$stage20Source=$stage21Source
foreach($pair in $titleKeysInputEdits){$at=$stage20Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage20Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-first-stage title-keys input inverse required'};$stage20Source=$stage20Source.Replace($pair[1],$pair[0])}
$stage20Bytes=[Text.Encoding]::UTF8.GetBytes($stage20Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage20Hash=([BitConverter]::ToString($sha.ComputeHash($stage20Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage20Bytes.Length -ne 93931 -or $stage20Hash -cne '5f8f0f1c6bca6dbaad1a86bbf16eddf748311ac2b60eafac8c4b71df39db8b50'){throw 'Exact twentieth-stage worker inverse required'}
$titleKeysInputForward=$stage20Source
foreach($pair in $titleKeysInputEdits){$at=$titleKeysInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $titleKeysInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twenty-first-stage title-keys input forward required'};$titleKeysInputForward=$titleKeysInputForward.Replace($pair[0],$pair[1])}
if($titleKeysInputForward -cne $stage21Source){throw 'Twenty-first-stage title-keys input forward differs'}
# Stage20 (the release operator's order for LH-200's reseal, 2026-12-17, under the owner's standing re-record yes of 2026-12-08 for re-records that move only because gallery layout records changed: reseal the pinned reference fixture for LH-200, four new layout records)
# admits the LH-200 reference export, which differs from the stage-19 input only in the gallery's slide layouts: the four new layouts (Cover top, Cover middle, Chart under title, Section centered) with their relationships and OPF_LAYOUT_V1 tags, their registration (eight content-type overrides, four sldLayoutId entries and four master relationships), the renumbering of the 44 other layouts and their tags (the three slides keep their layouts by name), and the Cover split and Section picture layouts, whose title is PowerPoint's centered title over a subtitle placeholder (LH-200's title slide rule for a record whose title region is placed by anchor.y beside media only); chart parts unchanged, compared part by part with the export of origin/main c43d5bab6, which reproduces the stage-19 input; its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-19 worker before the earlier derivations.
$layoutInputEdits=@(
 ,@("if(`$SourceBytes -ne 137413 -or `$SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'","if(`$SourceBytes -ne 146424 -or `$SourceHash -cne '89807fcd698a879aa109d713da02b9c484a856096368ff5167529a80ea66d084'")
)
$stage19Source=$stage20Source
foreach($pair in $layoutInputEdits){$at=$stage19Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage19Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twentieth-stage LH-200 input inverse required'};$stage19Source=$stage19Source.Replace($pair[1],$pair[0])}
$stage19Bytes=[Text.Encoding]::UTF8.GetBytes($stage19Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage19Hash=([BitConverter]::ToString($sha.ComputeHash($stage19Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage19Bytes.Length -ne 93931 -or $stage19Hash -cne 'accfcdf2c2cbe792b2583572f7aad253f76d7a1bffebb71ffe3a825fe3f3830b'){throw 'Exact nineteenth-stage worker inverse required'}
$layoutInputForward=$stage19Source
foreach($pair in $layoutInputEdits){$at=$layoutInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $layoutInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twentieth-stage LH-200 input forward required'};$layoutInputForward=$layoutInputForward.Replace($pair[0],$pair[1])}
if($layoutInputForward -cne $stage20Source){throw 'Twentieth-stage LH-200 input forward differs'}
# Stage19 (the release operator's order at FR-15's merge turn, 2026-12-16, under the standing 0.38.0 reseal yes, vetoable by the owner: reseal the pinned reference fixture for FR-15, anchors)
# admits the anchor reference export, which differs from the stage-18 input only in the 22 ppt/tags/opfLayout*.xml parts of agenda, agenda-beside, chart-beside, closing, code, cover, cover-split, image-beside, list-beside, logos, metrics, metrics-beside, numbers, pillars, quote, scorecard, section, section-picture, statement, team, three-column and two-column, each only in its OPF_LAYOUT_V1 record hash (FR-15 converted the gallery layout records' anchors to { y }); its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-18 worker before the earlier derivations.
$anchorInputEdits=@(
 ,@("if(`$SourceBytes -ne 137416 -or `$SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'","if(`$SourceBytes -ne 137413 -or `$SourceHash -cne 'ce5f720f5e873ef7a8cbb1071717e5e22b3a352f09e8688b55f571b3abeeb4d3'")
)
$stage18Source=$stage19Source
foreach($pair in $anchorInputEdits){$at=$stage18Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage18Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique nineteenth-stage anchor input inverse required'};$stage18Source=$stage18Source.Replace($pair[1],$pair[0])}
$stage18Bytes=[Text.Encoding]::UTF8.GetBytes($stage18Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage18Hash=([BitConverter]::ToString($sha.ComputeHash($stage18Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage18Bytes.Length -ne 93931 -or $stage18Hash -cne '7f9eed8c4b7030da7430af3b043e23a381539eaed93d836a7bd1c2397020f9ce'){throw 'Exact eighteenth-stage worker inverse required'}
$anchorInputForward=$stage18Source
foreach($pair in $anchorInputEdits){$at=$anchorInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $anchorInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique nineteenth-stage anchor input forward required'};$anchorInputForward=$anchorInputForward.Replace($pair[0],$pair[1])}
if($anchorInputForward -cne $stage19Source){throw 'Nineteenth-stage anchor input forward differs'}
# Stage18 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-17, align)
# admits the align reference export, which differs from the stage-17 input only in the eleven ppt/tags/opfLayout*.xml parts of agenda-beside, closing, cover-split, cover, list-beside, metrics-beside, metrics, numbers, section-picture, section and statement, each only in its OPF_LAYOUT_V1 record hash (the tag stores the record's current key form: design.contentAlignment is now design.align); its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-17 worker before the earlier derivations.
$alignInputEdits=@(
 ,@("if(`$SourceBytes -ne 137417 -or `$SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'","if(`$SourceBytes -ne 137416 -or `$SourceHash -cne '25d40205d0b635f1e89fb92ceaece9db2467dc6adfd9317668e3148b17d1ac73'")
)
$stage17Source=$stage18Source
foreach($pair in $alignInputEdits){$at=$stage17Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage17Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique eighteenth-stage align input inverse required'};$stage17Source=$stage17Source.Replace($pair[1],$pair[0])}
$stage17Bytes=[Text.Encoding]::UTF8.GetBytes($stage17Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage17Hash=([BitConverter]::ToString($sha.ComputeHash($stage17Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage17Bytes.Length -ne 93931 -or $stage17Hash -cne '7e5f38cec98a9628fa357a97050820e6d65fb3ed7f5d5ed65a61905925e49acc'){throw 'Exact seventeenth-stage worker inverse required'}
$alignInputForward=$stage17Source
foreach($pair in $alignInputEdits){$at=$alignInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $alignInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique eighteenth-stage align input forward required'};$alignInputForward=$alignInputForward.Replace($pair[0],$pair[1])}
if($alignInputForward -cne $stage18Source){throw 'Eighteenth-stage align input forward differs'}
# Stage17 (owner-approved: the standing 0.38.0 reseal yes, relayed by the lead on 2026-12-16: reseal the pinned reference fixture for FR-14, block surfaces)
# admits the block-surface reference export, which differs from the stage-16 input only in the nine ppt/tags/opfLayout*.xml parts of two-column, three-column, pillars, comparison, process, faq, scorecard, dashboard and team, each only in its OPF_LAYOUT_V1 record hash (the design.contentBox false of those records became surface "none"); its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-16 worker before the earlier derivations.
$surfaceInputEdits=@(
 ,@("if(`$SourceBytes -ne 137413 -or `$SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'","if(`$SourceBytes -ne 137417 -or `$SourceHash -cne '87bc80fd7d352be73a19e038a020e5e6338f21254f772a7ee5e3fad11942f255'")
)
$stage16Source=$stage17Source
foreach($pair in $surfaceInputEdits){$at=$stage16Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage16Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique seventeenth-stage block-surface input inverse required'};$stage16Source=$stage16Source.Replace($pair[1],$pair[0])}
$stage16Bytes=[Text.Encoding]::UTF8.GetBytes($stage16Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage16Hash=([BitConverter]::ToString($sha.ComputeHash($stage16Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage16Bytes.Length -ne 93931 -or $stage16Hash -cne '9b7ed065f13a78afeec12ad5d3d2e71bf5dc430e32860481a1dae44d0e2f5a10'){throw 'Exact sixteenth-stage worker inverse required'}
$surfaceInputForward=$stage16Source
foreach($pair in $surfaceInputEdits){$at=$surfaceInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $surfaceInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique seventeenth-stage block-surface input forward required'};$surfaceInputForward=$surfaceInputForward.Replace($pair[0],$pair[1])}
if($surfaceInputForward -cne $stage17Source){throw 'Seventeenth-stage block-surface input forward differs'}
# Stage16 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-07a, the witness deck on studio after minimal was removed)
# admits the studio reference export, which differs from the stage-15 input only in its theme colors: the two theme parts (theme1, theme2), the three charts' color modifiers, chart2's opf:references receipt, the OPF document tag and docProps/app.xml; its helper series names (Target 80, Floor -10) are unchanged.
# It accepts only the current worker, then proves the exact stage-15 worker before the earlier derivations.
$wave1ThemeInputEdits=@(
 ,@("if(`$SourceBytes -ne 137452 -or `$SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'","if(`$SourceBytes -ne 137413 -or `$SourceHash -cne '3b78326137246a95f203d0a185f33e3616255a76ceef614d61ae57c863dbffd6'")
)
$stage15Source=$stage16Source
foreach($pair in $wave1ThemeInputEdits){$at=$stage15Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage15Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique sixteenth-stage wave-1 theme input inverse required'};$stage15Source=$stage15Source.Replace($pair[1],$pair[0])}
$stage15Bytes=[Text.Encoding]::UTF8.GetBytes($stage15Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage15Hash=([BitConverter]::ToString($sha.ComputeHash($stage15Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage15Bytes.Length -ne 93931 -or $stage15Hash -cne '2dd2f01514de6c8f104cc96a1978acbe5e9eee8c532c79ab8089336ccc6ae3c8'){throw 'Exact fifteenth-stage worker inverse required'}
$wave1ThemeInputForward=$stage15Source
foreach($pair in $wave1ThemeInputEdits){$at=$wave1ThemeInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $wave1ThemeInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique sixteenth-stage wave-1 theme input forward required'};$wave1ThemeInputForward=$wave1ThemeInputForward.Replace($pair[0],$pair[1])}
if($wave1ThemeInputForward -cne $stage16Source){throw 'Sixteenth-stage wave-1 theme input forward differs'}
# Stage15 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-09, six second-treatment layout records)
# admits the second-treatment reference export, which differs from the stage-14 input only in its slide layouts: six added layouts (Cover split, Section picture, Agenda beside, List beside, Metrics beside, Numbers) with their OPF layout tags, the 38 existing layouts after the Cover renumbered with their tags (each part byte-identical to a stage-14 part), and the packaging parts ([Content_Types].xml, the slide master's layout list and relationships, slideLayout40's relationships and the three slides' layout relationships); no slide, chart, media or theme part changes, and its helper series names are unchanged.
# It accepts only the current worker, then proves the exact stage-14 worker before the earlier derivations.
$secondTreatmentInputEdits=@(
 ,@("if(`$SourceBytes -ne 125184 -or `$SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'","if(`$SourceBytes -ne 137452 -or `$SourceHash -cne '3eb68e14a8039bbd2c52136ccaa321f8c719de5f0e08180972d5ce3549cc0b69'")
)
$stage14Source=$stage15Source
foreach($pair in $secondTreatmentInputEdits){$at=$stage14Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage14Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique fifteenth-stage second-treatment input inverse required'};$stage14Source=$stage14Source.Replace($pair[1],$pair[0])}
$stage14Bytes=[Text.Encoding]::UTF8.GetBytes($stage14Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage14Hash=([BitConverter]::ToString($sha.ComputeHash($stage14Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage14Bytes.Length -ne 93931 -or $stage14Hash -cne '282d2d3b61df1664837ae238813a0542f6a7207df30535cef5bea05fc2aeb79c'){throw 'Exact fourteenth-stage worker inverse required'}
$secondTreatmentInputForward=$stage14Source
foreach($pair in $secondTreatmentInputEdits){$at=$secondTreatmentInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $secondTreatmentInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique fifteenth-stage second-treatment input forward required'};$secondTreatmentInputForward=$secondTreatmentInputForward.Replace($pair[0],$pair[1])}
if($secondTreatmentInputForward -cne $stage15Source){throw 'Fifteenth-stage second-treatment input forward differs'}
# Stage14 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-01, the reworked color schemes)
# admits the reworked cool-horizon reference export, which differs from the stage-13 input only in color values: its three chart parts (the default reference line takes the plain tx1 slot, and its written receipt the theme's dk1), the Section layout's color map (tx2 to lt2), the two theme color schemes and the OPF document tag's native colors; its helper series names are unchanged.
# It accepts only the current worker, then proves the exact stage-13 worker before the earlier derivations.
$reworkedSchemeInputEdits=@(
 ,@("if(`$SourceBytes -ne 125133 -or `$SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'","if(`$SourceBytes -ne 125184 -or `$SourceHash -cne '6eeb3caf90519a6a7786894198110a57eb2c064a786b646d850701ce376232bc'")
)
$stage13Source=$stage14Source
foreach($pair in $reworkedSchemeInputEdits){$at=$stage13Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage13Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique fourteenth-stage reworked-scheme input inverse required'};$stage13Source=$stage13Source.Replace($pair[1],$pair[0])}
$stage13Bytes=[Text.Encoding]::UTF8.GetBytes($stage13Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage13Hash=([BitConverter]::ToString($sha.ComputeHash($stage13Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage13Bytes.Length -ne 93931 -or $stage13Hash -cne 'e08f62dec627218f1db836a37952df717cc37a4995650a22ee4ffb24b618c2a3'){throw 'Exact thirteenth-stage worker inverse required'}
$reworkedSchemeInputForward=$stage13Source
foreach($pair in $reworkedSchemeInputEdits){$at=$reworkedSchemeInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $reworkedSchemeInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique fourteenth-stage reworked-scheme input forward required'};$reworkedSchemeInputForward=$reworkedSchemeInputForward.Replace($pair[0],$pair[1])}
if($reworkedSchemeInputForward -cne $stage14Source){throw 'Fourteenth-stage reworked-scheme input forward differs'}
# Stage13 (owner-approved 2026-12-04, "My answer is yes to both": reseal the pinned PowerPoint fixtures for DD-05, the cover on the brand ground)
# admits the cover-on-brand reference export, which differs from the stage-12 input only in ppt/slideLayouts/slideLayout2.xml (the Cover layout) and its ppt/tags/opfLayout1.xml part; its helper series names are unchanged.
# It accepts only the current worker, then proves the exact stage-12 worker before the earlier derivations.
$coverBrandInputEdits=@(
 ,@("if(`$SourceBytes -ne 125008 -or `$SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'","if(`$SourceBytes -ne 125133 -or `$SourceHash -cne '78275c1a6bf074c26db20472fe2ff5fcf88a7db24b893e08989a1733302666bc'")
)
$stage12Source=$stage13Source
foreach($pair in $coverBrandInputEdits){$at=$stage12Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage12Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique thirteenth-stage cover-brand input inverse required'};$stage12Source=$stage12Source.Replace($pair[1],$pair[0])}
$stage12Bytes=[Text.Encoding]::UTF8.GetBytes($stage12Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage12Hash=([BitConverter]::ToString($sha.ComputeHash($stage12Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage12Bytes.Length -ne 93931 -or $stage12Hash -cne 'f33af723b875f59dedbfd7fbeffe863f703abc4257a5bf0165df158defd75f08'){throw 'Exact twelfth-stage worker inverse required'}
$coverBrandInputForward=$stage12Source
foreach($pair in $coverBrandInputEdits){$at=$coverBrandInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $coverBrandInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique thirteenth-stage cover-brand input forward required'};$coverBrandInputForward=$coverBrandInputForward.Replace($pair[0],$pair[1])}
if($coverBrandInputForward -cne $stage13Source){throw 'Thirteenth-stage cover-brand input forward differs'}
# Stage12 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for opf#1415, choices 1 to 3, the chart label fix and option D)
# admits the export-matches-preview reference export, which differs from the stage-11 input only in its three chart parts (data labels written with wrap="none", choice 2); its helper series names are unchanged.
# It accepts only the current worker, then proves the exact stage-11 worker before the earlier derivations.
$exportFixInputEdits=@(
 ,@("if(`$SourceBytes -ne 124991 -or `$SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'","if(`$SourceBytes -ne 125008 -or `$SourceHash -cne '4dcab5dfa893a5223de20ef7c7ec07a363a00f14cf52916e9b2c16c1859003f1'")
)
$stage11Source=$stage12Source
foreach($pair in $exportFixInputEdits){$at=$stage11Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage11Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique twelfth-stage export-fix input inverse required'};$stage11Source=$stage11Source.Replace($pair[1],$pair[0])}
$stage11Bytes=[Text.Encoding]::UTF8.GetBytes($stage11Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage11Hash=([BitConverter]::ToString($sha.ComputeHash($stage11Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage11Bytes.Length -ne 93931 -or $stage11Hash -cne '5719ddf5ee1fb1218ce4b854ee4e3fe2ed0e133d4085358fa64d9e03db4c8cd8'){throw 'Exact eleventh-stage worker inverse required'}
$exportFixInputForward=$stage11Source
foreach($pair in $exportFixInputEdits){$at=$exportFixInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $exportFixInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique twelfth-stage export-fix input forward required'};$exportFixInputForward=$exportFixInputForward.Replace($pair[0],$pair[1])}
if($exportFixInputForward -cne $stage12Source){throw 'Twelfth-stage export-fix input forward differs'}
# Stage11 (owner-approved 2026-11-24, "Yes, refresh them": the one lock refresh for the layout-sweep fixes, LH-194 to LH-199, and the negative-bar fix)
# admits the layout-sweep reference export, which differs from the stage-10 input only in the agenda, pillars, chart-beside, code, dashboard and team layout-record tags; its helper series names are unchanged.
# It accepts only the stage-11 worker, then proves the exact stage-10 worker before the earlier derivations.
$sweepLayoutInputEdits=@(
 ,@("if(`$SourceBytes -ne 124991 -or `$SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'","if(`$SourceBytes -ne 124991 -or `$SourceHash -cne 'e6d2f88d45672535ac4e42faa7665d31813e52f603205cafac69bf231624b4e1'")
)
$stage10Source=$stage11Source
foreach($pair in $sweepLayoutInputEdits){$at=$stage10Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage10Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique eleventh-stage sweep-layout input inverse required'};$stage10Source=$stage10Source.Replace($pair[1],$pair[0])}
$stage10Bytes=[Text.Encoding]::UTF8.GetBytes($stage10Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage10Hash=([BitConverter]::ToString($sha.ComputeHash($stage10Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage10Bytes.Length -ne 93931 -or $stage10Hash -cne '755740808d1dd28dd5a44e8720cc5d11a06bd89e5a3412a3b7bdb7458e566bad'){throw 'Exact tenth-stage worker inverse required'}
$sweepLayoutInputForward=$stage10Source
foreach($pair in $sweepLayoutInputEdits){$at=$sweepLayoutInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $sweepLayoutInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique eleventh-stage sweep-layout input forward required'};$sweepLayoutInputForward=$sweepLayoutInputForward.Replace($pair[0],$pair[1])}
if($sweepLayoutInputForward -cne $stage11Source){throw 'Eleventh-stage sweep-layout input forward differs'}
# Stage10 (owner-approved 2026-11-23, "keep all three together": re-measure, re-seal and this worker edit for releasing 0.35.1) admits
# the 0.35.1 reference export, which differs from the stage-9 input only in the two-column and three-column layout-record tags (the
# 0.35.1 column layout records); its helper series names are unchanged.
# It accepts only the stage-10 worker, then proves the exact stage-9 worker before the earlier derivations.
$columnLayoutInputEdits=@(
 ,@("if(`$SourceBytes -ne 124993 -or `$SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'","if(`$SourceBytes -ne 124991 -or `$SourceHash -cne '58e87d163fc0fe74765e62d7f8e2d382155a75e81ad425099f352038888c9a80'")
)
$stage9Source=$stage10Source
foreach($pair in $columnLayoutInputEdits){$at=$stage9Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage9Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique tenth-stage column-layout input inverse required'};$stage9Source=$stage9Source.Replace($pair[1],$pair[0])}
$stage9Bytes=[Text.Encoding]::UTF8.GetBytes($stage9Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage9Hash=([BitConverter]::ToString($sha.ComputeHash($stage9Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage9Bytes.Length -ne 93931 -or $stage9Hash -cne 'e0db6af0c1d94948554b0e324ad32dcf6a1f95ff11c8b314b46f0463be6c8018'){throw 'Exact ninth-stage worker inverse required'}
$columnLayoutInputForward=$stage9Source
foreach($pair in $columnLayoutInputEdits){$at=$columnLayoutInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $columnLayoutInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique tenth-stage column-layout input forward required'};$columnLayoutInputForward=$columnLayoutInputForward.Replace($pair[0],$pair[1])}
if($columnLayoutInputForward -cne $stage10Source){throw 'Tenth-stage column-layout input forward differs'}
# Stage9 (owner-approved 2026-11-18, "Yes, for the plan": lock refresh for layout-record changes) admits the 0.35 reference export,
# which differs from the stage-8 input only in layout-record tags, region-derived placeholder names and removed/renamed built-in
# layouts; its helper series names are unchanged.
# It accepts only the stage-9 worker, then proves the exact stage-8 worker before the earlier derivations.
$layoutRecordInputEdits=@(
 ,@("if(`$SourceBytes -ne 129055 -or `$SourceHash -cne '3ec4712d167e889815f22266bd871b8ea2633974689f37ea42a089ae2976c918'","if(`$SourceBytes -ne 124993 -or `$SourceHash -cne 'a274f346d8acda750fb8ada0507038ea6c2e47847ae3a64b176c6c39a3344908'")
)
$stage8Source=$stage9Source
foreach($pair in $layoutRecordInputEdits){$at=$stage8Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage8Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique ninth-stage layout-record input inverse required'};$stage8Source=$stage8Source.Replace($pair[1],$pair[0])}
$stage8Bytes=[Text.Encoding]::UTF8.GetBytes($stage8Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage8Hash=([BitConverter]::ToString($sha.ComputeHash($stage8Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage8Bytes.Length -ne 93931 -or $stage8Hash -cne '3ce6b57ca190a4c0c89b3202eeb11e2685fb2731bfc9a3a206bc3f8b022d8573'){throw 'Exact eighth-stage worker inverse required'}
$layoutRecordInputForward=$stage8Source
foreach($pair in $layoutRecordInputEdits){$at=$layoutRecordInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $layoutRecordInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique ninth-stage layout-record input forward required'};$layoutRecordInputForward=$layoutRecordInputForward.Replace($pair[0],$pair[1])}
if($layoutRecordInputForward -cne $stage9Source){throw 'Ninth-stage layout-record input forward differs'}
# Stage8 (owner-approved 2026-11-13) accepts only the stage-8 worker, which admits the v0.34.0 reference export and its helper series
# names, then proves the exact stage-7 worker before the earlier derivations.
$measuredInputEdits=@(
 @("if(`$SourceBytes -ne 129025 -or `$SourceHash -cne '06c82deb1dbe067d4f097aebe760b8f1dbdcc0e2a74e95b8d1f99eeea2302a83'","if(`$SourceBytes -ne 129055 -or `$SourceHash -cne '3ec4712d167e889815f22266bd871b8ea2633974689f37ea42a089ae2976c918'"),
 @("`$name -cne ('OPF reference '+(`$index-1))","`$name -cne (@('Target 80','Floor -10')[`$index-2])")
)
$stage7Source=$stage8Source
foreach($pair in $measuredInputEdits){$at=$stage7Source.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $stage7Source.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique eighth-stage measured-input inverse required'};$stage7Source=$stage7Source.Replace($pair[1],$pair[0])}
$stage7Bytes=[Text.Encoding]::UTF8.GetBytes($stage7Source)
$sha=[Security.Cryptography.SHA256]::Create();try{$stage7Hash=([BitConverter]::ToString($sha.ComputeHash($stage7Bytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($stage7Bytes.Length -ne 93922 -or $stage7Hash -cne '21fad1db47a4194431f8750f4f117df33f718c93782eca415b3de0f6e7fca255'){throw 'Exact seventh-stage worker inverse required'}
$measuredInputForward=$stage7Source
foreach($pair in $measuredInputEdits){$at=$measuredInputForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $measuredInputForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique eighth-stage measured-input forward required'};$measuredInputForward=$measuredInputForward.Replace($pair[0],$pair[1])}
if($measuredInputForward -cne $stage8Source){throw 'Eighth-stage measured-input forward differs'}
# Stage7 proves the exact prior stage before any startup extraction.
$workerRootEdits=@(
 @("`$fixed=Join-Path `$outputRoot ('reference-name-'+`$Phase+'.pptx')","`$fixed=Join-Path `$root ('reference-name-'+`$Phase+'.pptx')"),
 @("Join-Path `$outputRoot 'reference-name-before.pptx'","Join-Path `$root 'reference-name-before.pptx'"),
 @("Join-Path `$outputRoot 'reference-name-reopened.pptx'","Join-Path `$root 'reference-name-reopened.pptx'")
)
$snapshotSource=$stage7Source
foreach($pair in $workerRootEdits){$at=$snapshotSource.IndexOf($pair[1],[StringComparison]::Ordinal);if($at -lt 0 -or $snapshotSource.LastIndexOf($pair[1],[StringComparison]::Ordinal) -ne $at){throw 'Unique seventh-stage worker-root inverse required'};$snapshotSource=$snapshotSource.Replace($pair[1],$pair[0])}
$snapshotBytes=[Text.Encoding]::UTF8.GetBytes($snapshotSource)
$sha=[Security.Cryptography.SHA256]::Create();try{$snapshotHash=([BitConverter]::ToString($sha.ComputeHash($snapshotBytes))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($snapshotBytes.Length -ne 93940 -or $snapshotHash -cne '1cb61400327a06df95a03562e524c9fe4487375efd86a21dd49494b9db773870'){throw 'Exact sixth-stage worker inverse required'}
$workerRootForward=$snapshotSource
foreach($pair in $workerRootEdits){$at=$workerRootForward.IndexOf($pair[0],[StringComparison]::Ordinal);if($at -lt 0 -or $workerRootForward.LastIndexOf($pair[0],[StringComparison]::Ordinal) -ne $at){throw 'Unique seventh-stage worker-root forward required'};$workerRootForward=$workerRootForward.Replace($pair[0],$pair[1])}
if($workerRootForward -cne $stage7Source){throw 'Seventh-stage worker-root forward differs'}
$oldSource=$snapshotSource.Replace('$script:referenceNameModeEnabled','$script:referenceNameEdit')
$sha=[Security.Cryptography.SHA256]::Create();try{$oldHash=([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($oldSource)))).Replace('-','').ToLowerInvariant()}finally{$sha.Dispose()}
if($oldHash -cne '4fc89960c8b1e777d7ccc5d9f8f54e9f9dddb9ca1ca864b4bb9cf9ac881ff6fa'){throw 'Old whole-worker inverse differs'}
function New-StartupScript([string]$Text,[string]$StateName,[string]$Path){
 $tokens=$null;$errors=$null;$ast=[Management.Automation.Language.Parser]::ParseInput($Text,[ref]$tokens,[ref]$errors);if($errors.Count){throw 'Actual startup source did not parse'}
 $statements=@($ast.EndBlock.Statements);$matches=@(for($i=1;$i -lt $statements.Count;$i++){if($statements[$i].Extent.Text.StartsWith('if($ReferenceNameEdit -or $null -ne $request.PSObject.Properties[''referenceNameEdit''])',[StringComparison]::Ordinal)){$i}})
 if($matches.Count -ne 1 -or $statements[$matches[0]-1] -isnot [Management.Automation.Language.AssignmentStatementAst] -or $statements[$matches[0]-1].Left.Extent.Text -cne ('$script:'+$StateName)){throw 'Exact adjacent real startup initializer/IF required'}
 $definitions=@(foreach($name in @('Test-Integer','Require-Property','Assert-String','Assert-LiteralSeriesName','Assert-FurnitureReferenceNameAction','Assert-FurnitureReferenceNameMode','Read-AndValidateActionPlan')){$found=@($ast.FindAll({param($n)$n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -ceq $name},$true));if($found.Count -ne 1){throw 'Exact pure startup helper missing/duplicate'};$found[0].Extent.Text})
 $setup=@'
$ErrorActionPreference='Stop'
$request=Get-Content -LiteralPath (Join-Path $OutputDirectory 'request.json') -Raw -Encoding UTF8|ConvertFrom-Json
$sourceHash=$request.source.sha256;$sourceSnapshot=$InputPresentation
$actions=Read-AndValidateActionPlan (Join-Path $OutputDirectory 'plan.json')
'@
 $result='[pscustomobject]@{publicSwitch=[bool]$ReferenceNameEdit;internalEnabled=$script:'+ $StateName +'}'
 # Only the actual ParamBlock, closed pure validators and two exact statements.
 # No worker entrypoint, full bootstrap, factory, process query, observer or COM.
 $scriptText=@($ast.ParamBlock.Extent.Text,($definitions -join "`n"),$setup,$statements[$matches[0]-1].Extent.Text,$statements[$matches[0]].Extent.Text,$result)-join "`n"
 [IO.File]::WriteAllText($Path,$scriptText,[Text.UTF8Encoding]::new($false))
}
$newPath=Join-Path $root 'actual-new-startup.ps1';$oldPath=Join-Path $root 'actual-old-startup.ps1'
New-StartupScript $source 'referenceNameModeEnabled' $newPath;New-StartupScript $oldSource 'referenceNameEdit' $oldPath
# This is a synthetic length fixture, NOT the genuine sealed PPTX. Earlier full
# hash/bootstrap checks are deliberately not executed or claimed in this test.
$inputPath=Join-Path $root 'synthetic-length-fixture.pptx';[IO.File]::WriteAllBytes($inputPath,[Array]::CreateInstance([byte],164989));$inputHash=(Get-FileHash -LiteralPath $inputPath -Algorithm SHA256).Hash.ToLowerInvariant()
$sourceHash='5a51381b4084c70d21164b634a10f5bf9b495e7be965de2427942e73b6a67b89';if($inputHash -ceq $sourceHash){throw 'Synthetic input must not impersonate the sealed archive'}
$plan=@([pscustomobject]@{op='set-chart-series-name';slideIndex=1;chartName='OPF chart 1';seriesIndex=1;expectedName='Actual';newName='Actual edited'});ConvertTo-Json -InputObject $plan -Depth 8|Set-Content -LiteralPath (Join-Path $root 'plan.json') -Encoding UTF8
$rows=@()
foreach($mode in @('valid','old-collision','disabled','missing-switch','missing-request','false-request','nonboolean-request','wrong-source')){
 $request=[ordered]@{source=[ordered]@{sha256=$sourceHash}};$startupArguments=@{OutputDirectory=$root;InputPresentation=$inputPath;Worker=$true};$selected=$newPath
 if($mode -cnotin @('disabled','missing-request')){$request.referenceNameEdit=$true}
 if($mode -cnotin @('disabled','missing-switch')){$startupArguments.ReferenceNameEdit=$true}
 if($mode -ceq 'old-collision'){$selected=$oldPath};if($mode -ceq 'false-request'){$request.referenceNameEdit=$false};if($mode -ceq 'nonboolean-request'){$request.referenceNameEdit='true'};if($mode -ceq 'wrong-source'){$request.source.sha256='0'*64}
 $request|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $root 'request.json') -Encoding UTF8
 $caught=$null;$value=$null;try{$value=& $selected @startupArguments}catch{$caught=$_.Exception.Message}
 $positive=$mode -cin @('valid','disabled')
 if($positive){$enabled=$mode -ceq 'valid';if($null -ne $caught -or $null -eq $value -or $value.publicSwitch -isnot [bool] -or $value.internalEnabled -isnot [bool] -or $value.publicSwitch -ne $enabled -or $value.internalEnabled -ne $enabled){throw "Actual startup handshake differs: $mode : $caught"}}else{
  $expected=if($mode -ceq 'wrong-source'){'Exact sealed reference-name source and one plan required'}else{'Reference-name switch differs from its snapshotted request'}
  if($caught -cne $expected){throw "Actual startup refusal differs: $mode : $caught"}
 }
 $rows+=@([ordered]@{scenario=$mode;passed=$true;publicSwitch=if($null -eq $value){$null}else{$value.publicSwitch};internalEnabled=if($null -eq $value){$null}else{$value.internalEnabled};refusal=$caught})
}
if((Get-FileHash -LiteralPath $ScriptPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $before -or (Get-FileHash -LiteralPath $inputPath -Algorithm SHA256).Hash.ToLowerInvariant() -cne $inputHash){throw 'Startup controls mutated source/input bytes'}
[ordered]@{schemaVersion=1;powerShellEdition=$PSVersionTable.PSEdition;powerShellVersion=$PSVersionTable.PSVersion.ToString();scope='Actual ParamBlock and two exact pre-COM startup statements only';earlierFullSourceBootstrapExercised=$false;syntheticLengthFixture=$true;genuineArchive=$false;officeConstructed=$false;processQueries=0;observerIO=0;workerSha256=$before;oldInverseSha256=$oldHash;titleEndMarkInputDerivation=[ordered]@{edits=$titleEndMarkInputEdits.Count;workerBytes=(Get-Item -LiteralPath $ScriptPath).Length;inverseBytes=$stage28Bytes.Length;inverseSha256=$stage28Hash;forwardExact=($titleEndMarkInputForward -ceq $source)};hiddenLabelInputDerivation=[ordered]@{edits=$hiddenLabelInputEdits.Count;workerBytes=$stage28Bytes.Length;inverseBytes=$stage27Bytes.Length;inverseSha256=$stage27Hash;forwardExact=($hiddenLabelInputForward -ceq $stage28Source)};boardLayoutInputDerivation=[ordered]@{edits=$boardLayoutInputEdits.Count;workerBytes=$stage27Bytes.Length;inverseBytes=$stage26Bytes.Length;inverseSha256=$stage26Hash;forwardExact=($boardLayoutInputForward -ceq $stage27Source)};listDiagramInputDerivation=[ordered]@{edits=$listDiagramInputEdits.Count;workerBytes=$stage26Bytes.Length;inverseBytes=$stage25Bytes.Length;inverseSha256=$stage25Hash;forwardExact=($listDiagramInputForward -ceq $stage26Source)};lightCardInputDerivation=[ordered]@{edits=$lightCardInputEdits.Count;workerBytes=$stage25Bytes.Length;inverseBytes=$stage24Bytes.Length;inverseSha256=$stage24Hash;forwardExact=($lightCardInputForward -ceq $stage25Source)};backgroundStyleInputDerivation=[ordered]@{edits=$backgroundStyleInputEdits.Count;workerBytes=$stage24Bytes.Length;inverseBytes=$stage23Bytes.Length;inverseSha256=$stage23Hash;forwardExact=($backgroundStyleInputForward -ceq $stage24Source)};columnGapInputDerivation=[ordered]@{edits=$columnGapInputEdits.Count;workerBytes=$stage23Bytes.Length;inverseBytes=$stage22Bytes.Length;inverseSha256=$stage22Hash;forwardExact=($columnGapInputForward -ceq $stage23Source)};themeFontInputDerivation=[ordered]@{edits=$themeFontInputEdits.Count;workerBytes=$stage22Bytes.Length;inverseBytes=$stage21Bytes.Length;inverseSha256=$stage21Hash;forwardExact=($themeFontInputForward -ceq $stage22Source)};titleKeysInputDerivation=[ordered]@{edits=$titleKeysInputEdits.Count;workerBytes=$stage21Bytes.Length;inverseBytes=$stage20Bytes.Length;inverseSha256=$stage20Hash;forwardExact=($titleKeysInputForward -ceq $stage21Source)};layoutInputDerivation=[ordered]@{edits=$layoutInputEdits.Count;workerBytes=$stage20Bytes.Length;inverseBytes=$stage19Bytes.Length;inverseSha256=$stage19Hash;forwardExact=($layoutInputForward -ceq $stage20Source)};anchorInputDerivation=[ordered]@{edits=$anchorInputEdits.Count;workerBytes=$stage19Bytes.Length;inverseBytes=$stage18Bytes.Length;inverseSha256=$stage18Hash;forwardExact=($anchorInputForward -ceq $stage19Source)};alignInputDerivation=[ordered]@{edits=$alignInputEdits.Count;workerBytes=$stage18Bytes.Length;inverseBytes=$stage17Bytes.Length;inverseSha256=$stage17Hash;forwardExact=($alignInputForward -ceq $stage18Source)};surfaceInputDerivation=[ordered]@{edits=$surfaceInputEdits.Count;workerBytes=$stage17Bytes.Length;inverseBytes=$stage16Bytes.Length;inverseSha256=$stage16Hash;forwardExact=($surfaceInputForward -ceq $stage17Source)};wave1ThemeInputDerivation=[ordered]@{edits=$wave1ThemeInputEdits.Count;workerBytes=$stage16Bytes.Length;inverseBytes=$stage15Bytes.Length;inverseSha256=$stage15Hash;forwardExact=($wave1ThemeInputForward -ceq $stage16Source)};secondTreatmentInputDerivation=[ordered]@{edits=$secondTreatmentInputEdits.Count;workerBytes=$stage15Bytes.Length;inverseBytes=$stage14Bytes.Length;inverseSha256=$stage14Hash;forwardExact=($secondTreatmentInputForward -ceq $stage15Source)};reworkedSchemeInputDerivation=[ordered]@{edits=$reworkedSchemeInputEdits.Count;workerBytes=$stage14Bytes.Length;inverseBytes=$stage13Bytes.Length;inverseSha256=$stage13Hash;forwardExact=($reworkedSchemeInputForward -ceq $stage14Source)};coverBrandInputDerivation=[ordered]@{edits=$coverBrandInputEdits.Count;workerBytes=$stage13Bytes.Length;inverseBytes=$stage12Bytes.Length;inverseSha256=$stage12Hash;forwardExact=($coverBrandInputForward -ceq $stage13Source)};exportFixInputDerivation=[ordered]@{edits=$exportFixInputEdits.Count;workerBytes=$stage12Bytes.Length;inverseBytes=$stage11Bytes.Length;inverseSha256=$stage11Hash;forwardExact=($exportFixInputForward -ceq $stage12Source)};sweepLayoutInputDerivation=[ordered]@{edits=$sweepLayoutInputEdits.Count;workerBytes=$stage11Bytes.Length;inverseBytes=$stage10Bytes.Length;inverseSha256=$stage10Hash;forwardExact=($sweepLayoutInputForward -ceq $stage11Source)};columnLayoutInputDerivation=[ordered]@{edits=$columnLayoutInputEdits.Count;workerBytes=$stage10Bytes.Length;inverseBytes=$stage9Bytes.Length;inverseSha256=$stage9Hash;forwardExact=($columnLayoutInputForward -ceq $stage10Source)};layoutRecordInputDerivation=[ordered]@{edits=$layoutRecordInputEdits.Count;workerBytes=$stage9Bytes.Length;inverseBytes=$stage8Bytes.Length;inverseSha256=$stage8Hash;forwardExact=($layoutRecordInputForward -ceq $stage9Source)};measuredInputDerivation=[ordered]@{edits=$measuredInputEdits.Count;workerBytes=$stage8Bytes.Length;inverseBytes=$stage7Bytes.Length;inverseSha256=$stage7Hash;forwardExact=($measuredInputForward -ceq $stage8Source)};workerRootDerivation=[ordered]@{edits=$workerRootEdits.Count;workerBytes=$stage7Bytes.Length;inverseBytes=$snapshotBytes.Length;inverseSha256=$snapshotHash;forwardExact=($workerRootForward -ceq $stage7Source)};cases=$rows}|ConvertTo-Json -Depth 12|Set-Content -LiteralPath $ReportPath -Encoding UTF8
