import datetime as dt
from earthlight_content import highlight as HL, titles as T, daemon as D
from earthlight_content.util import UTC, now, iso, catalog

def al(event, hours): return {"properties": {"event": event, "ends": iso(now() + dt.timedelta(hours=hours))}}
def q(mag, place, ago=1): return {"properties": {"mag": mag, "place": place, "type": "earthquake", "time": (now() - dt.timedelta(hours=ago)).timestamp() * 1000}}
HEAD = "🔴 U.S. Weather Radar 24/7 · Real-Time Live Monitoring System"

def test_weather_keeps_only_alerts_that_last():
    s, d = HL.weather(3, {"features": [al("Blizzard Warning", 9), al("Winter Storm Warning", 9), al("Flood Warning", 40), al("Flash Flood Warning", 1)]})
    assert s[0] == "Blizzard, Winter Storm & Flood Warnings" and HL.title(HEAD, s) == HEAD + ": Blizzard & Winter Storm Warnings" and "1 Blizzard Warning," in d and "Flash" not in d
    s, d = HL.weather(3, {"features": [al("Tornado Watch", 5), al("Tornado Watch", 5), al("High Wind Warning", 9)]})
    assert s[0] == "Tornado Watch, High Wind Warnings" and "2 Tornado Watches" in d
    assert HL.weather(3, {"features": []}) == ("Rain, Snow, Wind & Lightning Map", "")

def test_earth_names_the_largest_recent_quake():
    s, d = HL.earth(3, {"features": [q(5.4, "Pacific-Antarctic Ridge"), q(6.9, "5 km S of X, Peru", 23), q(5.1, "88 km SE of Shinmachi, Japan")]})
    assert s[0] == "M5.4 Pacific-Antarctic Ridge Quake, Volcanoes & Storms" and s[2] == "M5.4 Pacific-Antarctic Ridge Quake" and "M5.1 88 km SE of Shinmachi, Japan" in d and "Peru" not in d

def test_space_leads_with_what_is_happening():
    t = lambda h: iso(now() + dt.timedelta(hours=h))
    l = lambda h, name, st="Go": {"net": t(h), "name": name + " | X", "status": {"abbrev": st}, "rocket": {"configuration": {"name": name}}, "mission": {"name": "Starlink"}}
    s, d = HL.space(3, {"results": [l(1, "Too Soon"), l(20, "Electron", "TBD"), l(30, "Falcon 9")]}, [{"time_tag": t(12), "kp": 6.33}], [{"max_time": t(-5), "max_class": "X1.2"}, {"max_time": t(-30), "max_class": "X9.0"}])
    assert s.startswith("X1.2 Solar Flare, Aurora Forecast Kp 6.3, Falcon 9 Launch ") and s.endswith(", Sun & Planets") and "Electron" not in d and "Falcon 9, Starlink" in d
    assert HL.space(3, {}, [], []) == ("Planets, Sun, Space Station & Aurora", "")

def test_every_headline_stays_whole():
    for k, st in catalog()[0].items():
        if st.get("headline"):
            t = HL.title(st["headline"], "A" + "a" * 45 + ", Blizzard & Flood Warnings")
            assert t.startswith(st["headline"]) and len(t) <= 100

def test_description_paragraph_is_replaced_and_removed():
    base = "Live weather radar.\n\nMore.\n\nLast."
    a = HL.describe(base, "one", now()); b = HL.describe(a, "two", now())
    assert a.split("\n\n")[0] == "Live weather radar." and b.count(HL.MARK) == 1 and "one" not in b and HL.strip(b) == base

def test_replay_name():
    assert T.short_name(HEAD + ": Flood Warnings") == "U.S. Weather Radar"
    assert T.short_name("🔴 Earth LIVE 24/7 · Global Real-Time Planetary Monitoring System: M5.4 Japan Quake") == "Earth"

def test_tick_sets_title_once_per_period(monkeypatch, tmp_path):
    sent = []
    class S(dict):
        def get(self, k, d=None): return dict.get(self, k, d)
        def update(self, k, fn, d=None): self[k] = fn(self.get(k, d))
        def set(self, k, v): self[k] = v
    p = D.Pipeline.__new__(D.Pipeline); p.s = S(blocks={"earthwatch": {"current": {"bid": "b1"}}}); p.cat, p.catfile = catalog(); p.rotating = set()
    monkeypatch.setattr(D.Pipeline, "cfg", {"highlights": {"streams": ["earthwatch"], "hours": 3}})
    monkeypatch.setattr(D.YT, "linked", lambda: True)
    monkeypatch.setattr(D.YT, "broadcast", lambda *a: {"snippet": {"description": "First.\n\nSecond."}})
    monkeypatch.setattr(D.YT, "set_video_meta", lambda *a: sent.append(a))
    monkeypatch.setattr(D, "review", lambda *a, **k: None)
    monkeypatch.setitem(HL.MAKERS, "pulse", lambda h: ("M5.4 Japan Quake", "Detail."))
    p.highlight_tick(); p.highlight_tick()
    assert len(sent) == 1 and sent[0][1] == "🔴 Earth LIVE 24/7 · Global Real-Time Planetary Monitoring System: M5.4 Japan Quake" and "Detail." in sent[0][2]
