# Opens final.pptx without a window, draws every slide, writes a video. Quits PowerPoint only if it was not running before.
$ErrorActionPreference = 'Continue'
$here = $PSScriptRoot; $out = Join-Path $here 'out'; New-Item -ItemType Directory -Force $out | Out-Null
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { 'PowerPoint is in use; nothing was opened'; exit 3 }
$app = New-Object -ComObject PowerPoint.Application; $log = @("PowerPoint $($app.Version) build $($app.Build)")
try {
  $deck = $app.Presentations.Open((Join-Path $here 'final.pptx'), -1, 0, 0); $log += "slides $($deck.Slides.Count)"
  foreach ($slide in $deck.Slides) {
    $slide.Export((Join-Path $out "$($slide.SlideIndex).png"), 'PNG', 1280, 720)
    $log += "slide $($slide.SlideIndex): transition $($slide.SlideShowTransition.EntryEffect), effects $($slide.TimeLine.MainSequence.Count), models $(@($slide.Shapes | Where-Object { $_.Type -eq 30 }).Count)"
  }
  $deck.CreateVideo((Join-Path $out 'final.mp4'), $true, 2, 480, 30, 85)
  $until = (Get-Date).AddMinutes(6); while ($deck.CreateVideoStatus -in 1, 2 -and (Get-Date) -lt $until) { Start-Sleep 2 }
  $log += "video status $($deck.CreateVideoStatus) (3 = done)"; $deck.Saved = -1; $deck.Close()
} catch { $log += "FAILED: $($_.Exception.Message)" }
if ($app.Presentations.Count -eq 0) { $app.Quit() }
$log | Set-Content (Join-Path $out 'log.txt') -Encoding utf8; $log
