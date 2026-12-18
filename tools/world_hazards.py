#!/usr/bin/env python3
"""World hazards for Earth Watch: volcanoes worldwide + GDACS disaster alerts.

Writes <out>/hazards/world.json. Each source is read defensively; if one fails, the
others are still written (the workflow keeps the old file if the whole thing fails).

Sources (all public):
  - Smithsonian GVP / USGS Weekly Volcanic Activity Report RSS (every volcano reported this week, worldwide)
  - USGS HANS getCapElevated (U.S. volcanoes above normal, with alert level + aviation colour)
  - GDACS event list (worldwide orange/red/green disaster alerts: cyclones, floods, quakes, volcanoes, droughts, wildfires)
"""
import html, json, os, re, sys, time, urllib.request
import xml.etree.ElementTree as ET

UA = {"User-Agent": "EarthlightRadio-data-mirror/1.0 (+https://earthlightradio.com)"}

def get(url, timeout=40):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def clean(s, n=420):
    s = html.unescape(re.sub(r"<[^>]+>", " ", html.unescape(s or "")))
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) > n:
        cut = s[:n].rsplit(". ", 1)[0]
        s = (cut if len(cut) > 120 else s[:n].rsplit(" ", 1)[0]) + ("." if not cut.endswith(".") else "")
    return s

def gvp():
    raw = get("https://volcano.si.edu/news/WeeklyVolcanoRSS.xml")
    root = ET.fromstring(raw)
    out = []
    for it in root.iter("item"):
        t = (it.findtext("title") or "").strip()
        pt = None
        for ch in it:
            if ch.tag.endswith("point"):
                pt = (ch.text or "").split()
        m = re.match(r"^(.*?)\s*\(([^)]*)\)\s*-\s*Report for\s*(.*?)\s*-\s*(.*)$", t)
        if not m or not pt or len(pt) < 2:
            continue
        g = it.findtext("guid") or ""
        vn = re.search(r"vn_(\d+)", g)
        out.append({"vnum": vn.group(1) if vn else None, "name": m.group(1).strip(), "country": m.group(2).strip(),
                    "week": m.group(3).strip(), "status": m.group(4).strip(),
                    "lat": float(pt[0]), "lon": float(pt[1]), "text": clean(it.findtext("description")),
                    "src": "Smithsonian Global Volcanism Program / USGS weekly report"})
    return out

def hans():
    j = json.loads(get("https://volcanoes.usgs.gov/hans-public/api/volcano/getCapElevated"))
    out = []
    for v in j if isinstance(j, list) else []:
        try:
            lat, lon = float(v.get("latitude")), float(v.get("longitude"))
        except (TypeError, ValueError):
            continue
        lvl = (v.get("alert_level") or "").upper()
        if lvl in ("", "NORMAL", "UNASSIGNED"):
            continue
        name = re.sub(r"\s+Volcano$", "", (v.get("volcano_name_appended") or v.get("volcano_name") or "").strip())
        out.append({"vnum": str(v.get("vnum") or "") or None, "name": name, "country": "United States",
                    "lat": lat, "lon": lon, "level": lvl.title(), "color": (v.get("color_code") or "").title(),
                    "obs": v.get("obs_fullname") or "", "sent": v.get("sent_date_cap") or v.get("pubDate") or "",
                    "text": clean(v.get("synopsis")), "url": v.get("notice_url") or "",
                    "src": "USGS Volcano Hazards Program"})
    return out

GD = {"EQ": "Earthquake", "TC": "Tropical cyclone", "FL": "Flood", "VO": "Volcano", "DR": "Drought", "WF": "Wildfire", "TS": "Tsunami"}
def gdacs():
    j = None
    for u in ("https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP",
              "https://www.gdacs.org/gdacsapi/api/Events/geteventlist/latest"):
        try:
            j = json.loads(get(u)); break
        except Exception as e:
            print("gdacs", u, e, file=sys.stderr)
    out = []
    for f in (j or {}).get("features", []):
        p, g = f.get("properties") or {}, f.get("geometry") or {}
        c = g.get("coordinates") or []
        if g.get("type") != "Point" or len(c) < 2:
            continue
        sev = p.get("severitydata") or {}
        out.append({"id": f"{p.get('eventtype')}{p.get('eventid')}", "type": GD.get(p.get("eventtype"), p.get("eventtype") or ""),
                    "level": (p.get("alertlevel") or "").title(), "name": clean(p.get("name"), 160),
                    "country": p.get("country") or "", "lat": float(c[1]), "lon": float(c[0]),
                    "from": p.get("fromdate") or "", "to": p.get("todate") or "",
                    "current": str(p.get("iscurrent")).lower() == "true", "sev": clean(sev.get("severitytext"), 200),
                    "src": "GDACS (UN / European Commission)"})
    return out

def gdacs_recent():
    """Floods and tropical cyclones worldwide, every alert level (green too), still going in the past 3 days."""
    t1 = time.gmtime(); t0 = time.gmtime(time.time() - 21 * 86400)
    d = lambda t: time.strftime("%Y-%m-%d", t)
    u = ("https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH?eventlist=FL;TC&alertlevel=Green;Orange;Red"
         f"&fromDate={d(t0)}&toDate={d(t1)}&fromdate={d(t0)}&todate={d(t1)}")
    j = json.loads(get(u, 60))
    out, cut = [], time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(time.time() - 3 * 86400))
    for f in j.get("features", []):
        p, g = f.get("properties") or {}, f.get("geometry") or {}
        c = g.get("coordinates") or []
        if p.get("eventtype") not in ("FL", "TC") or g.get("type") != "Point" or len(c) < 2:
            continue
        if (p.get("todate") or "") < cut:
            continue
        sev = p.get("severitydata") or {}
        out.append({"id": f"{p.get('eventtype')}{p.get('eventid')}", "type": GD.get(p.get("eventtype")), "level": (p.get("alertlevel") or "").title(),
                    "name": clean(p.get("name"), 160), "country": p.get("country") or "", "lat": float(c[1]), "lon": float(c[0]),
                    "from": p.get("fromdate") or "", "to": p.get("todate") or "", "sev": clean(sev.get("severitytext"), 200),
                    "src": "GDACS (UN / European Commission)"})
    return out

def main(outdir):
    res = {"at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    ok = 0
    for k, f in (("weekly", gvp), ("usgs", hans), ("gdacs", gdacs), ("recent", gdacs_recent)):
        try:
            res[k] = f(); ok += 1
        except Exception as e:
            print("::warning::world_hazards", k, e); res[k] = None
    if not ok:
        sys.exit(1)
    os.makedirs(os.path.join(outdir, "hazards"), exist_ok=True)
    with open(os.path.join(outdir, "hazards", "world.json"), "w") as fh:
        json.dump(res, fh, separators=(",", ":"), ensure_ascii=False)
    print("world hazards:", {k: (len(v) if isinstance(v, list) else v) for k, v in res.items()})

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
