# 1. Variants d, e and k: flip, save, reopen; and the master route. 2. PowerPoint's own new chart types, flipped, saved and reopened.
param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT, EXCEL -ErrorAction SilentlyContinue) { throw "PowerPoint or Excel is already open; nothing was done." }
New-Item -ItemType Directory -Force "$Out\png" | Out-Null; $notes = @("run")
$other = "1B1033","FFFFFF","5A1A3C","F3E3D3","C2410C","0E7490","7C3AED","65A30D","BE123C","B45309"
function Rgb($h) { [Convert]::ToInt32($h.Substring(4,2) + $h.Substring(2,2) + $h.Substring(0,2), 16) }
function Shoot($p, $deck, $state) { foreach ($s in $p.Slides) { if ($s.SlideIndex -le 2) { $s.Export(("$Out\png\{0}-s{1:D2}-{2}.png" -f $deck, $s.SlideIndex, $state), "PNG", 1280, 720) } } }
$app = New-Object -ComObject PowerPoint.Application
try {
  $app.Visible = -1
  foreach ($v in "d-no-color-style-tx1", "e-tx1-style-tx1", "k-e-plus-lines-fills") { $p = $null
    try {
      Copy-Item "$Out\..\kit3\$v.pptx" "$Out\$v.pptx" -Force
      $p = $app.Presentations.Open("$Out\$v.pptx", 0, 0, -1); foreach ($s in $p.Slides) { $s.BackgroundStyle = 4 }; $p.Save(); $p.Close(); $p = $null
      $p = $app.Presentations.Open("$Out\$v.pptx", 0, 0, -1); Shoot $p $v "reopened4"; foreach ($s in $p.Slides) { $s.BackgroundStyle = 1 }; Shoot $p $v "back1"; $p.Saved = -1; $p.Close(); $p = $null
      $p = $app.Presentations.Open("$Out\..\kit3\$v.pptx", -1, 0, -1); $p.SlideMaster.BackgroundStyle = 4; Shoot $p $v "master4"
    } catch { $notes += "${v}: $($_.Exception.Message)" } finally { if ($p) { $p.Saved = -1; $p.Close() } } }
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540; $n = 0
  foreach ($t in @(119, "waterfall"), @(117, "treemap")) {
    try {
      $n++; $s = $p.Slides.Add($n, 12); $c = $s.Shapes.AddChart2(-1, $t[0], 60, 40, 840, 460, -1); Start-Sleep -Milliseconds 1500
      try { $wb = $c.Chart.ChartData.Workbook; if (-not $wb) { $c.Chart.ChartData.Activate(); $wb = $c.Chart.ChartData.Workbook }; $wb.Close() } catch { $notes += "$($t[1]) workbook: $($_.Exception.Message)" }
    } catch { $notes += "$($t[1]) add: $($_.Exception.Message)" } }
  $p.SaveAs("$Out\native.pptx"); Shoot $p "native" "0"
  foreach ($style in 1..4) { foreach ($s in $p.Slides) { $s.BackgroundStyle = $style }; Shoot $p "native" "$style" }
  $p.SaveCopyAs("$Out\native-style4.pptx")
  $c = $p.SlideMaster.Theme.ThemeColorScheme; for ($i = 1; $i -le 10; $i++) { $c.Colors($i).RGB = Rgb $other[$i - 1] }; foreach ($s in $p.Slides) { $s.BackgroundStyle = 1 }; Shoot $p "native" "other"
  $p.Saved = -1; $p.Close()
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app); [GC]::Collect(); [GC]::WaitForPendingFinalizers() }
$notes | Set-Content "$Out\notes.txt"; $notes
