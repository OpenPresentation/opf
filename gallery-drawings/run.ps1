# Inserts every drawing in PowerPoint the way a person does (Insert, Pictures), saves, reopens and exports each slide.
param([string]$Out = "C:\opf-work\gallery-drawings")
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open. Someone may be using it; nothing was done." }
$png = Join-Path $Out "png"; New-Item -ItemType Directory -Force $png | Out-Null
$deck = Join-Path $Out "drawings.pptx"
$list = Get-Content (Join-Path $PSScriptRoot "list.json") -Raw | ConvertFrom-Json
$errors = @(); $app = New-Object -ComObject PowerPoint.Application
try {
  $p = $app.Presentations.Add(-1); $p.PageSetup.SlideWidth = 960; $p.PageSetup.SlideHeight = 540
  foreach ($i in $list) {
    try {
      $s = $p.Slides.Add($p.Slides.Count + 1, 12)
      $c = $i.ground.TrimStart("#"); $r = [Convert]::ToInt32($c.Substring(0,2),16); $g = [Convert]::ToInt32($c.Substring(2,2),16); $b = [Convert]::ToInt32($c.Substring(4,2),16)
      $s.FollowMasterBackground = 0; $s.Background.Fill.Solid(); $s.Background.Fill.ForeColor.RGB = $r + 256 * $g + 65536 * $b
      $pic = $s.Shapes.AddPicture((Join-Path $PSScriptRoot "svg\$($i.id).svg"), 0, -1, $i.x * 0.75, $i.y * 0.75, $i.w * 0.75, $i.h * 0.75)
      if ($pic.Type -ne 28) { $errors += "$($i.id): shape type $($pic.Type), expected 28 (graphic)" }
    } catch { $errors += "$($i.id): $($_.Exception.Message)" }
  }
  $p.SaveAs($deck); $p.Close()
  $p = $app.Presentations.Open($deck, -1, 0, -1)
  $k = 0; foreach ($i in $list) { $k++; $p.Slides.Item($k).Export((Join-Path $png "$($i.id).png"), "PNG", 1280, 720) }
  $slides = $p.Slides.Count; $p.Close()
  @{ version = "$($app.Version) build $($app.Build)"; slides = $slides; deckBytes = (Get-Item $deck).Length; errors = $errors } | ConvertTo-Json | Set-Content (Join-Path $Out "result.json")
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app) }
Get-Content (Join-Path $Out "result.json")
