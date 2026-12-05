# Step 1: narration with the Kokoro neural voice. Strings are spoken; numbers are extra pauses in seconds. Writes .work/audio and .work/timing.json.
import json
from pathlib import Path
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

HERE = Path(__file__).resolve().parent
M = HERE.parent / "video/.work/models"
cfg = json.loads((HERE / "scenes.json").read_text())
v = cfg["voice"]
out = HERE / ".work/audio"
out.mkdir(parents=True, exist_ok=True)
k = Kokoro(str(M / "kokoro-v1.0.onnx"), str(M / "voices-v1.0.bin"))
total = 0
timing = []
for i, s in enumerate(cfg["scenes"], 1):
    parts, sr, marks = [], 24000, []
    items = s["narration"]
    for j, p in enumerate(items):
        if isinstance(p, (int, float)):
            parts.append(np.zeros(int(sr * p), dtype=np.float32))
            continue
        marks.append(round(sum(len(x) for x in parts) / 24000, 3))
        a, sr = k.create(p, voice=v["name"], speed=v["speed"], lang="en-us")
        parts.append(a.astype(np.float32))
        nxt = items[j + 1] if j + 1 < len(items) else None
        if isinstance(nxt, str):
            parts.append(np.zeros(int(sr * v["gap"]), dtype=np.float32))
    clip = np.concatenate(parts)
    sf.write(out / f"{i}.wav", clip, sr)
    total += len(clip) / sr
    timing.append({"id": s["id"], "dur": round(len(clip) / sr, 3), "marks": marks})
    print(f"{i} {s['id']}: {len(clip) / sr:.2f}s marks {marks}")
(HERE / ".work/timing.json").write_text(json.dumps(timing, indent=1))
print(f"speech total {total:.1f}s")
