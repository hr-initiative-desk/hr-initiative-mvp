#!/usr/bin/env bash
# Rebuild the intro video from scenes.json. Run from the repo root: npm run video:build
# Needs: the app running at VIDEO_URL (default http://localhost:3000, start it with npm run dev),
# ffmpeg, python3 (3.10 or newer) and network access the first time (Playwright, Kokoro model about 340 MB).
# Everything generated goes to media/video/.work/ (git ignored). The result is media/video/.work/intro.mp4.
set -euo pipefail
cd "$(dirname "$0")/../.."
V=media/video
W=$V/.work
URL="${VIDEO_URL:-http://localhost:3000}"
mkdir -p "$W/models"

command -v ffmpeg >/dev/null || { echo "Needs ffmpeg (brew install ffmpeg)."; exit 1; }
command -v python3 >/dev/null || { echo "Needs python3."; exit 1; }
curl -sf -o /dev/null "$URL" || { echo "The app is not running at $URL. Start it with: npm run dev"; exit 1; }

# Playwright is not a project dependency; install it locally without touching package.json.
if ! node -e "require.resolve('playwright')" 2>/dev/null; then
  echo "Installing Playwright (not saved to package.json)..."
  npm install --no-save playwright@1.57
  npx playwright install chromium
fi

# Kokoro voice: a Python venv and the model files, downloaded once.
if [ ! -x "$W/venv/bin/python" ]; then
  python3 -m venv "$W/venv"
  "$W/venv/bin/pip" install -q kokoro-onnx soundfile
fi
REL=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -f "$W/models/kokoro-v1.0.onnx" ] || curl -fL -o "$W/models/kokoro-v1.0.onnx" "$REL/kokoro-v1.0.onnx"
[ -f "$W/models/voices-v1.0.bin" ] || curl -fL -o "$W/models/voices-v1.0.bin" "$REL/voices-v1.0.bin"

node $V/capture.mjs "$URL"
node $V/compose.mjs
"$W/venv/bin/python" $V/tts.py
python3 $V/render.py
echo "Done: $W/intro.mp4. Watch it, then copy it over the published file only if the team agrees."
