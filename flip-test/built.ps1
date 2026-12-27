# PowerPoint part of the check of the built fix. -Part slides: every slide as opened and on styles 1-4. -Part rest: master route, Office scheme, saved form.
param([Parameter(Mandatory)][string]$In, [Parameter(Mandatory)][string]$Out, [Parameter(Mandatory)][ValidateSet("slides", "rest")][string]$Part)
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open; nothing was done." }
New-Item -ItemType Directory -Force "$Out\png", "$Out\work", "$Out\saved" | Out-Null
$rows = New-Object System.Collections.ArrayList; $errors = New-Object System.Collections.ArrayList; $opened = New-Object System.Collections.ArrayList; $clock = [Diagnostics.Stopwatch]::StartNew()
$warm = "C:\Program Files\Microsoft Office\root\Document Themes 16\Theme Colors\Blue Warm.xml"
function Hex($v) { "{0:X2}{1:X2}{2:X2}" -f ($v -band 255), (($v -shr 8) -band 255), (($v -shr 16) -band 255) }
function Open-Copy($deck, $tag) {
  $w = "$Out\work\$deck-$tag.pptx"; Copy-Item "$In\$deck.pptx" $w -Force; $p = $app.Presentations.Open($w, 0, 0, -1); $cap = $p.Windows(1).Caption
  [void]$opened.Add([ordered]@{ deck = $deck; copy = $tag; slides = $p.Slides.Count; repaired = [bool]($cap -match "Repair"); caption = $cap }); $p
}
function Close-Copy($p) { if ($p) { $p.Saved = -1; $p.Close() } }
function Shoot($p, $deck, $state) {
  $h = [int](960 * $p.PageSetup.SlideHeight / $p.PageSetup.SlideWidth)
  foreach ($s in $p.Slides) { $n = $s.SlideIndex; $name = "{0}-s{1:D2}-{2}.png" -f $deck, $n, $state
    try { $f = $s.Background.Fill; [void]$rows.Add([ordered]@{ deck = $deck; slide = $n; state = $state; png = $name; followsMaster = $s.FollowMasterBackground; fillType = $f.Type; themeColor = $f.ForeColor.ObjectThemeColor; ground = (Hex $f.ForeColor.RGB) }); $s.Export("$Out\png\$name", "PNG", 960, $h) } catch { [void]$errors.Add("$deck slide $n ${state}: $($_.Exception.Message)") } }
}
function Style($p, $deck, $style) { foreach ($s in $p.Slides) { try { $s.BackgroundStyle = $style } catch { [void]$errors.Add("$deck slide $($s.SlideIndex) style ${style}: $($_.Exception.Message)") } } }
$app = New-Object -ComObject PowerPoint.Application
try {
  $app.Visible = -1
  if ($Part -eq "slides") {
    foreach ($file in Get-ChildItem $In -Filter *.pptx | Sort-Object Name) { $deck = $file.BaseName; $p = $null
      try { $p = Open-Copy $deck "a"; Shoot $p $deck "0"; foreach ($style in 1..4) { Style $p $deck $style; Shoot $p $deck "$style" } } catch { [void]$errors.Add("${deck}: $($_.Exception.Message)") } finally { Close-Copy $p }
    }
  } else {
    foreach ($deck in "chart", "cards", "title", "table-and-code", "chart-type-sampler", "full-feature-tour") { $p = $null
      try { $p = Open-Copy $deck "m"; foreach ($style in 1..4) { foreach ($d in $p.Designs) { $d.SlideMaster.BackgroundStyle = $style }; Shoot $p $deck "master$style" } } catch { [void]$errors.Add("$deck master: $($_.Exception.Message)") } finally { Close-Copy $p } }
    foreach ($deck in "chart", "diagram", "icons-and-arrangements", "table-and-code", "gauges") { $p = $null
      try { $p = Open-Copy $deck "w"; foreach ($d in $p.Designs) { $d.SlideMaster.Theme.ThemeColorScheme.Load($warm) }; foreach ($style in 1, 4) { Style $p $deck $style; Shoot $p $deck "warm$style" } } catch { [void]$errors.Add("$deck scheme: $($_.Exception.Message)") } finally { Close-Copy $p } }
    $p = $null; try { $p = Open-Copy "title" "s"; foreach ($i in 1..3) { $p.Slides($i).BackgroundStyle = $i + 1 }; $p.SaveCopyAs("$Out\saved\title-slides-2-3-4.pptx") } catch { [void]$errors.Add("saved slides: $($_.Exception.Message)") } finally { Close-Copy $p }
    foreach ($deck in "title", "chart") { $p = $null; try { $p = Open-Copy $deck "t"; $p.SlideMaster.BackgroundStyle = 3; $p.SaveCopyAs("$Out\saved\$deck-master-3.pptx") } catch { [void]$errors.Add("saved master ${deck}: $($_.Exception.Message)") } finally { Close-Copy $p } }
  }
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app); [GC]::Collect(); [GC]::WaitForPendingFinalizers() }
@{ rows = $rows; errors = $errors; opened = $opened; version = "16.0"; seconds = [int]$clock.Elapsed.TotalSeconds } | ConvertTo-Json -Depth 5 | Out-File "$Out\raw-$Part.json" -Encoding utf8
"$Part rows $($rows.Count) errors $($errors.Count) seconds $([int]$clock.Elapsed.TotalSeconds)"; $errors
