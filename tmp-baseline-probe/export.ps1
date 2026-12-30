param([string]$Dir)
$ErrorActionPreference='Stop'
$app=New-Object -ComObject PowerPoint.Application
$out=Join-Path $Dir 'ppt2'; New-Item -ItemType Directory -Force $out | Out-Null
"build $($app.Version).$($app.Build)"
foreach($f in Get-ChildItem $Dir -Filter *.pptx){
 $p=$app.Presentations.Open($f.FullName,-1,0,0)
 $p.SaveCopyAs((Join-Path $out $f.BaseName),18)
 $d=Join-Path $out $f.BaseName
 for($i=0;$i -lt 60 -and @(Get-ChildItem $d -Filter *.png -ErrorAction SilentlyContinue).Count -lt $p.Slides.Count;$i++){Start-Sleep 1}
 "$($f.Name) $($p.Slides.Count) slides, $(@(Get-ChildItem $d -Filter *.png).Count) pictures"
 $p.Close()
}
if($app.Presentations.Count -eq 0){$app.Quit()}
