"""The changing half of a live title. Peter's naming rule (2026-12-24): every stream keeps one clear, searchable name
for good, a short highlight after it changes with the news, and the details go in the description.

  🔴 U.S. Weather Radar 24/7 · Real-Time Live Monitoring System: Blizzard & Flood Warnings
  "headline" in stations.json, never changes ............ : highlight

Highlights come straight from the National Weather Service and the U.S. Geological Survey."""
import datetime as dt, re
from . import desk as DESK, titles as T
from .util import UTC, now, parse_time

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

MAKERS = {"storm": weather, "pulse": earth}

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
