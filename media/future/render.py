# Step 3: assembles frames, narration and a soft ambient pad into .work/future.mp4.
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
W = HERE / ".work"
timing = json.loads((W / "timing.json").read_text())
T = dict(fps=30, lead=0.3, tail=0.4, x=0.6, firstLead=0.5, lastTail=1.6)  # keep in step with frames.mjs
N = len(timing)
leads = [T["firstLead"] if i == 0 else T["lead"] for i in range(N)]
D = []
for i, s in enumerate(timing):
    tail = T["lastTail"] if i == N - 1 else T["tail"]
    D.append(round(round((leads[i] + s["dur"] + tail) * T["fps"]) / T["fps"], 4))
starts, acc = [], 0.0
for d in D:
    starts.append(acc)
    acc += d - T["x"]
total = round(starts[-1] + D[-1], 3)

def run(args):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)

seg = W / "segments"
seg.mkdir(exist_ok=True)
for i in range(N):
    run(["-framerate", "30", "-i", str(W / "frames" / str(i + 1) / "f%04d.jpg"), "-c:v", "libx264", "-preset", "medium",
         "-crf", "16", "-pix_fmt", "yuv420p", str(seg / f"{i + 1}.mp4")])

# Ambient pad: a soft A major chord with slow swells, low passed.
pad = W / "pad.wav"
expr = "+".join(f"{a}*sin(2*PI*{f}*t)*(0.6+0.4*sin(2*PI*{r}*t))" for f, a, r in
                [(110, 0.30, 0.07), (164.81, 0.22, 0.05), (220, 0.18, 0.09), (277.18, 0.12, 0.06), (329.63, 0.08, 0.11)])
run(["-f", "lavfi", "-i", f"aevalsrc='{expr}':s=48000:d={total}", "-af",
     f"lowpass=f=900,afade=t=in:d=2.5,afade=t=out:st={total - 3}:d=3,volume=0.35", "-ac", "2", str(pad)])

inputs, fc, prev, acc = [], [], "[0:v]", D[0]
for i in range(N):
    inputs += ["-i", str(seg / f"{i + 1}.mp4")]
for i in range(1, N):
    fc.append(f"{prev}[{i}:v]xfade=transition=fade:duration={T['x']}:offset={round(acc - T['x'], 3)}[v{i}]")
    prev, acc = f"[v{i}]", acc - T["x"] + D[i]
fc.append(f"{prev}fade=t=in:st=0:d=0.5,fade=t=out:st={round(total - 1.0, 2)}:d=1.0,format=yuv420p[vout]")
for i in range(N):
    inputs += ["-i", str(W / "audio" / f"{i + 1}.wav")]
    ms = int((starts[i] + leads[i]) * 1000)
    fc.append(f"[{N + i}:a]aresample=48000,adelay={ms}|{ms}[a{i}]")
fc.append("".join(f"[a{i}]" for i in range(N)) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{total},"
          "highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=10:release=200,aformat=channel_layouts=stereo[voice]")
inputs += ["-i", str(pad)]
fc.append(f"[{2 * N}:a]volume=0.22[bed]")
fc.append("[voice][bed]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=9,aresample=48000[aout]")
out = W / "future.mp4"
run([*inputs, "-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]", "-c:v", "libx264", "-preset", "medium",
     "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(out)])
print(f"render: {out} ({total}s). Scene starts: {[round(s, 1) for s in starts]}")
