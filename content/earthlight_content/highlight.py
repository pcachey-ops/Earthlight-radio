"""The changing half of a live title. Peter's naming rule (2026-12-24): every stream keeps one clear, searchable name
for good, a short highlight after it changes with the news, and the details go in the description.

  🔴 U.S. Weather Radar 24/7 · Real-Time Live Monitoring System: Blizzard & Flood Warnings
  "headline" in stations.json, never changes ............ : highlight

Highlights come straight from the National Weather Service, the U.S. Geological Survey, NOAA's Space Weather Prediction
Center and Launch Library 2."""
import datetime as dt, re
from zoneinfo import ZoneInfo
from . import desk as DESK, titles as T
from .util import UTC, now, parse_time

ET = ZoneInfo("America/New_York")
MARK = "RIGHT NOW · "              # opens the description paragraph this module owns

# What can lead the weather title, most serious first. Only alerts that still run for `hours` count, so the title stays
# true until the next refresh; tornado and severe thunderstorm WARNINGS last under an hour, so their watches stand in.
WEATHER = [("Hurricane Warning", "Hurricane"), ("Tropical Storm Warning", "Tropical Storm"), ("Blizzard Warning", "Blizzard"),
           ("Ice Storm Warning", "Ice Storm"), ("Winter Storm Warning", "Winter Storm"),
           ("Flash Flood Warning", "Flash Flood"), ("Flood Warning", "Flood"), ("High Wind Warning", "High Wind"),
           ("Red Flag Warning", "Red Flag"), ("Extreme Heat Warning", "Extreme Heat"), ("Extreme Cold Warning", "Extreme Cold"),
           ("Lake Effect Snow Warning", "Lake Effect Snow")]
WATCHES = [("Tornado Watch", "Tornado Watch"), ("Severe Thunderstorm Watch", "Severe Storm Watch")]

def join(xs):
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " & " + xs[-1]

def weather(hours, data=None):
    d = data if data is not None else DESK.getj("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update")
    n, until = {}, now() + dt.timedelta(hours=hours)
    for f in d.get("features", []):
        p = f["properties"]; end = p.get("ends") or p.get("expires")
        if end and parse_time(end) >= until: n[p["event"]] = n.get(p["event"], 0) + 1
    warn = [(e, s) for e, s in WEATHER if n.get(e)]
    watch = [(e, s) for e, s in WATCHES if n.get(e)]
    if any(e == "Flash Flood Warning" for e, _ in warn): shown = [x for x in warn if x[0] != "Flood Warning"]
    else: shown = warn
    lead = watch[0][1] if watch else ""
    k = 2 if lead else 3
    short = [lead + (", " if lead else "") + join([s for _, s in shown[:i]]) + " Warnings" for i in range(min(k, len(shown)), 0, -1)] \
        + ([lead] if lead else []) or "Rain, Snow, Wind & Lightning Map"
    lines = [f"{n[e]} {e}{'' if n[e] == 1 else 'es' if e.endswith('Watch') else 's'}" for e, _ in watch + warn]
    return short, ("National Weather Service alerts in effect: " + ", ".join(lines) + ".") if lines else ""

def earth(hours, data=None):
    d = data if data is not None else DESK.getj("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson")
    t0 = (now() - dt.timedelta(hours=24 - hours)).timestamp() * 1000      # still inside 24 hours at the next refresh
    qs = sorted((f["properties"] for f in d.get("features", []) if f["properties"].get("mag") and f["properties"].get("place")
                 and f["properties"].get("type", "earthquake") == "earthquake" and f["properties"]["time"] >= t0), key=lambda p: -p["mag"])
    if not qs: return "Volcanoes, Wildfires & Storms", ""
    where = re.sub(r"\s+[Rr]egion$", "", qs[0]["place"].split(",")[-1].strip())
    quake = f"M{qs[0]['mag']:.1f} {where} Quake"
    return ([f"{quake}, Volcanoes & Storms", f"{quake} & Volcanoes", quake, "Quakes, Volcanoes & Storms"],
            "Largest earthquakes of the past 24 hours (USGS): " + "; ".join(f"M{q['mag']:.1f} {q['place']}" for q in qs[:5]) + ".")

def space(hours, launches=None, kp=None, flares=None):
    """What is happening in space: a strong solar flare, the aurora forecast, the next confirmed launch. Each source is
    read on its own, so one that fails only leaves its part out."""
    def get(v, url):
        if v is not None: return v
        try: return DESK.getj(url)
        except Exception: return None
    t0, soon = now(), now() + dt.timedelta(hours=hours)
    day = lambda t: f"{t.astimezone(ET):%b} {t.astimezone(ET).day}"
    title, lines = [], []
    SW = "https://services.swpc.noaa.gov/"
    fl = [f for f in get(flares, SW + "json/goes/primary/xray-flares-7-day.json") or [] if f.get("max_time") and re.match(r"M[5-9]|X", f.get("max_class") or "")
          and parse_time(f["max_time"]) >= t0 - dt.timedelta(hours=24 - hours)]
    if fl:
        f = max(fl, key=lambda f: (f["max_class"][0], float(f["max_class"][1:] or 0)))
        title.append(f"{f['max_class']} Solar Flare"); lines.append(f"Strong solar flare: {f['max_class']} on {day(parse_time(f['max_time']))} (NOAA GOES).")
    ks = [(parse_time(r["time_tag"]), float(r["kp"])) for r in get(kp, SW + "products/noaa-planetary-k-index-forecast.json") or [] if r.get("kp") is not None]
    ks = [k for t, k in ks if soon <= t <= t0 + dt.timedelta(hours=36)]
    if ks:
        k = max(ks); lines.append(f"Aurora: NOAA's forecast peaks at Kp {k:.1f} in the next 36 hours (storms start at Kp 5).")
        if k >= 5: title.append(f"Aurora Forecast Kp {k:.1f}")
    d = get(launches, "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=15&mode=normal") or {}
    ls = []
    for l in d.get("results", []):
        if (l.get("status") or {}).get("abbrev") != "Go" or not l.get("net") or not soon < parse_time(l["net"]) < t0 + dt.timedelta(days=4): continue
        rocket = ((l.get("rocket") or {}).get("configuration") or {}).get("name") or l["name"].split("|")[0].strip()
        ls.append((parse_time(l["net"]), rocket, ((l.get("mission") or {}).get("name") or "").rstrip("?")))
    ls.sort()
    if ls:
        title.append(f"{ls[0][1]} Launch {day(ls[0][0])}")
        lines.append("Next confirmed launches: " + "; ".join(f"{r}{', ' + m if m and not m.lower().startswith('unknown') else ''}, {day(t)}" for t, r, m in ls[:4]) + " (Launch Library 2, times can change).")
    return (", ".join(title + ["Sun & Planets"]) if title else "Planets, Sun, Space Station & Aurora"), " ".join(lines)

MAKERS = {"storm": weather, "pulse": earth, "skyspace": space}

def title(headline, short):
    """The permanent name is never cut. short is one highlight, or a list from longest to shortest: the first that fits is
    used, and one that doesn't fit is shortened at a comma, or left out."""
    if not isinstance(short, str): short = next((s for s in short if len(f"{headline}: {s}") <= T.MAX_TITLE), "")
    while short and len(f"{headline}: {short}") > T.MAX_TITLE:
        short = short.rsplit(",", 1)[0] if "," in short else ""
    return T.check(f"{headline}: {short}" if short else headline)

def strip(desc):
    return "\n\n".join(p for p in desc.split("\n\n") if not p.startswith(MARK))

def describe(desc, detail, at):
    """The details as the description's second paragraph; the first line stays what search shows."""
    ps = strip(desc).split("\n\n")
    if detail: ps.insert(1, f"{MARK}updated {at:%b} {at.day}, {at:%H:%M} UTC\n{detail}")
    return "\n\n".join(ps)[:T.MAX_DESC]
