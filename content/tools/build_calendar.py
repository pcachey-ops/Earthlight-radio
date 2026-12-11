"""Builds events/calendar.json: scheduled events that get a dated title ahead of time, a "Watch live"
retitle on the station that shows them, and (for the big ones) their own dedicated stream on /event/.

Every date is computed here (full moons, equinoxes, solstices, New Year time zones) or copied from the
source named next to it. Run:  python3 content/tools/build_calendar.py   (then commit events/calendar.json)

Sources, checked 2026-12-11:
  NASA GSFC, Eclipses During 2027: https://eclipse.gsfc.nasa.gov/OH/OH2027.html
  IMO Meteor Shower Calendar 2027: https://www.imo.net/files/meteor-shower/cal2027.pdf
  AMS meteor calendar (2026 peaks): https://www.amsmeteors.org/calendar/
  NWS seasons table (equinox/solstice times): https://www.weather.gov/media/ind/seasons.pdf
"""
import os, sys, json, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from earthlight_content import sky

U = dt.timezone.utc
T = lambda s: dt.datetime.fromisoformat(s.replace("Z", "+00:00"))
H = lambda h: dt.timedelta(hours=h)
iso = lambda t: t.astimezone(U).strftime("%Y-%m-%dT%H:%M:%SZ")
IMO = "https://www.imo.net/files/meteor-shower/cal2027.pdf"
AMS = "https://www.amsmeteors.org/calendar/"
NASA = "https://eclipse.gsfc.nasa.gov/OH/OH2027.html"
NWS = "https://www.weather.gov/media/ind/seasons.pdf"

def d(t):  return f"{t:%b} {t.day}, {t.year}"

def entry(eid, key, title, at, start, end, source, url, line, score, stations=(), dedicated=False, page="/sky/", lead_days=3):
    return {"id": eid, "key": key, "title": title, "at": iso(at), "start": iso(start), "end": iso(end), "source": source, "url": url,
            "line": line, "score": score, "stations": list(stations), "dedicated": dedicated, "page": page if dedicated else None,
            "lead_days": lead_days}

def meteors():
    out = []
    # (id, name, max time UT, ZHR, source, url, peak-night label)
    rows = [("geminids-2026", "Geminid", "2026-12-14T07:00:00Z", 150, "IMO / AMS", AMS, "Dec 13–14, 2026", None),
            ("quadrantids-2027", "Quadrantid", "2027-01-04T03:25:00Z", 80, "IMO", IMO, "Jan 3–4, 2027", "03:25 UTC Jan 4"),
            ("lyrids-2027", "Lyrid", "2027-04-23T01:40:00Z", 18, "IMO", IMO, "Apr 22–23, 2027", "01:40 UTC Apr 23"),
            ("eta-aquariids-2027", "Eta Aquariid", "2027-05-06T09:00:00Z", 50, "IMO", IMO, "May 5–6, 2027", "about 09:00 UTC May 6"),
            ("perseids-2027", "Perseid", "2027-08-13T09:00:00Z", 110, "IMO", IMO, "Aug 12–13, 2027", "08:00–10:00 UTC Aug 13"),
            ("orionids-2027", "Orionid", "2027-10-22T06:00:00Z", 20, "IMO", IMO, "Oct 21–22, 2027", None),
            ("leonids-2027", "Leonid", "2027-11-18T06:00:00Z", 15, "IMO", IMO, "Nov 17–18, 2027", "about 06:00 UTC Nov 18"),
            ("geminids-2027", "Geminid", "2027-12-14T20:00:00Z", 150, "IMO", IMO, "Dec 14, 2027", "about 20:00 UTC Dec 14")]
    for eid, name, at, zhr, src, url, night, when in rows:
        at = T(at)  # with no published maximum time (when=None), "at" is only the middle of the stream window
        line = (f"Peak of the {name} meteor shower: night of {night}" + (f", predicted maximum {when}" if when else "") +
                f". Expected rate at the peak (ZHR) about {zhr} meteors an hour under ideal dark skies ({src}).")
        big = zhr >= 50
        e = entry(eid, "meteors", f"{name} Meteor Shower Peak, {night}", at, at - H(10), at + H(1.5), src, url, line,
                  80 if zhr >= 100 else 60 if big else 30, stations=[], dedicated=big)
        e["time_known"] = bool(when); e["zhr"] = zhr
        out.append(e)
    return out

def eclipses():
    rows = [("annular-solar-2027-02-06", "Annular Solar Eclipse", "2027-02-06T16:00:00Z", 80, True,
             "Annular solar eclipse of Feb 6, 2027. Greatest eclipse 16:00 UTC near 31.3°S 48.5°W (off the coast of Brazil); central duration 7 min 51 s (NASA)."),
            ("penumbral-lunar-2027-02-20", "Penumbral Lunar Eclipse", "2027-02-20T23:13:00Z", 40, False,
             "Penumbral lunar eclipse of Feb 20, 2027, from 21:12 to 01:13 UTC, greatest at 23:13 UTC (NASA)."),
            ("penumbral-lunar-2027-07-18", "Penumbral Lunar Eclipse", "2027-07-18T16:03:00Z", 25, False,
             "Penumbral lunar eclipse of Jul 18, 2027, from 15:57 to 16:09 UTC (NASA)."),
            ("total-solar-2027-08-02", "Total Solar Eclipse", "2027-08-02T10:07:00Z", 100, True,
             "Total solar eclipse of Aug 2, 2027. Greatest eclipse 10:07 UTC near 25.5°N 33.2°E (Egypt); totality up to 6 min 23 s (NASA)."),
            ("penumbral-lunar-2027-08-17", "Penumbral Lunar Eclipse", "2027-08-17T07:14:00Z", 30, False,
             "Penumbral lunar eclipse of Aug 17, 2027, from 05:24 to 09:03 UTC, greatest at 07:14 UTC (NASA).")]
    out = []
    for eid, name, at, score, ded, line in rows:
        at = T(at)
        out.append(entry(eid, "eclipse", f"{name}, {d(at)}", at, at - H(3), at + H(3), "NASA", NASA, line, score,
                         stations=["moon"] if "Lunar" in name else [], dedicated=ded, lead_days=14 if score >= 100 else 5))
    return out

def seasons():
    # NWS table for 2026-2027 (times in the title stay at date level; the description gives the minute)
    rows = [("dec-solstice-2026", "December Solstice", "2026-12-21T20:50:00Z"), ("mar-equinox-2027", "March Equinox", "2027-03-20T20:25:00Z"),
            ("jun-solstice-2027", "June Solstice", "2027-06-21T14:11:00Z"), ("sep-equinox-2027", "September Equinox", "2027-09-23T06:02:00Z"),
            ("dec-solstice-2027", "December Solstice", "2027-12-22T02:42:00Z")]
    out = []
    for eid, name, at in rows:
        at = T(at)
        out.append(entry(eid, "season", f"{name}, {d(at)}", at, at - H(12), at + H(6), "NWS", NWS,
                         f"The {name.lower()} is at {at:%H:%M} UTC on {d(at)} (National Weather Service table).", 40, stations=["sun"]))
    return out

def full_moons(a, b):
    out, by_year = [], {}
    for t in sky.full_moons_between(a, b):
        by_year.setdefault(t.year, []).append((sky.moon_distance_km(t), t))
    for y, lst in by_year.items():
        closest = min(lst)[1] if len(lst) >= 12 else None              # only rank a year we have every full moon of
        for km, t in lst:
            tag = " · Closest Full Moon of " + str(y) if t == closest else ""
            out.append(entry(f"full-moon-{t:%Y-%m-%d}", "moon", f"Full Moon, {t:%H:%M} UTC {d(t)}{tag}", t, t - H(10), t + H(10),
                             "computed (Meeus)", "", f"Full moon at {t:%H:%M} UTC on {d(t)}, about {round(km, -2):,.0f} km from Earth (computed){'; the closest full moon of ' + str(y) if tag else ''}.",
                             70 if tag else 40, stations=["moon"]))
    return out

def holidays():
    out = []
    # New Year 2027 reaches UTC+14 (Kiribati, Line Islands) at 10:00 UTC Dec 31 and UTC-12 at 12:00 UTC Jan 1.
    parts = [("2026-12-31T09:30:00Z", "2026-12-31T19:15:00Z", "UTC+14 to UTC+5"), ("2026-12-31T19:15:00Z", "2027-01-01T04:15:00Z", "UTC+4 to UTC-4"),
             ("2027-01-01T04:15:00Z", "2027-01-01T12:15:00Z", "UTC-5 to UTC-12")]
    for i, (s, e, zones) in enumerate(parts, 1):
        out.append(entry(f"new-year-2027-part{i}", "newyear", f"New Year 2027 Around the World, Part {i} of 3 ({zones})", T(s), T(s), T(e),
                         "time zone offsets", "", f"Midnight, Jan 1, 2027 in time zones {zones}. Part {i} of 3; each part stays under 12 hours so YouTube keeps the replay.",
                         85, dedicated=True, page="/newyear/", lead_days=7))
    ce = T("2026-12-24T09:00:00Z")
    out.append(entry("christmas-eve-2026", "christmas", "Christmas Eve 2026 Around the World", ce, ce, ce + H(11.5), "", "",
                     "Christmas Eve, Dec 24, 2026, as it reaches each time zone.", 85, dedicated=True, page="/christmas/", lead_days=7))
    return out

def build():
    a, b = T("2026-12-11T00:00:00Z"), T("2028-01-01T00:00:00Z")
    ev = meteors() + eclipses() + seasons() + full_moons(T("2026-01-01T00:00:00Z"), b) + holidays()
    ev = [e for e in ev if T(e["end"]) >= a]
    ev.sort(key=lambda e: e["start"])
    return {"_about": "Built by content/tools/build_calendar.py. Each entry: when it is, what to call it (factual, from the named source), "
                      "which stations retitle for it, and whether it gets its own stream on its page. Pages may read this file too.",
            "built": iso(dt.datetime.now(U)), "events": ev}

if __name__ == "__main__":
    out = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "events", "calendar.json")
    with open(out, "w", encoding="utf-8") as f: json.dump(build(), f, indent=1, ensure_ascii=False)
    print("wrote", out)
