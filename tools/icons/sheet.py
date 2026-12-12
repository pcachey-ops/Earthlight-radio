"""Preview sheets. python3 tools/icons/sheet.py [old_png_dir]  -> brand/icons/preview.png (and /tmp/before-after.png with an old dir)."""
import sys
from PIL import Image, ImageDraw, ImageFont
import os, re
_order = re.findall(r'id:\s*"(\w+)"', open(os.path.join(os.path.dirname(__file__), "../../engine/stations.js")).read())
IDS = [i for i in _order if os.path.exists(os.path.join(os.path.dirname(__file__), f"../../brand/icons/png/{i}-512.png"))]
NAMES = dict(re.findall(r'id:"(\w+)", name:"([^"]+)"', open(os.path.join(os.path.dirname(__file__), "../../engine/stations.js")).read()))
F = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
def bg(w, h):
    im = Image.new("RGB", (w, h), (5, 7, 13)); d = ImageDraw.Draw(im)
    for y in range(h): d.line([(0, y), (w, y)], fill=(int(5 + 15 * (1 - y / h)), int(8 + 30 * (1 - y / h)), int(14 + 60 * (1 - y / h))))
    return im
def grid(dirs, out, cols=6, cell=240):
    rows = (len(IDS) + cols - 1) // cols; sub = len(dirs)
    W = cols * cell + 80; H = rows * (cell * sub // (2 if sub > 1 else 1) + 70) + 110
    im = bg(W, H); d = ImageDraw.Draw(im)
    d.text((40, 36), "EARTHLIGHT RADIO  ·  STATION ICONS" + ("  ·  BEFORE / AFTER" if sub > 1 else ""), font=F(26), fill=(238, 243, 255))
    for k, sid in enumerate(IDS):
        x = 40 + (k % cols) * cell; rh = cell * sub // (2 if sub > 1 else 1) + 70; y = 100 + (k // cols) * rh
        size = cell - 30 if sub == 1 else (cell - 30) // 2 * 2 // 2 * 2 // 2
        for j, dd in enumerate(dirs):
            try: ic = Image.open(f"{dd}/{sid}-512.png").convert("RGBA")
            except FileNotFoundError: continue
            s = (cell - 30) if sub == 1 else (cell - 40)
            if sub == 1: im.paste(ic.resize((s, s), Image.LANCZOS), (x + 15, y), ic.resize((s, s), Image.LANCZOS))
            else:
                s2 = (cell - 40) // 2 + 10
                im.paste(ic.resize((s2, s2), Image.LANCZOS), (x + 5 + j * (s2 + 4), y + 20), ic.resize((s2, s2), Image.LANCZOS))
        if sub > 1: d.text((x + 8, y), "before", font=F(14), fill=(140, 150, 175)); d.text((x + 128, y), "after", font=F(14), fill=(140, 150, 175))
        name = NAMES.get(sid, sid.capitalize())
        ty = y + (cell - 20 if sub == 1 else cell // 2 + 50)
        d.text((x + cell // 2 - d.textlength(name, font=F(20)) // 2, ty), name, font=F(20), fill=(238, 243, 255))
    im.save(out, optimize=True)
grid(["brand/icons/png"], "brand/icons/preview.png")
if len(sys.argv) > 1: grid([sys.argv[1], "brand/icons/png"], "/tmp/before-after.png", cols=6, cell=260)
