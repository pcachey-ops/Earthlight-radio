#!/usr/bin/env python3
"""Build atlas/countries.js for the Earthlight Atlas station.

Inputs (npm packages, unpacked; pass their folders):
  countries-list   (MIT)        names, capitals, continents, languages, currencies
  i18n-iso-countries (MIT)      ISO alpha-2 -> numeric codes (to match the world-atlas map shapes)
  cities-with-1000 (GeoNames, CC BY 4.0)   capital coordinates and time zones (feature code PPLC)
  world-atlas      (Natural Earth, public domain)   which countries have a shape on the 1:110m map

  npm pack countries-list i18n-iso-countries cities-with-1000 world-atlas   # then untar each
  python3 tools/learn/build_atlas.py <countries-list> <i18n-iso-countries> <cities-with-1000> <world-atlas> atlas/countries.js
"""
import json, sys, os

cl, iso, cities, atlas, out = sys.argv[1:6]
C = json.load(open(os.path.join(cl, "countries.min.json")))
LANG = json.load(open(os.path.join(cl, "languages.min.json")))
CUR = json.load(open(os.path.join(cl, "currencies.min.json")))
NUM = {a2: num for a2, a3, num, _ in json.load(open(os.path.join(iso, "codes.json")))}
W = json.load(open(os.path.join(atlas, "countries-110m.json")))
SHAPES = {g.get("id") for g in W["objects"]["countries"]["geometries"]}

# UN member states too small to have a shape on the 1:110m map: shown as a point at the capital
SMALL = set("AD AG BH BB CV KM DM GD KI LI MV MT MH MU FM MC NR PW KN LC VC WS SM ST SC SG TO TV VA".split())
SKIP = {"AQ", "TF"}  # Antarctica, French Southern and Antarctic Lands: no capital city

caps = {}
for line in open(os.path.join(cities, "cities1000.txt"), encoding="utf-8"):
    f = line.rstrip("\n").split("\t")
    if len(f) > 17 and f[7] == "PPLC":
        caps.setdefault(f[8], []).append({"name": f[1], "alt": f[3].split(","), "lat": float(f[4]), "lon": float(f[5]),
                                          "pop": int(f[14] or 0), "tz": f[17]})

def norm(s): return "".join(ch for ch in s.lower() if ch.isalpha())

rows = []
for a2, c in sorted(C.items(), key=lambda kv: kv[1]["name"]):
    if a2 in SKIP: continue
    num = NUM.get(a2)
    shape = num in SHAPES
    if not shape and a2 not in SMALL: continue
    cs = caps.get(a2) or []
    if not cs or not c.get("capital"): continue
    want = norm(c["capital"])
    best = next((x for x in cs if norm(x["name"]) == want or want in (norm(a) for a in x["alt"])), None)
    if best is None:
        best = max(cs, key=lambda x: x["pop"])
        if len(cs) > 1: print("capital match by population:", a2, c["capital"], "->", best["name"], file=sys.stderr)
    langs = [LANG[l]["name"] for l in c.get("languages", []) if l in LANG]
    curs = [CUR[k]["name"] for k in c.get("currency", []) if k in CUR][:1]
    rows.append([a2, num if shape else "", c["name"], c["capital"], round(best["lat"], 3), round(best["lon"], 3), best["tz"],
                 c["continent"], langs[:3], curs])

head = ("/* Earthlight Atlas: countries, capitals and the capital's coordinates and time zone.\n"
        "   Built by tools/learn/build_atlas.py from countries-list (MIT), i18n-iso-countries (MIT),\n"
        "   GeoNames capitals (CC BY 4.0, geonames.org) and the Natural Earth map in world-atlas (public domain).\n"
        "   Row: [ISO alpha-2, ISO numeric (map shape; empty = point only), name, capital, lat, lon, time zone, continent, languages, currencies] */\n")
with open(out, "w", encoding="utf-8") as fh:
    fh.write(head + "window.ATLAS_COUNTRIES = " + json.dumps(rows, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(rows), "countries,", sum(1 for r in rows if not r[1]), "as points", file=sys.stderr)
