# Opens three PowerPoint files without a window, draws every slide, turns two models and draws them again, saves a copy, makes a video.
$ErrorActionPreference = 'Continue'
$here = $PSScriptRoot; $out = Join-Path $here 'out'; New-Item -ItemType Directory -Force $out | Out-Null
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
function Variant($name, $edit) {
  $to = Join-Path $here "$name.pptx"; Copy-Item (Join-Path $here 'a.pptx') $to -Force
  $zip = [IO.Compression.ZipFile]::Open($to, 'Update')
  foreach ($entry in @($zip.Entries | Where-Object { $_.FullName -match '^ppt/slides/slide\d+\.xml$' })) {
    $full = $entry.FullName; $reader = New-Object IO.StreamReader($entry.Open(), [Text.UTF8Encoding]::new($false)); $text = $reader.ReadToEnd(); $reader.Close()
    $entry.Delete(); $writer = New-Object IO.StreamWriter($zip.CreateEntry($full).Open(), [Text.UTF8Encoding]::new($false)); $writer.Write((& $edit $text)); $writer.Close()
  }
  $zip.Dispose()
}
Variant 'b' { param($t) $t -replace 'fov="\d+"', 'fov="1560000"' }
Variant 'c' { param($t) ($t -replace 'fov="\d+"', 'fov="1560000"').Replace('<am3d:winViewport/>', '<am3d:objViewport viewportSz="6858000"/>') }
$app = New-Object -ComObject PowerPoint.Application; $log = @("PowerPoint $($app.Version) build $($app.Build); open files before: $($app.Presentations.Count)")
$others = $app.Presentations.Count
foreach ($name in 'a', 'b', 'c') {
  try {
    $deck = $app.Presentations.Open((Join-Path $here "$name.pptx"), 0, 0, 0); $log += "== $name, slides $($deck.Slides.Count)"
    foreach ($slide in $deck.Slides) {
      $slide.Export((Join-Path $out "$name-$($slide.SlideIndex).png"), 'PNG', 1280, 720)
      $log += "slide $($slide.SlideIndex): transition $($slide.SlideShowTransition.EntryEffect), length $($slide.SlideShowTransition.Duration), effects $($slide.TimeLine.MainSequence.Count)"
      foreach ($effect in $slide.TimeLine.MainSequence) { $log += "  effect $($effect.EffectType) on '$($effect.Shape.Name)' trigger $($effect.Timing.TriggerType) length $($effect.Timing.Duration)" }
      foreach ($shape in $slide.Shapes) { if ($shape.Type -eq 30) { $m = $shape.Model3D
        $log += "  model '$($shape.Name)' autofit $($m.AutoFit) fov $($m.FieldOfView) rot $($m.RotationX) $($m.RotationY) $($m.RotationZ) cam $($m.CameraPositionZ) box $($shape.Left) $($shape.Top) $($shape.Width) $($shape.Height)"
        if ($slide.SlideIndex -in 2, 6) { $m.IncrementRotationY(25); $slide.Export((Join-Path $out "$name-$($slide.SlideIndex)-turned.png"), 'PNG', 1280, 720)
          $log += "  after turning: autofit $($m.AutoFit) fov $($m.FieldOfView) rot $($m.RotationX) $($m.RotationY) cam $($m.CameraPositionZ) box $($shape.Left) $($shape.Top) $($shape.Width) $($shape.Height)" } } }
    }
    $deck.SaveCopyAs((Join-Path $out "$name-saved.pptx")); $deck.Saved = -1; $deck.Close()
  } catch { $log += "FAILED $name : $($_.Exception.Message)" }
}
try {
  $deck = $app.Presentations.Open((Join-Path $here 'a.pptx'), -1, 0, 0); $deck.CreateVideo((Join-Path $out 'a.mp4'), $true, 2, 720, 30, 85)
  $until = (Get-Date).AddMinutes(6); while ($deck.CreateVideoStatus -in 1, 2 -and (Get-Date) -lt $until) { Start-Sleep 2 }
  $log += "video status $($deck.CreateVideoStatus) (3 = done)"; $deck.Saved = -1; $deck.Close()
} catch { $log += "FAILED video: $($_.Exception.Message)" }
if ($others -eq 0 -and $app.Presentations.Count -eq 0) { $app.Quit() }
$log | Set-Content (Join-Path $out 'log.txt') -Encoding utf8; $log
