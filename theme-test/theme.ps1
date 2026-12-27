# How drawings follow PowerPoint's four background colors and a change of color scheme. Usage: theme.ps1 -Out <folder>
param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open; nothing was done." }
New-Item -ItemType Directory -Force $Out | Out-Null
$notes = @(); $app = New-Object -ComObject PowerPoint.Application
function Rgb($h) { [Convert]::ToInt32($h.Substring(4,2) + $h.Substring(2,2) + $h.Substring(0,2), 16) }
function Studio($p) { $c = $p.SlideMaster.Theme.ThemeColorScheme; $c.Colors(1).RGB = Rgb "29343C"; $c.Colors(2).RGB = Rgb "F8F5EF"; $c.Colors(3).RGB = Rgb "1B3948"; $c.Colors(4).RGB = Rgb "ECE6DA"; $c.Colors(5).RGB = Rgb "046B56" }
try {
  $app.Visible = -1
  # 1. Native shapes with theme colors: every background style, then another color scheme.
  Copy-Item (Join-Path $PSScriptRoot "native.pptx") (Join-Path $Out "native.pptx") -Force
  $p = $app.Presentations.Open((Join-Path $Out "native.pptx"), 0, 0, -1)
  foreach ($scheme in "vibes", "studio") {
    if ($scheme -eq "studio") { Studio $p }
    foreach ($style in 1..4) { foreach ($s in $p.Slides) {
      try { $s.BackgroundStyle = $style } catch { $notes += "style $style slide $($s.SlideIndex): $($_.Exception.Message)" }
      $s.Export((Join-Path $Out "native-$scheme-$style-$($s.SlideIndex).png"), "PNG", 640, 360) } }
  }
  $i = 0; foreach ($s in $p.Slides) { $i++; $s.BackgroundStyle = (($i - 1) % 4) + 1 }
  $p.Save(); $p.Close()
  # 2. Graphics: plain, with PowerPoint's theme classes, and one that PowerPoint colors itself.
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540
  $c = $p.SlideMaster.Theme.ThemeColorScheme; $c.Colors(1).RGB = Rgb "302E37"; $c.Colors(2).RGB = Rgb "F8F7FA"; $c.Colors(3).RGB = Rgb "383449"; $c.Colors(4).RGB = Rgb "EBE9F1"; $c.Colors(5).RGB = Rgb "4720CF"
  foreach ($n in "a-plain", "b-classes", "c-classes-v1", "a-plain") { $s = $p.Slides.Add($p.Slides.Count + 1, 12); [void]$s.Shapes.AddPicture((Join-Path $PSScriptRoot "$n.svg"), 0, -1, 0, 0, 960, 540) }
  try { $g = $p.Slides(4).Shapes(1); $g.Fill.ForeColor.ObjectThemeColor = 5; $g.Line.ForeColor.ObjectThemeColor = 13 } catch { $notes += "coloring: $($_.Exception.Message)" }
  $p.SaveAs((Join-Path $Out "graphics-1.pptx"))
  foreach ($s in $p.Slides) { $s.Export((Join-Path $Out "graphics-vibes-$($s.SlideIndex).png"), "PNG", 640, 360) }
  Studio $p
  foreach ($s in $p.Slides) { $s.BackgroundStyle = 4 }
  foreach ($s in $p.Slides) { $s.Export((Join-Path $Out "graphics-studio-$($s.SlideIndex).png"), "PNG", 640, 360) }
  $p.SaveAs((Join-Path $Out "graphics-2.pptx")); $p.Close()
  $p = $app.Presentations.Open((Join-Path $Out "graphics-2.pptx"), 0, 0, -1)
  foreach ($s in $p.Slides) { $s.Export((Join-Path $Out "graphics-reopened-$($s.SlideIndex).png"), "PNG", 640, 360) }
  # 3. Do the classes become theme colors in shapes?
  foreach ($s in $p.Slides) {
    $app.ActiveWindow.View.GotoSlide($s.SlideIndex); $s.Shapes(1).Select(); $app.CommandBars.ExecuteMso("SVGEdit")
    for ($t = 0; $t -lt 60 -and $s.Shapes(1).Type -eq 28; $t++) { Start-Sleep -Milliseconds 250 }
  }
  $p.SaveAs((Join-Path $Out "graphics-3-shapes.pptx")); $p.Close()
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
$notes | Set-Content (Join-Path $Out "notes.txt"); "done, notes: $($notes.Count)"
