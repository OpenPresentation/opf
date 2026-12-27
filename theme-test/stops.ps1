# Which class name links a gradient stop to the theme? Also: what SVG does PowerPoint write itself? Usage: stops.ps1 -Out <folder>
param([Parameter(Mandatory)][string]$Out)
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open; nothing was done." }
New-Item -ItemType Directory -Force $Out | Out-Null
$notes = @("run"); $app = New-Object -ComObject PowerPoint.Application
try {
  $app.Visible = -1
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540
  $s = $p.Slides.Add(1, 12); [void]$s.Shapes.AddPicture((Join-Path $PSScriptRoot "stops\stops.svg"), 0, -1, 0, 0, 960, 540)
  $s = $p.Slides.Add(2, 12)
  $r = $s.Shapes.AddShape(1, 50, 50, 300, 200); $r.Fill.TwoColorGradient(1, 1); $r.Fill.GradientStops(1).Color.ObjectThemeColor = 5; $r.Fill.GradientStops(2).Color.ObjectThemeColor = 14
  $r.Fill.GradientStops(2).Transparency = 0.5
  $q = $s.Shapes.AddShape(1, 400, 50, 300, 200); $q.Fill.ForeColor.ObjectThemeColor = 5; $q.Fill.Transparency = 0.5
  foreach ($format in 6, 7, 8) { foreach ($x in 1, 2) { try { $s.Shapes($x).Export((Join-Path $Out "shape$x-format$format.svg"), $format) } catch { $notes += "export $format shape ${x}: $($_.Exception.Message)" } } }
  try { $s.Export((Join-Path $Out "slide.svg"), "SVG") } catch { $notes += "slide svg: $($_.Exception.Message)" }
  $p.Slides(1).Export((Join-Path $Out "stops-before.png"), "PNG", 1280, 720)
  $p.SlideMaster.Theme.ThemeColorScheme.Colors(5).RGB = 255
  $p.Slides(1).Export((Join-Path $Out "stops-after.png"), "PNG", 1280, 720)
  $p.Saved = -1; $p.Close()
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
$notes | Set-Content (Join-Path $Out "notes.txt"); $notes
