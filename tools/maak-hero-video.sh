#!/usr/bin/env bash
# Maakt van één video (bv. een Instagram-reel) lichte achtergrondvideo's voor de hero.
# Gebruik: tools/maak-hero-video.sh <invoer.mp4> <uitvoermap> [startseconde] [duur]
# Resultaat: hero-desktop.{webm,mp4} (liggend 1280x720) en hero-mobiel.{webm,mp4} (staand 720x1280),
#            zonder geluid, max. ~15 s, geoptimaliseerd om snel te laden.
set -euo pipefail
IN="$1"; UIT="$2"; START="${3:-0}"; DUUR="${4:-15}"
mkdir -p "$UIT"

maak() { # naam breedte hoogte
  local naam="$1" w="$2" h="$3"
  local vf="scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},fps=30"
  ffmpeg -y -loglevel error -ss "$START" -t "$DUUR" -i "$IN" -an -vf "$vf" \
    -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 28 -preset slow -movflags +faststart "$UIT/$naam.mp4"
  ffmpeg -y -loglevel error -ss "$START" -t "$DUUR" -i "$IN" -an -vf "$vf" \
    -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 -deadline good -cpu-used 2 "$UIT/$naam.webm"
}
maak hero-desktop 1280 720
maak hero-mobiel 720 1280
ls -lh "$UIT"/hero-*
