"""earthlight-content: the command for the content service.

  earthlight-content status                 what's live, what's queued, quota used today
  earthlight-content login [client.json]    one-time YouTube sign-in (Peter, on his phone)
  earthlight-content streams                stream keys on the channel by name (never the keys themselves)
  earthlight-content review                 the last 40 things the pipeline did or would do
  earthlight-content test-short <station>   cut the last minute of a station into a sample Short (no upload)
  earthlight-content test-titles            print every title the stations would get now
  earthlight-content longform <station> [hours]   start a long recording now
  earthlight-content go-live                (root) let the pipeline write to YouTube: titles, restarts, playlists
  earthlight-content review-mode            (root) back to review only
  earthlight-content chat-key [stations]    (root) on-screen live chat: paste a YouTube Data API key; stations
                                            default to iss (comma list, or all). Then restart those streams.
  earthlight-content chat-off               (root) no on-screen chat
  earthlight-content uploads on|hold        (root) Shorts / long videos / recaps uploads; leave on hold until the API audit passes
  earthlight-content run                    the service itself (systemd runs this)
"""
import os, re, sys, json, getpass, subprocess, datetime as dt
from . import youtube as YT, titles as T, media, events as EV
from .util import (SETTINGS_FILE, SECRETS, CONTENT, load_json, save_json, settings, catalog, tz, now, iso, UTC)

DROPIN = "/etc/systemd/system/earthlight@.service.d/managed.conf"

def need_root():
    if os.geteuid() != 0: sys.exit("Run this one as root: sudo earthlight-content " + " ".join(sys.argv[1:]))

def set_setting(k, v):
    cur = load_json(SETTINGS_FILE, {}) or {}
    cur[k] = v; save_json(SETTINGS_FILE, cur, 0o644)

CHAT_ENV = "/etc/earthlight/chat.env"

def chat_every(n, cfg):
    """Seconds between chat reads per page: each read costs 5 units, and n pages share the chat budget."""
    reads = max(1, int(cfg.get("chat_units_per_day", 4000)) // 5)
    return max(30, -(-86400 * n // reads))

def active_stations_cli():
    import glob
    return [os.path.basename(p)[:-4] for p in glob.glob("/etc/earthlight/*.env") if not p.endswith(("chat.env", "-test.env"))]

def restart_service():
    subprocess.run(["systemctl", "restart", "earthlight-content"], check=False)

def main(argv=None):
    a = (argv or sys.argv)[1:] or ["status"]
    cmd = a[0]
    if cmd == "run":
        from .daemon import Pipeline
        return Pipeline().run()
    if cmd == "login":
        os.makedirs(SECRETS, exist_ok=True)
        if len(a) > 1:
            data = open(a[1]).read()
        elif not os.path.exists(YT.CLIENT):
            print("Paste the whole OAuth client file (the JSON from Google Cloud > Credentials > your TV and Limited Input client),")
            data = getpass.getpass("then press Enter. Nothing shows while you paste: ")
        else: data = None
        if data:
            c = json.loads(data); save_json(YT.CLIENT, c, 0o600)
        YT.login()
        ch = YT.call("GET", "channels", {"part": "snippet", "mine": "true"}).get("items") or [{}]
        print("Signed in. Channel:", ch[0].get("snippet", {}).get("title", "(none found: sign in again and pick the Earthlight Radio channel)"))
        return
    if cmd == "streams":
        for it in YT.my_streams():
            print(f"{it['snippet']['title']!r:30}  status={it.get('status', {}).get('streamStatus')}  id={it['id']}")
        return
    if cmd == "go-live":
        need_root()
        os.makedirs(os.path.dirname(DROPIN), exist_ok=True)
        with open(DROPIN, "w") as f:
            f.write("# Written by earthlight-content go-live: the content service restarts each stream every 12 hours\n"
                    "# into a new broadcast, so systemd's own timer is only a backstop.\n[Service]\nRuntimeMaxSec=12h20min\n")
        subprocess.run(["systemctl", "daemon-reload"]); set_setting("mode", "live"); restart_service()
        print("Live mode on. Titles, 12-hour restarts, event retitles, thumbnails and playlists now go to YouTube.")
        print("Uploads are", settings()["uploads"] + ".", "Turn them on after the API audit passes: earthlight-content uploads on")
        return
    if cmd in ("chat-key", "chat-off"):
        need_root()
        if cmd == "chat-off":
            if os.path.exists(CHAT_ENV): os.remove(CHAT_ENV)
            print("On-screen chat off. Restart the streams to apply: sudo systemctl restart 'earthlight@*'"); return
        stations = (a[1] if len(a) > 1 else "iss").strip().lower()
        if not re.fullmatch(r"all|[a-z0-9-]+(,[a-z0-9-]+)*", stations): sys.exit("stations: a comma list like iss,night, or all")
        key = getpass.getpass("Paste the API key (nothing shows while you paste), then press Enter: ").strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{30,60}", key): sys.exit("That doesn't look like an API key (it starts with AIza).")
        n = len(active_stations_cli()) if stations == "all" else len(stations.split(","))
        every = chat_every(max(1, n), settings())
        with open(CHAT_ENV, "w") as f:
            f.write(f"# Written by earthlight-content chat-key. The page reads the live chat with this key.\n"
                    f"YT_API_KEY={key}\nCHAT_STATIONS={stations}\nCHAT_EVERY={every}\n")
        os.chmod(CHAT_ENV, 0o640)
        try: import grp; os.chown(CHAT_ENV, 0, grp.getgrnam("earthlight").gr_gid)
        except (KeyError, ImportError, OSError): pass
        print(f"On-screen chat on for: {stations}. Each page reads the chat every {every} s "
              f"({n} station(s), {settings()['chat_units_per_day']} of the key's daily units).")
        print("Restart those streams to apply, e.g.: sudo systemctl restart earthlight@iss")
        return
    if cmd == "review-mode":
        need_root()
        if os.path.exists(DROPIN): os.remove(DROPIN); subprocess.run(["systemctl", "daemon-reload"])
        set_setting("mode", "review"); restart_service(); print("Review mode: nothing is sent to YouTube."); return
    if cmd == "uploads":
        need_root()
        v = a[1] if len(a) > 1 else ""
        if v not in ("on", "hold"): sys.exit("earthlight-content uploads on|hold")
        set_setting("uploads", v)
        if v == "on":
            from .util import State
            State().set("uploads_locked", False)
        restart_service(); print("Uploads:", v); return
    if cmd == "status": return status()
    if cmd == "review":
        p = os.path.join(CONTENT, "review.jsonl")
        lines = open(p, encoding="utf-8").read().splitlines()[-40:] if os.path.exists(p) else []
        for ln in lines:
            d = json.loads(ln); at, what = d.pop("at"), d.pop("what"); d.pop("mode", None)
            print(at, "·", what, "·", json.dumps(d, ensure_ascii=False)[:240])
        return
    if cmd == "test-titles":
        cat, _ = catalog(); n = now(); e = n + dt.timedelta(hours=12)
        for sid, st in sorted(cat.items()):
            print(f"{sid:8} {T.live_title(st, n, e, tz())}")
            print(f"{'':8} {T.replay_title(st, n, e, tz())}")
            if st.get("longform"): print(f"{'':8} {T.longform_title(st, 10, n)}")
        return
    if cmd == "test-short":
        from .daemon import Pipeline
        sid = a[1] if len(a) > 1 else sys.exit("earthlight-content test-short <station>")
        segs = media.segments(sid)
        if len(segs) < 2: sys.exit(f"No recording for {sid} yet (it needs to be streaming for 2+ minutes).")
        t1 = segs[-1][0]; t0 = t1 - dt.timedelta(seconds=55)
        ev = {"station": sid, "stream": sid, "kind": "Test", "title": "Test clip", "id": "", "at": t0, "key": "other",
              "fields": {}, "score": 0, "dkey": "test-" + iso(now()), "first": True}
        clip = os.path.join(CONTENT, "test", f"{sid}-clip.mp4"); os.makedirs(os.path.dirname(clip), exist_ok=True)
        media.cut(sid, t0, t1, clip)
        out = os.path.join(CONTENT, "test", f"{sid}-short.mp4")
        st = catalog()[0].get(sid, {"name": sid})
        media.short(clip, out, T.subject(st) if "title" in st else sid, f"Test · {iso(t0)}", "Sample only · not uploaded",
                    f"EARTHLIGHT RADIO · {st['name'].upper()}", st.get("color", "#3d7bd9"))
        print("Sample Short:", out, media.quality(out)); return
    if cmd == "longform":
        from .daemon import Pipeline
        p = Pipeline(); p.longform_start(a[1], int(a[2]) if len(a) > 2 else 8)
        print("Started. The running service takes it over from here (earthlight-content status)."); return
    print(__doc__)

def status():
    s = settings()
    from .util import State
    st = State()
    print(f"Mode: {s['mode']} · uploads: {s['uploads']}{' (LOCKED: API audit needed)' if st.get('uploads_locked') else ''} · "
          f"YouTube linked: {YT.linked()}")
    if YT.linked():
        l = YT.ledger(); print(f"Quota today (Pacific day {l['day']}): {l['units']} units, {l['uploads']} uploads")
    for sid, b in (st.get("blocks", {}) or {}).items():
        c = (b or {}).get("current")
        if c: print(f"  {sid:8} live: {c['title']}  https://youtu.be/{c['bid']}  until {c['end']}")
    lf = (st.get("longform", {}) or {}).get("running")
    if lf: print(f"  long video recording: {lf['station']} {lf['hours']} h, ends {lf['end']}")
    box = st.get("outbox", []) or []
    for k in ("ready", "uploaded", "failed"):
        items = [o for o in box if o["status"] == k]
        if items: print(f"  {k}: " + "; ".join(f"{o['type']} {o['title'][:60]}" for o in items[-6:]))
    evs = (st.get("events", []) or [])[-8:]
    if evs: print("  recent moments: " + "; ".join(f"{e['stream']} {e['title'][:40]} ({e['score']})" for e in evs))

if __name__ == "__main__":
    main()
