"""Event desk: feed parsers on sample data, the event calendar, and the event-stream slot in review mode. No network."""
import sys, os, json, tempfile, unittest, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TMP = tempfile.mkdtemp(prefix="eld-")
os.environ.setdefault("EL_VAR", os.path.join(TMP, "var")); os.environ.setdefault("EL_ETC", os.path.join(TMP, "etc"))
from earthlight_content import util, desk, sky, titles as T, daemon
U = dt.timezone.utc
def ago(**k): return util.now() - dt.timedelta(**k)
def ms(t): return int(t.timestamp() * 1000)

class Feeds(unittest.TestCase):
    def test_quakes(self):
        fc = {"features": [
            {"id": "us1", "properties": {"mag": 7.1, "time": ms(ago(minutes=20)), "place": "80 km S of Kodiak, Alaska", "sig": 900, "alert": "yellow", "url": "u"}},
            {"id": "us2", "properties": {"mag": 5.2, "time": ms(ago(minutes=20)), "place": "Fiji", "sig": 400}},
            {"id": "us3", "properties": {"mag": 6.2, "time": ms(ago(hours=9)), "place": "old one", "sig": 700}},
            {"id": "us4", "properties": {"mag": 6.1, "time": ms(ago(minutes=5)), "place": "Turkey", "sig": 800, "alert": "red"}}]}
        out = desk.quakes([fc, fc])
        self.assertEqual([e["id"] for e in out], ["quake-us1", "quake-us4"])
        self.assertEqual(out[0]["score"], 100); self.assertEqual(out[1]["score"], 95)
        self.assertEqual(out[0]["fields"]["region"], "Alaska")
        self.assertIn("M7.1 Earthquake", T.live_title(util.catalog()[0]["pulse"], ago(hours=1), util.now(), util.tz(), dict(out[0], station="pulse")))

    def test_tsunami(self):
        t = util.iso(ago(minutes=10))
        atom = f'''<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Tsunami Warning for coastal Alaska</title><updated>{t}</updated>
        <link href="https://www.tsunami.gov/x"/></entry><entry><title>Tsunami Information Statement</title><updated>{t}</updated></entry></feed>'''
        out = desk.tsunami({"NTWC": atom, "PTWC": "<feed xmlns='http://www.w3.org/2005/Atom'/>"})
        self.assertEqual(len(out), 1); self.assertEqual(out[0]["score"], 95); self.assertEqual(out[0]["fields"]["level"], "Warning")

    def test_hurricanes(self):
        d = {"activeStorms": [{"id": "al052027", "name": "Erin", "classification": "HU", "intensity": "120", "lastUpdate": util.iso(ago(hours=1))},
                              {"id": "al062027", "name": "Fay", "classification": "TS", "intensity": "50"},
                              {"id": "al072027", "name": "Gil", "classification": "TD", "intensity": "30"}]}
        out = desk.hurricanes(d)
        self.assertEqual(out[0]["title"], "Hurricane Erin, Category 4, 140 mph"); self.assertEqual(out[0]["score"], 95)
        self.assertEqual(out[1]["title"], "Tropical Storm Fay, 60 mph"); self.assertEqual(len(out), 2)
        self.assertEqual(desk.category(64), 1); self.assertEqual(desk.category(137), 5)

    def test_nws(self):
        feats = [{"properties": {"id": f"w{i}", "areaDesc": f"County {i}, OK; County {i}b, KS", "sent": util.iso(ago(minutes=3)),
                                 "parameters": {"tornadoDamageThreat": ["CATASTROPHIC" if i == 0 else "CONSIDERABLE"]}}} for i in range(12)]
        ext = {"features": [{"properties": {"event": "Extreme Wind Warning", "areaDesc": "Coastal Bay"}},
                            {"properties": {"event": "Tornado Warning", "areaDesc": "x"}}]}
        out = {e["key"]: e for e in desk.nws({"features": feats}, ext)}
        self.assertEqual(out["tornado_outbreak"]["title"], "12 Tornado Warnings in effect")
        self.assertEqual(out["tornado_emergency"]["title"], "Tornado Emergency, County 0, OK")
        self.assertEqual(out["nws_extreme"]["title"], "Extreme Wind Warning, Coastal Bay")
        self.assertEqual(desk.nws({"features": feats[1:4]}, {"features": []}), [])

    def test_volcano_space_launch_eva(self):
        v = desk.volcanoes([{"volcano_name": "Kilauea", "alert_level": "WARNING", "color_code": "RED"},
                            {"volcano_name": "Etna", "alert_level": "ADVISORY"}])
        self.assertEqual([e["title"] for e in v], ["Kilauea: WARNING"])
        tag = ago(minutes=30).strftime("%Y-%m-%d %H:%M:%S.000")
        sw = desk.space_weather([["time_tag", "Kp"], [tag, "8.33"]], [{"max_class": "X2.1", "max_time": util.iso(ago(minutes=40))}])
        self.assertEqual([e["key"] for e in sw], ["kp", "flare"]); self.assertEqual(sw[0]["fields"]["g"], 4)
        net = util.iso(util.now() + dt.timedelta(days=2))
        ll = {"results": [{"id": "abc-1", "net": net, "name": "Falcon 9 | Crew-14", "mission": {"name": "Crew-14"},
                           "rocket": {"configuration": {"full_name": "Falcon 9 Block 5"}}, "pad": {"location": {"name": "KSC"}}},
                          {"id": "abc-2", "net": net, "name": "Falcon 9 | Starlink", "mission": {"name": "Starlink Group 12-3"},
                           "rocket": {"configuration": {"full_name": "Falcon 9 Block 5"}}},
                          {"id": "abc-3", "net": net, "name": "Starship | Flight 14", "mission": {"name": "Flight 14"},
                           "rocket": {"configuration": {"full_name": "Starship"}}}]}
        l = desk.launches(ll)
        self.assertEqual([(e["id"], e["score"]) for e in l], [("launch-abc-1", 90), ("launch-abc-3", 75)])
        sp = desk.space_events({"results": [{"id": 7, "name": "US Spacewalk 95", "type": {"name": "EVA"}, "date": util.iso(ago(hours=1))},
                                            {"id": 8, "name": "Press conference", "type": {"name": "Press Event"}, "date": util.iso(ago(hours=1))}]})
        self.assertEqual([e["key"] for e in sp], ["eva"])
        title = T.live_title(util.catalog()[0]["iss"], ago(hours=1), util.now(), util.tz(), dict(sp[0], station="iss"))
        self.assertIn("ISS Position Live During US Spacewalk 95", title)

class Calendar(unittest.TestCase):
    def test_seasons_match_nws(self):
        for (y, w), want in {(2026, 3): "2026-12-21T20:50", (2027, 0): "2027-03-20T20:25", (2027, 1): "2027-06-21T14:11",
                             (2027, 2): "2027-09-23T06:02", (2027, 3): "2027-12-22T02:42"}.items():
            got = sky.season(y, w)
            self.assertLess(abs((got - dt.datetime.fromisoformat(want).replace(tzinfo=U)).total_seconds()), 90, (y, w, got))

    def test_calendar_file(self):
        path = os.path.join(os.path.dirname(util.REPO_CONTENT), "events", "calendar.json")
        with open(path) as f: ev = {e["id"]: e for e in json.load(f)["events"]}
        self.assertIn("Closest Full Moon of 2026", ev["full-moon-2026-12-24"]["title"])
        self.assertTrue(ev["total-solar-2027-08-02"]["dedicated"]); self.assertEqual(ev["total-solar-2027-08-02"]["page"], "/sky/")
        ny = [ev[f"new-year-2027-part{i}"] for i in (1, 2, 3)]
        self.assertEqual(ny[0]["end"], ny[1]["start"]); self.assertEqual(ny[1]["end"], ny[2]["start"])
        for e in ev.values():
            T.check(e["title"])
            hours = (util.parse_time(e["end"]) - util.parse_time(e["start"])).total_seconds() / 3600
            if e["dedicated"]: self.assertLessEqual(hours, 12, e["id"])      # YouTube keeps replays only up to 12 hours

    def test_moon_station_gets_calendar_title(self):
        p = daemon.Pipeline()
        a = util.parse_time("2026-12-23T23:00:00Z")
        evs = sky.events_in("moon", a, a + dt.timedelta(hours=12), p.calendar())
        self.assertEqual(evs[0]["id"], "full-moon-2026-12-24")
        title = T.live_title(p.st("moon"), a, a + dt.timedelta(hours=12), util.tz(), evs[0])
        self.assertIn("Closest Full Moon of 2026", title)

class Slot(unittest.TestCase):
    def test_review_only_and_one_at_a_time(self):
        p = daemon.Pipeline()
        p.page_ready = lambda page: page != "/newyear/"
        daemon.active_stations = lambda: ["weather", "rotation2"]
        t0 = util.now()
        p.calendar = lambda: [
            {"id": "a", "key": "meteors", "title": "Geminid Meteor Shower Peak, Dec 13–14, 2026", "at": t0, "start": t0 + dt.timedelta(days=1),
             "end": t0 + dt.timedelta(days=1, hours=8), "dedicated": True, "page": "/sky/", "score": 80, "source": "IMO"},
            {"id": "b", "key": "newyear", "title": "New Year 2027 Around the World, Part 1 of 3 (UTC+14 to UTC+5)", "at": t0,
             "start": t0 + dt.timedelta(days=2), "end": t0 + dt.timedelta(days=2, hours=9), "dedicated": True, "page": "/newyear/", "score": 90}]
        p.slot_tick()
        with open(os.path.join(util.CONTENT, "review.jsonl")) as f: rv = [json.loads(l) for l in f]
        kinds = [r.get("what") or r.get("msg") or r.get("event") for r in rv]
        flat = json.dumps(rv, ensure_ascii=False)
        self.assertIn("event stream (review only)", flat); self.assertIn("🔴 LIVE: Geminid Meteor Shower Peak", flat)
        self.assertIn("event stream waiting for its page", flat); self.assertIn("/newyear/", flat)
        self.assertEqual((p.s.get("slot") or {}).get("scheduled", {}), {})   # review mode schedules nothing on YouTube

    def test_desk_retitles_only_where_shown(self):
        p = daemon.Pipeline()
        orig = desk.poll
        hu = desk.hurricanes({"activeStorms": [{"id": "al1", "name": "Erin", "classification": "HU", "intensity": "120"}]})
        desk.poll = lambda last: (hu, {})
        daemon.active_stations = lambda: ["storm", "pulse"]
        try: p.desk_tick()
        finally: desk.poll = orig
        path = os.path.join(util.CONTENT, "review.jsonl")
        flat = open(path).read() if os.path.exists(path) else ""
        # /hurricanes/ shows hurricanes, so the event has a page; it is not streaming, and Storm does not retitle for it
        self.assertNotIn("event with no page to show it", flat)
        self.assertNotIn('"station": "storm", "title": "🔴 LIVE: Hurricane', flat)
        self.assertIn("hurricanes", hu[0]["stations"])

class Lineup(unittest.TestCase):
    def test_slots_schedule_chat(self):
        p = daemon.Pipeline()
        L = p.lineup()
        self.assertEqual(p.station_of("weather"), "storm"); self.assertEqual(p.station_of("iss"), "iss")
        for slot, ids in L["rotations"].items():
            for i in ids: self.assertIn(i, p.cat)                       # every rotating page has titles
        t = util.parse_time("2026-12-12T12:01:00Z")                       # just after the 12:00 UTC switch
        blk = int(t.timestamp() // 43200)
        self.assertEqual(p.station_of("rotation1", t), L["rotations"]["rotation1"][blk % len(L["rotations"]["rotation1"])])
        # what the server really opened wins over the plan
        d = os.path.join(util.VAR, "rotation1"); os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "rotation"), "w") as f: f.write(f"{blk} 2 /moon/\n")
        self.assertEqual(p.station_of("rotation1"), "moon"); self.assertEqual(p.st("rotation1")["name"], "Moon")
        txt = p.schedule_text(t)
        self.assertIn("Live 24/7: Space Station, Night, Abyss, Storm", txt)
        self.assertIn("Launch & Sky, Space, Earth Watch", txt); self.assertNotIn("Rotation 1: ", txt); self.assertIn("sub_confirmation=1", txt)   # nothing rotates: every slot is 24/7
        self.assertIn("Event stream: Geminid Meteor Shower Peak", txt)
        T.check(txt.splitlines()[1][2:])
        c = p.chat_text("rotation1")
        self.assertLessEqual(len(c), 200); self.assertTrue(c.startswith("Now: Moon. Next, at "), c)
        self.assertIn("youtube.com/@EarthlightRadio", c)

    def test_event_takes_over_host(self):
        from earthlight_content import youtube as YT
        p = daemon.Pipeline(); calls = []
        orig = {k: getattr(YT, k) for k in ("transition", "delete_broadcast", "set_video_meta", "add_to_playlist")}
        YT.transition = lambda bid, st: calls.append(("transition", bid, st))
        YT.delete_broadcast = lambda bid: calls.append(("delete", bid))
        YT.set_video_meta = lambda *a, **k: calls.append(("meta", a[0]))
        YT.add_to_playlist = lambda *a: calls.append(("playlist", a[1]))
        p.playlist = lambda *a: "PL1"
        t0 = util.now()
        try:
            p.save_block("rotation2", "current", {"bid": "cur", "start": util.iso(t0 - dt.timedelta(hours=3)), "end": util.iso(t0 + dt.timedelta(hours=9)),
                                                  "title": "x", "events": [], "station": "aurora"})
            p.save_block("rotation2", "next", {"bid": "nxt", "start": util.iso(t0 + dt.timedelta(hours=9)), "end": util.iso(t0 + dt.timedelta(hours=21)),
                                               "title": "y", "events": [], "station": "mars"})
            p.s.set("slot", {"scheduled": {"g": {"id": "g", "bid": "ev1", "title": "t", "start": util.iso(t0 + dt.timedelta(minutes=5)),
                                                 "end": util.iso(t0 + dt.timedelta(hours=8)), "key": "meteors", "page": "/sky/"}}, "current": None})
            self.assertTrue(p.event_busy())                       # the host's 12-hour restart waits for the event
            p.hand_over_host({"title": "t"})
        finally:
            for k, v in orig.items(): setattr(YT, k, v)
        self.assertIn(("transition", "cur", "complete"), calls); self.assertIn(("delete", "nxt"), calls)
        self.assertIn(("playlist", "cur"), calls)                 # the host's replay is saved first
        self.assertEqual(p.s.get("blocks")["rotation2"], {"current": None, "next": None, "pending_live": None})
        p.s.set("slot", {"scheduled": {}, "current": None})

    def test_rotation_json_is_the_source(self):
        p = daemon.Pipeline(); L = p.lineup()
        with open(os.path.join(os.path.dirname(util.REPO_CONTENT), "engine", "rotation.json")) as f: R = json.load(f)
        self.assertEqual(set(L["rotations"]), set(R["slots"]))
        for slot, v in R["slots"].items():
            self.assertEqual([p.cat[i]["path"] for i in L["rotations"][slot]], v["pages"])   # every page has YouTube titles
        t = util.parse_time("2026-12-12T05:00:00Z")
        self.assertEqual(p.next_rotation("rotation1", t), util.parse_time("2026-12-12T12:01:00Z"))
        self.assertEqual(p.restarts("rotation2", t)[1], util.parse_time("2026-12-12T12:00:00Z"))

if __name__ == "__main__": unittest.main()
