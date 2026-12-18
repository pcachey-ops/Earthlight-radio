#!/usr/bin/env python3
"""Environment and Climate Change Canada data for the Weather desk (run by .github/workflows/data-mirror.yml).
Source: MSC GeoMet OGC API (api.weather.gc.ca), Open Government Licence - Canada, attribution "Environment and Climate Change Canada".

Writes <out>/wx/ca_alerts.json  {"at", "alerts": [{"ev", "type", "prov", "area", "ends", "geom"}]}   active warnings (not statements)
       <out>/wx/ca_cities.json  {"at", "cities": [{"name", "lat", "lon", "t", "cond", "obs"}]}        current temperature, big cities
       <out>/wx/ca_debug.json   the first item of each collection as it came, to check the field names
"""
import datetime as dt, json, os, sys, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else "new"
os.makedirs(f"{OUT}/wx", exist_ok=True)
API = "https://api.weather.gc.ca/collections/"
UA = {"User-Agent": "EarthlightRadio-data-mirror"}
now = dt.datetime.now(dt.timezone.utc)

def getj(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
        return json.load(r)

def en(v):
    if isinstance(v, dict): return v.get("en") or v.get("value") or next(iter(v.values()), None)
    return v

def simplify(g, step=0.02):
    """Round and thin polygon rings so the file stays small."""
    def ring(r):
        out, last = [], None
        for x, y in r:
            p = (round(x, 2), round(y, 2))
            if last is None or abs(p[0] - last[0]) >= step or abs(p[1] - last[1]) >= step: out.append(p); last = p
        return out if len(out) >= 4 else [(round(x, 2), round(y, 2)) for x, y in r]
    if not g: return None
    t, c = g.get("type"), g.get("coordinates")
    if t == "Polygon": return {"type": t, "coordinates": [ring(r) for r in c]}
    if t == "MultiPolygon": return {"type": t, "coordinates": [[ring(r) for r in p] for p in c]}
    return None

debug, ok = {}, 0
try:
    j = getj(API + "weather-alerts/items?f=json&lang=en&limit=2000")
    feats = j.get("features", []); debug["alert"] = (feats[0] if feats else None)
    if debug["alert"] and debug["alert"].get("geometry"): debug["alert"] = dict(debug["alert"], geometry=str(debug["alert"]["geometry"])[:300])
    alerts = []
    for f in feats:
        p = f.get("properties", {})
        typ = str(en(p.get("alert_type")) or en(p.get("type")) or "").lower()
        name = en(p.get("alert_name_en")) or en(p.get("alert_name")) or en(p.get("headline")) or ""
        status = str(en(p.get("status_en")) or en(p.get("status")) or "").lower()
        if "ended" in status or "cancel" in status: continue
        alerts.append({"ev": str(name), "type": typ, "prov": en(p.get("province")) or "", "area": en(p.get("feature_name_en")) or en(p.get("feature_name")) or "",
                       "ends": en(p.get("expiration_datetime")) or en(p.get("expires")) or None, "geom": simplify(f.get("geometry"))})
    json.dump({"at": now.strftime("%Y-%m-%dT%H:%MZ"), "alerts": alerts, "source": "Environment and Climate Change Canada (MSC GeoMet)"},
              open(f"{OUT}/wx/ca_alerts.json", "w"), separators=(",", ":"))
    print(f"Canada alerts {len(alerts)} of {len(feats)}"); ok += 1
except Exception as e:
    print(f"::warning::Canada alerts: {e}", file=sys.stderr)

CITIES = {"Toronto": "on-143", "Montréal": "qc-147", "Vancouver": "bc-74", "Calgary": "ab-52", "Edmonton": "ab-50", "Ottawa": "on-118",
          "Winnipeg": "mb-38", "Halifax": "ns-19", "Regina": "sk-32", "Québec City": "qc-133"}
try:
    cities = []
    for name, cid in CITIES.items():
        try:
            f = getj(API + f"citypageweather-realtime/items/{cid}?f=json&lang=en")
            if "city" not in debug: debug["city"] = {k: (v if k != "properties" else {kk: str(vv)[:400] for kk, vv in v.items()}) for k, v in f.items() if k != "links"}
            p = f.get("properties", {}); cc = p.get("currentConditions") or {}
            t = en((cc.get("temperature") or {}).get("value")) if isinstance(cc.get("temperature"), dict) else en(cc.get("temperature"))
            lon, lat = (f.get("geometry") or {}).get("coordinates", [None, None])[:2]
            cities.append({"name": name, "lat": lat, "lon": lon, "t": None if t in (None, "") else float(t),
                           "cond": en(cc.get("condition")) or "", "obs": en((cc.get("timestamp") or {})) if isinstance(cc.get("timestamp"), dict) else cc.get("timestamp")})
        except Exception as e:
            print(f"city {name}: {e}", file=sys.stderr)
    if cities:
        json.dump({"at": now.strftime("%Y-%m-%dT%H:%MZ"), "cities": cities, "source": "Environment and Climate Change Canada (MSC GeoMet citypage)"},
                  open(f"{OUT}/wx/ca_cities.json", "w"), separators=(",", ":"))
        print(f"Canada cities {len(cities)}"); ok += 1
except Exception as e:
    print(f"::warning::Canada cities: {e}", file=sys.stderr)
json.dump(debug, open(f"{OUT}/wx/ca_debug.json", "w"), indent=1, default=str)
sys.exit(0 if ok else 1)
