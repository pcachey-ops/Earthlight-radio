"""The event desk: watches public feeds directly (not only what a page shows), so the channel can catch
every big event: earthquakes, tsunami alerts, hurricanes, tornado outbreaks and emergencies, other extreme
NWS warnings, eruptions, geomagnetic storms, solar flares, rocket launches, spacewalks and dockings.

Each feed is turned into events with the same shape as a page moment (events.classify), so retitles,
dedupe and scoring work the same way. Every title word comes from the feed's own fields.

Feeds (all free, public, no key):
  USGS earthquakes   earthquake.usgs.gov/earthquakes/feed/v1.0/summary/  (significant_day, 4.5_day)
  NOAA tsunami       www.tsunami.gov/events/xml/PAAQAtom.xml (NTWC) and PHEBAtom.xml (PTWC)
  NOAA NHC           www.nhc.noaa.gov/CurrentStorms.json
  NWS alerts         api.weather.gov/alerts/active (needs a User-Agent; at most every 30 s, we use 3 min)
  USGS volcanoes     volcanoes.usgs.gov/hans2/api/volcano/getElevatedVolcanoes
  NOAA SWPC          services.swpc.noaa.gov (K-index, GOES flares)
  Launch Library 2   ll.thespacedevs.com/2.2.0/ (free: about 15 calls an hour per IP; we use 2 an hour)
"""
import json, re, time, urllib.request, datetime as dt
import xml.etree.ElementTree as ET
from .util import UTC, now, parse_time, log

UA = "EarthlightRadio/1.0 (+https://earthlightradio.com)"
TIMEOUT = 20

def get(url, accept="application/json"):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return r.read()

def getj(url, accept="application/geo+json, application/json"):
    return json.loads(get(url, accept))

def ev(key, eid, title, kind, at, score, fields, link="", stations=()):
    return {"key": key, "id": eid, "title": title, "kind": kind, "at": at, "score": score, "fields": fields,
            "link": link, "stations": list(stations), "station": (list(stations) or [""])[0], "source_feed": True}

# ---------------- earthquakes ----------------
def quakes(data=None):
    out, seen = [], set()
    feeds = data if data is not None else [getj("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_day.geojson"),
                                           getj("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson")]
    for fc in feeds:
        for f in fc.get("features", []):
            p, qid = f["properties"], f["id"]
            mag = p.get("mag")
            if qid in seen or mag is None: continue
            seen.add(qid)
            significant = (p.get("sig") or 0) >= 600
            if mag < 6.0 and not significant: continue
            at = dt.datetime.fromtimestamp(p["time"] / 1000, UTC)
            if now() - at > dt.timedelta(hours=6): continue
            place = p.get("place") or "location not given"
            region = place.split(",")[-1].strip() if "," in place else re.sub(r"^\d+\s*km\s+\w+\s+of\s+", "", place)
            score = 100 if mag >= 7 else 85 if mag >= 6.5 else 80 if mag >= 6 else 60
            if p.get("alert") in ("orange", "red"): score = max(score, 95)
            out.append(ev("quake", f"quake-{qid}", f"M{mag:.1f} {place}", "Earthquake · USGS", at, score,
                          {"mag": f"{mag:.1f}", "place": place, "region": region, "usgs_id": qid,
                           "pager": p.get("alert") or "", "tsunami_flag": bool(p.get("tsunami"))},
                          p.get("url", ""), ["pulse", "abyss"]))
    return out

# ---------------- tsunami messages ----------------
ATOM = "{http://www.w3.org/2005/Atom}"
def tsunami(raw=None):
    out = []
    for center, url in (("NTWC", "https://www.tsunami.gov/events/xml/PAAQAtom.xml"),
                        ("PTWC", "https://www.tsunami.gov/events/xml/PHEBAtom.xml")):
        try: x = ET.fromstring(raw[center] if raw else get(url, "application/atom+xml"))
        except Exception as e: log("tsunami feed", center, e); continue
        for en in x.iter(ATOM + "entry"):
            title = (en.findtext(ATOM + "title") or "").strip()
            upd = en.findtext(ATOM + "updated") or ""
            if not title or not upd: continue
            at = parse_time(upd)
            if now() - at > dt.timedelta(hours=6): continue
            low = (title + " " + (en.findtext(ATOM + "summary") or "")).lower()
            level = "Warning" if "warning" in low else "Watch" if "watch" in low else "Advisory" if "advisory" in low else None
            if not level: continue                                 # information statements: no threat
            link = en.find(ATOM + "link"); link = link.get("href") if link is not None else "https://www.tsunami.gov/"
            area = re.sub(r"\s+", " ", title)[:60]
            out.append(ev("tsunami", f"tsunami-{center}-{upd}-{level}", f"Tsunami {level}: {area}", f"Tsunami {level} · NOAA {center}",
                          at, {"Warning": 95, "Watch": 75, "Advisory": 60}[level], {"level": level, "area": area, "center": center},
                          link, ["pulse", "abyss"]))
    return out

# ---------------- hurricanes ----------------
def category(kt):
    return 5 if kt >= 137 else 4 if kt >= 113 else 3 if kt >= 96 else 2 if kt >= 83 else 1 if kt >= 64 else 0

def mph(kt):
    return int(round(kt * 1.15078 / 5.0) * 5)                     # NHC rounds mph to the nearest 5

def hurricanes(data=None):
    d = data if data is not None else getj("https://www.nhc.noaa.gov/CurrentStorms.json")
    out = []
    for s in d.get("activeStorms", []):
        cls, name = s.get("classification", ""), s.get("name", "")
        try: kt = int(s.get("intensity") or 0)
        except ValueError: kt = 0
        at = parse_time(s["lastUpdate"]) if s.get("lastUpdate") else now()
        if cls == "HU":
            c = category(kt)
            title, score = f"Hurricane {name}, Category {c}, {mph(kt)} mph", 95 if c >= 4 else 85 if c == 3 else 70
        elif cls == "TS":
            title, score = f"Tropical Storm {name}, {mph(kt)} mph", 45
        else: continue
        adv = (s.get("publicAdvisory") or {}).get("url", "https://www.nhc.noaa.gov/")
        out.append(ev("hurricane", f"hu-{s.get('id')}-{cls}-{kt}", title, "Tropical cyclone · NOAA NHC", at, score,
                      {"name": name, "cls": cls, "kt": kt, "mph": mph(kt), "cat": category(kt), "storm_id": s.get("id", "")},
                      adv, ["hurricanes", "storm"]))
    return out

# ---------------- NWS: tornado outbreaks, emergencies, extreme warnings ----------------
EXTREME = {"Tornado Warning", "Extreme Wind Warning", "Hurricane Warning", "Tsunami Warning", "Storm Surge Warning",
           "Flash Flood Warning", "Blizzard Warning", "Ice Storm Warning"}

# extreme warnings that a dedicated station also shows (it retitles for them when it is streaming)
EXTREME_PAGES = {"Flash Flood Warning": ["floods"], "Hurricane Warning": ["hurricanes"], "Storm Surge Warning": ["hurricanes"]}

def nws(tor=None, extreme=None):
    out = []
    t = tor if tor is not None else getj("https://api.weather.gov/alerts/active?event=Tornado%20Warning&status=actual&message_type=alert,update")
    feats = t.get("features", [])
    n = len(feats)
    if n >= 10:
        states = sorted({a.split(",")[-1].strip() for f in feats for a in (f["properties"].get("areaDesc") or "").split(";") if "," in a})
        hour = now().strftime("%Y%m%d%H")
        out.append(ev("tornado_outbreak", f"tor-outbreak-{hour}-{n // 10}", f"{n} Tornado Warnings in effect", "Tornado warnings · NWS",
                      now(), 85 if n >= 20 else 75, {"n": n, "states": ", ".join(states[:6])}, "https://www.weather.gov/alerts", ["tornadoes", "storm"]))
    for f in feats:
        p = f["properties"]
        threat = ((p.get("parameters") or {}).get("tornadoDamageThreat") or [""])[0]
        if threat.upper() == "CATASTROPHIC":
            area = (p.get("areaDesc") or "").split(";")[0].strip()
            out.append(ev("tornado_emergency", f"tem-{p.get('id')}", f"Tornado Emergency, {area}", "Tornado emergency · NWS",
                          parse_time(p.get("sent") or p.get("effective")), 95, {"area": area}, p.get("@id", ""), ["tornadoes", "storm"]))
    x = extreme if extreme is not None else getj("https://api.weather.gov/alerts/active?severity=Extreme&status=actual&message_type=alert")
    by_event = {}
    for f in x.get("features", []):
        p = f["properties"]
        if p.get("event") in EXTREME and p.get("event") != "Tornado Warning":
            by_event.setdefault(p["event"], []).append(p)
    for event, lst in by_event.items():
        areas = [(p.get("areaDesc") or "").split(";")[0].strip() for p in lst]
        day = now().strftime("%Y%m%d")
        out.append(ev("nws_extreme", f"nws-{event}-{day}", f"{event}, {areas[0]}" + (f" and {len(areas) - 1} more" if len(areas) > 1 else ""),
                      f"{event} · NWS", now(), 70 if event in ("Hurricane Warning", "Tsunami Warning", "Extreme Wind Warning") else 50,
                      {"event": event, "area": areas[0], "n": len(areas)}, "https://www.weather.gov/alerts",
                      EXTREME_PAGES.get(event, []) + ["storm"]))
    return out

# ---------------- volcanoes ----------------
def volcanoes(data=None):
    d = data if data is not None else getj("https://volcanoes.usgs.gov/hans2/api/volcano/getElevatedVolcanoes")
    out = []
    for v in d if isinstance(d, list) else []:
        lvl, name = (v.get("alert_level") or "").upper(), v.get("volcano_name") or ""
        if lvl not in ("WARNING", "WATCH"): continue
        at = parse_time(v["sent_utc"].replace(" ", "T") + "Z") if v.get("sent_utc") and "T" not in v["sent_utc"] else now()
        out.append(ev("volcano", f"alert-{name}-{lvl}-{v.get('color_code', '')}", f"{name}: {lvl}", "USGS volcano alert level", at,
                      90 if lvl == "WARNING" else 60, {"volcano": name, "level": lvl}, v.get("notice_url", "https://volcanoes.usgs.gov/"),
                      ["volcano"]))
    return out

# ---------------- space weather ----------------
def space_weather(kp=None, flares=None):
    out = []
    rows = kp if kp is not None else getj("https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json")
    if rows and isinstance(rows[0], list): rows = [dict(zip(rows[0], r)) for r in rows[1:]]
    if rows:
        l = rows[-1]; k = float(l.get("Kp") or l.get("kp") or l.get("estimated_kp") or 0)
        t = parse_time(l["time_tag"].replace(" ", "T") + ("" if l["time_tag"].endswith("Z") else "Z"))
        if k >= 7 and now() - t < dt.timedelta(hours=6):
            g = 5 if k >= 9 else 4 if k >= 8 else 3
            out.append(ev("kp", f"kp-{l['time_tag']}-{g}", f"G{g} storm, Kp {k:.2f}", "Geomagnetic storm · NOAA", t,
                          {5: 100, 4: 90, 3: 75}[g], {"g": g, "kp": f"{k:.2f}".rstrip("0").rstrip(".")},
                          "https://www.swpc.noaa.gov/", ["aurora", "night", "sun"]))
    fl = flares if flares is not None else getj("https://services.swpc.noaa.gov/json/goes/primary/xray-flares-latest.json")
    f = fl[0] if isinstance(fl, list) and fl else fl if isinstance(fl, dict) else None
    if f and str(f.get("max_class", "")).startswith("X"):
        t = parse_time(f["max_time"])
        if now() - t < dt.timedelta(hours=3):
            size = float(f["max_class"][1:] or 1)
            out.append(ev("flare", f"flare-{f['max_time']}", f"{f['max_class']} flare", "Solar flare · NOAA GOES", t,
                          min(100, 75 + int(size * 5)), {"cls": f["max_class"]}, "https://www.swpc.noaa.gov/products/goes-x-ray-flux", ["sun"]))
    return out

# ---------------- launches, spacewalks, dockings (Launch Library 2) ----------------
BIG_ROCKETS = ("Starship", "SLS", "Falcon Heavy", "New Glenn", "Vulcan", "Ariane 6", "Long March 10", "Neutron")
CREW = re.compile(r"\b(crew|artemis|soyuz ms|shenzhou|axiom|ax-\d|polaris|starliner|gaganyaan)\b", re.I)

def launches(data=None):
    d = data if data is not None else getj("https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=15&mode=normal")
    out = []
    for l in d.get("results", []):
        try: net = parse_time(l["net"])
        except (KeyError, ValueError): continue
        if not now() - dt.timedelta(hours=2) < net < now() + dt.timedelta(days=10): continue
        rocket = ((l.get("rocket") or {}).get("configuration") or {}).get("full_name") or ((l.get("rocket") or {}).get("configuration") or {}).get("name", "")
        mission = (l.get("mission") or {}).get("name") or l.get("name", "")
        crewed = bool(CREW.search(mission + " " + (l.get("name") or "")))
        big = any(b.lower() in rocket.lower() for b in BIG_ROCKETS)
        if not (crewed or big): continue
        status = ((l.get("status") or {}).get("abbrev") or "").upper()
        pad = ((l.get("pad") or {}).get("location") or {}).get("name", "")
        out.append(ev("launch", f"launch-{l['id']}", f"{rocket} launch, {mission}", "Rocket launch · Launch Library 2", net,
                      90 if crewed else 75, {"rocket": rocket, "mission": mission, "pad": pad, "status": status, "crewed": crewed,
                                              "window_start": l.get("window_start", ""), "net_precision": ((l.get("net_precision") or {}).get("abbrev") or "")},
                      l.get("url", ""), ["launch"]))
    return out

def space_events(data=None):
    d = data if data is not None else getj("https://ll.thespacedevs.com/2.2.0/event/upcoming/?limit=15")
    out = []
    for e in d.get("results", []):
        typ = ((e.get("type") or {}).get("name") or "").lower()
        key = "eva" if ("eva" in typ or "spacewalk" in typ) else "docking" if ("docking" in typ or "berthing" in typ) else None
        if not key: continue
        try: at = parse_time(e["date"])
        except (KeyError, ValueError): continue
        if not now() - dt.timedelta(hours=8) < at < now() + dt.timedelta(days=10): continue
        out.append(ev(key, f"{key}-{e['id']}", e.get("name", ""), ("Spacewalk" if key == "eva" else "Docking") + " · Launch Library 2", at,
                      70, {"name": e.get("name", ""), "location": e.get("location", "")}, e.get("url", ""), ["iss"]))
    return out

FEEDS = {"quakes": (quakes, 120), "tsunami": (tsunami, 120), "hurricanes": (hurricanes, 900), "nws": (nws, 180),
         "volcanoes": (volcanoes, 900), "space_weather": (space_weather, 300), "launches": (launches, 3600),
         "space_events": (space_events, 3600)}

def poll(last):
    """Run each feed when its interval is due. Returns (events, failures). last: {feed: unix time} (updated)."""
    out, bad = [], {}
    for name, (fn, every) in FEEDS.items():
        if time.time() - last.get(name, 0) < every: continue
        last[name] = time.time()
        try: out += fn()
        except Exception as e: bad[name] = repr(e)[:200]
    return out, bad
