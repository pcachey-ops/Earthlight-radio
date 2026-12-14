#!/usr/bin/env python3
"""NOAA GFS 2 m air temperature for the live globe's colour layer (run by .github/workflows/data-mirror.yml).

Fetches the newest GFS 1-degree forecast step closest to now from the NOMADS grib filter
(NOAA/NCEP, public domain): TMP at 2 m above ground and the LAND mask at the surface. Writes
  <out>/gfs/t2m.bin   360 x 181 bytes, row 0 = 90 N, column 0 = 0 E; byte = (degC + 70) * 2, clamped 0..254; 255 = none
  <out>/gfs/land.bin  same grid, 0..250 = land fraction x 250
  <out>/gfs/t2m.json  {"valid": ISO time, "cycle": ISO time, "fhour": n, "source": ...}
Exits 1 (and writes nothing) if no cycle could be read, so the mirror keeps the old copy.
"""
import datetime as dt, json, os, sys, urllib.request
import eccodes

OUT = sys.argv[1] if len(sys.argv) > 1 else "new"
UTC = dt.timezone.utc
now = dt.datetime.now(UTC)

def get(cycle, fh):
    d = cycle.strftime("%Y%m%d"); h = cycle.strftime("%H")
    url = ("https://nomads.ncep.noaa.gov/cgi-bin/filter_gfs_1p00.pl?"
           f"dir=%2Fgfs.{d}%2F{h}%2Fatmos&file=gfs.t{h}z.pgrb2.1p00.f{fh:03d}"
           "&var_TMP=on&var_LAND=on&lev_2_m_above_ground=on&lev_surface=on")
    req = urllib.request.Request(url, headers={"User-Agent": "EarthlightRadio-data-mirror"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()

def decode(blob):
    path = "/tmp/gfs.grib2"; open(path, "wb").write(blob); t2m = land = None; ni = nj = 0
    with open(path, "rb") as f:
        while True:
            gid = eccodes.codes_grib_new_from_file(f)
            if gid is None: break
            try:
                name, lev = eccodes.codes_get(gid, "shortName"), eccodes.codes_get(gid, "typeOfLevel")
                ni, nj = eccodes.codes_get(gid, "Ni"), eccodes.codes_get(gid, "Nj")
                vals = eccodes.codes_get_values(gid)
                if name == "2t" or (name == "t" and lev == "heightAboveGround"): t2m = vals
                elif name in ("lsm", "land") : land = vals
            finally:
                eccodes.codes_release(gid)
    if t2m is None or ni != 360 or nj != 181: raise ValueError(f"no 2 m temperature on a 360x181 grid ({ni}x{nj})")
    return t2m, land

# newest cycle first; GFS 1-degree files appear about 3.5-4.5 h after the cycle time
base = now.replace(minute=0, second=0, microsecond=0, hour=now.hour - now.hour % 6)
for back in range(0, 5):
    cycle = base - dt.timedelta(hours=6 * back)
    fh = max(0, min(120, round((now - cycle).total_seconds() / 3600 / 3) * 3))
    try:
        t2m, land = decode(get(cycle, fh)); break
    except Exception as e:
        print(f"cycle {cycle:%Y-%m-%d %HZ} f{fh:03d}: {e}", file=sys.stderr)
else:
    sys.exit(1)

os.makedirs(f"{OUT}/gfs", exist_ok=True)
tb = bytes(255 if v != v else max(0, min(254, int(round((v - 273.15 + 70) * 2)))) for v in t2m)
open(f"{OUT}/gfs/t2m.bin", "wb").write(tb)
if land is not None:
    open(f"{OUT}/gfs/land.bin", "wb").write(bytes(max(0, min(250, int(round(v * 250)))) for v in land))
valid = cycle + dt.timedelta(hours=fh)
json.dump({"valid": valid.strftime("%Y-%m-%dT%H:%MZ"), "cycle": cycle.strftime("%Y-%m-%dT%H:%MZ"), "fhour": fh,
           "grid": "1 degree, row 0 = 90N, column 0 = 0E", "encoding": "(degC + 70) * 2, 255 = none",
           "source": "NOAA NCEP GFS 1.0 degree, 2 m temperature, via NOMADS"}, open(f"{OUT}/gfs/t2m.json", "w"))
print(f"GFS {cycle:%Y-%m-%d %HZ} f{fh:03d} -> valid {valid:%H:%MZ}")
