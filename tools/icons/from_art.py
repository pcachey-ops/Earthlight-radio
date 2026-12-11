"""Turn ChatGPT-made station art (square PNG, round badge on black) into brand/icons/png/<id>-512|180|48.png
brand/icons/png/<id>-128.png and brand/icons/<id>.png (1024, transparent outside the circle).
Usage: python3 tools/icons/from_art.py <folder with earthlight-gpt-NN-<id>.png>"""
import sys, os, re, glob
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
src = sys.argv[1]; out = "brand/icons"
os.makedirs(out + "/png", exist_ok=True)
for f in sorted(glob.glob(os.path.join(src, "earthlight-gpt-*.png"))):
    sid = re.match(r"earthlight-gpt-\d+-(\w+)\.png", os.path.basename(f)).group(1)
    im = Image.open(f).convert("RGB"); a = np.asarray(im).astype(int)
    lum = a.max(axis=2); ys, xs = np.where(lum > 40)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; r = max(x1 - x0, y1 - y0) / 2 + 2
    box = (int(cx - r), int(cy - r), int(cx + r), int(cy + r))
    sq = im.crop(box).resize((1024, 1024), Image.LANCZOS)
    m = Image.new("L", (4096, 4096), 0); ImageDraw.Draw(m).ellipse((8, 8, 4088, 4088), fill=255)
    m = m.resize((1024, 1024), Image.LANCZOS)
    rgba = sq.copy(); rgba.putalpha(m)
    rgba.resize((512, 512), Image.LANCZOS).save(f"{out}/png/{sid}-512.png", optimize=True)
    t = Image.new("RGBA", (180, 180), (5, 7, 13, 255)); s = rgba.resize((172, 172), Image.LANCZOS); t.alpha_composite(s, (4, 4)); t.convert("RGB").save(f"{out}/png/{sid}-180.png", optimize=True)
    rgba.resize((128, 128), Image.LANCZOS).save(f"{out}/png/{sid}-128.png", optimize=True)
    rgba.resize((48, 48), Image.LANCZOS).save(f"{out}/png/{sid}-48.png", optimize=True)
    print(sid, box)
