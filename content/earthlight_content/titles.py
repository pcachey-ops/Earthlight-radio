"""Titles, descriptions and tags, and the guard that keeps them factual.

Peter's rule: only words that can be checked. No clickbait ("2 minutes ago", "BREAKING", "shocking"),
no adjectives that judge, no invented copy. Every title is built from the station's fixed subject line,
a date, or the numbers and place names in a public data feed (USGS, NOAA, NWS)."""
import re, datetime as dt
from .util import UTC, nice_date, nice_utc

MAX_TITLE = 100           # YouTube's limit
MAX_DESC = 4900           # limit is 5,000 bytes; keep a margin
MAX_TAGS = 480            # limit is 500 characters in all
LIVE = "🔴 LIVE: "

BANNED = [r"\bbreaking\b", r"\bjust now\b", r"\bminutes? ago\b", r"\bhours? ago\b", r"\bshock", r"\binsane\b",
          r"\bunbelievable\b", r"\bincredible\b", r"\bterrif", r"\bdevastat", r"\bapocalyp", r"\bdoomsday\b",
          r"\bmassive\b", r"\bhuge\b", r"\bepic\b", r"\bstunning\b", r"\bbeautiful\b", r"\bamazing\b",
          r"\bmust see\b", r"\byou won'?t believe\b", r"\bwatch till\b", r"\bgone wrong\b", r"\bdisaster\b",
          r"\bnow\s*!+", r"!", r"\?{2,}", r"\burgent\b", r"\balert!\b", r"\bwarning!\b", r"\bbest\b", r"\bultimate\b"]
ALLOWED_CAPS = {"LIVE", "ISS", "NASA", "NOAA", "USGS", "NWS", "SDO", "GOES", "UTC", "ET", "U.S.", "CO-OPS",
                "WARNING", "WATCH", "ADVISORY", "NORMAL", "RED", "ORANGE", "YELLOW", "GREEN", "JPL-CALTECH", "AM", "PM",
                "SSE", "SSW", "NNE", "NNW", "ENE", "ESE", "WNW", "WSW", "NE", "NW", "SE", "SW", "N", "S", "E", "W", "km", "M", "X"}

class NotFactual(ValueError): pass

def check(text, limit=MAX_TITLE):
    """Raise NotFactual if a title breaks the rules; return it unchanged otherwise."""
    if not text or not text.strip(): raise NotFactual("empty")
    if len(text) > limit: raise NotFactual(f"{len(text)} characters (limit {limit})")
    if "<" in text or ">" in text: raise NotFactual("YouTube does not allow < or > in titles")
    low = text.lower()
    for pat in BANNED:
        if re.search(pat, low): raise NotFactual(f"banned wording: {pat}")
    for w in re.findall(r"[A-Z][A-Z\-\.]{3,}", text):     # SHOUTING words (4+ capitals) that aren't known labels
        if w.strip(".-") not in ALLOWED_CAPS and w not in ALLOWED_CAPS: raise NotFactual(f"all-caps word: {w}")
    return text

def fit(parts, limit=MAX_TITLE, sep=" · "):
    """Join parts, dropping optional (later) parts, then trimming the first part at a word, to fit the limit."""
    parts = [p for p in parts if p]
    while len(parts) > 1 and len(sep.join(parts)) > limit: parts.pop()
    s = sep.join(parts)
    if len(s) > limit:
        s = s[:limit].rsplit(" ", 1)[0].rstrip(" ,·-")
    return s

def pd_year(t=None):
    return (t or dt.datetime.now(UTC)).year - 101

def subject(st, t=None):
    return st["title"].replace("{year_pd}", str(pd_year(t)))

def block_date(start, end, zone):
    a, b = start.astimezone(zone), end.astimezone(zone)
    if a.date() == b.date(): return nice_date(a, zone)
    if a.month == b.month: return f"{a:%b} {a.day}–{b.day}, {b.year}"
    if a.year == b.year: return f"{a:%b} {a.day} – {b:%b} {b.day}, {b.year}"
    return f"{nice_date(a, zone)} – {nice_date(b, zone)}"

def live_title(st, start, end, zone, event=None):
    """Title of a 12-hour live block. With an event, the event leads (afarTV style), the subject follows."""
    if event:
        return check(fit([LIVE + event_phrase(event), event_source(event), subject(st, start)]))
    return check(fit([LIVE + subject(st, start), block_date(start, end, zone)]))

def replay_title(st, start, end, zone, top_event=None):
    """After the block ends, LIVE comes off: the replay keeps the subject and date, and the biggest event if any."""
    return check(fit([subject(st, start), block_date(start, end, zone), event_phrase(top_event) if top_event else None]))

def event_phrase(ev):
    f, k = ev["fields"], ev["key"]
    if k == "quake": return f"M{f['mag']} Earthquake, {f['place']}"
    if k == "kp": return f"G{f['g']} Geomagnetic Storm, Kp {f['kp']}"
    if k == "flare": return f"{f['cls']} Solar Flare"
    if k == "volcano": return f"{f['volcano']} Alert Level {f['level']}"
    if k == "tornado": return f"Tornado Warning, {f['area']}"
    if k == "moon": return f"{f['phase']} at {ev['at'].astimezone(UTC):%H:%M} UTC, {ev['at'].astimezone(UTC):%b} {ev['at'].astimezone(UTC).day}, {ev['at'].year}"
    if k == "orbital": return f"Orbital {f['which']} from the Space Station"
    return ev["title"]

def event_source(ev):
    return {"quake": "USGS Data", "kp": "NOAA Data", "flare": "NOAA GOES Data", "volcano": "USGS Data",
            "tornado": "NWS Warnings", "moon": "Computed Live"}.get(ev["key"], "")

def event_line(ev):
    """One factual sentence for descriptions and Shorts."""
    f, k, at = ev["fields"], ev["key"], ev["at"]
    if k == "quake":
        s = f"Magnitude {f['mag']} earthquake, {f['place']}, reported by the U.S. Geological Survey. Detected on the stream at {nice_utc(at)}."
        if f.get("usgs_id"): s += f"\nUSGS event page: https://earthquake.usgs.gov/earthquakes/eventpage/{f['usgs_id']}"
        return s
    if k == "kp": return f"Geomagnetic storm level G{f['g']}: the planetary K-index reached {f['kp']} (NOAA Space Weather Prediction Center). Shown on the stream at {nice_utc(at)}.\nNOAA scales: https://www.swpc.noaa.gov/noaa-scales-explanation"
    if k == "flare": return f"{f['cls']} solar flare measured by NOAA's GOES satellite. Shown on the stream at {nice_utc(at)}.\nNOAA flare data: https://www.swpc.noaa.gov/products/goes-x-ray-flux"
    if k == "volcano": return f"USGS volcano alert level for {f['volcano']}: {f['level']}. Shown on the stream at {nice_utc(at)}.\nUSGS volcano updates: https://volcanoes.usgs.gov/hans2/view/notices"
    if k == "tornado": return f"National Weather Service tornado warning: {f['area']}. Shown on the stream at {nice_utc(at)}.\nNWS alerts: https://www.weather.gov/alerts"
    return f"{ev['kind']}: {ev['title']}. Shown on the stream at {nice_utc(at)}."

def short_title(ev, st):
    """Shorts: the event first, then the station. Under 100 characters, plus #Shorts in the description."""
    return check(fit([event_phrase(ev), event_source(ev), f"Earthlight {st['name']}"]))

def longform_title(st, hours, recorded):
    return check(fit([st["longform"]["title"].replace("{hours}", str(hours)), f"Recorded {nice_date(recorded)}"]))

def recap_title(week_start, week_end, events, zone):
    head = f"Earthlight Radio Week of {block_date(week_start, week_end, zone)}"
    tops = [short_event(e) for e in events[:3]]
    return check(fit([head] + tops))

def short_event(ev):
    f, k = ev["fields"], ev["key"]
    if k == "quake": return f"M{f['mag']} {f.get('region') or f['place']}"
    if k == "kp": return f"Kp {f['kp']}"
    if k == "flare": return f"{f['cls']} Flare"
    if k == "volcano": return f"{f['volcano']} {f['level']}"
    return event_phrase(ev)

def description(cat, st, site, lead=None, credits=None, extra=None):
    parts = []
    if lead: parts.append(lead)
    parts.append(st["about"].replace("{year_pd}", str(pd_year())))
    parts.append(f"Watch it in your browser: {site}{st['path']}")
    if credits:
        parts.append("Footage in this video (in order of first appearance):\n" + "\n".join("• " + c for c in credits[:40]))
    parts.append("Sources: " + ", ".join(st["sources"]) + ".")
    if extra: parts.append(extra)
    parts.append(cat["description_footer"].replace("{site}", site))
    d = "\n\n".join(parts).replace("<", "(").replace(">", ")")
    return d[:MAX_DESC]

def tags(cat, st, extra=()):
    out, n = [], 0
    for t in list(extra) + st.get("tags", []) + cat.get("common_tags", []) + [st["name"]]:
        t = t.replace("<", "").replace(">", "").strip()
        if not t or t.lower() in (x.lower() for x in out): continue
        if n + len(t) + 1 > MAX_TAGS: break
        out.append(t); n += len(t) + 1
    return out
