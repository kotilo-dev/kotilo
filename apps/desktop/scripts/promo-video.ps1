# Records the silent desktop promo video (e2e/promo/desktop-video.spec.ts) and converts it.
# Run from anywhere: pwsh apps/desktop/scripts/promo-video.ps1   (add -SkipRecord to only re-convert)
# Output in apps/desktop/test-results/promo/: kotilo-desktop-demo.mp4 (silent), kotilo-desktop-demo-music.mp4,
# kotilo-desktop-demo.gif, frames/. Copies the results to -CopyTo, because every Playwright run empties test-results/.
# Music: a Pixabay track (Pixabay Content License) the maintainer downloaded; not in the repo.
param(
  [switch]$SkipRecord,
  [string]$Music = (Join-Path $env:USERPROFILE 'Downloads/pumpupthemind-hip-hop-beat-hip-hop-beats-631168.mp3'),
  [string]$CopyTo = (Join-Path $env:USERPROFILE 'Videos/kotilo-desktop-promo')
)
$ErrorActionPreference = 'Stop'
$desktop = Split-Path -Parent $PSScriptRoot
$out = Join-Path $desktop 'test-results/promo'
$ffmpeg = if ($env:FFMPEG) { $env:FFMPEG } else { 'ffmpeg' } # ffmpeg on PATH, or set FFMPEG

if (-not $SkipRecord) {
  Push-Location $desktop
  try { $env:PROMO = '1'; npx playwright test e2e/promo/desktop-video.spec.ts; if ($LASTEXITCODE) { throw 'recording failed' } }
  finally { Remove-Item Env:PROMO -ErrorAction SilentlyContinue; Pop-Location }
}

$webm = Join-Path $out 'desktop-demo.webm'
$mp4 = Join-Path $out 'kotilo-desktop-demo.mp4'
$gif = Join-Path $out 'kotilo-desktop-demo.gif'
$offset = [double](Get-Content (Join-Path $out 'offset.txt') -Raw) # seconds of set-up before scene 1
$ci = [Globalization.CultureInfo]::InvariantCulture
$ss = $offset.ToString('0.00', $ci)

# MP4: H.264 1080p, 30 fps, trimmed to the 70 s script.
& $ffmpeg -y -loglevel error -ss $ss -i $webm -t 70 -r 30 -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart -an $mp4
if ($LASTEXITCODE) { throw 'mp4 failed' }

# Music version: fade in 1.5 s, fade out over the last 4 s, YouTube loudness (-16 LUFS); silence pads a short track.
$mp4Music = Join-Path $out 'kotilo-desktop-demo-music.mp4'
if (Test-Path $Music) {
  & $ffmpeg -y -loglevel error -i $mp4 -i $Music -filter_complex "[1:a]atrim=0:70,asetpts=PTS-STARTPTS,afade=t=in:d=1.5,afade=t=out:st=66:d=4,loudnorm=I=-16:TP=-1.5:LRA=11,apad=whole_dur=70[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -movflags +faststart $mp4Music
  if ($LASTEXITCODE) { throw 'music mix failed' }
} else { Write-Warning "music track not found, skipped: $Music" }

# GIF: scenes 2-3 (permission card), 8 s from 14.5 s, cropped to the two terminals and the card
# (x 395-1625) so the text stays readable at README width (880 px).
$palette = Join-Path $out 'palette.png'
$gifStart = $offset + 14.5
$gs = $gifStart.ToString('0.00', $ci)
& $ffmpeg -y -loglevel error -ss $gs -t 8 -i $webm -vf "crop=1230:1080:395:0,fps=12,scale=880:-1:flags=lanczos,palettegen=stats_mode=diff" $palette
& $ffmpeg -y -loglevel error -ss $gs -t 8 -i $webm -i $palette -lavfi "crop=1230:1080:395:0,fps=12,scale=880:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4" $gif
if ($LASTEXITCODE) { throw 'gif failed' }

# One still per scene for a visual check.
$frames = Join-Path $out 'frames'
New-Item -ItemType Directory -Force $frames | Out-Null
$i = 1
foreach ($t in 2, 9, 19, 22, 29, 33, 44, 52, 60, 67) {
  & $ffmpeg -y -loglevel error -i $mp4 -ss $t -frames:v 1 (Join-Path $frames ("t{0:00}.png" -f $t))
  $i++
}
Get-ChildItem $out -File | Select-Object Name, @{n='MB';e={[math]::Round($_.Length/1MB,2)}}

if ($CopyTo) {
  New-Item -ItemType Directory -Force $CopyTo | Out-Null
  Copy-Item (Join-Path $out 'kotilo-desktop-demo*.mp4'), $gif -Destination $CopyTo -Force
  $framesTo = Join-Path $CopyTo 'frames'
  New-Item -ItemType Directory -Force $framesTo | Out-Null
  Copy-Item (Join-Path $frames '*.png') -Destination $framesTo -Force
  Write-Host "copied to $CopyTo"
}
