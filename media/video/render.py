# Step 4: assemble frames and narration into the final video with ffmpeg.
# Usage: python3 media/video/render.py
# Each scene lasts lead + narration + tail seconds, with a slow zoom and a crossfade into the next.
# Audio is cleaned (high pass, gentle compression) and normalised to -16 LUFS, the usual level for online video.
# Writes .work/intro.mp4. Copy it to the "output" path in scenes.json only when the team agrees to publish a new cut.
import json
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = HERE / ".work"
cfg = json.loads((HERE / "scenes.json").read_text())
t = cfg["timing"]
N = len(cfg["scenes"])
X, LEAD, TAIL, ZOOM = t["crossfadeSeconds"], t["leadSeconds"], t["tailSeconds"], t["zoom"]


def duration(f):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)]))


A = [duration(WORK / "audio" / f"{i}.wav") for i in range(1, N + 1)]
D = [LEAD + a + TAIL for a in A]
D[0] = 0.6 + A[0] + 1.2  # title: quick start, a beat to read
D[-1] = LEAD + A[-1] + 2.2  # end card: hold before the fade out
starts, acc = [], 0.0
for d in D:
    starts.append(acc)
    acc += d - X
total = starts[-1] + D[-1]

seg = WORK / "segments"
seg.mkdir(exist_ok=True)
for i in range(N):
    n = round(D[i] * 30)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-loop", "1", "-i", str(WORK / "frames" / f"{i + 1}.png"), "-vf",
                    f"scale=3840:-1,zoompan=z='1+{ZOOM}*on/{n}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={n}:s=1920x1080:fps=30,format=yuv420p",
                    "-t", str(D[i]), "-c:v", "libx264", "-preset", "medium", "-crf", "17", str(seg / f"{i + 1}.mp4")], check=True)

inputs, fc, prev, acc = [], [], "[0:v]", D[0]
for i in range(N):
    inputs += ["-i", str(seg / f"{i + 1}.mp4")]
for i in range(1, N):
    fc.append(f"{prev}[{i}:v]xfade=transition=fade:duration={X}:offset={round(acc - X, 3)}[v{i}]")
    prev, acc = f"[v{i}]", acc - X + D[i]
fc.append(f"{prev}fade=t=in:st=0:d=0.6,fade=t=out:st={round(total - 1.0, 2)}:d=1.0,format=yuv420p[vout]")
for i in range(N):
    inputs += ["-i", str(WORK / "audio" / f"{i + 1}.wav")]
    ms = int((starts[i] + (0.6 if i == 0 else LEAD)) * 1000)
    fc.append(f"[{N + i}:a]aresample=48000,adelay={ms}|{ms}[a{i}]")
fc.append("".join(f"[a{i}]" for i in range(N)) + f"amix=inputs={N}:normalize=0,apad,atrim=0:{round(total, 3)},"
          "highpass=f=70,acompressor=threshold=-20dB:ratio=2.5:attack=10:release=200,loudnorm=I=-16:TP=-1.5:LRA=9,aformat=channel_layouts=stereo[aout]")
out = WORK / "intro.mp4"
subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *inputs, "-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]",
                "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                "-movflags", "+faststart", str(out)], check=True)
print(f"render: {out} ({total:.1f}s). Scene starts: {[round(s, 1) for s in starts]}")
