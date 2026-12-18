#!/usr/bin/env python3
"""Space right now, for the Launch & Sky and Night Sky pages (competitor idea #5).

Writes <out>/space/now.json. Every part is read on its own: a source that fails is left out
(the page shows only what is there). All sources are NASA / JPL, public:
  - dsn:       NASA Deep Space Network Now (eyes.nasa.gov/dsn/data/dsn.xml + config.xml): which spacecraft each antenna talks to
  - neo:       JPL CNEOS close approaches (ssd-api.jpl.nasa.gov/cad.api): asteroids passing within 0.05 au in the next 30 days
  - counts:    JPL Small-Body Database (sbdb_query.api): known asteroids, near-Earth asteroids, comets
  - fireballs: JPL CNEOS fireballs (fireball.api): the latest bright meteors seen by U.S. government sensors
  - cme:       NASA CCMC DONKI WSA-Enlil runs: predicted CME arrival times at Earth
  - grb:       NASA GCN Circulars: the latest gamma-ray burst reports
"""
import json, os, re, sys, time, html, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone

UA = {"User-Agent": "EarthlightRadio-data-mirror/1.0 (+https://earthlightradio.com)"}
NOW = datetime.now(timezone.utc)

def get(url, timeout=40, accept=None):
    h = dict(UA)
    if accept: h["Accept"] = accept
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        return r.read()

def jget(url, **k): return json.loads(get(url, **k))

STATIONS = {"gdscc": "Goldstone, California", "mdscc": "Madrid, Spain", "cdscc": "Canberra, Australia"}

def dsn():
    names = {}
    try:
        cfg = ET.fromstring(get("https://eyes.nasa.gov/dsn/config.xml"))
        for sc in cfg.iter("spacecraft"):
            n = (sc.get("name") or "").lower()
            if n: names[n] = sc.get("friendlyName") or sc.get("name")
    except Exception as e:
        print("dsn config:", e, file=sys.stderr)
    root = ET.fromstring(get("https://eyes.nasa.gov/dsn/data/dsn.xml?r=%d" % int(time.time())))
    out, station = [], None
    for el in root:
        if el.tag == "station":
            station = el.get("name")
        elif el.tag == "dish" and station:
            tgts = []
            for t in el.iter("target"):
                n = (t.get("name") or "").strip()
                if not n or n.upper() in ("DSN", "DSS", "TEST", "NONE") or n.upper().startswith("DSS"): continue
                try: km = float(t.get("downlegRange") or t.get("uplegRange") or -1)
                except ValueError: km = -1
                try: rtlt = float(t.get("rtlt") or -1)
                except ValueError: rtlt = -1
                tgts.append({"code": n, "name": names.get(n.lower(), n), "km": km if km > 0 else None, "rtlt_s": rtlt if rtlt > 0 else None})
            up = any(s.get("active") == "true" for s in el.iter("upSignal"))
            down = any(s.get("active") == "true" for s in el.iter("downSignal"))
            if tgts:
                out.append({"station": station, "place": STATIONS.get(station, station), "dish": el.get("name"),
                            "targets": tgts, "up": up, "down": down})
    return out

def neo():
    q = urllib.parse.urlencode({"date-min": "now", "date-max": "+30", "dist-max": "0.05", "sort": "date", "fullname": "true", "diameter": "true"})
    j = jget("https://ssd-api.jpl.nasa.gov/cad.api?" + q)
    f = j.get("fields", []); rows = [dict(zip(f, r)) for r in j.get("data", [])]
    out = []
    for r in rows:
        try:
            au = float(r["dist"]); ld = au * 389.17   # 1 au = 389.17 lunar distances
            out.append({"name": (r.get("fullname") or r.get("des") or "").strip(), "at": r.get("cd"), "ld": round(ld, 2),
                        "km": round(au * 149597870.7), "kms": round(float(r.get("v_rel") or 0), 1),
                        "h": float(r["h"]) if r.get("h") else None, "diam_km": float(r["diameter"]) if r.get("diameter") else None})
        except Exception:
            pass
    return {"count": len(out), "next": out[:12]}

def counts():
    out = {}
    for k, q in (("asteroids", {"sb-kind": "a"}), ("neas", {"sb-group": "neo", "sb-kind": "a"}), ("comets", {"sb-kind": "c"})):
        try:
            q = dict(q, fields="spkid", limit="1")
            j = jget("https://ssd-api.jpl.nasa.gov/sbdb_query.api?" + urllib.parse.urlencode(q))
            if j.get("count") is not None: out[k] = int(j["count"])
        except Exception as e:
            print("sbdb", k, e, file=sys.stderr)
    return out

def fireballs():
    j = jget("https://ssd-api.jpl.nasa.gov/fireball.api?limit=8&req-loc=true")
    f = j.get("fields", []); out = []
    for r in j.get("data", []):
        d = dict(zip(f, r))
        def num(x):
            try: return float(x)
            except (TypeError, ValueError): return None
        lat, lon = num(d.get("lat")), num(d.get("lon"))
        if lat is not None and d.get("lat-dir") == "S": lat = -lat
        if lon is not None and d.get("lon-dir") == "W": lon = -lon
        out.append({"at": d.get("date"), "lat": lat, "lon": lon, "alt_km": num(d.get("alt")), "kms": num(d.get("vel")),
                    "energy_kt": num(d.get("impact-e")), "energy_j": num(d.get("energy"))})
    return out

def cme():
    start = (NOW - timedelta(days=7)).strftime("%Y-%m-%d")
    sims = jget("https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/WSAEnlilSimulations?startDate=" + start, timeout=60) or []
    arrivals = []
    for s in sims:
        t = s.get("estimatedShockArrivalTime")
        if not t: continue
        try: at = datetime.strptime(t.replace("Z", ""), "%Y-%m-%dT%H:%M").replace(tzinfo=timezone.utc)
        except ValueError: continue
        cmes = s.get("cmeInputs") or []
        arrivals.append({"arrival": at.strftime("%Y-%m-%dT%H:%MZ"), "glancing": bool(s.get("isEarthGB")),
                         "kp_max": s.get("kp_90") or s.get("kp_180"), "run": s.get("modelCompletionTime"),
                         "cme_start": (cmes[0].get("cmeStartTime") if cmes else None), "speed": (cmes[0].get("speed") if cmes else None)})
    arrivals.sort(key=lambda a: (a["arrival"], a["run"] or ""))
    # the latest run per predicted arrival, and the CMEs of the past 7 days
    seen, uniq = set(), []
    for a in reversed(arrivals):
        if a["cme_start"] in seen: continue
        seen.add(a["cme_start"]); uniq.append(a)
    uniq.sort(key=lambda a: a["arrival"])
    n = 0
    try: n = len(jget("https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/CME?startDate=" + start, timeout=60) or [])
    except Exception as e: print("donki cme:", e, file=sys.stderr)
    return {"arrivals": uniq[-6:], "cmes_7d": n}

def grb():
    raw = get("https://gcn.nasa.gov/circulars?" + urllib.parse.urlencode({"query": "GRB", "limit": "30"}), accept="text/html").decode("utf-8", "replace")
    out, seen = [], set()
    for m in re.finditer(r'href="/circulars/(\d+)"[^>]*>(.*?)</a>', raw, re.S):
        num, title = int(m.group(1)), html.unescape(re.sub(r"<[^>]+>", "", m.group(2))).strip()
        mt = re.match(r"^(GRB\s?\d{6}[A-Z]?)\s*:\s*(.*)$", title)
        if not mt or num in seen: continue
        seen.add(num); out.append({"n": num, "grb": mt.group(1).replace("GRB", "GRB ").replace("  ", " "), "title": mt.group(2)[:140]})
    out.sort(key=lambda x: -x["n"])
    bursts = []
    for x in out:
        if x["grb"] not in [b["grb"] for b in bursts]: bursts.append(x)
    return bursts[:8]

def main():
    outdir = sys.argv[1] if len(sys.argv) > 1 else "."
    doc, ok = {"at": NOW.strftime("%Y-%m-%dT%H:%M:%SZ")}, 0
    for k, f in (("dsn", dsn), ("neo", neo), ("counts", counts), ("fireballs", fireballs), ("cme", cme), ("grb", grb)):
        try:
            doc[k] = f(); ok += 1
            print(k, "ok", len(doc[k]) if hasattr(doc[k], "__len__") else "")
        except Exception as e:
            print(k, "FAILED", e, file=sys.stderr)
    os.makedirs(os.path.join(outdir, "space"), exist_ok=True)
    if ok:
        json.dump(doc, open(os.path.join(outdir, "space", "now.json"), "w"), separators=(",", ":"))
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
