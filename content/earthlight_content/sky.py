"""Dates of sky events computed here, so titles never depend on a typed-in date.
Full moons: Jean Meeus, Astronomical Algorithms, 2nd ed., chapter 49 (accurate to about a minute)."""
import math, datetime as dt
from .util import UTC

def _jd_to_dt(jd):
    return dt.datetime(2000, 1, 1, 12, tzinfo=UTC) + dt.timedelta(days=jd - 2451545.0)

def full_moon(k):
    """k = n + 0.5 lunations after the new moon of 2000-01-06."""
    T = k / 1236.85
    jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T**2 - 0.000000150 * T**3 + 0.00000000073 * T**4
    E = 1 - 0.002516 * T - 0.0000074 * T**2
    r = math.radians
    M = r(2.5534 + 29.10535670 * k - 0.0000014 * T**2 - 0.00000011 * T**3)
    Mp = r(201.5643 + 385.81693528 * k + 0.0107582 * T**2 + 0.00001238 * T**3 - 0.000000058 * T**4)
    F = r(160.7108 + 390.67050284 * k - 0.0016118 * T**2 - 0.00000227 * T**3 + 0.000000011 * T**4)
    O = r(124.7746 - 1.56375588 * k + 0.0020672 * T**2 + 0.00000215 * T**3)
    c = (-0.40614 * math.sin(Mp) + 0.17302 * E * math.sin(M) + 0.01614 * math.sin(2 * Mp) + 0.01043 * math.sin(2 * F)
         + 0.00734 * E * math.sin(Mp - M) - 0.00515 * E * math.sin(Mp + M) + 0.00209 * E * E * math.sin(2 * M)
         - 0.00111 * math.sin(Mp - 2 * F) - 0.00057 * math.sin(Mp + 2 * F) + 0.00056 * E * math.sin(2 * Mp + M)
         - 0.00042 * math.sin(3 * Mp) + 0.00042 * E * math.sin(M + 2 * F) + 0.00038 * E * math.sin(M - 2 * F)
         - 0.00024 * E * math.sin(2 * Mp - M) - 0.00017 * math.sin(O) - 0.00007 * math.sin(Mp + 2 * M)
         + 0.00004 * math.sin(2 * Mp - 2 * F) + 0.00004 * math.sin(3 * M) + 0.00003 * math.sin(Mp + M - 2 * F)
         + 0.00003 * math.sin(2 * Mp + 2 * F) - 0.00003 * math.sin(Mp + M + 2 * F) + 0.00003 * math.sin(Mp - M + 2 * F)
         - 0.00002 * math.sin(Mp - M - 2 * F) - 0.00002 * math.sin(3 * Mp + M) + 0.00002 * math.sin(4 * Mp))
    jde += c
    # TT -> UTC: about 69 s in the 2020s
    return _jd_to_dt(jde) - dt.timedelta(seconds=69)

def full_moons_between(a, b):
    k0 = math.floor(((a - dt.datetime(2000, 1, 6, tzinfo=UTC)).days) / 29.530588861) - 1
    out = []
    for k in range(k0, k0 + 40):
        t = full_moon(k + 0.5)
        if t > b: break
        if t >= a: out.append(t)
    return out

def events_in(station, start, end, cal=()):
    """Calendar events that a live block on this station covers, as events the title code understands.
    cal: entries from events/calendar.json (and launches found by the desk). If the calendar has no full
    moons (it ran out), full moons are computed here for the Moon station."""
    out = []
    for e in cal:
        if station in (e.get("stations") or []) and e["start"] < end and e["end"] > start: out.append(as_event(e, station))
    if station == "moon" and not any(e.get("key") == "moon" for e in cal):
        for t in full_moons_between(start, end):
            out.append({"station": "moon", "key": "cal", "kind": "Full moon", "title": f"Full Moon, {t:%H:%M} UTC {t:%b} {t.day}, {t.year}",
                        "id": "fm-" + t.isoformat(), "at": t, "fields": {}, "score": 40, "source_label": "Computed Live",
                        "line": f"Full moon at {t:%H:%M} UTC (computed)."})
    return out

SOURCE_LABEL = {"NASA": "NASA Data", "IMO": "IMO Data", "IMO / AMS": "IMO Data", "NWS": "NWS Data",
                "computed (Meeus)": "Computed Live", "Launch Library 2": "Launch Library 2 Data"}

def as_event(e, station=""):
    return {"station": station, "key": "cal", "cal_key": e.get("key"), "kind": e.get("source") or "Calendar", "title": e["title"],
            "id": e["id"], "at": e["at"], "fields": {}, "score": e.get("score", 40), "line": e.get("line", ""),
            "source_label": SOURCE_LABEL.get(e.get("source", ""), ""), "link": e.get("url", "")}

def _jde(t):
    return (t - dt.datetime(2000, 1, 1, 12, tzinfo=UTC)).total_seconds() / 86400 + 2451545.0

def season(year, which):
    """Equinoxes and solstices: Meeus chapter 27 (accurate to about a minute). which: 0 March, 1 June, 2 September, 3 December."""
    Y = (year - 2000) / 1000
    jde0 = [2451623.80984 + 365242.37404 * Y + 0.05169 * Y**2 - 0.00411 * Y**3 - 0.00057 * Y**4,
            2451716.56767 + 365241.62603 * Y + 0.00325 * Y**2 + 0.00888 * Y**3 - 0.00030 * Y**4,
            2451810.21715 + 365242.01767 * Y - 0.11575 * Y**2 + 0.00337 * Y**3 + 0.00078 * Y**4,
            2451900.05952 + 365242.74049 * Y - 0.06223 * Y**2 - 0.00823 * Y**3 + 0.00032 * Y**4][which]
    T = (jde0 - 2451545.0) / 36525
    W = math.radians(35999.373 * T - 2.47)
    dl = 1 + 0.0334 * math.cos(W) + 0.0007 * math.cos(2 * W)
    A = [485, 203, 199, 182, 156, 136, 77, 74, 70, 58, 52, 50, 45, 44, 29, 18, 17, 16, 14, 12, 12, 12, 9, 8]
    B = [324.96, 337.23, 342.08, 27.85, 73.14, 171.52, 222.54, 296.72, 243.58, 119.81, 297.17, 21.02, 247.54,
         325.15, 60.93, 155.12, 288.79, 198.04, 199.76, 95.39, 287.11, 320.81, 227.73, 15.45]
    C = [1934.136, 32964.467, 20.186, 445267.112, 45036.886, 22518.443, 65928.934, 3034.906, 9037.513, 33718.147,
         150.678, 2281.226, 29929.562, 31555.956, 4443.417, 67555.328, 4562.452, 62894.029, 31436.921, 14577.848,
         31931.756, 34777.259, 1222.114, 16859.074]
    S = sum(a * math.cos(math.radians(b + c * T)) for a, b, c in zip(A, B, C))
    return _jd_to_dt(jde0 + 0.00001 * S / dl) - dt.timedelta(seconds=69)

def moon_distance_km(t):
    """Earth-Moon distance (centre to centre), Meeus chapter 47 main terms; good to about 100 km, enough to rank full moons."""
    T = (_jde(t) - 2451545.0) / 36525
    r = math.radians
    D = r(297.8501921 + 445267.1114034 * T)
    M = r(357.5291092 + 35999.0502909 * T)
    Mp = r(134.9633964 + 477198.8675055 * T)
    F = r(93.2720950 + 483202.0175233 * T)
    E = 1 - 0.002516 * T
    terms = [(0, 0, 1, 0, -20905355), (2, 0, -1, 0, -3699111), (2, 0, 0, 0, -2955968), (0, 0, 2, 0, -569925),
             (0, 1, 0, 0, 48888), (0, 0, 0, 2, -3149), (2, 0, -2, 0, 246158), (2, -1, -1, 0, -152138),
             (2, 0, 1, 0, -170733), (2, -1, 0, 0, -204586), (0, 1, -1, 0, -129620), (1, 0, 0, 0, 108743),
             (0, 1, 1, 0, 104755), (2, 0, 0, -2, 10321), (0, 0, 1, 2, 0), (0, 0, 1, -2, 79661),
             (4, 0, -1, 0, -34782), (0, 0, 3, 0, -23210), (4, 0, -2, 0, -21636), (2, 1, -1, 0, 24208),
             (2, 1, 0, 0, 30824), (1, 0, -1, 0, -8379), (1, 1, 0, 0, -16675), (2, -1, 1, 0, -12831),
             (2, 0, 2, 0, -10445), (4, 0, 0, 0, -11650), (2, 0, -3, 0, 14403), (0, 1, -2, 0, -7003),
             (2, -1, -2, 0, 10056), (1, 0, 1, 0, 6322), (2, -2, 0, 0, -9884)]
    s = 0
    for d, m, mp, f, c in terms:
        s += c * (E ** abs(m)) * math.cos(d * D + m * M + mp * Mp + f * F)
    return 385000.56 + s / 1000
