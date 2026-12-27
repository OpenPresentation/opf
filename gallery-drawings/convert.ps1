# Tries to turn six drawings into editable shapes, in a new presentation that is never saved.
param([string]$Out = "C:\opf-work\gallery-drawings")
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open. Someone may be using it; nothing was done." }
$dir = Join-Path $Out "converted"; New-Item -ItemType Directory -Force $dir | Out-Null
$ids = "glass-steps", "line-globe", "dot-globe", "soft-folds-dark", "wave-lines-dark", "sheet-frame"
$list = Get-Content (Join-Path $PSScriptRoot "list.json") -Raw | ConvertFrom-Json
function Get-ShapeCount($shapes) { $n = 0; foreach ($x in $shapes) { if ($x.Type -eq 6) { $n += $x.GroupItems.Count } else { $n++ } }; $n }
$rows = @(); $app = New-Object -ComObject PowerPoint.Application
# So the caller can end exactly this process if a dialog blocks it.
(Get-Process POWERPNT).Id | Set-Content (Join-Path $Out "convert.pid")
try {
  $app.Visible = -1
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540
  foreach ($id in $ids) {
    $i = $list | Where-Object { $_.id -eq $id }
    $row = [ordered]@{ id = $id; method = $null; types = $null; shapes = 0; notes = @() }
    $s = $p.Slides.Add($p.Slides.Count + 1, 12)
    $c = $i.ground.TrimStart("#"); $s.FollowMasterBackground = 0; $s.Background.Fill.Solid()
    $s.Background.Fill.ForeColor.RGB = [Convert]::ToInt32($c.Substring(4,2) + $c.Substring(2,2) + $c.Substring(0,2), 16)
    $pic = $s.Shapes.AddPicture((Join-Path $PSScriptRoot "svg\$id.svg"), 0, -1, $i.x * 0.75, $i.y * 0.75, $i.w * 0.75, $i.h * 0.75)
    # Try 1: the ribbon command, on the selected picture.
    try {
      $app.ActiveWindow.View.GotoSlide($s.SlideIndex); $pic.Select()
      foreach ($cmd in "SVGEdit", "ConvertToShape") {
        try {
          $on = $app.CommandBars.GetEnabledMso($cmd); $row.notes += "$cmd enabled: $on"
          if ($on) {
            $app.CommandBars.ExecuteMso($cmd)
            for ($t = 0; $t -lt 20 -and $s.Shapes.Item(1).Type -eq 28; $t++) { Start-Sleep -Milliseconds 500 }
            if ($s.Shapes.Item(1).Type -ne 28) { $row.method = $cmd; break }
          }
        } catch { $row.notes += "${cmd}: $($_.Exception.Message)" }
      }
    } catch { $row.notes += "select: $($_.Exception.Message)" }
    # Try 2: Ungroup from the object model.
    if (-not $row.method) {
      try { [void]$pic.Ungroup(); $row.method = "Ungroup" } catch { $row.notes += "Ungroup: $($_.Exception.Message)" }
    }
    $row.shapes = Get-ShapeCount $s.Shapes
    $row.types = (@($s.Shapes | ForEach-Object { $_.Type }) | Select-Object -Unique) -join ","
    $s.Export((Join-Path $dir "$id.png"), "PNG", 1280, 720)
    $rows += [pscustomobject]$row
    ConvertTo-Json @($rows) -Depth 4 | Set-Content (Join-Path $Out "convert.json")
  }
  $p.Saved = -1; $p.Close()
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
Get-Content (Join-Path $Out "convert.json")
