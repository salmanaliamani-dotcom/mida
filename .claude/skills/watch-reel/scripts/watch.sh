#!/usr/bin/env bash
# Usage: watch.sh <url|file> <output-dir> [language]
set -euo pipefail
[ $# -ge 2 ] || { echo "usage: watch.sh <url|file> <output-dir> [language]" >&2; exit 2; }
src=$1; out=$2; lang=${3:-}
here=$(cd "$(dirname "$0")" && pwd)
cache=${WATCH_REEL_CACHE:-$HOME/.cache/watch-reel}
model=sherpa-onnx-whisper-small
mkdir -p "$out" "$cache"
command -v ffmpeg >/dev/null || { echo "ffmpeg is required" >&2; exit 1; }

install_tools() {
  [ -f "$cache/venv/.ready" ] && return
  python3 -m venv "$cache/venv" &&
    "$cache/venv/bin/pip" install -q --disable-pip-version-check yt-dlp sherpa-onnx numpy &&
    touch "$cache/venv/.ready"
}
install_model() {
  [ -f "$cache/$model/.ready" ] && return
  curl -fsSL --retry 3 -o "$cache/$model.tar.bz2" \
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$model.tar.bz2" &&
    tar -xjf "$cache/$model.tar.bz2" -C "$cache" &&
    rm "$cache/$model.tar.bz2" &&
    touch "$cache/$model/.ready"
}
# First run only: both downloads happen at the same time.
install_model & model_pid=$!
install_tools
wait "$model_pid"

if [ -f "$src" ]; then
  video=$src
  echo "source: local file" > "$out/info.txt"
else
  "$cache/venv/bin/yt-dlp" --no-playlist --no-progress -f 'bv*+ba/b' --merge-output-format mp4 \
    --write-info-json -o "$out/video.%(ext)s" -- "$src"
  video=$out/video.mp4
  "$cache/venv/bin/python" -I - "$out/video.info.json" > "$out/info.txt" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for k in ("webpage_url", "uploader", "upload_date", "like_count", "description"):
    print(f"{k}: {d.get(k)}")
PY
fi

dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$video")
# At least 0.5s between frames, at most 48 frames over the whole video.
step=$(awk -v d="$dur" 'BEGIN{s=d/48; if(s<0.5)s=0.5; printf "%.3f", s}')
printf 'duration_seconds: %s\nseconds_between_frames: %s\ngrid: 4 columns x 3 rows per sheet\n' "$dur" "$step" >> "$out/info.txt"
rm -f "$out"/sheet_*.jpg
ffmpeg -v error -y -i "$video" -vf "fps=1/$step,scale=360:-2,tile=4x3:padding=6" -q:v 3 "$out/sheet_%02d.jpg"

if [ -z "$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$video")" ]; then
  echo "(no audio track)" > "$out/transcript.txt"
else
  ffmpeg -v error -y -i "$video" -vn -ac 1 -ar 16000 -c:a pcm_s16le "$out/audio.wav"
  "$cache/venv/bin/python" -I "$here/transcribe.py" "$cache/$model" "$out/audio.wav" "$lang" > "$out/transcript.txt"
fi
cat "$out/info.txt"; echo "--- transcript"; cat "$out/transcript.txt"; ls "$out"/sheet_*.jpg
