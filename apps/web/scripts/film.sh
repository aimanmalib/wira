#!/usr/bin/env bash
# Cuts the silent preview of the film for the page, named after the id of the film, so a new film gets new addresses.
#   bash scripts/film.sh <film.mp4> <YouTube id> <first second> <length in seconds>
# Then set "film" in site.config.json. Needs ffmpeg.
set -euo pipefail
film=$1 id=$2 from=$3 length=$4
out="$(cd "$(dirname "$0")/.." && pwd)/public/film"
rm -rf "$out"
mkdir -p "$out"
cut() { ffmpeg -v error -y -ss "$from" -t "$length" -i "$film" -an -map_metadata -1 -vf "scale=1280:-2,fps=30" "$@"; }
cut -c:v libvpx-vp9 -crf 36 -b:v 0 -row-mt 1 "$out/$id.webm" &
cut -c:v libx264 -crf 26 -preset slow -pix_fmt yuv420p -movflags +faststart "$out/$id.mp4" &
cut -frames:v 1 -c:v libwebp -quality 80 "$out/$id.webp" &
wait -n; wait -n; wait -n
du -b "$out"/*
