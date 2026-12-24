#!/usr/bin/env python3
"""Weather anywhere on Earth for Earth Watch (run by tools/mirror_pass.sh, once an hour; NOAA NCEP GFS, public domain).

  python3 gfs_world.py <out dir>

Reads only the fields it needs from the GFS 1-degree files on AWS (noaa-gfs-bdp-pds) and writes
  <out>/wx/world.bin   LAYERS below, one after the other: 360 x 181 bytes each, row 0 = 90 N, column 0 = 0 E; 255 = none
  <out>/wx/world.json  {"valid", "cycle", "layers": {name: [index, scale, offset]}, "days": [[from, to], ...]}   value = byte / scale + offset
Now (the 3-hourly step nearest the clock): rh %, cloud % (whole sky), gust m/s, rate mm/h (rain or melted snow), ptype (0 none, 1 rain, 2 snow, 3 ice), vis km.
Outlook, three 24-hour windows from the last 6-hour step: hi0-2 and lo0-2 degC, pr0-2 mm (rain or melted snow), sn0-2 share of the wet time that is snow %.
Exits 1 and writes nothing if no cycle could be read, so the mirror keeps the old copy.
"""
import concurrent.futures as cf, datetime as dt, json, os, sys, urllib.request
import numpy as np

OUT = sys.argv[1] if len(sys.argv) > 1 else "new"
UTC = dt.timezone.utc
now = dt.datetime.now(UTC)
UA = {"User-Agent": "EarthlightRadio-data-mirror"}
NI, NJ = 360, 181

def get(url, rng=None):
    h = dict(UA)
    if rng: h["Range"] = f"bytes={rng[0]}-{'' if rng[1] is None else rng[1]}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=60) as r:
        return r.read()

def decode(blob):
    import eccodes
    gid = eccodes.codes_new_from_message(blob)
    try:
        if (eccodes.codes_get(gid, "Ni"), eccodes.codes_get(gid, "Nj")) != (NI, NJ): raise ValueError("unexpected grid")
        eccodes.codes_set(gid, "missingValue", 9.999e20)
        v = eccodes.codes_get_values(gid).reshape(NJ, NI)
        return np.where(v > 9e20, np.nan, v)
    finally:
        eccodes.codes_release(gid)

def fields(cyc, fh, want):
    """want: {name: (variable, level, test on the time text)} -> {name: grid}"""
    h = f"{cyc:%H}"
    url = f"https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{cyc:%Y%m%d}/{h}/atmos/gfs.t{h}z.pgrb2.1p00.f{fh:03d}"
    idx = [l.split(":") for l in get(url + ".idx").decode().splitlines()]
    out = {}
    for name, (var, lev, ok) in want.items():
        i = next(i for i, p in enumerate(idx) if p[3] == var and p[4] == lev and ok(p[5]))
        start = int(idx[i][1]); end = next((int(p[1]) - 1 for p in idx[i + 1:] if int(p[1]) > start), None)
        out[name] = decode(get(url, (start, end)))
    return out

def cycle(cyc):
    age = (now - cyc).total_seconds() / 3600
    step = max(3, round(age / 3) * 3)                  # f000 has no rain rate
    first = int(age // 6) * 6                          # the outlook starts at the last 6-hour step
    point = lambda s: s.endswith("hour fcst")
    span = lambda a, b, kind: (lambda s: s == f"{a}-{b} hour {kind} fcst")
    jobs = {"now": (step, {"rh": ("RH", "2 m above ground", point), "cloud": ("TCDC", "entire atmosphere", point), "gust": ("GUST", "surface", point),
                           "rate": ("PRATE", "surface", point), "vis": ("VIS", "surface", point), "rain": ("CRAIN", "surface", point), "snow": ("CSNOW", "surface", point),
                           "ice": ("CFRZR", "surface", point), "pel": ("CICEP", "surface", point)})}
    for k in range(12):
        a, b = first + 6 * k, first + 6 * k + 6
        jobs[k] = (b, {"hi": ("TMAX", "2 m above ground", span(a, b, "max")), "lo": ("TMIN", "2 m above ground", span(a, b, "min")),
                       "pr": ("APCP", "surface", span(a, b, "acc")), "sn": ("CSNOW", "surface", span(a, b, "ave"))})
    with cf.ThreadPoolExecutor(6) as p:
        got = dict(zip(jobs, p.map(lambda j: fields(cyc, *j), jobs.values())))
    return step, first, got

for back in range(5):
    base = now.replace(minute=0, second=0, microsecond=0, hour=now.hour - now.hour % 6) - dt.timedelta(hours=6 * back)
    try:
        step, first, got = cycle(base); break
    except Exception as e:
        print(f"gfs_world {base:%Y-%m-%d %HZ}: {type(e).__name__} {e}", file=sys.stderr)
else:
    sys.exit(1)

n = got["now"]
wet = n["rate"] * 3600 >= .05
ptype = np.where(~wet, 0, np.where((n["ice"] > .5) | (n["pel"] > .5), 3, np.where(n["snow"] > .5, 2, 1)))
layers = {"rh": (n["rh"], 2, 0), "cloud": (n["cloud"], 2, 0), "gust": (n["gust"], 3, 0), "rate": (n["rate"] * 3600, 10, 0), "ptype": (ptype, 1, 0), "vis": (n["vis"] / 1000, 10, 0)}
for d in range(3):
    six = [got[k] for k in range(4 * d, 4 * d + 4)]
    pr = np.array([s["pr"] for s in six]); sn = np.array([s["sn"] for s in six])
    tot = pr.sum(axis=0)
    layers[f"hi{d}"] = (np.max([s["hi"] for s in six], axis=0) - 273.15, 2, -70)
    layers[f"lo{d}"] = (np.min([s["lo"] for s in six], axis=0) - 273.15, 2, -70)
    layers[f"pr{d}"] = (tot, 2, 0)
    layers[f"sn{d}"] = ((np.clip(sn, 0, 1) * pr).sum(axis=0) / np.maximum(tot, 1e-6) * 100, 2, 0)

blob, meta = b"", {}
for i, (k, (v, scale, off)) in enumerate(layers.items()):
    b = np.clip(np.round((np.nan_to_num(v, nan=1e9) - off) * scale), 0, 254)
    blob += np.where(np.isnan(v), 255, b).astype(np.uint8).tobytes()
    meta[k] = [i, scale, off]
iso = lambda h: (base + dt.timedelta(hours=h)).strftime("%Y-%m-%dT%H:%MZ")
os.makedirs(f"{OUT}/wx", exist_ok=True)
open(f"{OUT}/wx/world.bin", "wb").write(blob)
json.dump({"valid": iso(step), "cycle": iso(0), "nx": NI, "ny": NJ, "layers": meta, "days": [[iso(first + 24 * d), iso(first + 24 * d + 24)] for d in range(3)],
           "encoding": "value = byte / scale + offset; 255 = none", "source": "NOAA NCEP GFS 1 degree (noaa-gfs-bdp-pds)"}, open(f"{OUT}/wx/world.json", "w"))
print(f"GFS world weather valid {iso(step)} (cycle {iso(0)}), {len(blob)} bytes")
