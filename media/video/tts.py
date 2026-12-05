# Step 3: read each scene's narration aloud with the Kokoro neural voice (runs locally, free).
# Usage: media/video/.work/venv/bin/python media/video/tts.py
# Reads voice settings and narration from scenes.json; writes .work/audio/<n>.wav.
# Phrases in one scene are joined with a short pause (voice.phraseGapSeconds).
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
WORK = HERE / ".work"
cfg = json.loads((HERE / "scenes.json").read_text())
voice = cfg["voice"]
out = WORK / "audio"
out.mkdir(parents=True, exist_ok=True)

k = Kokoro(str(WORK / "models" / "kokoro-v1.0.onnx"), str(WORK / "models" / "voices-v1.0.bin"))
for i, scene in enumerate(cfg["scenes"], 1):
    parts = []
    for j, phrase in enumerate(scene["narration"]):
        audio, sr = k.create(phrase, voice=voice["name"], speed=voice["speed"], lang="en-us")
        parts.append(audio)
        if j < len(scene["narration"]) - 1:
            parts.append(np.zeros(int(sr * voice["phraseGapSeconds"]), dtype=audio.dtype))
    clip = np.concatenate(parts)
    sf.write(out / f"{i}.wav", clip, sr)
    print(f"tts: scene {i} ({scene['id']}) {len(clip) / sr:.2f}s")
