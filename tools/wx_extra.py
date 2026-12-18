#!/usr/bin/env python3
"""Extra live layers for the Weather desk (run by .github/workflows/data-mirror.yml; all sources NOAA, public domain).

  python3 wx_extra.py <out dir> [part ...]     parts: wind glm ptype (default: all)

Writes into <out>/wx/:
  wind.bin + wind.json   NOAA NCEP GFS 0.5 degree, 10 m wind (U then V), North America 10-75 N, 170-50 W.
  wind_g.bin + wind_g.json   the same wind for the whole planet at 1 degree (Earth Watch globe).
                         byte = round((m/s + 40) * 3), clamped 0..240. Read from the NOAA GFS archive on AWS (noaa-gfs-bdp-pds).
  glm.json               NOAA GOES-19 (east of 105 W) and GOES-18 (west of it) Geostationary Lightning Mapper flashes,
                         the past 15 minutes: [[lat, lon, minutes ago], ...] (noaa-goes19 / noaa-goes18 on AWS).
  ptype.png + ptype.json NOAA MRMS precipitation type (noaa-mrms-pds on AWS), latest: snow areas as white pixels,
                         everything else transparent. Plate carree, 0.05 degree, 130-60 W, 55-20 N.
Each part that fails is skipped (the workflow keeps the old copy).
"""
import datetime as dt, gzip, io, json, os, re, sys, urllib.request
import numpy as np

OUT = sys.argv[1] if len(sys.argv) > 1 else "new"
PARTS = sys.argv[2:] or ["wind", "glm", "ptype"]
UTC = dt.timezone.utc
now = dt.datetime.now(UTC)
os.makedirs(f"{OUT}/wx", exist_ok=True)
UA = {"User-Agent": "EarthlightRadio-data-mirror"}

def get(url, rng=None, timeout=60):
    h = dict(UA)
    if rng: h["Range"] = "bytes=%d-%s" % (rng[0], "" if rng[1] is None else rng[1])
    with urllib.request.urlopen(urllib.request.Request(url, headers=h), timeout=timeout) as r:
        return r.read()

def s3list(bucket, prefix):
    keys, tok = [], None
    while True:
        u = f"https://{bucket}.s3.amazonaws.com/?list-type=2&prefix={prefix}" + (f"&continuation-token={urllib.parse.quote(tok)}" if tok else "")
        x = get(u).decode()
        keys += re.findall(r"<Key>([^<]+)</Key>", x)
        m = re.search(r"<NextContinuationToken>([^<]+)</NextContinuationToken>", x)
        if not m: return keys
        tok = m.group(1)

import urllib.parse

def grib_messages(blob):
    import eccodes
    path = "/tmp/wx.grib2"; open(path, "wb").write(blob); out = []
    with open(path, "rb") as f:
        while True:
            gid = eccodes.codes_grib_new_from_file(f)
            if gid is None: break
            try:
                out.append({k: eccodes.codes_get(gid, k) for k in ("shortName", "Ni", "Nj", "latitudeOfFirstGridPointInDegrees", "longitudeOfFirstGridPointInDegrees",
                                                                    "iDirectionIncrementInDegrees", "jDirectionIncrementInDegrees")} | {"v": eccodes.codes_get_values(gid)})
            finally:
                eccodes.codes_release(gid)
    return out

def wind():
    base = now.replace(minute=0, second=0, microsecond=0, hour=now.hour - now.hour % 6)
    for back in range(0, 5):
        cyc = base - dt.timedelta(hours=6 * back)
        fh = max(0, min(120, round((now - cyc).total_seconds() / 3600 / 3) * 3))
        d, h = cyc.strftime("%Y%m%d"), cyc.strftime("%H")
        url = f"https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.{d}/{h}/atmos/gfs.t{h}z.pgrb2.0p50.f{fh:03d}"
        try:
            idx = get(url + ".idx").decode().splitlines()
            blob = b""
            for i, line in enumerate(idx):
                p = line.split(":")
                if p[3] in ("UGRD", "VGRD") and p[4] == "10 m above ground":
                    end = int(idx[i + 1].split(":")[1]) - 1 if i + 1 < len(idx) else None
                    blob += get(url, (int(p[1]), end))
            msgs = {m["shortName"]: m for m in grib_messages(blob)}
            u, v = msgs["10u"], msgs["10v"]; break
        except Exception as e:
            print(f"wind {cyc:%Y-%m-%d %HZ} f{fh:03d}: {e}", file=sys.stderr)
    else:
        raise RuntimeError("no GFS wind")
    ni, nj, dx = u["Ni"], u["Nj"], u["iDirectionIncrementInDegrees"]   # global, row 0 = 90 N, column 0 = 0 E
    U, V = u["v"].reshape(nj, ni), v["v"].reshape(nj, ni)
    r0, r1 = int((90 - 75) / dx), int((90 - 10) / dx)            # 75 N .. 10 N
    c0, c1 = int(190 / dx), int(310 / dx)                         # 170 W .. 50 W
    sub = lambda A: np.clip(np.round((A[r0:r1 + 1, c0:c1 + 1] + 40) * 3), 0, 240).astype(np.uint8)
    open(f"{OUT}/wx/wind.bin", "wb").write(sub(U).tobytes() + sub(V).tobytes())
    valid = cyc + dt.timedelta(hours=fh)
    json.dump({"nx": c1 - c0 + 1, "ny": r1 - r0 + 1, "lon0": 190 - 360, "lat0": 75, "d": dx, "valid": valid.strftime("%Y-%m-%dT%H:%MZ"),
               "cycle": cyc.strftime("%Y-%m-%dT%H:%MZ"), "fhour": fh, "encoding": "U grid then V grid, rows from lat0 southward; m/s = byte / 3 - 40",
               "source": "NOAA NCEP GFS 0.5 degree 10 m wind (noaa-gfs-bdp-pds)"}, open(f"{OUT}/wx/wind.json", "w"))
    # the whole planet at 1 degree (every second 0.5 degree point), for the Earth Watch globe
    step = max(1, round(1 / dx)); gl = lambda A: np.clip(np.round((A[::step, ::step] + 40) * 3), 0, 240).astype(np.uint8)
    GU, GV = gl(U), gl(V)
    open(f"{OUT}/wx/wind_g.bin", "wb").write(GU.tobytes() + GV.tobytes())
    json.dump({"nx": GU.shape[1], "ny": GU.shape[0], "lon0": 0, "lat0": 90, "d": dx * step, "valid": valid.strftime("%Y-%m-%dT%H:%MZ"),
               "cycle": cyc.strftime("%Y-%m-%dT%H:%MZ"), "fhour": fh, "encoding": "U grid then V grid, rows from 90 N southward, columns from 0 E eastward; m/s = byte / 3 - 40",
               "source": "NOAA NCEP GFS 0.5 degree 10 m wind (noaa-gfs-bdp-pds), every second point"}, open(f"{OUT}/wx/wind_g.json", "w"))
    print(f"wind GFS {cyc:%Y-%m-%d %HZ} f{fh:03d}")

def glm():
    import h5py
    t0 = now - dt.timedelta(minutes=15); out = []; files = 0
    for sat, west in (("noaa-goes19", False), ("noaa-goes18", True)):
        keys = []
        for hr in sorted({t0.replace(minute=0, second=0, microsecond=0), now.replace(minute=0, second=0, microsecond=0)}):
            try: keys += s3list(sat, hr.strftime("GLM-L2-LCFA/%Y/%j/%H/"))
            except Exception as e: print(f"glm list {sat}: {e}", file=sys.stderr)
        for k in keys:
            m = re.search(r"_s(\d{4})(\d{3})(\d{2})(\d{2})(\d{2})", k)
            st = dt.datetime.strptime("".join(m.groups()), "%Y%j%H%M%S").replace(tzinfo=UTC)
            if st < t0: continue
            try:
                with h5py.File(io.BytesIO(get(f"https://{sat}.s3.amazonaws.com/{k}")), "r") as f:
                    def rd(n):
                        d = f[n]; a = d[()].astype("float64")
                        if d.attrs.get("_Unsigned", b"") in (b"true", "true"): a = np.where(a < 0, a + 65536, a)
                        return a * float(np.ravel(d.attrs.get("scale_factor", [1]))[0]) + float(np.ravel(d.attrs.get("add_offset", [0]))[0])
                    if "flash_lat" not in f or f["flash_lat"].shape[0] == 0: files += 1; continue
                    la, lo = rd("flash_lat"), rd("flash_lon"); files += 1
                ago = round((now - st).total_seconds() / 60, 1)
                for a, b in zip(la, lo):
                    if not (10 <= a <= 75 and -170 <= b <= -50): continue
                    if (b <= -105) != west: continue
                    out.append([round(a, 2), round(b, 2), ago])
            except Exception as e:
                print(f"glm {k}: {e}", file=sys.stderr)
    if not files: raise RuntimeError("no GLM files")
    out.sort(key=lambda x: x[2]); out = out[:8000]
    json.dump({"at": now.strftime("%Y-%m-%dT%H:%MZ"), "minutes": 15, "files": files, "flashes": out,
               "source": "NOAA GOES-19 / GOES-18 Geostationary Lightning Mapper (GLM L2 LCFA)"}, open(f"{OUT}/wx/glm.json", "w"), separators=(",", ":"))
    print(f"glm {len(out)} flashes from {files} files")

def ptype():
    from PIL import Image
    day = now.strftime("%Y%m%d"); keys = []
    for d in sorted({(now - dt.timedelta(hours=1)).strftime("%Y%m%d"), day}):
        keys += [k for k in s3list("noaa-mrms-pds", f"CONUS/PrecipFlag_00.00/{d}/") if k.endswith(".grib2.gz")]
    k = sorted(keys)[-1]
    m = grib_messages(gzip.decompress(get("https://noaa-mrms-pds.s3.amazonaws.com/" + k)))[0]
    ni, nj, la0, lo0, dd = m["Ni"], m["Nj"], m["latitudeOfFirstGridPointInDegrees"], m["longitudeOfFirstGridPointInDegrees"], m["iDirectionIncrementInDegrees"]
    A = m["v"].reshape(nj, ni)                  # row 0 = north (55 N), column 0 = 130 W, 0.01 degree
    f = 5; A = A[: nj - nj % f, : ni - ni % f]
    snow = (A == 3).reshape(A.shape[0] // f, f, A.shape[1] // f, f).mean(axis=(1, 3))
    alpha = np.clip(snow * 2 * 255, 0, 255).astype(np.uint8)
    img = np.zeros(alpha.shape + (4,), np.uint8); img[..., 0:3] = 255; img[..., 3] = alpha
    Image.fromarray(img, "RGBA").save(f"{OUT}/wx/ptype.png", optimize=True)
    t = re.search(r"(\d{8})-(\d{6})", k).groups()
    json.dump({"valid": dt.datetime.strptime("".join(t), "%Y%m%d%H%M%S").strftime("%Y-%m-%dT%H:%MZ"), "lat0": round(la0, 3), "lon0": round((lo0 + 180) % 360 - 180, 3),
               "d": dd * f, "w": alpha.shape[1], "h": alpha.shape[0], "snow_pixels": int((alpha > 40).sum()),
               "source": "NOAA MRMS precipitation type (noaa-mrms-pds): white = snow"}, open(f"{OUT}/wx/ptype.json", "w"))
    print(f"ptype {k} snow px {(alpha > 40).sum()}")

ok = 0
for p in PARTS:
    try: globals()[p](); ok += 1
    except Exception as e: print(f"::warning::{p}: {e}", file=sys.stderr)
sys.exit(0 if ok else 1)
