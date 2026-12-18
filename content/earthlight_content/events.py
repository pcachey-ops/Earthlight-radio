"""Moments the station pages report, and how much each one matters.

Each station page prints a line to Chrome's log when it shows a live-event card (a "takeover") or a new
footage clip:  EL_MARK {...}  and  EL_CLIP {...}.  Every 5 minutes it also prints the live number for the
thumbnail (EL_STAT {"big": "17,110 mph", "label": "Space Station speed now · CelesTrak"}), and EL_PIN when an
event is pinned on screen.  The stream script keeps Chrome's log, and this module
reads it. So a clip, a Short or a new title always matches the card that was really on screen, with the
numbers from the same USGS / NOAA / NWS feed."""
import json, re, os
from .util import parse_time

LINE = re.compile(r'"EL_(MARK|CLIP|STAT|PIN|BLOCK) (\{.*\})", source:')

def read_new_lines(path, offsets):
    """Lines added to a log file since the last call (handles the file being restarted or truncated)."""
    try: st = os.stat(path)
    except OSError: return []
    key = f"{path}:{st.st_ino}"
    pos = offsets.get(key, 0)
    if st.st_size < pos: pos = 0
    with open(path, "rb") as f:
        f.seek(pos); data = f.read()
    end = data.rfind(b"\n") + 1                     # leave a half-written last line for next time
    offsets[key] = pos + end
    return data[:end].decode("utf-8", "replace").splitlines()

def parse_lines(lines):
    out = []
    for ln in lines:
        m = LINE.search(ln)
        if not m: continue
        try: d = json.loads(m.group(2))
        except ValueError: continue
        d["_type"] = m.group(1).lower()
        out.append(d)
    return out

def _num(s):
    try: return float(s)
    except (TypeError, ValueError): return None

def classify(mark):
    """Turn a raw EL_MARK into an event: key, fields parsed from the page's own text, and a score 0-100."""
    kind, title, mid = mark.get("kind", ""), mark.get("title", ""), mark.get("id", "") or ""
    ev = {"station": mark.get("station", ""), "kind": kind, "title": title, "id": mid,
          "at": parse_time(mark["at"]), "key": "other", "fields": {}, "score": 10}
    kl = kind.lower()
    m = re.match(r"M(\d+(?:\.\d)?)\s+(.*)", title)
    if "earthquake" in kl and m:
        mag, place = _num(m.group(1)), m.group(2).strip()
        usgs = mid[6:] if mid.startswith("quake-") else ""
        region = place.split(",")[-1].strip() if "," in place else re.sub(r"^\d+\s*km\s+\w+\s+of\s+", "", place)
        ev.update(key="quake", fields={"mag": f"{mag:.1f}", "place": place, "region": region, "usgs_id": usgs},
                  score=100 if mag >= 7 else 80 if mag >= 6 else 50 if mag >= 5.5 else 30 if mag >= 5 else 10)
        return ev
    m = re.match(r"G(\d) storm, Kp ([\d.]+)", title)
    if "geomagnetic" in kl and m:
        g, kp = int(m.group(1)), _num(m.group(2))
        ev.update(key="kp", fields={"g": g, "kp": f"{kp:.2f}".rstrip("0").rstrip(".")},
                  score={5: 100, 4: 90, 3: 75, 2: 50, 1: 30}.get(g, 30))
        return ev
    m = re.match(r"([MX])(\d+(?:\.\d+)?) flare", title)
    if "flare" in kl and m:
        cls, size = m.group(1), _num(m.group(2))
        ev.update(key="flare", fields={"cls": m.group(1) + m.group(2)},
                  score=min(100, 75 + int(size * 5)) if cls == "X" else 45 if size >= 5 else 20)
        return ev
    m = re.match(r"(.+?):\s*([A-Z]+)$", title)
    if "volcano alert" in kl and m:
        lvl = m.group(2)
        ev.update(key="volcano", fields={"volcano": m.group(1).strip(), "level": lvl},
                  score={"WARNING": 90, "WATCH": 60, "ADVISORY": 35}.get(lvl, 10))
        return ev
    if "tornado warning" in kl:
        ev.update(key="tornado", fields={"area": title.strip()}, score=45); return ev
    if "marine" in kl:
        ev.update(key="marine", fields={"event": title}, score=15); return ev
    if kl.startswith("the moon"):
        ev.update(key="moon", fields={"phase": title.strip()}, score=40 if "full" in title.lower() else 15); return ev
    m = re.search(r"orbital (sunrise|sunset)", (kind + " " + title).lower())
    if m:
        ev.update(key="orbital", fields={"which": m.group(1)}, score=25); return ev
    if "sol" in title.lower() and "mars" in kl:
        ev.update(key="sol", score=15); return ev
    if "public domain" in kl:
        ev.update(key="pdday", score=60); return ev
    if kl.endswith("· now"):
        ev.update(key="weather", score=20); return ev
    if mark.get("desk") and mark.get("score"):              # a news-desk stop scores itself (see engine/ewdesk.js, wxdesk3.js)
        try: ev["score"] = max(0, min(100, int(mark["score"])))
        except (TypeError, ValueError): pass
    return ev

def dedupe_key(ev):
    """The same real event seen on two stations (a quake on Pulse and Abyss) is one event."""
    if ev["key"] == "quake": return "quake:" + (ev["fields"].get("usgs_id") or ev["title"])
    if ev["key"] in ("kp", "flare", "volcano"): return ev["key"] + ":" + ev["title"]
    return ev["station"] + ":" + (ev["id"] or ev["title"]) + ":" + ev["at"].strftime("%Y%m%d%H")
