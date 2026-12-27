# Inserts every SVG of a folder, exports the slide, turns the picture into shapes (the ribbon's "Convert to Shape"),
# exports it again and saves the deck of shapes. Usage: shapes.ps1 -From <svg folder> -Out <result folder>
param([Parameter(Mandatory)][string]$From, [Parameter(Mandatory)][string]$Out, [string]$Ground = "F8F7FA")
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open. Someone may be using it; nothing was done." }
foreach ($d in "picture", "shapes") { New-Item -ItemType Directory -Force (Join-Path $Out $d) | Out-Null }
$rows = @(); $app = New-Object -ComObject PowerPoint.Application
(Get-Process POWERPNT).Id | Set-Content (Join-Path $Out "powerpoint.pid")
try {
  $app.Visible = -1
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540
  foreach ($f in Get-ChildItem $From -Filter *.svg | Sort-Object Name) {
    $id = $f.BaseName; $note = ""
    $s = $p.Slides.Add($p.Slides.Count + 1, 12); $s.FollowMasterBackground = 0; $s.Background.Fill.Solid()
    $s.Background.Fill.ForeColor.RGB = [Convert]::ToInt32($Ground.Substring(4,2) + $Ground.Substring(2,2) + $Ground.Substring(0,2), 16)
    $pic = $s.Shapes.AddPicture($f.FullName, 0, -1, 0, 0)
    $pic.LockAspectRatio = -1; $k = [Math]::Min(960 / $pic.Width, 540 / $pic.Height); $pic.Width = $pic.Width * $k
    $pic.Left = (960 - $pic.Width) / 2; $pic.Top = (540 - $pic.Height) / 2
    $s.Export((Join-Path $Out "picture\$id.png"), "PNG", 1920, 1080)
    try {
      $app.ActiveWindow.View.GotoSlide($s.SlideIndex); $pic.Select(); $app.CommandBars.ExecuteMso("SVGEdit")
      for ($t = 0; $t -lt 60 -and $s.Shapes.Item(1).Type -eq 28; $t++) { Start-Sleep -Milliseconds 250 }
      if ($s.Shapes.Item(1).Type -eq 28) { $note = "not converted" }
    } catch { $note = $_.Exception.Message }
    $s.Export((Join-Path $Out "shapes\$id.png"), "PNG", 1920, 1080)
    $rows += [pscustomobject]@{ id = $id; top = $s.Shapes.Count; note = $note }
  }
  $p.SaveAs((Join-Path $Out "shapes.pptx")); $p.Close()
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
ConvertTo-Json @($rows) | Set-Content (Join-Path $Out "result.json")
"$($rows.Count) drawings, problems: $(@($rows | Where-Object note).Count)"
