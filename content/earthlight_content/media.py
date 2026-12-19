"""Everything done with ffmpeg: cutting clips out of the live recording, Shorts, thumbnails,
quality checks, weekly recaps and long-form remuxing. Plain ffmpeg, no other tools."""
import os, re, glob, json, shutil, subprocess, textwrap, datetime as dt
from .util import UTC, REC, log

FONT_DIRS = ["/usr/share/fonts/truetype/dejavu", "/usr/share/fonts/truetype/noto", "/usr/share/fonts"]

def font(bold=True):
    names = ["DejaVuSans-Bold.ttf", "NotoSans-Bold.ttf"] if bold else ["DejaVuSans.ttf", "NotoSans-Regular.ttf"]
    for d in FONT_DIRS:
        for n in names:
            for p in glob.glob(os.path.join(d, "**", n), recursive=True): return p
    try: return subprocess.run(["fc-match", "-f", "%{file}", "sans:bold" if bold else "sans"], capture_output=True, text=True).stdout.strip()
    except OSError: return ""

def run(cmd, timeout=None):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
    if r.returncode != 0: raise RuntimeError(f"{cmd[0]} failed: {r.stderr[-800:]}")
    return r

def duration(path):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(r.stdout.strip() or 0)

# ---------- the rolling recording of each live stream ----------
SEG_RE = re.compile(r"(\d{8}-\d{6})\.ts$")

def segments(station, rec_dir=REC):
    """[(start, path)] of finished and current 60-second segments, oldest first. Names are UTC start times."""
    out = []
    for p in glob.glob(os.path.join(rec_dir, station, "*.ts")):
        m = SEG_RE.search(p)
        if m: out.append((dt.datetime.strptime(m.group(1), "%Y%m%d-%H%M%S").replace(tzinfo=UTC), p))
    return sorted(out)

def covering(station, t0, t1, rec_dir=REC):
    """Segments that cover [t0, t1], or None if the recording doesn't reach t1 yet (or has a gap)."""
    segs = segments(station, rec_dir)
    if not segs or segs[-1][0] <= t1: return None          # need a segment that started after t1 (so t1 is written)
    pick = [s for i, s in enumerate(segs) if s[0] <= t1 and (i + 1 == len(segs) or segs[i + 1][0] >= t0)]
    if not pick or pick[0][0] > t0 + dt.timedelta(seconds=5): return []
    for a, b in zip(pick, pick[1:]):                         # a stream restart leaves a gap; don't splice across it
        if (b[0] - a[0]).total_seconds() > 75: return []
    return pick

def cut(station, t0, t1, out, rec_dir=REC):
    segs = covering(station, t0, t1, rec_dir)
    if not segs: return segs
    lst = out + ".txt"
    with open(lst, "w") as f:
        for _, p in segs: f.write(f"file '{p}'\n")
    off = max(0.0, (t0 - segs[0][0]).total_seconds())
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-ss", f"{off:.2f}",
         "-t", f"{(t1 - t0).total_seconds():.2f}", "-c", "copy", "-movflags", "+faststart", out])
    os.remove(lst)
    return out

def prune(dirpath, max_age_hours, pattern="*"):
    cutoff = dt.datetime.now().timestamp() - max_age_hours * 3600
    n = 0
    for p in glob.glob(os.path.join(dirpath, pattern)):
        try:
            if os.path.getmtime(p) < cutoff:
                shutil.rmtree(p) if os.path.isdir(p) else os.remove(p); n += 1
        except OSError: pass
    return n

# ---------- checks: no black screen, frozen picture or dead air goes out ----------
def quality(path, fast=False):
    """Seconds of black picture, frozen picture and silence. fast=True looks at keyframes only (for 10-hour files)."""
    d = duration(path)
    cmd = ["ffmpeg", "-v", "info", "-nostats"] + (["-skip_frame", "nokey"] if fast else []) + ["-i", path,
           "-vf", "blackdetect=d=2:pic_th=0.97:pix_th=0.08,freezedetect=n=0.002:d=10",
           "-af", "silencedetect=n=-60dB:d=10", "-f", "null", "-"]
    err = subprocess.run(cmd, capture_output=True, text=True).stderr
    black = sum(float(x) for x in re.findall(r"black_duration:([\d.]+)", err))
    frozen = sum(float(x) for x in re.findall(r"freeze_duration: ([\d.]+)", err))
    silent = sum(float(x) for x in re.findall(r"silence_duration: ([\d.]+)", err))
    # a freeze or silence still running at the end of the file has a start but no duration
    for key, rx in (("frozen", r"freeze_start: ([\d.]+)"), ("silent", r"silence_start: ([\d.]+)")):
        starts = re.findall(rx, err); ends = len(re.findall(rx.replace("start", "end"), err))
        if len(starts) > ends:
            extra = d - float(starts[-1])
            if key == "frozen": frozen += extra
            else: silent += extra
    q = {"duration": round(d, 1), "black": round(black, 1), "frozen": round(frozen, 1), "silent": round(silent, 1)}
    q["ok"] = d > 5 and black / d < 0.2 and frozen / d < 0.35 and silent / d < 0.5
    return q

# ---------- Shorts ----------
def _textfile(path, text, width):
    with open(path, "w", encoding="utf-8") as f: f.write("\n".join(textwrap.wrap(text, width)) or " ")
    return path

def _esc(p):
    return p.replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")

def short(clip, out, headline, detail, footer, brand, color="#3d7bd9", secs=None):
    """1080x1920 Short: blurred fill, the full 16:9 frame in the middle, the facts above and below it,
    and a thin progress bar. Text comes from the event feed only."""
    work = out + ".d"; os.makedirs(work, exist_ok=True)
    d = min(secs or duration(clip), 59.5)
    fb, fr = _esc(font(True)), _esc(font(False))
    h = _esc(_textfile(os.path.join(work, "h.txt"), headline, 20))
    s = _esc(_textfile(os.path.join(work, "s.txt"), detail, 34))
    f = _esc(_textfile(os.path.join(work, "f.txt"), footer, 44))
    b = _esc(_textfile(os.path.join(work, "b.txt"), brand, 40))
    c = color.lstrip("#")
    vf = (f"[0:v]split=2[a][b];"
          f"[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2,eq=brightness=-0.18:saturation=1.15[bg];"
          f"[b]scale=1080:608,setsar=1[fg];"
          f"[bg][fg]overlay=0:620,"
          f"drawbox=x=0:y=612:w=1080:h=4:color=0x{c}@0.9:t=fill,drawbox=x=0:y=1228:w=1080:h=4:color=0x{c}@0.9:t=fill,"
          f"drawtext=fontfile='{fb}':textfile='{h}':fontsize=70:line_spacing=14:fontcolor=white:x=(w-tw)/2:y=250:shadowcolor=black@0.6:shadowx=3:shadowy=3,"
          f"drawtext=fontfile='{fr}':textfile='{s}':fontsize=44:line_spacing=12:fontcolor=0xE8EEF8:x=(w-tw)/2:y=1290:shadowcolor=black@0.6:shadowx=2:shadowy=2,"
          f"drawtext=fontfile='{fr}':textfile='{f}':fontsize=34:line_spacing=10:fontcolor=0xB8C4DA:x=(w-tw)/2:y=1560,"
          f"drawtext=fontfile='{fb}':textfile='{b}':fontsize=40:fontcolor=white@0.9:x=(w-tw)/2:y=130,"
          f"drawbox=x=0:y=1904:w=1080*t/{d:.2f}:h=16:color=0x{c}@0.95:t=fill,format=yuv420p[v]")
    run(["ffmpeg", "-y", "-v", "error", "-i", clip, "-t", f"{d:.2f}", "-filter_complex", vf, "-map", "[v]", "-map", "0:a?",
         "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-r", "30", "-c:a", "aac", "-b:a", "160k", "-ar", "48000",
         "-af", "afade=t=in:d=0.6,afade=t=out:st=%.2f:d=1.2" % max(0, d - 1.2), "-movflags", "+faststart", out])
    shutil.rmtree(work, ignore_errors=True)
    return out

# ---------- thumbnails: red LIVE badge + one subject + one big number ----------
def thumbnail(source, out, subject, big="", live=True, at=None, color="#3d7bd9", label=""):
    work = out + ".d"; os.makedirs(work, exist_ok=True)
    fb, c = _esc(font(True)), color.lstrip("#")
    sub = _esc(_textfile(os.path.join(work, "s.txt"), subject, 26))
    parts = [f"scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,eq=brightness=-0.08:saturation=1.1",
             "drawbox=x=0:y=430:w=1280:h=290:color=black@0.72:t=fill",
             f"drawbox=x=0:y=426:w=1280:h=6:color=0x{c}@0.95:t=fill",
             f"drawtext=fontfile='{fb}':textfile='{sub}':fontsize=64:line_spacing=10:fontcolor=white:x=48:y=460:shadowcolor=black@0.7:shadowx=3:shadowy=3"]
    if live:
        parts += ["drawbox=x=40:y=40:w=190:h=78:color=0xE0241B@1:t=fill",
                  f"drawtext=fontfile='{fb}':text='LIVE':fontsize=56:fontcolor=white:x=40+(190-tw)/2:y=40+(78-th)/2"]
    if big:   # the live number, top right; with a label, a small line of what it is under it
        size = 150 if len(big) <= 6 else 120 if len(big) <= 9 else 96
        bg = _esc(_textfile(os.path.join(work, "b.txt"), big, 16))
        if label:   # darken the top band so the number and its label read over any frame
            parts.insert(1, f"drawbox=x=0:y=0:w=1280:h={size + 130}:color=black@0.55:t=fill")
        parts += [f"drawtext=fontfile='{fb}':expansion=none:textfile='{bg}':fontsize={size}:fontcolor=white:x=w-tw-48:y=40:shadowcolor=black@0.8:shadowx=5:shadowy=5"]
        if label:
            lb = _esc(_textfile(os.path.join(work, "l.txt"), label, 48))
            parts += [f"drawtext=fontfile='{fb}':expansion=none:textfile='{lb}':fontsize=34:fontcolor=white:x=w-tw-50:y={size + 62}:shadowcolor=black@0.9:shadowx=3:shadowy=3"]
    seek = ["-ss", f"{at:.1f}"] if at else []
    run(["ffmpeg", "-y", "-v", "error"] + seek + ["-i", source, "-frames:v", "1", "-vf", ",".join(parts), "-q:v", "3", out])
    shutil.rmtree(work, ignore_errors=True)
    return out

def replay_thumbnail(art, out, badge, subject):
    """A replay's thumbnail from the station's live artwork (1280x720, "LIVE 24/7" top left, caption along the
    bottom): a grey badge covers LIVE 24/7, a dark band with the event covers the caption. Never labeled LIVE."""
    work = out + ".d"; os.makedirs(work, exist_ok=True)
    fb = _esc(font(True))
    bt = _esc(_textfile(os.path.join(work, "b.txt"), badge, 30))
    st = _esc(_textfile(os.path.join(work, "s.txt"), subject, 40))
    parts = ["scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720",
             "drawbox=x=48:y=38:w=290:h=62:color=0x5A6270@1:t=fill",              # LIVE 24/7, gone (under the badge)
             f"drawtext=fontfile='{fb}':expansion=none:textfile='{bt}':fontsize=40:fontcolor=white:x=66:y=69-th/2:box=1:boxcolor=0x5A6270@1:boxborderw=18",
             "drawbox=x=0:y=600:w=1280:h=120:color=0x05070d@1:t=fill",         # the bottom caption, gone
             f"drawtext=fontfile='{fb}':expansion=none:textfile='{st}':fontsize=54:fontcolor=0xFFF1CF:x=50:y=660-th/2"]
    run(["ffmpeg", "-y", "-v", "error", "-i", art, "-frames:v", "1", "-vf", ",".join(parts), "-q:v", "3", out])
    shutil.rmtree(work, ignore_errors=True)
    return out

def latest_frame_source(station, rec_dir=REC):
    segs = segments(station, rec_dir)
    return segs[-2][1] if len(segs) >= 2 else None              # the newest finished segment

# ---------- weekly recap ----------
def title_card(out, lines, color, secs=4):
    work = out + ".d"; os.makedirs(work, exist_ok=True)
    fb, fr = _esc(font(True)), _esc(font(False))
    a = _esc(_textfile(os.path.join(work, "a.txt"), lines[0], 34))
    b = _esc(_textfile(os.path.join(work, "b.txt"), "\n".join(lines[1:]) if len(lines) > 1 else " ", 200))
    vf = (f"drawbox=x=0:y=0:w=14:h=720:color={color}@1:t=fill,"
          f"drawtext=fontfile='{fb}':textfile='{a}':fontsize=60:line_spacing=12:fontcolor=white:x=90:y=230,"
          f"drawtext=fontfile='{fr}':textfile='{b}':fontsize=34:line_spacing=14:fontcolor=0xB8C4DA:x=90:y=430,"
          f"fade=t=in:d=0.5,fade=t=out:st={secs - 0.5}:d=0.5,format=yuv420p")
    run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"color=c=0x05070d:s=1280x720:r=30:d={secs}",
         "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", str(secs), "-vf", vf, "-c:v", "libx264", "-preset", "veryfast",
         "-crf", "20", "-c:a", "aac", "-b:a", "160k", "-shortest", out])
    shutil.rmtree(work, ignore_errors=True)
    return out

def normalize(src, out, secs=None):
    """Same size, frame rate and audio for every piece so the recap joins without re-timing problems."""
    t = ["-t", f"{secs:.2f}"] if secs else []
    run(["ffmpeg", "-y", "-v", "error", "-i", src] + t + ["-vf", "scale=1280:720,setsar=1,fps=30,fade=t=in:d=0.6,format=yuv420p",
         "-af", "aresample=48000,afade=t=in:d=0.6", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
         "-c:a", "aac", "-b:a", "160k", "-ac", "2", out])
    return out

def join(pieces, out):
    lst = out + ".txt"
    with open(lst, "w") as f:
        for p in pieces: f.write(f"file '{p}'\n")
    run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", "-movflags", "+faststart", out])
    os.remove(lst)
    return out

def remux(src, out):
    run(["ffmpeg", "-y", "-v", "error", "-i", src, "-c", "copy", "-movflags", "+faststart", out])
    return out
