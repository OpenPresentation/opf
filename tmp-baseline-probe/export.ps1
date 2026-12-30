param([string]$Dir)
$ErrorActionPreference='Stop'
$app=New-Object -ComObject PowerPoint.Application
$out=Join-Path $Dir 'ppt'; New-Item -ItemType Directory -Force $out | Out-Null
"build $($app.Version).$($app.Build)"
foreach($f in Get-ChildItem $Dir -Filter *.pptx){
 $p=$app.Presentations.Open($f.FullName,-1,0,0)
 $w=([string]$p.Slides.Count).Length
 foreach($s in $p.Slides){$s.Export((Join-Path $out 'warm.png'),'PNG',960,540)}
 Start-Sleep 3
 foreach($s in $p.Slides){$s.Export((Join-Path $out ("{0}-{1}.png" -f $f.BaseName,([string]$s.SlideIndex).PadLeft($w,'0'))),'PNG',1920,1080)}
 $p.Close(); "$($f.Name) ok"
}
Remove-Item (Join-Path $out 'warm.png')
if($app.Presentations.Count -eq 0){$app.Quit()}
