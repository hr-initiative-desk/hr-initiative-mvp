#!/usr/bin/env bash
# Rebuild the future vision video from scenes.json. Run from the repo root: npm run video:future
# Reuses the intro video's Kokoro voice, Python venv and app screenshots in media/video/.work/,
# so run npm run video:build once first. Needs ffmpeg and network access (Google Fonts).
# Everything generated goes to media/future/.work/ (git ignored). The result is media/future/.work/future.mp4.
set -euo pipefail
cd "$(dirname "$0")/../.."
F=media/future
VW=media/video/.work
command -v ffmpeg >/dev/null || { echo "Needs ffmpeg (brew install ffmpeg)."; exit 1; }
[ -x "$VW/venv/bin/python" ] && [ -f "$VW/models/kokoro-v1.0.onnx" ] && [ -f "$VW/shots/proposals.png" ] && [ -f "$VW/shots/sealed.png" ] \
  || { echo "Run npm run video:build once first: it sets up the voice and captures the app screens this video reuses."; exit 1; }
if ! node -e "require.resolve('playwright')" 2>/dev/null; then
  echo "Installing Playwright (not saved to package.json)..."
  npm install --no-save playwright@1.57
  npx playwright install chromium
fi
"$VW/venv/bin/python" $F/tts.py
node $F/frames.mjs
python3 $F/render.py
echo "Done: $F/.work/future.mp4. Watch it with sound before replacing media/hr-desk-future-vision.mp4."
