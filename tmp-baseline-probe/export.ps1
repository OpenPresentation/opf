param([string]$Dir)
$ErrorActionPreference='Stop'
$app=New-Object -ComObject PowerPoint.Application
$had=$app.Presentations.Count
$p=$app.Presentations.Open((Join-Path $Dir 'probe.pptx'),-1,0,0)
$out=Join-Path $Dir 'png'; New-Item -ItemType Directory -Force $out | Out-Null
"build $($app.Version).$($app.Build)"
# the first pass makes PowerPoint fetch its cloud fonts, the second one draws with them
foreach($s in $p.Slides){$s.Export((Join-Path $out "$($s.SlideIndex).png"),'PNG',960,540)}
Start-Sleep 20
foreach($s in $p.Slides){$s.Export((Join-Path $out "$($s.SlideIndex).png"),'PNG',3840,2160)}
$p.Close()
if($had -eq 0 -and $app.Presentations.Count -eq 0){$app.Quit()}
