# PowerPoint part only: per slide unchanged, BackgroundStyle 1-4, then style 1 with another scheme; and the master route on one deck.
param([Parameter(Mandatory)][string]$In, [Parameter(Mandatory)][string]$Out, [string]$MasterDecks = "chart")
$ErrorActionPreference = "Stop"
if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { throw "PowerPoint is already open; nothing was done." }
New-Item -ItemType Directory -Force "$Out\png", "$Out\work", "$Out\saved" | Out-Null
$rows = New-Object System.Collections.ArrayList; $errors = New-Object System.Collections.ArrayList; $clock = [Diagnostics.Stopwatch]::StartNew()
function Rgb($h) { [Convert]::ToInt32($h.Substring(4,2) + $h.Substring(2,2) + $h.Substring(0,2), 16) }
function Hex($v) { "{0:X2}{1:X2}{2:X2}" -f ($v -band 255), (($v -shr 8) -band 255), (($v -shr 16) -band 255) }
# ThemeColorScheme order: dk1 lt1 dk2 lt2 accent1-6 hlink folHlink (links keep the deck's color)
$other = "1B1033","FFFFFF","5A1A3C","F3E3D3","C2410C","0E7490","7C3AED","65A30D","BE123C","B45309"
function Shoot($p, $deck, $state) {
  $h = [int](1280 * $p.PageSetup.SlideHeight / $p.PageSetup.SlideWidth)
  foreach ($s in $p.Slides) {
    $n = $s.SlideIndex; $name = "{0}-s{1:D2}-{2}.png" -f $deck, $n, $state
    try { $f = $s.Background.Fill; [void]$rows.Add([ordered]@{ deck = $deck; slide = $n; state = $state; png = $name; followsMaster = $s.FollowMasterBackground; fillType = $f.Type; themeColor = $f.ForeColor.ObjectThemeColor; ground = (Hex $f.ForeColor.RGB) }) } catch { [void]$errors.Add("$deck slide $n $state read: $($_.Exception.Message)") }
    try { $s.Export((Join-Path "$Out\png" $name), "PNG", 1280, $h) } catch { [void]$errors.Add("$deck slide $n $state export: $($_.Exception.Message)") }
  }
}
function Style($p, $deck, $style) { foreach ($s in $p.Slides) { try { $s.BackgroundStyle = $style } catch { [void]$errors.Add("$deck slide $($s.SlideIndex) style ${style}: $($_.Exception.Message)") } } }
function Work($file, $tag) { $w = Join-Path "$Out\work" "$($file.BaseName)-$tag.pptx"; Copy-Item $file.FullName $w -Force; $w }
$app = New-Object -ComObject PowerPoint.Application
try {
  $app.Visible = -1
  foreach ($file in Get-ChildItem $In -Filter *.pptx | Sort-Object Name) {
    $deck = $file.BaseName; $p = $null
    try {
      $p = $app.Presentations.Open((Work $file "a"), 0, 0, -1)
      if ($p.Windows(1).Caption -match "Repair") { [void]$errors.Add("$deck opened as repaired: $($p.Windows(1).Caption)") }
      Shoot $p $deck "0"
      foreach ($style in 1..4) { Style $p $deck $style; Shoot $p $deck "$style" }
      foreach ($d in $p.Designs) { $c = $d.SlideMaster.Theme.ThemeColorScheme; for ($i = 1; $i -le 10; $i++) { $c.Colors($i).RGB = Rgb $other[$i - 1] } }
      Style $p $deck 1; Shoot $p $deck "other"
    } catch { [void]$errors.Add("${deck}: $($_.Exception.Message)") } finally { if ($p) { $p.Saved = -1; $p.Close() } }
    if (($MasterDecks -split ",") -contains $deck) { $p = $null
      try {
        $p = $app.Presentations.Open((Work $file "m"), 0, 0, -1)
        foreach ($style in 1..4) { $p.SlideMaster.BackgroundStyle = $style; Shoot $p $deck "master$style"; $p.SaveCopyAs("$Out\saved\$deck-master$style.pptx") }
      } catch { [void]$errors.Add("$deck master: $($_.Exception.Message)") } finally { if ($p) { $p.Saved = -1; $p.Close() } } }
    "$deck $([int]$clock.Elapsed.TotalSeconds)s"
  }
} finally { $app.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($app); [GC]::Collect() }
@{ rows = $rows; errors = $errors; seconds = [int]$clock.Elapsed.TotalSeconds } | ConvertTo-Json -Depth 5 | Out-File "$Out\raw.json" -Encoding utf8
"rows $($rows.Count) errors $($errors.Count)"; $errors
