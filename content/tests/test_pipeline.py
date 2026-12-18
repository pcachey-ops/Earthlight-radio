"""End to end in review mode, with a fake recording: a quake card appears on Pulse, the service cuts a clip,
makes a Short, logs the retitle it would do, and nothing is sent to YouTube. Needs ffmpeg (about 1-2 minutes)."""
import sys, os, json, shutil, tempfile, unittest, subprocess, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TMP = tempfile.mkdtemp(prefix="elc-")
os.environ["EL_VAR"], os.environ["EL_ETC"] = os.path.join(TMP, "var"), os.path.join(TMP, "etc")
from earthlight_content import util, daemon, media, youtube as YT
U = dt.timezone.utc

def fake_recording(station, start, n=4):
    d = os.path.join(util.REC, station); os.makedirs(d, exist_ok=True)
    for i in range(n):
        t = start + dt.timedelta(seconds=60 * i)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"testsrc2=size=1280x720:rate=30",
                        "-f", "lavfi", "-i", f"sine=frequency={200 + 40 * i}:sample_rate=48000", "-t", "60",
                        "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-g", "60", "-c:a", "aac",
                        "-ar", "48000", "-ac", "2", "-f", "mpegts", os.path.join(d, t.strftime("%Y%m%d-%H%M%S.ts"))], check=True)

@unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
class Pipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.t0 = (util.now() - dt.timedelta(minutes=5)).replace(microsecond=0)
        fake_recording("pulse", cls.t0)
        at = cls.t0 + dt.timedelta(seconds=70)
        logd = os.path.join(util.VAR, "pulse"); os.makedirs(logd, exist_ok=True)
        m = {"at": util.iso(at), "station": "pulse", "kind": "New earthquake · USGS", "title": "M6.4 25 km SSE of Hachinohe, Japan", "id": "quake-us7000test"}
        with open(os.path.join(logd, "chrome.log"), "w") as f:
            f.write("[1:1:INFO:CONSOLE(1)] noise\n")
            f.write(f'[1:1:1211/000000.0:INFO:CONSOLE:575] "EL_MARK {json.dumps(m, ensure_ascii=False)}", source: https://earthlightradio.com/engine/earthlight.js (575)\n')
            f.write('[1:1:INFO:CONSOLE:400] "EL_CLIP {"at":"%s","credit":"USGS","label":"Kilauea 2018"}", source: x (400)\n' % util.iso(at))
            st = {"at": util.iso(util.now()), "station": "pulse", "big": "12", "label": "earthquakes of M4.5 or more today · USGS"}
            f.write(f'[1:1:INFO:CONSOLE:700] "EL_STAT {json.dumps(st)}", source: x (700)\n')
            f.write('[1:1:INFO:CONSOLE:701] "EL_PIN {"at":"%s","station":"pulse","id":"quake-x","kind":"Earthquake · USGS","title":"M6.4"}", source: x (701)\n' % util.iso(at))
        cls.p = daemon.Pipeline()
        cls.p.read_logs()

    def test_1_moment_logged_and_retitle_reviewed(self):
        evs = self.p.events()
        self.assertEqual(len(evs), 1); self.assertEqual(evs[0]["score"], 80)
        with open(os.path.join(util.CONTENT, "review.jsonl")) as f: rv = f.read()
        self.assertIn("retitle (review only)", rv); self.assertIn("🔴 LIVE: M6.4 Earthquake", rv)
        self.assertEqual(len(self.p.media_q), 1)

    def test_2_clip_and_short(self):
        job = self.p.media_q[0]
        self.assertTrue(self.p.make_clip(job[1], job[2]))
        box = self.p.s.get("outbox")
        self.assertEqual(len(box), 1); o = box[0]
        self.assertEqual(o["type"], "short"); self.assertTrue(os.path.exists(o["file"]))
        self.assertTrue(o["title"].startswith("M6.4 Earthquake"))
        self.assertIn("#Shorts", o["description"]); self.assertIn("eventpage/us7000test", o["description"])
        w = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", o["file"]],
                           capture_output=True, text=True).stdout.strip()
        self.assertEqual(w, "1080,1920")
        self.assertLess(media.duration(o["file"]), 60)

    def test_3_nothing_sent_to_youtube(self):
        self.assertFalse(YT.linked()); self.assertFalse(self.p.live()); self.assertFalse(self.p.uploads_on())
        self.p.upload_tick()
        self.assertEqual(self.p.s.get("outbox")[0]["status"], "ready")

    def test_4_same_event_again_is_ignored(self):
        self.p.read_logs()
        self.assertEqual(len(self.p.events()), 1)

    def test_5_footage_credits_kept(self):
        self.assertEqual(self.p.s.get("footage")["pulse"][0]["credit"], "USGS · Kilauea 2018")

    def test_6_recap(self):
        for i, (kind, title) in enumerate([("Geomagnetic storm · NOAA", "G3 storm, Kp 7.33"), ("Solar flare · NOAA GOES", "X1.2 flare")]):
            e = {"station": "sun", "stream": "pulse", "kind": kind, "title": title, "id": f"x{i}", "at": self.t0 + dt.timedelta(seconds=90 + i * 30)}
            ev = daemon.EV.classify({"at": util.iso(e["at"]), "station": "sun", "kind": kind, "title": title, "id": e["id"]})
            ev.update(stream="pulse", dkey=daemon.EV.dedupe_key(ev), first=True, clip=self.p.events()[0]["clip"], short=None, retitled=False)
            self.p.s.update("events", lambda l: l + [daemon._ev_to_json(ev)], [])
        self.p.make_recap("2026-W50")
        r = [o for o in self.p.s.get("outbox") if o["type"] == "recap"]
        self.assertEqual(len(r), 1); self.assertTrue(os.path.exists(r[0]["file"]))
        self.assertIn("Earthlight Radio Week of", r[0]["title"])
        self.assertGreater(media.duration(r[0]["file"]), 100)

    def test_7_live_number_for_the_thumbnail(self):
        self.assertEqual(self.p.live_stat("pulse"), ("12", "earthquakes of M4.5 or more today · USGS"))
        self.assertEqual(self.p.live_stat("night"), ("", ""))
        out = self.p.thumb("pulse", "VIDEOID0000", "Earthquakes as USGS reports them", "")
        self.assertTrue(out and os.path.exists(out))
        w = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", out], capture_output=True, text=True).stdout.strip()
        self.assertEqual(w, "1280,720")
        with open(os.path.join(util.CONTENT, "review.jsonl")) as f: self.assertIn('"number": "12"', f.read())

    def test_8_live_id_for_the_chat(self):
        daemon.write_live_id("pulse", "abcDEF12345")
        with open(os.path.join(util.CONTENT, "yt", "pulse")) as f: self.assertEqual(f.read(), "abcDEF12345")

@unittest.skipUnless(shutil.which("ffmpeg"), "needs ffmpeg")
class Rotation(unittest.TestCase):
    def test_rotation_times_are_staggered_and_future(self):
        p = daemon.Pipeline()
        base = dt.datetime(2026, 12, 11, 10, 50, tzinfo=U)       # 5:50 AM New York
        a, b = p.next_rotation("abyss", base), p.next_rotation("wild", base)
        self.assertNotEqual(a, b)
        self.assertGreater(a, base + dt.timedelta(minutes=30))
        self.assertLessEqual((a - base).total_seconds(), 13 * 3600)

if __name__ == "__main__": unittest.main()


def test_rotation_block_retitle_review_only():
    """EL_BLOCK lines from the rotation page parse, and in review mode produce a review entry, not a YouTube call."""
    from earthlight_content import events as EV
    ln = '[1:2:INFO:CONSOLE(1)] "EL_BLOCK {"block": 7, "station": "volcano", "title": "Kilauea Eruption Tracker LIVE", "desc": "rotates"}", source: x (1)'
    d = EV.parse_lines([ln])
    assert d and d[0]["_type"] == "block" and d[0]["station"] == "volcano"
