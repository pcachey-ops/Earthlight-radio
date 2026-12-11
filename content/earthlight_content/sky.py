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

def events_in(station, start, end, extra=()):
    """Scheduled events that fall inside a live block: computed full moons for the Moon station,
    plus any entries in calendar.json (each with its source)."""
    out = []
    if station == "moon":
        for t in full_moons_between(start, end):
            out.append({"station": "moon", "key": "moon", "kind": "The Moon", "title": "Full Moon", "id": "fm-" + t.isoformat(),
                        "at": t, "fields": {"phase": "Full Moon"}, "score": 40})
    for e in extra:
        if e.get("station") == station and start <= e["at"] < end: out.append(e)
    return out
