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
ALLOWED_CAPS = {"LIVE", "ISS", "NASA", "NOAA", "USGS", "NWS", "SDO", "GOES", "UTC", "ET", "U.S.", "CO-OPS", "NSIDC", "NIFC", "IMO", "JPL",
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

def short_name(live_title):
    """The show's own name from its live title: "🔴 Earth Watch · Live Global ..." -> "Earth Watch", and
    "🔴 Earth LIVE 24/7 · Global Real-Time Planetary Monitoring System: M5.4 ..." -> "Earth"."""
    t = re.sub(r"^[^A-Za-z0-9]+", "", live_title or "").replace("LIVE:", "").strip()
    t = re.split(r"\s+[·|–-]\s+", t)[0].strip()
    return re.sub(r"(\s+live)?\s+24/7$", "", t, flags=re.I).strip() or "Earthlight"

def replay_top(evs):
    """The event a replay is named after. A volcano that simply stays at WATCH or ADVISORY is on the desk every day, so it
    only leads when nothing else happened (otherwise a week of replays all carry the same name)."""
    fresh = [e for e in evs or [] if not (e["key"] == "volcano" and e["fields"].get("level") != "WARNING")]
    return max(fresh or evs, key=lambda e: (e["score"], e["at"])) if evs else None

def event_replay_title(st, start, end, zone, evs, label="Live Replay", live_title=""):
    """'M6.1 Earthquake, Near Attu Station, Alaska – Earth Watch Live Replay': the biggest event the desk showed,
    else the show and the date. Only facts the page itself put on screen."""
    name = short_name(live_title) if live_title else st["name"]
    top = replay_top(evs)
    if top and (top["score"] >= 30 or top["key"] == "quake"):
        head = event_phrase(top)
        a, b = start.astimezone(zone), end.astimezone(zone)
        day = f"{a:%b} {a.day}" + ("" if a.date() == b.date() else f"–{b.day}" if a.month == b.month else f" – {b:%b} {b.day}")
        for cand in (f"{head} – {name} {label}, {day}", f"{head} – {name} {label}", f"{head} – {label}"):
            if len(cand) <= MAX_TITLE: return check(cand)
        return check(fit([head[:MAX_TITLE - len(label) - 3].rsplit(" ", 1)[0].rstrip(" ,") + " – " + label]))
    return check(f"{name} {label} · {block_date(start, end, zone)}"[:MAX_TITLE])

def chapters(evs, start, end, most=60):
    """YouTube chapters: '0:00 Start', then the first time each event was shown, at least 10 s apart."""
    def ts(s):
        s = int(s); h, m, x = s // 3600, s % 3600 // 60, s % 60
        return f"{h}:{m:02d}:{x:02d}" if h else f"{m}:{x:02d}"
    out, seen, last = ["0:00 Start"], set(), 0
    for e in evs:
        off = (e["at"] - start).total_seconds()
        if off < 10 or off > (end - start).total_seconds(): continue
        k = e["title"]
        if k in seen or off - last < 10: continue
        seen.add(k); last = off
        out.append(f"{ts(off)} {(event_phrase(e) if e['key'] != 'other' else (e['kind'] + ': ' + e['title']))}"[:100].replace("<", "(").replace(">", ")"))
        if len(out) > most: break
    return out if len(out) >= 3 else []

def event_phrase(ev):
    f, k = ev["fields"], ev["key"]
    if k == "quake": return f"M{f['mag']} Earthquake, {f['place']}"
    if k == "kp": return f"G{f['g']} Geomagnetic Storm, Kp {f['kp']}"
    if k == "flare": return f"{f['cls']} Solar Flare"
    if k == "volcano": return f"{f['volcano']} Alert Level {f['level']}"
    if k == "tornado": return f"Tornado Warning, {f['area']}"
    if k == "moon": return f"{f['phase']} at {ev['at'].astimezone(UTC):%H:%M} UTC, {ev['at'].astimezone(UTC):%b} {ev['at'].astimezone(UTC).day}, {ev['at'].year}"
    if k == "orbital": return f"Orbital {f['which']} from the Space Station"
    if k == "hurricane":
        return (f"Hurricane {f['name']}, Category {f['cat']}, {f['mph']} mph" if f.get("cls") == "HU"
                else f"Tropical Storm {f['name']}, {f['mph']} mph")
    if k == "tsunami": return f"Tsunami {f['level']}, {f['area']}"
    if k == "tornado_outbreak": return f"{f['n']} Tornado Warnings in Effect" + (f", {f['states']}" if f.get("states") else "")
    if k == "tornado_emergency": return f"Tornado Emergency, {f['area']}"
    if k == "launch": return f"{f['rocket']} Launch, {f['mission']}"
    if k in ("eva", "docking"): return f"ISS Position Live During {f['name']}"
    return ev["title"]

def event_source(ev):
    if ev.get("source_label"): return ev["source_label"]
    return {"quake": "USGS Data", "kp": "NOAA Data", "flare": "NOAA GOES Data", "volcano": "USGS Data",
            "tornado": "NWS Warnings", "moon": "Computed Live", "hurricane": "NOAA NHC Data", "tsunami": "NOAA Tsunami Centers",
            "tornado_outbreak": "NWS Warnings", "tornado_emergency": "NWS Warnings", "nws_extreme": "NWS Alerts",
            "launch": "Launch Library 2 Data", "eva": "Launch Library 2 Data", "docking": "Launch Library 2 Data"}.get(ev["key"], "")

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
    if k == "hurricane": return f"{event_phrase(ev)} (maximum sustained wind {f['kt']} kt), from the National Hurricane Center's latest advisory as of {nice_utc(at)}.\nNHC advisory: {ev.get('link') or 'https://www.nhc.noaa.gov/'}"
    if k == "tsunami": return f"Tsunami {f['level']} message from the NOAA {f['center']} Tsunami Warning Center, issued {nice_utc(at)}.\nhttps://www.tsunami.gov/"
    if k == "tornado_outbreak": return f"{f['n']} National Weather Service tornado warnings were in effect at {nice_utc(at)}.\nNWS alerts: https://www.weather.gov/alerts"
    if k == "tornado_emergency": return f"National Weather Service tornado emergency (catastrophic damage threat): {f['area']}, issued {nice_utc(at)}.\nNWS alerts: https://www.weather.gov/alerts"
    if k == "nws_extreme": return f"National Weather Service {ev['title']}, in effect at {nice_utc(at)}.\nNWS alerts: https://www.weather.gov/alerts"
    if k == "launch": return f"{f['rocket']} launch of {f['mission']}" + (f" from {f['pad']}" if f.get("pad") else "") + f". Target time {nice_utc(at)}, per Launch Library 2 (The Space Devs); launch times often change.\n{ev.get('link') or ''}"
    if k in ("eva", "docking"): return f"{f['name']}, scheduled {nice_utc(at)} per Launch Library 2 (The Space Devs). The stream shows the space station's position, computed live; it does not show video of the {'spacewalk' if k == 'eva' else 'docking'}."
    if ev.get("line"): return ev["line"]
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

def replay_subject(ev, most=34):
    """The event for a replay thumbnail, short: a quake keeps its magnitude and country only (a named town can be
    hundreds of km away); anything else is the title's event phrase."""
    f = ev["fields"]
    if ev["key"] == "quake":
        where = (f.get("region") or f.get("place") or "").split(",")[-1].strip()
        return f"M{f['mag']} Earthquake" + (f" · {where}" if where else "")
    p = event_phrase(ev)
    return p if len(p) <= most else p[:most - 1].rsplit(" ", 1)[0].rstrip(" ,·") + "…"

def short_event(ev):
    f, k = ev["fields"], ev["key"]
    if k == "quake": return f"M{f['mag']} {f.get('region') or f['place']}"
    if k == "kp": return f"Kp {f['kp']}"
    if k == "flare": return f"{f['cls']} Flare"
    if k == "volcano": return f"{f['volcano']} {f['level']}"
    return event_phrase(ev)

CHAT_MAP = ("iss", "night", "pulse", "moon", "atlas")   # pages that draw chat check-ins as pins on their map

def chat_minutes(every_s):
    return max(1, round(int(every_s) / 60))

def interact_text(st, site, chat_every=None):
    """What viewers can do (Peter 12/16): say where they are in the chat, chat commands, and what the web page offers.
    The chat lines only when on-screen chat is switched on for this stream (chat_every = seconds between chat reads)."""
    out = []
    if chat_every:
        pin = " and a pin on the map" if st.get("id") in CHAT_MAP or st.get("path", "").strip("/") in CHAT_MAP else ""
        out.append("Say where you're watching from: type \"hi from\" and your city in the live chat (for example \"hi from Denver\", "
                   "or \"!city Denver\"). Your city shows on screen with its local time" + pin +
                   f". The station reads the chat about every {chat_minutes(chat_every)} minutes, so give it a moment.")
        out.append("Ask the station in the chat: !quake (latest earthquake, USGS), !moon (Moon phase), !kp (geomagnetic activity, NOAA), !time.")
    out.append(f"On the website ({site}{st['path']}) you can turn the sound on or off, skip to the next clip or music piece, "
               "hear a clip's own sound, hide the on-screen text, go full screen and switch stations.")
    return "Things you can do:\n" + "\n".join("• " + x for x in out)

def description(cat, st, site, lead=None, credits=None, extra=None, chat_every=None, live=False):
    parts = []
    if lead: parts.append(lead)
    parts.append(st["about"].replace("{year_pd}", str(pd_year())))
    parts.append(f"Watch it in your browser: {site}{st['path']}")
    if live: parts.append(interact_text(st, site, chat_every))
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
