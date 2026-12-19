import sys, os, unittest, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from earthlight_content import titles as T, events as EV, sky, util
from zoneinfo import ZoneInfo
U, NY = dt.timezone.utc, ZoneInfo("America/New_York")
CAT = util.load_json(os.path.join(util.REPO_CONTENT, "stations.json"))
def mark(kind, title, id="", at="2026-12-11T03:12:00Z", station="pulse"):
    return {"at": at, "station": station, "kind": kind, "title": title, "id": id}

class Guard(unittest.TestCase):
    def test_rejects_clickbait(self):
        for bad in ["BREAKING: M6 quake", "Earthquake 2 minutes ago", "Massive quake hits Japan", "Wow!",
                    "INSANE aurora", "You won't believe this storm", "x" * 101, "a <b> c"]:
            with self.assertRaises(T.NotFactual, msg=bad): T.check(bad)
    def test_accepts_factual(self):
        for ok in ["🔴 LIVE: M6.4 Earthquake, 25 km SSE of Hachinohe, Japan · USGS Data",
                   "🔴 LIVE: Kilauea Alert Level WARNING · USGS Data", "🔴 LIVE: G3 Geomagnetic Storm, Kp 7.33 · NOAA Data"]:
            T.check(ok)

class Titles(unittest.TestCase):
    def test_every_station_title_fits_and_is_factual(self):
        s, e = dt.datetime(2026, 12, 11, 11, tzinfo=U), dt.datetime(2026, 12, 11, 23, tzinfo=U)
        for sid, st in CAT["stations"].items():
            for t in (T.live_title(st, s, e, NY), T.replay_title(st, s, e, NY)):
                self.assertLessEqual(len(t), 100, t); T.check(t)
            if st.get("longform"):
                lt = T.longform_title(st, 10, s); T.check(lt)
                self.assertIn("Recorded Dec 11, 2026", lt)          # every long video has its own date in the title
    def test_dates(self):
        st = CAT["stations"]["iss"]
        am = T.live_title(st, dt.datetime(2026, 12, 11, 11, tzinfo=U), dt.datetime(2026, 12, 11, 23, tzinfo=U), NY)
        pm = T.live_title(st, dt.datetime(2026, 12, 11, 23, tzinfo=U), dt.datetime(2026, 12, 12, 11, tzinfo=U), NY)
        self.assertTrue(am.endswith("Dec 11, 2026"), am); self.assertTrue(pm.endswith("Dec 11–12, 2026"), pm)
        self.assertTrue(am.startswith("🔴 LIVE: Earth from the International Space Station"))
    def test_vintage_year(self):
        self.assertIn("1925", T.subject(CAT["stations"]["vintage"], dt.datetime(2026, 12, 11, tzinfo=U)))
    def test_long_place_is_trimmed_not_cut_mid_word(self):
        ev = EV.classify(mark("Earthquake · USGS", "M6.1 120 km WNW of Some Very Long Place Name Island, South Sandwich Islands region", "quake-us1"))
        t = T.live_title(CAT["stations"]["pulse"], dt.datetime(2026, 12, 11, tzinfo=U), dt.datetime(2026, 12, 11, 12, tzinfo=U), NY, ev)
        self.assertLessEqual(len(t), 100); T.check(t); self.assertTrue(t.startswith("🔴 LIVE: M6.1 Earthquake"))

class Events(unittest.TestCase):
    def test_quake(self):
        ev = EV.classify(mark("Earthquake · USGS", "M6.4 25 km SSE of Hachinohe, Japan", "quake-us7000abcd"))
        self.assertEqual((ev["key"], ev["fields"]["mag"], ev["fields"]["usgs_id"], ev["fields"]["region"]), ("quake", "6.4", "us7000abcd", "Japan"))
        self.assertEqual(ev["score"], 80)
        self.assertIn("eventpage/us7000abcd", T.event_line(ev))
        self.assertEqual(T.short_title(ev, CAT["stations"]["pulse"]), "M6.4 Earthquake, 25 km SSE of Hachinohe, Japan · USGS Data · Earthlight Earth Watch")
    def test_kp_flare_volcano(self):
        kp = EV.classify(mark("Geomagnetic storm · NOAA", "G3 storm, Kp 7.33"))
        self.assertEqual((kp["key"], kp["fields"]["g"], kp["fields"]["kp"], kp["score"]), ("kp", 3, "7.33", 75))
        fl = EV.classify(mark("Solar flare · NOAA GOES", "X1.2 flare")); self.assertEqual((fl["key"], fl["fields"]["cls"]), ("flare", "X1.2"))
        self.assertGreaterEqual(fl["score"], 75)
        m = EV.classify(mark("Solar flare · NOAA GOES", "M1.0 flare")); self.assertLess(m["score"], 40)
        v = EV.classify(mark("USGS volcano alert level", "Kilauea: WARNING")); self.assertEqual((v["key"], v["score"]), ("volcano", 90))
    def test_visual_moments(self):
        self.assertEqual(EV.classify(mark("Space station · 14:02", "Orbital sunrise 7", station="night"))["key"], "orbital")
        self.assertEqual(EV.classify(mark("Orbital sunrise", "number 3 today", station="iss"))["key"], "orbital")
        self.assertEqual(EV.classify(mark("The Moon · now", "Full Moon", station="moon"))["score"], 40)
    def test_same_quake_two_stations_one_event(self):
        a = EV.classify(mark("Earthquake · USGS", "M6.4 x, Japan", "quake-us1", station="pulse"))
        b = EV.classify(mark("Earthquake · USGS", "M6.4 x, Japan", "quake-us1", station="abyss"))
        self.assertEqual(EV.dedupe_key(a), EV.dedupe_key(b))
    def test_log_parsing(self):
        line = '[680:680:1211/033245.223497:INFO:CONSOLE:1] "EL_MARK {"at":"2026-12-11T03:32:45.218Z","station":"x","kind":"Earthquake · USGS","title":"M6.4 25 km \\"SSE\\" of X, Japan"}", source: https://earthlightradio.com/engine/earthlight.js (575)'
        d = EV.parse_lines([line, "noise", '[1:1:INFO:CONSOLE(3)] "EL_CLIP {"credit":"NASA JSC","label":"ISS054"}", source: x (3)'])
        self.assertEqual(len(d), 2); self.assertEqual(d[0]["title"], 'M6.4 25 km "SSE" of X, Japan'); self.assertEqual(d[1]["_type"], "clip")

class Sky(unittest.TestCase):
    def test_full_moon_dec_2026(self):
        fm = sky.full_moons_between(dt.datetime(2026, 12, 1, tzinfo=U), dt.datetime(2027, 1, 1, tzinfo=U))
        self.assertEqual(len(fm), 1); self.assertEqual(fm[0].date(), dt.date(2026, 12, 24))

class Tags(unittest.TestCase):
    def test_tag_limit(self):
        t = T.tags(CAT, CAT["stations"]["iss"], ["x" * 100] * 10)
        self.assertLessEqual(sum(len(x) + 1 for x in t), 500)

if __name__ == "__main__": unittest.main()


def test_replay_subject_short_and_country_only():
    from earthlight_content import titles as T
    q = {"key": "quake", "fields": {"mag": 7.1, "place": "75 km ENE of Shikotan, Russia"}, "score": 90}
    assert T.replay_subject(q) == "M7.1 Earthquake · Russia"
    assert len(T.replay_subject(q, most=10)) <= 40
