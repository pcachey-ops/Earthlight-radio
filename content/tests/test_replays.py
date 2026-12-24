import datetime as dt
from earthlight_content import titles as T, events as EV
from earthlight_content.util import UTC

T0 = dt.datetime(2026, 12, 18, 11, 0, tzinfo=UTC)

def ev(kind, title, mins, desk=True):
    e = EV.classify({"at": (T0 + dt.timedelta(minutes=mins)).isoformat(), "station": "pulse", "kind": kind, "title": title, "desk": desk})
    e["stream"] = "earthwatch"; return e

ST = {"name": "Earth Watch", "title": "Earth Watch"}

def test_replay_title_uses_biggest_event_and_show_name():
    evs = [ev("Earthquake", "M5.2 52 km ENE of Ossora, Russia", 5), ev("Earthquake", "M6.4 Near Attu Station, Alaska", 90), ev("Flood", "Flood · Malaysia", 30)]
    t = T.event_replay_title(ST, T0, T0 + dt.timedelta(hours=12), UTC, evs, "Live Replay", "🔴 Earth Watch · Live Global Events Tracker · Earthquakes")
    assert t.startswith("M6.4 Earthquake, Near Attu Station, Alaska")
    assert "Earth Watch Live Replay, " in t and len(t) <= 100

def test_steady_volcano_does_not_name_every_replay():
    evs = [ev("USGS volcano alert level", "Great Sitkin: WATCH", 1), ev("Earthquake", "M4.8 2 km WNW of Agrón, Spain", 40)]
    assert evs[0]["key"] == "volcano"
    t = T.event_replay_title(ST, T0, T0 + dt.timedelta(hours=2), UTC, evs, "Live Replay", "🔴 Earth Watch · Live Earthquake Map")
    assert t.startswith("M4.8 Earthquake") and "Earth Watch Live Replay" in t
    assert "Great Sitkin" in T.event_replay_title(ST, T0, T0 + dt.timedelta(hours=2), UTC, evs[:1], "Live Replay", "🔴 Earth Watch · Live")

def test_replay_title_without_events():
    t = T.event_replay_title(ST, T0, T0 + dt.timedelta(hours=12), UTC, [], "Live Replay", "🔴 Live Weather Radar USA 24/7 · Storm Tracker")
    assert t.startswith("Live Weather Radar USA 24/7 Live Replay ·")

def test_chapters():
    evs = [ev("Earthquake", "M5.2 52 km ENE of Ossora, Russia", 2), ev("Volcano", "Kilauea", 2.05), ev("Flood", "Flood · Malaysia", 75), ev("Earthquake", "M5.2 52 km ENE of Ossora, Russia", 200)]
    ch = T.chapters(evs, T0, T0 + dt.timedelta(hours=12))
    assert ch[0] == "0:00 Start" and ch[1].startswith("2:00 M5.2 Earthquake") and ch[2].startswith("1:15:00 Flood")
    assert len(ch) == 3      # the volcano is 3 s after the quake (too close) and the repeat quake is left out
    assert T.chapters(evs[:1], T0, T0 + dt.timedelta(hours=12)) == []   # YouTube needs 3 or more
