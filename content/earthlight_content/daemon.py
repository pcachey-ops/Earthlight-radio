"""The content service: one loop that runs forever on the stream server (earthlight-content.service).

Every 10 seconds it
  1. reads new EL_MARK / EL_CLIP lines from each station's Chrome log,
  2. cuts a clip out of the rolling recording for each moment worth keeping, and turns the best into Shorts,
  3. retitles a live stream while a big real event is on (quake, geomagnetic storm, X flare, volcano alert),
     then puts the normal title back,
  4. restarts each stream every 12 hours into a new broadcast with a dated title, so every block is saved
     as a replay, and puts the finished replay in its station's playlist,
  5. records one 8-10 hour long video a night, rotating through the stations,
  6. builds a weekly recap on Sundays,
  7. uploads what's ready (only when Peter has switched uploads on),
  8. deletes old recordings so the disk never fills.

In "review" mode (the default) nothing at all is sent to YouTube: every title, retitle and video is written
to the outbox and the review log so it can be checked first."""
import os, glob, json, time, shutil, signal, subprocess, threading, datetime as dt
from . import events as EV, media, titles as T, youtube as YT, sky, desk as DESK, highlight as HL, sponsor as SP
from .util import (CONTENT, VAR, REC, UTC, REPO_CONTENT, ETC, settings, catalog, tz, now, iso, parse_time, nice_utc, nice_date,
                   State, load_json, save_json, log)

TD = dt.timedelta
HOLD_HOURS = {"quake": 6, "kp": 6, "flare": 4, "volcano": 12, "tornado": 1, "moon": 6, "tsunami": 6, "hurricane": 12,
              "tornado_outbreak": 3, "tornado_emergency": 2, "nws_extreme": 6, "eva": 7, "docking": 3}
RETITLE_MIN_SCORE = 75
SHORT_MIN_SCORE = 40           # events at or above this become Shorts (within the daily cap)
FILL_MIN_SCORE = 20            # if a day has no event Short, the best visual moment of the day can fill it
CLIP_BEFORE, CLIP_AFTER = 8, 50

def _ev_to_json(ev):
    return {k: (iso(v) if isinstance(v, dt.datetime) else v) for k, v in ev.items()}

def _ev_from_json(d):
    d = dict(d); d["at"] = parse_time(d["at"]); return d

def write_live_id(stream, bid):
    """The YouTube video id of the broadcast a stream is about to carry. earthlight-stream.sh adds it to the page's
    address (?yt=ID&key=...) when on-screen chat is switched on (earthlight-content chat-key), so the page reads the
    chat of the right broadcast after every 12-hour restart."""
    try:
        os.makedirs(os.path.join(CONTENT, "yt"), exist_ok=True)
        with open(os.path.join(CONTENT, "yt", stream), "w") as f: f.write(str(bid))
    except OSError as e: log("could not save the live video id", stream, e)

def active_stations():
    """Stations streaming on this server right now (the earthlight@<name> services that are running)."""
    try:
        r = subprocess.run(["systemctl", "list-units", "--type=service", "--state=active", "--no-legend", "--plain",
                            "earthlight@*"], capture_output=True, text=True)
    except OSError: return []
    return sorted({ln.split()[0][len("earthlight@"):-len(".service")] for ln in r.stdout.splitlines() if ln.strip()})

def review(kind, **kw):
    """Everything the pipeline did or would do, one JSON line each: /var/lib/earthlight/content/review.jsonl"""
    kw = {k: (iso(v) if isinstance(v, dt.datetime) else v) for k, v in kw.items()}
    os.makedirs(CONTENT, exist_ok=True)
    with open(os.path.join(CONTENT, "review.jsonl"), "a", encoding="utf-8") as f:
        f.write(json.dumps({"at": iso(now()), "what": kind, "mode": settings()["mode"], **kw}, ensure_ascii=False) + "\n")
    log(kind, json.dumps(kw, ensure_ascii=False)[:300])


def drop_section(text, name):
    """Remove a "━━ NAME ━━" section (up to the next ━━ heading) from a description: a replay doesn't need
    the live stream's pointer to replays."""
    out, skip = [], False
    for line in text.split("\n"):
        if line.strip().startswith("━━"): skip = name.upper() in line.upper()
        if not skip: out.append(line)
    return "\n".join(out).strip()

class Pipeline:
    def __init__(self):
        self.s = State()
        self.cat, self.catfile = catalog()
        self.media_q, self.media_busy = [], threading.Event()
        self.lf_proc = None
        self.stop = False
        self.rotating = set()
        fin = (self.s.get("longform", {}) or {}).get("finishing")
        if fin: self.media_q.append(("longform", fin, None, now()))

    # ---------------- settings helpers ----------------
    @property
    def cfg(self): return settings()
    def live(self): return self.cfg["mode"] == "live" and YT.linked()
    def replays_on(self, stream): return stream in ((self.cfg.get("replays") or {}).get("streams") or []) and YT.linked()
    def uploads_on(self): return self.live() and self.cfg["uploads"] == "on" and not self.s.get("uploads_locked")
    def st(self, sid, at=None):
        """A station by id, or the station a stream slot shows (weather -> storm; a rotating slot -> its page)."""
        return self.cat.get(sid) or self.cat.get(self.station_of(sid, at) or "")

    # ---------------- the lineup: fixed slots, rotating slots, the event slot ----------------
    def lineup(self):
        """events/lineup.json plus the rotating slots from engine/rotation.json, as station ids:
        {"fixed": [...], "rotations": {slot: [ids]}, "offsets": {slot: n}, "block_hours": 12, ...}"""
        root = os.path.dirname(REPO_CONTENT)
        L = dict(load_json(os.path.join(root, "events", "lineup.json"), {}) or {})
        R = load_json(os.path.join(root, L["rotations_file"]), {}) or {} if L.get("rotations_file") else {}
        by_path = {v.get("path"): k for k, v in self.cat.items()}
        L["block_hours"] = R.get("block_hours", 12)
        L["rotations"] = {k: [by_path.get(p, p) for p in v.get("pages", [])] for k, v in (R.get("slots") or {}).items()}
        L["offsets"] = {k: int(v.get("offset", 0)) for k, v in (R.get("slots") or {}).items()}
        L["labels"] = {k: v.get("label") or k for k, v in (R.get("slots") or {}).items()}
        return L

    def block_of(self, t):
        return int(t.timestamp() // (self.lineup().get("block_hours", 12) * 3600))

    def block_start(self, t):
        h = self.lineup().get("block_hours", 12) * 3600
        return dt.datetime.fromtimestamp(int(t.timestamp() // h) * h, UTC)

    def restarts(self, slot, at):
        """The slot's 12-hour switches around `at`: (the last one at or before it, the next two).
        Rotating slots switch on the UTC block boundaries (engine/rotation.json); fixed slots at local times."""
        L = self.lineup()
        if slot in (L.get("rotations") or {}):
            b, h = self.block_start(at), TD(hours=L.get("block_hours", 12))
            return b, b + h, b + 2 * h
        order = [f["slot"] for f in L.get("fixed", [])] + list(L.get("rotations") or {})
        idx = order.index(slot) if slot in order else sorted(self.cat).index(slot) if slot in self.cat else 0
        stag = TD(minutes=self.cfg["rotation_stagger_min"] * (idx % 8))
        loc = at.astimezone(tz())
        ts = sorted(dt.datetime(d.year, d.month, d.day, h, tzinfo=tz()).astimezone(UTC) + stag
                    for d in ((loc + TD(days=k)).date() for k in range(-2, 3)) for h in self.cfg["rotation_hours"])
        prev = max(t for t in ts if t <= at)
        nxt = [t for t in ts if t > at][:2]
        return prev, nxt[0], nxt[1]

    def planned(self, slot, at):
        """The station a rotating slot shows at `at`: pages[(block + offset) % n] (engine/rotation.json)."""
        L = self.lineup()
        ids = (L.get("rotations") or {}).get(slot)
        return ids[(self.block_of(at) + L["offsets"].get(slot, 0)) % len(ids)] if ids else None

    def station_of(self, slot, at=None):
        """at=None: what the slot shows right now (the page the stream script opened); else the plan for that time."""
        if slot in self.cat: return slot
        fixed = {k: v for k, v in (self.catfile.get("_slots") or {}).items() if not k.startswith("_")}
        fixed.update({f["slot"]: f["station"] for f in self.lineup().get("fixed", [])})
        if slot in fixed: return fixed[slot]
        if at is None:
            try:
                with open(os.path.join(VAR, slot, "rotation")) as f: page = f.read().split()[2]
                sid = next((k for k, v in self.cat.items() if v.get("path") == page), None)
                if sid: return sid
            except (OSError, IndexError): pass
            at = now()
        return self.planned(slot, at)

    def is_rotating(self, slot): return slot in (self.lineup().get("rotations") or {})

    def check_rotation_pages(self):
        """The server's rotating slots must list the same pages as events/lineup.json, or the schedule is wrong."""
        if self.s.get("rot_checked") == self.block_of(now()): return
        self.s.set("rot_checked", self.block_of(now()))
        for slot, ids in (self.lineup().get("rotations") or {}).items():
            try:
                with open(os.path.join(VAR, slot, "pages")) as f: paths = f.read().split()
            except OSError: continue
            want = [self.cat[i]["path"] if i in self.cat else i for i in ids]
            if paths != want:
                review("rotation pages differ from engine/rotation.json", slot=slot, server=" ".join(paths), rotation_json=" ".join(want),
                       fix="remove ROTATION from the slot's .env, or change engine/rotation.json")

    # ---------------- the schedule (descriptions and chat) ----------------
    def _when(self, t, day=True):
        l = t.astimezone(tz()); hm = l.strftime("%I:%M %p").lstrip("0")
        return f"{l:%b} {l.day}, {hm}" if day else hm

    def upcoming_events(self, at, n=3):
        """The next big scheduled events that a stream will be retitled for: [(event, station name)]."""
        evs = sorted([e for e in self.calendar() if e.get("dedicated") and e.get("stations") and e["end"] > at
                      and e["start"] < at + TD(days=30)], key=lambda e: e["start"])[:n]
        return [(e, self.cat[e["stations"][0]]["name"]) for e in evs]

    def schedule_text(self, at):
        L, zone = self.lineup(), at.astimezone(tz()).strftime("%Z")
        lines = [f"Earthlight Radio live streams (times are {zone}):"]
        fixed = [self.cat[f["station"]]["name"] for f in L.get("fixed", []) if f["station"] in self.cat]
        if fixed: lines.append("• Live 24/7: " + ", ".join(fixed))
        for i, slot in enumerate(L.get("rotations") or {}, 1):
            _, t1, t2 = self.restarts(slot, at)
            a, b, c = (self.cat.get(self.planned(slot, t)) or {} for t in (at, t1, t2))
            if a and b and c:
                lines.append(f"• {L.get('labels', {}).get(slot) or f'Rotation {i}'}: {a['name']} until {self._when(t1)}, then {b['name']} until {self._when(t2)}, then {c['name']}")
        for e, name in self.upcoming_events(at):
            lines.append(f"• Coming up on {name}: {e['title']}, from {self._when(e['start'])}")
        lines.append(self.cta())
        return "\n".join(lines)

    def cta(self):
        url = self.lineup().get("channel_url") or "https://www.youtube.com/@EarthlightRadio"
        return f"Subscribe to get notified when a new stream starts: {url}?sub_confirmation=1"

    def chat_text(self, slot):
        at, parts = now(), []
        if self.is_rotating(slot):
            t1 = self.restarts(slot, at)[1]
            a, b = self.st(slot), self.cat.get(self.planned(slot, t1)) or {}
            if a and b: parts.append(f"Now: {a['name']}. Next, at {self._when(t1, day=False)} {at.astimezone(tz()):%Z}: {b['name']}.")
        ev = self.upcoming_events(at, 1)
        if ev:
            e, name = ev[0]
            parts.append(f"Next on {name}: {e['title'].split(',')[0]}, {self._when(e['start'])} {e['start'].astimezone(tz()):%Z}.")
        parts.append("Subscribe for new streams: " + (self.lineup().get("channel_url") or "youtube.com/@EarthlightRadio").replace("https://www.", ""))
        out = ""
        for p in parts:
            if len(out) + len(p) + 1 <= 200: out = (out + " " + p).strip()
        return out

    def chat_tick(self):
        every = self.cfg.get("chat_schedule_hours") or 0
        if not every: return
        last = self.s.get("chat_last", {}) or {}
        for slot, b in (self.s.get("blocks", {}) or {}).items():
            blk = b.get("current")
            if not blk or (slot in last and now() - parse_time(last[slot]) < TD(hours=every)): continue
            last[slot] = iso(now()); self.s.set("chat_last", last)
            text = self.chat_text(slot)
            if not self.live(): review("chat message (review only)", station=slot, text=text); continue
            try:
                if not blk.get("chat"):
                    blk["chat"] = ((YT.broadcast(blk["bid"], "snippet") or {}).get("snippet") or {}).get("liveChatId")
                    self.save_block(slot, "current", blk)
                if blk.get("chat"): YT.chat_post(blk["chat"], text); review("chat message", station=slot, text=text)
            except Exception as e: review("chat message failed", station=slot, error=str(e)[:200])

    def follow_rotation(self, slot):
        """A rotating slot that changed page early (a restart after the block changed): fix the live title."""
        if not (self.live() and self.is_rotating(slot)): return
        blk = ((self.s.get("blocks", {}) or {}).get(slot) or {}).get("current")
        act = self.station_of(slot)
        if not blk or not act or blk.get("station") in (None, act) or blk.get("retitle_until"): return
        st = self.cat[act]
        title = T.live_title(st, parse_time(blk["start"]), parse_time(blk["end"]), tz())
        try:
            YT.set_video_meta(blk["bid"], title, T.description(self.catfile, st, self.cfg["site"], extra=self.schedule_text(now())),
                              T.tags(self.catfile, st))
        except Exception as e: review("title update failed", station=slot, error=str(e)[:200]); return
        blk["station"], blk["title"] = act, title; self.save_block(slot, "current", blk)
        review("title follows the rotating slot", station=slot, title=title)

    # ---------------- 1. read the stations' logs ----------------
    def read_logs(self):
        offs = self.s.get("log_offsets", {})
        for path in glob.glob(os.path.join(VAR, "*", "chrome.log")):
            name = os.path.basename(os.path.dirname(path))
            lines = EV.read_new_lines(path, offs)
            for d in EV.parse_lines(lines):
                if d["_type"] == "clip": self.on_clip(name, d)
                elif d["_type"] == "stat": self.on_stat(name, d)
                elif d["_type"] == "pin": log(f"pinned on {name}: {d.get('kind', '')} · {d.get('title', '')}")
                elif d["_type"] == "block": self.on_block(name, d)
                elif not name.startswith("lf-"): self.on_mark(name, d)
        self.s.set("log_offsets", offs)

    def on_block(self, name, d):
        """The rotation page (preview/rotation/) switched station (EL_BLOCK): retitle the slot's live broadcast to the
        station now on screen, with the page's description (rotation note, lineup, schedule). Once per broadcast + block."""
        last = self.s.get("rot_last", {}) or {}; last[name] = d; self.s.set("rot_last", last)
        title = " ".join(str(d.get("title", "")).split())
        if title and not title.startswith(T.LIVE.strip()): title = T.LIVE + title
        try: title = T.check(T.fit([title]))
        except T.NotFactual as e: review("rotation title skipped", station=name, why=str(e)); return
        blk = ((self.s.get("blocks", {}) or {}).get(name) or {}).get("current") or {}
        bid = blk.get("bid")
        allowed = self.live() or (self.cfg.get("rotation_titles") == "on" and YT.linked())
        if not bid and allowed:   # no broadcast of our own: the one live now on this slot's stream key
            try:
                sid = self.stream_id(name); bid = YT.active_broadcast_for(sid) if sid else None
            except Exception as e: review("rotation broadcast lookup failed", station=name, error=str(e)[:200])
        key = f"{bid} {d.get('block')}"
        done = self.s.get("rot_titled", {}) or {}
        if done.get(name) == key: return
        desc = str(d.get("desc", "")).strip()
        desc = ("\n\n".join(x for x in (desc, self.catfile["description_footer"].replace("{site}", self.cfg["site"])) if x)
                ).replace("<", "(").replace(">", ")")[:T.MAX_DESC]
        if not (allowed and bid):
            review("rotation retitle (review only)", station=name, title=title, block=d.get("block"), why="not live or no broadcast id"); return
        try: YT.set_video_meta(bid, title, desc)
        except Exception as e: review("rotation retitle failed", station=name, error=str(e)[:200]); return
        if blk: blk["title"] = title; self.save_block(name, "current", blk)
        done[name] = key; self.s.set("rot_titled", done)
        review("rotation retitle", station=name, title=title, block=d.get("block"), station_on_screen=d.get("station"))

    def rot_tick(self):
        """Retry the newest rotation switch that has not reached YouTube yet (e.g. rotation_titles was just turned on)."""
        if not (self.live() or (self.cfg.get("rotation_titles") == "on" and YT.linked())): return
        if time.time() - getattr(self, "_rot_try", 0) < 300: return
        self._rot_try = time.time()
        done = self.s.get("rot_titled", {}) or {}
        for name, d in (self.s.get("rot_last", {}) or {}).items():
            if not str(done.get(name, "")).endswith(f" {d.get('block')}"): self.on_block(name, d)

    def on_clip(self, name, d):
        """Footage credit lines, kept for descriptions ("Footage in this video")."""
        credit = " · ".join(x for x in (d.get("credit"), d.get("label")) if x)
        if not credit: return
        def add(m):
            m = m or {}; lst = m.get(name, [])
            lst.append({"at": d.get("at") or iso(now()), "credit": credit}); m[name] = lst[-400:]; return m
        self.s.update("footage", add, {})

    def on_stat(self, name, d):
        """The live number the page showed (EL_STAT), kept for the stream's thumbnail."""
        big, label = str(d.get("big", ""))[:16].strip(), str(d.get("label", ""))[:60].strip()
        if not big: return
        def f(m): m = m or {}; m[name] = {"big": big, "label": label, "at": d.get("at") or iso(now())}; return m
        self.s.update("stats", f, {})

    def live_stat(self, stream):
        """(big, label) from the page's latest EL_STAT, if it is under 30 minutes old."""
        x = (self.s.get("stats", {}) or {}).get(stream)
        try:
            if x and now() - parse_time(x["at"]) < TD(minutes=30): return x["big"], x.get("label", "")
        except (KeyError, ValueError): pass
        return "", ""

    def on_mark(self, name, d):
        try: ev = EV.classify(d)
        except Exception as e: log("bad mark", d, e); return
        ev["station"] = ev["station"] or name
        ev["stream"] = name
        ev["dkey"] = EV.dedupe_key(ev)
        seen = self.s.get("events", [])
        if any(e["dkey"] == ev["dkey"] for e in seen if e["stream"] == name): return
        first = not any(e["dkey"] == ev["dkey"] for e in seen)
        ev.update(first=first, clip=None, short=None, retitled=False)
        self.s.update("events", lambda l: ((l or []) + [_ev_to_json(ev)])[-600:], [])
        log(f"moment on {name}: {ev['kind']} · {ev['title']} (score {ev['score']})")
        if d.get("desk"): return                                 # a news-desk stop: kept for replay titles and chapters only
        st = self.st(ev["station"])
        if st and ev["key"] in (st.get("retitle") or []) and ev["score"] >= RETITLE_MIN_SCORE:
            self.retitle(name, ev)
        if ev["score"] >= FILL_MIN_SCORE:
            self.media_q.append(("clip", ev["dkey"], name, ev["at"] + TD(seconds=CLIP_AFTER + 75)))

    def events(self, since=None):
        out = [_ev_from_json(e) for e in self.s.get("events", [])]
        return [e for e in out if not since or e["at"] >= since]

    def patch_event(self, dkey, stream, **kw):
        def f(l):
            for e in l or []:
                if e["dkey"] == dkey and e["stream"] == stream: e.update({k: (iso(v) if isinstance(v, dt.datetime) else v) for k, v in kw.items()})
            return l
        self.s.update("events", f, [])

    # ---------------- 2. clips and Shorts ----------------
    def make_clip(self, dkey, stream):
        ev = next((e for e in self.events() if e["dkey"] == dkey and e["stream"] == stream), None)
        if not ev: return True
        day = ev["at"].strftime("%Y-%m-%d")
        out = os.path.join(CONTENT, "clips", day, f"{stream}-{ev['at']:%H%M%S}.mp4")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        r = media.cut(stream, ev["at"] - TD(seconds=CLIP_BEFORE), ev["at"] + TD(seconds=CLIP_AFTER), out)
        if r is None: return False                       # not recorded yet: try again later
        if not r:
            review("clip skipped", station=stream, event=ev["title"], why="no recording covers this moment"); return True
        q = media.quality(out)
        self.patch_event(dkey, stream, clip=out if q["ok"] else None, quality=q)
        if not q["ok"]:
            review("clip rejected", station=stream, event=ev["title"], quality=q); return True
        review("clip saved", station=stream, event=ev["title"], file=out)
        if ev["first"] and ev["score"] >= SHORT_MIN_SCORE and self.short_allowed(ev):
            self.make_short(ev, out)
        return True

    def shorts_made(self, since):
        return [o for o in self.s.get("outbox", []) if o["type"] == "short" and parse_time(o["created"]) >= since]

    def short_allowed(self, ev, fill=False):
        day0 = dt.datetime.now(tz()).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
        made = self.shorts_made(day0)
        if len(made) >= self.cfg["shorts_per_day"]: return False
        recent = self.shorts_made(now() - TD(hours=self.cfg["shorts_min_gap_hours"]))
        if recent and not ev["score"] >= 80: return False          # big events skip the spacing rule
        week = self.shorts_made(now() - TD(days=7))
        same = [o for o in week if o.get("key") == ev["key"] and o["station"] == ev["station"]]
        if ev["key"] in ("orbital", "weather", "sol", "marine", "other") and same: return False   # visual moments: once a week each
        if ev["key"] == "quake" and any(o.get("dkey") == ev["dkey"] for o in week): return False
        return True

    def make_short(self, ev, clip):
        st = self.st(ev["station"]) or {"name": ev["station"], "path": "/", "about": "", "sources": [], "tags": []}
        try: title = T.short_title(ev, st)
        except T.NotFactual as e: review("short skipped", event=ev["title"], why=str(e)); return
        when = nice_utc(ev["at"])
        detail = {"quake": f"Magnitude {ev['fields'].get('mag')} · {when}",
                  "kp": f"Planetary K-index {ev['fields'].get('kp')} · {when}",
                  "flare": f"Peak X-ray class {ev['fields'].get('cls')} · {when}"}.get(ev["key"], f"{ev['kind']} · {when}")
        src = {"quake": "Data: U.S. Geological Survey", "kp": "Data: NOAA Space Weather Prediction Center",
               "flare": "Data: NOAA GOES satellite", "volcano": "Data: U.S. Geological Survey",
               "tornado": "Data: National Weather Service"}.get(ev["key"], "Sources: " + ", ".join(st.get("sources", [])))
        sid = f"short-{ev['station']}-{ev['at']:%Y%m%d-%H%M%S}"
        out = os.path.join(CONTENT, "outbox", sid + ".mp4")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        color = next((s.get("color") for s in [st] if s.get("color")), "#3d7bd9")
        media.short(clip, out, T.event_phrase(ev), detail, src + " · Live on YouTube and earthlightradio.com",
                    f"EARTHLIGHT RADIO · {st['name'].upper()}", color)
        q = media.quality(out)
        if not q["ok"]: review("short rejected", event=ev["title"], quality=q); os.remove(out); return
        desc = T.description(self.catfile, st, self.cfg["site"], lead=T.event_line(ev), extra="#Shorts")
        self.add_outbox({"id": sid, "type": "short", "station": ev["station"], "key": ev["key"], "dkey": ev["dkey"],
                         "file": out, "title": title, "description": desc,
                         "tags": T.tags(self.catfile, st, [ev["kind"].split("·")[0].strip()]),
                         "playlist": "Earthlight Shorts · live events", "recorded": iso(ev["at"])})
        self.patch_event(ev["dkey"], ev["stream"], short=sid)

    def daily_fill(self):
        """Late in the day, if no Short was made, use the best clip of the day (a sunrise from orbit, a full moon...)."""
        loc = dt.datetime.now(tz())
        if loc.hour < 20 or self.s.get("fill_day") == loc.strftime("%F"): return
        self.s.set("fill_day", loc.strftime("%F"))
        day0 = loc.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
        if self.shorts_made(day0): return
        cands = sorted([e for e in self.events(day0) if e.get("clip") and not e.get("short") and os.path.exists(e["clip"])],
                       key=lambda e: -e["score"])
        for ev in cands:
            if self.short_allowed(ev, fill=True): self.make_short(ev, ev["clip"]); return

    def patch_outbox(self, oid, **kw):
        def f(l):
            for o in l or []:
                if o["id"] == oid: o.update(kw)
            return l
        self.s.update("outbox", f, [])

    def add_outbox(self, item):
        item.update(created=iso(now()), status="ready", video_id=None)
        self.s.update("outbox", lambda l: (l or []) + [item], [])
        review(f"{item['type']} ready", title=item["title"], file=item["file"],
               upload="queued" if self.uploads_on() else "held (uploads are off)")

    # ---------------- 3. event retitles ----------------
    def retitle(self, stream, ev):
        loc = dt.datetime.now(tz()).strftime("%F")
        cnt = self.s.get("retitles", {})
        if cnt.get("day") != loc: cnt = {"day": loc, "n": 0}
        if cnt["n"] >= self.cfg["retitles_per_day"]: review("retitle skipped", event=ev["title"], why="daily cap"); return
        st, blk = self.st(stream) or self.st(ev["station"]), (self.s.get("blocks", {}).get(stream) or {}).get("current")
        if blk and blk.get("retitle_until") and parse_time(blk["retitle_until"]) > now() and \
           (blk.get("event") or {}).get("score", 0) >= ev["score"]:
            review("retitle skipped", station=stream, event=ev["title"], why="a bigger event is still in the title"); return
        start = parse_time(blk["start"]) if blk else now()
        end = parse_time(blk["end"]) if blk else now() + TD(hours=12)
        try: title = T.live_title(st, start, end, tz(), ev)
        except T.NotFactual as e: review("retitle skipped", event=ev["title"], why=str(e)); return
        desc = T.description(self.catfile, st, self.cfg["site"], lead="Now: " + T.event_line(ev))
        until = ev.get("until") or ev["at"] + TD(hours=HOLD_HOURS.get(ev["key"], 3))
        if not (self.live() and blk):
            review("retitle (review only)", station=stream, title=title, until=until); return
        try:
            YT.set_video_meta(blk["bid"], title, desc, T.tags(self.catfile, st, [ev["kind"].split("·")[0].strip()]))
            big = {"quake": "M" + str(ev["fields"].get("mag", "")), "kp": "Kp " + str(ev["fields"].get("kp", "")),
                   "flare": ev["fields"].get("cls", "")}.get(ev["key"], "")
            self.thumb(stream, blk["bid"], T.event_phrase(ev), big)
        except (YT.ApiError, YT.QuotaLimit, RuntimeError) as e:
            review("retitle failed", station=stream, error=str(e)); return
        cnt["n"] += 1; self.s.set("retitles", cnt)
        blk = (self.s.get("blocks", {}).get(stream) or {}).get("current") or blk
        blk.setdefault("events", []).append({"dkey": ev["dkey"], "score": ev["score"]})
        blk["retitle_until"] = iso(until); blk["event"] = _ev_to_json(ev)
        self.save_block(stream, "current", blk)
        self.patch_event(ev["dkey"], stream, retitled=True)
        review("retitled", station=stream, title=title, until=until)

    def revert_titles(self):
        if not self.live(): return
        for stream, b in (self.s.get("blocks", {}) or {}).items():
            blk = b.get("current")
            if not blk or not blk.get("retitle_until") or parse_time(blk["retitle_until"]) > now(): continue
            st = self.st(stream)
            title = T.live_title(st, parse_time(blk["start"]), parse_time(blk["end"]), tz())
            if (self.s.get("rot_titled", {}) or {}).get(stream):   # a rotation slot: let the next EL_BLOCK set the title
                d = (self.s.get("rot_titled") or {}); d.pop(stream, None); self.s.set("rot_titled", d)
                blk.pop("retitle_until", None); self.save_block(stream, "current", blk)
                last = (self.s.get("rot_last", {}) or {}).get(stream)
                if last: self.on_block(stream, last)
                continue
            try:
                YT.set_video_meta(blk["bid"], title, T.description(self.catfile, st, self.cfg["site"]))
                self.thumb(stream, blk["bid"], T.subject(st), "")
            except Exception as e: review("title revert failed", station=stream, error=str(e)); continue
            blk.pop("retitle_until", None); self.save_block(stream, "current", blk)
            review("title restored", station=stream, title=title)

    def thumb(self, stream, vid, subject, big, live=True, label=""):
        """A thumbnail from the stream's newest frame. With no event number, it carries the live number the page
        itself showed last (EL_STAT), such as "17,110 mph · Space Station speed now"."""
        src = media.latest_frame_source(stream)
        if not src: return
        if not big: big, label = self.live_stat(stream)
        out = os.path.join(CONTENT, "thumbs", f"{stream}-{now():%Y%m%d-%H%M%S}.jpg")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        st = self.st(stream) or {}
        media.thumbnail(src, out, subject, big, live=live, at=20, color=st.get("color", "#3d7bd9"), label=label)
        if self.live():
            try: YT.set_thumbnail(vid, out); self.s.update("thumb_at", lambda m: dict(m or {}, **{stream: iso(now())}), {})
            except Exception as e: review("thumbnail failed", station=stream, error=str(e))
        else: review("thumbnail (review only)", station=stream, file=out, number=big, label=label)
        return out

    def thumbs_tick(self):
        """Every few hours, a new thumbnail with the current live number for each stream that is on air
        (thumbnails.set costs 50 units; 4 streams every 3 hours is 1,600 a day). Not while an event title is on."""
        hrs = float(self.cfg.get("thumb_refresh_hours") or 0)
        if hrs <= 0 or not self.live(): return
        done = self.s.get("thumb_at", {}) or {}
        for stream, b in (self.s.get("blocks", {}) or {}).items():
            blk = (b or {}).get("current")
            if not blk or stream in self.rotating: continue
            if blk.get("retitle_until") and parse_time(blk["retitle_until"]) > now(): continue
            last = done.get(stream)
            if last and now() - parse_time(last) < TD(hours=hrs): continue
            if not self.live_stat(stream)[0]: continue
            st = self.st(stream)
            if not st: continue
            try: self.thumb(stream, blk["bid"], T.subject(st), "")
            except Exception as e: review("thumbnail refresh failed", station=stream, error=str(e)[:200])
            return                                             # one per pass, so a slow ffmpeg never holds up the loop

    def highlight_tick(self):
        """Every few hours: the same stream name, a fresh highlight after it, the details in the description."""
        c = self.cfg.get("highlights") or {}
        hrs = float(c.get("hours") or 0)
        if hrs <= 0 or not YT.linked(): return
        done = self.s.get("highlight_at", {}) or {}
        for stream in c.get("streams") or []:
            blk = ((self.s.get("blocks", {}) or {}).get(stream) or {}).get("current")
            sid = self.station_of(stream, now()) or stream
            head = (self.st(stream) or {}).get("headline")
            if not blk or not blk.get("bid") or not head or sid not in HL.MAKERS: continue
            if blk.get("retitle_until") and parse_time(blk["retitle_until"]) > now(): continue
            last = done.get(stream) or {}
            if last.get("bid") == blk["bid"] and now() - parse_time(last["at"]) < TD(hours=hrs): continue
            # noted before trying, so a failing feed or YouTube error costs one try per period, not one every 10 seconds
            self.s.update("highlight_at", lambda m: dict(m or {}, **{stream: {"bid": blk["bid"], "at": iso(now())}}), {})
            try:
                short, detail = HL.MAKERS[sid](hrs)
                title = HL.title(head, short)
                desc = HL.describe(YT.broadcast(blk["bid"], "snippet")["snippet"].get("description", ""), detail, now())
                YT.set_video_meta(blk["bid"], title, desc)
            except Exception as e: review("highlight failed", station=stream, error=str(e)[:300]); continue
            blk["title"] = title; self.save_block(stream, "current", blk)
            review("highlight updated", station=stream, title=title, detail=detail)

    def sponsor_tick(self):
        """The text sponsor message (events/sponsor.json): in the chat every few hours, in the description when it changes."""
        c = self.cfg.get("sponsor") or {}
        ids = c.get("chat_ids") or {}
        if not (c.get("streams") or ids) or not YT.linked() or time.time() - getattr(self, "_spon_try", 0) < 900: return
        self._spon_try = time.time()
        hrs = float(c.get("chat_hours") or 0)
        try: data = SP.load(self.cfg["site"])
        except Exception as e: review("sponsor file not read", error=str(e)[:200]); return
        for stream in (c.get("streams") or []):
            blk = ((self.s.get("blocks", {}) or {}).get(stream) or {}).get("current")
            if not blk or not blk.get("bid"): continue
            bid, cur = blk["bid"], SP.current(self.station_of(stream, now()) or stream, data)
            last = (self.s.get("sponsor_last", {}) or {}).get(stream) or {}
            if last.get("bid") != bid: last = {"bid": bid}
            def keep(**k):                                       # noted before trying: an error costs one try per period
                last.update(k); self.s.update("sponsor_last", lambda m: dict(m or {}, **{stream: dict(last)}), {})
            text = SP.chat(cur) if cur else ""
            try:
                if last.get("desc") != text and now() - parse_time(last.get("desc_try", "2026-01-01T00:00:00Z")) > TD(hours=3):
                    keep(desc_try=iso(now()))
                    sn = YT.broadcast(bid, "snippet")["snippet"]; desc = SP.describe(sn.get("description", ""), cur)
                    if desc != sn.get("description", ""): YT.set_video_meta(bid, sn["title"], desc)
                    keep(desc=text); review("sponsor in description", station=stream, text=text)
                if text and hrs > 0 and now() - parse_time(last.get("chat", "2026-01-01T00:00:00Z")) >= TD(hours=hrs):
                    keep(chat=iso(now()))
                    chat = (YT.broadcast(bid, "snippet")["snippet"] or {}).get("liveChatId")
                    if chat: YT.chat_post(chat, text); review("sponsor in chat", station=stream, text=text)
            except Exception as e: review("sponsor failed", station=stream, error=str(e)[:300])
        # Broadcasts this service doesn't manage (no saved block), by hand-set id: the chat message only. The title, the
        # description and the restarts of those streams are never touched.
        for stream, bid in ids.items():
            if stream in (c.get("streams") or []): continue
            last = (self.s.get("sponsor_last", {}) or {}).get(stream) or {}
            cur = SP.current(stream, data)
            if not cur or hrs <= 0 or (last.get("bid") == bid and now() - parse_time(last["chat"]) < TD(hours=hrs)): continue
            self.s.update("sponsor_last", lambda m: dict(m or {}, **{stream: {"bid": bid, "chat": iso(now())}}), {})
            try:
                chat = ((YT.broadcast(bid, "snippet") or {}).get("snippet") or {}).get("liveChatId")
                if chat: YT.chat_post(chat, SP.chat(cur)); review("sponsor in chat", station=stream, text=SP.chat(cur))
                else: review("sponsor skipped", station=stream, why="this broadcast has no live chat (ended?)")
            except Exception as e: review("sponsor failed", station=stream, error=str(e)[:300])

    # ---------------- 4. 12-hour restarts ----------------
    def save_block(self, stream, which, blk):
        def f(m):
            m = m or {}; m.setdefault(stream, {})[which] = blk; return m
        self.s.update("blocks", f, {})

    def next_rotation(self, stream, after):
        """Fixed local times (6 AM and 6 PM by default), staggered a few minutes per station. Rotating slots
        follow the page switch at 00:00 / 12:00 UTC (earthlight-rotate.timer), one minute after it."""
        if self.is_rotating(stream):
            t = self.block_start(after) + TD(minutes=1)
            while t <= after + TD(minutes=30): t += TD(hours=self.lineup().get("block_hours", 12))
            return t
        L = self.lineup()
        order = [f["slot"] for f in L.get("fixed", [])] + list(L.get("rotations") or {})
        idx = order.index(stream) if stream in order else sorted(self.cat).index(stream) if stream in self.cat else 0
        stag = TD(minutes=self.cfg["rotation_stagger_min"] * (idx % 8))
        loc = after.astimezone(tz())
        cands = []
        for d in range(0, 3):
            day = (loc + TD(days=d)).date()
            for h in self.cfg["rotation_hours"]:
                t = dt.datetime(day.year, day.month, day.day, h, tzinfo=tz()) + stag
                if t > loc + TD(minutes=30): cands.append(t)          # never a block under 30 minutes
        return min(cands).astimezone(UTC)

    def stream_id(self, stream):
        ids = self.s.get("streams", {})
        if stream in ids: return ids[stream]
        st = self.st(stream) or {}   # the slot's station too (earthwatch -> pulse "Earth Watch", sky -> "Launch & Sky")
        key = lambda x: "".join(ch for ch in (x or "").lower().replace("&", "and") if ch.isalnum())   # "Launch and Sky" = "Launch & Sky"
        want = {key(stream), key(st.get("name")), key(st.get("stream_title"))} - {""}
        for it in YT.my_streams():
            if key(it["snippet"]["title"]) in want:
                ids[stream] = it["id"]; self.s.set("streams", ids); return it["id"]
        review("stream key not found", station=stream,
               why=f"In YouTube Studio, name this station's stream key one of: {sorted(want)}")
        return None

    def new_block(self, stream, start, end, sid, copy_from=None):
        if copy_from and self.replays_on(stream) and not self.live():
            # replay mode: the new broadcast keeps the live title, description and thumbnail Peter approved
            src = YT.broadcast(copy_from, "snippet")["snippet"]
            b = YT.create_broadcast(src["title"], src.get("description", ""), iso(start))
            YT.bind(b["id"], sid)
            try:                                                 # tags are not part of the broadcast snippet: copy them too
                tags = YT.video_tags(copy_from)
                if tags: YT.set_video_meta(b["id"], src["title"], tags=tags)
            except Exception as e: review("tags copy failed", station=stream, error=str(e)[:200])
            try:
                path = os.path.join(CONTENT, f"thumb-{stream}.jpg")
                for q in ("maxresdefault", "hqdefault"):
                    r = subprocess.run(["curl", "-fsSL", "-o", path, f"https://i.ytimg.com/vi/{copy_from}/{q}.jpg"], check=False)
                    if r.returncode == 0 and os.path.getsize(path) > 5000: YT.set_thumbnail(b["id"], path); break
            except Exception as e: review("thumbnail copy failed", station=stream, error=str(e)[:200])
            review("broadcast scheduled", station=stream, title=src["title"], start=start, url=f"https://youtu.be/{b['id']}", copied_from=copy_from)
            return {"bid": b["id"], "start": iso(start), "end": iso(end), "title": src["title"], "events": [], "station": self.station_of(stream, start)}
        station = self.station_of(stream, start)
        st = self.cat[station]
        cal = sky.events_in(station, start, end, self.calendar())
        ev = max(cal, key=lambda e: e["score"]) if cal else None
        title = T.live_title(st, start, end, tz(), ev)
        lead = ("Scheduled in this stream: " + T.event_line(ev)) if ev else None
        b = YT.create_broadcast(title, T.description(self.catfile, st, self.cfg["site"], lead=lead, extra=self.schedule_text(start)), iso(start))
        if b.get("status", {}).get("privacyStatus") != "public":
            review("broadcast not public", station=stream, status=b.get("status"))
        YT.bind(b["id"], sid)
        review("broadcast scheduled", station=stream, title=title, start=start, url=f"https://youtu.be/{b['id']}")
        return {"bid": b["id"], "start": iso(start), "end": iso(end), "title": title, "events": [], "station": station}

    def calendar(self):
        """events/calendar.json (built by content/tools/build_calendar.py) plus launches the desk found."""
        path = os.path.join(os.path.dirname(REPO_CONTENT), "events", "calendar.json")
        out = []
        for e in (load_json(path, {}) or {}).get("events", []) + list((self.s.get("dyn_calendar", {}) or {}).values()):
            try:
                e = dict(e); e["at"], e["start"], e["end"] = parse_time(e["at"]), parse_time(e["start"]), parse_time(e["end"])
                if e.get("dedicated") and not e.get("stations"):        # big events: the station whose page shows that kind (Sky)
                    e["stations"] = [k for k, v in self.cat.items() if e.get("key") in (v.get("retitle") or [])]
                out.append(e)
            except (KeyError, ValueError): pass
        return out

    def rotations(self):
        streams = active_stations()
        for stream in streams:
            if stream == "event" or not self.st(stream): continue
            b = (self.s.get("blocks", {}) or {}).get(stream, {})
            cur = b.get("current")
            due = parse_time(cur["end"]) if cur else None
            if not self.live() and not self.replays_on(stream):  # review mode: systemd still restarts every 11h55m
                rv = self.s.get("review_rot", {}) or {}
                t = parse_time(rv[stream]) if stream in rv else None
                if t is None or now() >= t:
                    nt = self.next_rotation(stream, now())
                    if t is not None:
                        st = self.st(stream, now())
                        review("restart (review only)", station=stream, title=T.live_title(st, now(), nt, tz()),
                               replay_title=T.replay_title(st, now() - TD(hours=12), now(), tz()))
                    rv[stream] = iso(nt); self.s.set("review_rot", rv)
                continue
            if not cur and self.replays_on(stream) and not self.live():
                # replay mode starts at the next 12-hour switch: the broadcast on air now becomes the current block
                sid = self.stream_id(stream); bid = sid and YT.active_broadcast_for(sid)
                if not bid: review("replay mode: no live broadcast on this key", station=stream); continue
                nt = self.next_rotation(stream, now())
                self.save_block(stream, "current", {"bid": bid, "start": iso(now()), "end": iso(nt), "title": "", "events": [],
                                                    "station": self.station_of(stream, now()), "adopted": True})
                review("replay mode on", station=stream, current=f"https://youtu.be/{bid}", first_switch=iso(nt)); continue
            if cur and now() < due and not b.get("pending_live"):
                self.follow_rotation(stream); continue
            if stream in self.rotating: continue
            self.rotating.add(stream)
            threading.Thread(target=self._rotate_safe, args=(stream, b), daemon=True).start()

    def _rotate_safe(self, stream, b):
        try: self.rotate(stream, b)
        except (YT.ApiError, YT.QuotaLimit, RuntimeError) as e:
            review("restart failed", station=stream, error=str(e))
        except Exception as e:
            review("restart failed", station=stream, error=repr(e)[:400])
        finally:
            self.rotating.discard(stream)

    def rotate(self, stream, b):
        sid = self.stream_id(stream)
        if not sid: return
        start = now(); end = self.next_rotation(stream, start)
        cur, nxt = b.get("current"), b.get("next")
        if b.get("pending_live"):
            nxt = b["pending_live"]                              # a restart whose go-live didn't finish: try again
        else:
            if not nxt or parse_time(nxt["start"]) > start + TD(hours=1):
                nxt = self.new_block(stream, start, end, sid, copy_from=cur and cur["bid"])
            nxt["start"], nxt["end"] = iso(start), iso(end)
            if cur:
                try: YT.transition(cur["bid"], "complete")
                except YT.ApiError as e: review("end of block", station=stream, note=str(e)[:200])
            write_live_id(stream, nxt["bid"])                    # the page's on-screen chat follows the new broadcast
            subprocess.run(["sudo", "-n", "systemctl", "restart", f"earthlight@{stream}"], check=False)
            self.save_block(stream, "pending_live", nxt)
        # wait for YouTube to see the new stream data, then go live
        for _ in range(24):
            if YT.stream_status(sid).get("streamStatus") == "active": break
            time.sleep(10)
        for attempt in range(6):
            try: YT.transition(nxt["bid"], "live"); break
            except YT.ApiError as e:
                if e.reason == "redundantTransition": break
                time.sleep(15)
        else:
            raise RuntimeError("YouTube did not accept the go-live; will retry")
        self.save_block(stream, "pending_live", None)
        nxt["live_at"] = iso(now())                              # chapter times count from here
        self.save_block(stream, "current", nxt)
        self.save_block(stream, "next", None)
        review("restarted", station=stream, title=nxt["title"], url=f"https://youtu.be/{nxt['bid']}")
        self.follow_rotation(stream)
        st = self.st(stream)
        if not (self.replays_on(stream) and not self.live()): self.thumb(stream, nxt["bid"], T.subject(st), "")
        if self.replays_on(stream) and not self.live(): self.live_now(stream, nxt["bid"], cur and cur["bid"])
        if cur: self.finish_replay(stream, cur)
        # schedule the next block now, so it shows as "Upcoming" with a Notify me button
        if self.replays_on(stream) and not self.live(): return   # replay mode: no Upcoming placeholders (they clutter the channel)
        try:
            nstart = end; nend = self.next_rotation(stream, nstart)
            self.save_block(stream, "next", self.new_block(stream, nstart, nend, sid))
        except Exception as e: review("could not schedule the next block", station=stream, error=str(e))

    def live_now(self, stream, new_bid, old_bid):
        """Keep the playlists that list the live streams ("Live Now", "Start Here") on the broadcasts that are live:
        the new one takes the ended one's place. Titles from replays.live_playlists; [] turns this off."""
        titles = (self.cfg.get("replays") or {}).get("live_playlists", ["Live Now", "Start Here"])
        for title in titles or []:
            try:
                pl = self.playlist(title, "Every Earthlight Radio stream that is live right now.")
                YT.swap_in_playlist(pl, new_bid, old_bid)
                review("live playlist updated", station=stream, playlist=title, added=new_bid, removed=old_bid or "")
            except Exception as e: review("live playlist update failed", station=stream, playlist=title, error=str(e)[:300])

    def finish_replay(self, stream, blk):
        if self.replays_on(stream) and not self.live(): return self.event_replay(stream, blk)
        st = self.cat.get(blk.get("station") or "") or self.st(stream)
        evs = [e for e in self.events(parse_time(blk["start"])) if e["stream"] == stream and e["at"] <= parse_time(blk["end"])
               and e["key"] in (st.get("retitle") or []) and e["score"] >= SHORT_MIN_SCORE]
        top = max(evs, key=lambda e: e["score"]) if evs else None
        try:
            title = T.replay_title(st, parse_time(blk["start"]), now(), tz(), top)
            YT.set_video_meta(blk["bid"], title, T.description(self.catfile, st, self.cfg["site"],
                lead=("During this stream: " + T.event_line(top)) if top else None, extra=self.cta()))
            pl = self.playlist(f"{st['name']} · past live streams", f"Replays of the Earthlight Radio {st['name']} station, 12 hours each.")
            YT.add_to_playlist(pl, blk["bid"])
            review("replay saved", station=stream, title=title, url=f"https://youtu.be/{blk['bid']}")
        except Exception as e: review("replay update failed", station=stream, error=str(e))

    def event_replay(self, stream, blk):
        """Replay mode: title the finished broadcast after the biggest event the desk showed in it, put a chapter
        timestamp on every event, and point to the live stream. The description Peter approved stays below."""
        st = self.cat.get(blk.get("station") or "") or self.st(stream)
        t0 = parse_time(blk.get("live_at") or blk["start"]); t1 = now()
        evs = sorted((e for e in self.events(t0) if e["stream"] == stream and e["at"] <= t1), key=lambda e: e["at"])
        try:
            snip = YT.broadcast(blk["bid"], "snippet")["snippet"]
            live_title, desc = snip["title"], HL.strip(drop_section(snip.get("description", ""), "REPLAYS"))
            title = T.event_replay_title(st, t0, t1, tz(), evs, self.cfg["replays"].get("label", "Live Replay"), live_title)
            lines = T.chapters(evs, t0, t1) if not blk.get("adopted") else []   # an adopted block's start is not known
            watch = f"🔴 Watch live now: https://www.youtube.com/@EarthlightRadio/live"
            body = "\n\n".join(p for p in [f"Replay of the {T.block_date(t0, t1, tz())} live stream.", watch,
                                              ("Events in this replay:\n" + "\n".join(lines)) if lines else "", desc] if p)
            YT.set_video_meta(blk["bid"], title, body[:T.MAX_DESC])
            pl = self.playlist(f"{st['name']} · Live Replays", f"Earthlight Radio {st['name']}: every 12-hour live stream, titled after its biggest event.")
            review("replay saved", station=stream, title=title, chapters=len(lines), url=f"https://youtu.be/{blk['bid']}")
        except Exception as e: review("replay update failed", station=stream, error=str(e)[:300]); return
        try: YT.add_to_playlist(pl, blk["bid"])      # separate step: a playlist hiccup must not read as a failed replay
        except Exception as e: review("replay playlist add failed", station=stream, playlist=pl, error=str(e)[:300])
        try: self.replay_thumb(stream, blk["bid"], st, t0, t1, evs)   # the live thumbnail says LIVE: a replay gets its own
        except Exception as e: review("replay thumbnail failed", station=stream, error=str(e)[:300])

    def replay_thumb(self, stream, vid, st, t0, t1, evs):
        """The station's approved artwork (content/thumbs/<stream>.jpg) with LIVE 24/7 covered by a grey
        "REPLAY · DEC 18" badge and the biggest event in place of the bottom caption, so replays match each other."""
        art = os.path.join(REPO_CONTENT, "thumbs", f"{stream}.jpg")
        if not os.path.exists(art): return review("replay thumbnail skipped", station=stream, why=f"no artwork {art}")
        top = T.replay_top(evs)
        subject = T.replay_subject(top) if top and (top["score"] >= 30 or top["key"] == "quake") else "12 hours of live data"
        day = t0.astimezone(tz()).strftime("%b %-d").upper()
        out = os.path.join(CONTENT, "thumbs", f"replay-{stream}-{now():%Y%m%d-%H%M%S}.jpg")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        media.replay_thumbnail(art, out, f"REPLAY · {day}", subject)
        YT.set_thumbnail(vid, out)
        review("replay thumbnail set", station=stream, file=out, subject=subject, url=f"https://youtu.be/{vid}")

    def playlist(self, title, desc):
        cache = self.s.get("playlists", {}) or {}
        pid = YT.playlist(title, desc, cache); self.s.set("playlists", cache); return pid

    # ---------------- 5. long videos ----------------
    def longform_tick(self):
        lf = self.s.get("longform", {}) or {}
        run = lf.get("running")
        if run:
            return self.longform_watch(lf, run)
        c = self.cfg["longform"]
        if not c["enabled"]: return
        loc = dt.datetime.now(tz())
        if loc.hour != c["start_hour"] or lf.get("last_day") == loc.strftime("%F"): return
        lf["last_day"] = loc.strftime("%F")
        cands = [s for s in sorted(self.cat) if (self.cat[s].get("longform") or None)]
        if not cands: return self.s.set("longform", lf)
        i = lf.get("cycle", 0)
        station = cands[i % len(cands)]
        hours = c["hours_cycle"][(i // len(cands)) % len(c["hours_cycle"])]
        lf["cycle"] = i + 1
        self.s.set("longform", lf)
        self.longform_start(station, hours)

    def longform_start(self, station, hours):
        c = self.cfg["longform"]
        load = os.getloadavg()[0] / (os.cpu_count() or 1)
        if load > c["max_cpu_load"]:
            review("long video skipped", station=station, why=f"server busy (load {load:.2f} per core)"); return
        free = shutil.disk_usage(CONTENT if os.path.exists(CONTENT) else VAR).free / 1e9
        need = hours * c["video_kbps"] * 3600 / 8 / 1e6 * 2.1 + 5   # the recording and its remux, plus room
        if free < need:
            review("long video skipped", station=station, why=f"{free:.0f} GB free, need {need:.0f} GB"); return
        st = self.st(station)
        lid = f"long-{station}-{now():%Y%m%d}"
        d = os.path.join(CONTENT, "longform", lid); os.makedirs(d, exist_ok=True)
        url = self.cfg["site"] + st["path"] + "?stream" + ("&clean" if st["longform"].get("sleep") else "")
        run = {"id": lid, "station": station, "hours": hours, "url": url, "dir": d, "start": iso(now()),
               "end": iso(now() + TD(hours=hours, minutes=1)), "parts": []}
        self.longform_spawn(run)
        lf = self.s.get("longform", {}) or {}; lf["running"] = run; self.s.set("longform", lf)
        review("long video recording", station=station, hours=hours, url=url)

    def longform_spawn(self, run):
        part = os.path.join(run["dir"], f"part{len(run['parts']):02d}.flv")
        run["parts"].append(part)
        env = dict(os.environ, ENV_FILE="/dev/null", STATION_URL=run["url"], OUTPUT=part, DISPLAY_NUM="150",
                   VIDEO_KBPS=str(self.cfg["longform"]["video_kbps"]), STATE_DIR=VAR, REC_DIR="")
        log_path = os.path.join(run["dir"], "recorder.log")
        self.lf_proc = subprocess.Popen(["/opt/earthlight/earthlight-stream.sh", "lf-" + run["station"]], env=env,
                                        stdout=open(log_path, "a"), stderr=subprocess.STDOUT, start_new_session=True)
        run["pid"] = self.lf_proc.pid

    def longform_watch(self, lf, run):
        alive = self.lf_proc is not None and self.lf_proc.poll() is None
        if not alive and self.lf_proc is None:
            # the service restarted while recording: the old recorder is gone or orphaned; stop it and resume
            try: os.killpg(run.get("pid", 0), signal.SIGTERM)
            except (OSError, TypeError): pass
        end = parse_time(run["end"])
        if now() < end:
            if not alive:
                review("long video recorder stopped; resuming", station=run["station"])
                self.longform_spawn(run); lf["running"] = run; self.s.set("longform", lf)
            return
        if alive:
            os.killpg(self.lf_proc.pid, signal.SIGTERM)
            try: self.lf_proc.wait(30)
            except subprocess.TimeoutExpired: os.killpg(self.lf_proc.pid, signal.SIGKILL)
        self.lf_proc = None
        lf["running"] = None; lf["finishing"] = run; self.s.set("longform", lf)
        self.media_q.append(("longform", run, None, now()))

    def longform_finish(self, run):
        try: self._longform_finish(run)
        finally:
            lf = self.s.get("longform", {}) or {}; lf["finishing"] = None; self.s.set("longform", lf)

    def _longform_finish(self, run):
        st = self.st(run["station"])
        parts = [p for p in run["parts"] if os.path.exists(p) and os.path.getsize(p) > 1e6]
        out = os.path.join(CONTENT, "outbox", run["id"] + ".mp4")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        try:
            if len(parts) == 1: media.remux(parts[0], out)
            else: media.join(parts, out)
        except Exception as e:
            review("long video failed", station=run["station"], error=str(e)); return
        q = media.quality(out, fast=True)
        hours = q["duration"] / 3600
        shutil.rmtree(run["dir"], ignore_errors=True)
        if hours < run["hours"] * 0.9 or not q["ok"]:
            review("long video rejected", station=run["station"], quality=q); os.remove(out); return
        h = round(hours) if abs(hours - round(hours)) < 0.1 else int(hours)
        recorded = parse_time(run["start"])
        credits = []
        for f in (self.s.get("footage", {}) or {}).get("lf-" + run["station"], []):
            if parse_time(f["at"]) >= recorded and f["credit"] not in credits: credits.append(f["credit"])
        title = T.longform_title(st, h, recorded)
        lead = (f"{h} hours recorded from the Earthlight Radio {st['name']} station starting {nice_utc(recorded)}, "
                f"without the on-screen data panels." if st["longform"].get("sleep") else
                f"{h} hours recorded from the Earthlight Radio {st['name']} station starting {nice_utc(recorded)}. "
                f"The on-screen data is as it was at the time of recording.")
        thumb = os.path.join(CONTENT, "outbox", run["id"] + ".jpg")
        try: media.thumbnail(out, thumb, f"{st['name']} · {h} Hours", "", live=False, at=600, color=st.get("color", "#3d7bd9"))
        except Exception: thumb = None
        self.add_outbox({"id": run["id"], "type": "longform", "station": run["station"], "file": out, "thumb": thumb,
                         "title": title, "description": T.description(self.catfile, st, self.cfg["site"], lead=lead, credits=credits),
                         "tags": T.tags(self.catfile, st, [f"{h} hours", "sleep" if st["longform"].get("sleep") else "ambient"]),
                         "playlist": f"{st['name']} · long videos", "recorded": iso(recorded)})

    # ---------------- 6. weekly recap ----------------
    def recap_tick(self):
        c = self.cfg["recap"]; loc = dt.datetime.now(tz())
        if not c["enabled"] or loc.weekday() != c["weekday"] or loc.hour != c["hour"]: return
        wk = loc.strftime("%G-W%V")
        if self.s.get("recap_week") == wk: return
        self.s.set("recap_week", wk)
        self.media_q.append(("recap", wk, None, now()))

    def make_recap(self, wk):
        end = now(); start = end - TD(days=7)
        evs = [e for e in self.events(start) if e.get("clip") and os.path.exists(e["clip"]) and e["first"] and e["score"] >= 30]
        evs.sort(key=lambda e: -e["score"])
        pick, per = [], {}
        for e in evs:                                            # variety: at most 2 of a kind
            if per.get(e["key"], 0) >= 2: continue
            pick.append(e); per[e["key"]] = per.get(e["key"], 0) + 1
            if len(pick) == 6: break
        if len(pick) < self.cfg["recap"]["min_events"]:
            review("weekly recap skipped", week=wk, why=f"only {len(pick)} events with clips"); return
        pick.sort(key=lambda e: e["at"])
        work = os.path.join(CONTENT, "recap-" + wk); os.makedirs(work, exist_ok=True)
        pieces = []
        loc_s, loc_e = start.astimezone(tz()), end.astimezone(tz())
        pieces.append(media.title_card(os.path.join(work, "00.mp4"),
            [f"Earthlight Radio · {T.block_date(start, end, tz())}", f"{len(pick)} events from the live stations this week",
             "Each one as it appeared on the stream"], "0x3d7bd9", 5))
        lines = []
        for i, e in enumerate(pick, 1):
            st = self.st(e["station"]) or {"name": e["station"]}
            pieces.append(media.title_card(os.path.join(work, f"{i:02d}a.mp4"),
                [T.event_phrase(e), nice_utc(e["at"]), f"{e['kind']} · {st['name']} station"], st.get("color", "#3d7bd9").replace("#", "0x")))
            pieces.append(media.normalize(e["clip"], os.path.join(work, f"{i:02d}b.mp4"), 40))
            lines.append(f"{i}. {T.event_phrase(e)} ({nice_utc(e['at'])}). {e['kind']}.")
        out = os.path.join(CONTENT, "outbox", f"recap-{wk}.mp4")
        media.join(pieces, out)
        shutil.rmtree(work, ignore_errors=True)
        title = T.recap_title(start, end, sorted(pick, key=lambda e: -e["score"]), tz())
        st = {"about": "The biggest live events on the Earthlight Radio stations this week, each shown as it appeared on the stream.",
              "path": "/", "sources": sorted({s for e in pick for s in (self.st(e["station"]) or {}).get("sources", [])}), "name": "Weekly"}
        thumb = os.path.join(CONTENT, "outbox", f"recap-{wk}.jpg")
        try: media.thumbnail(pick[0]["clip"], thumb, f"This week · {T.block_date(start, end, tz())}", T.short_event(max(pick, key=lambda e: e['score'])), live=False, at=10)
        except Exception: thumb = None
        self.add_outbox({"id": f"recap-{wk}", "type": "recap", "station": "all", "file": out, "thumb": thumb, "title": title,
                         "description": T.description(self.catfile, st, self.cfg["site"], lead="In this video:\n" + "\n".join(lines)),
                         "tags": T.tags(self.catfile, st, ["weekly recap", "earthquake", "space weather"]),
                         "playlist": "Earthlight weekly recaps", "recorded": iso(start)})

    # ---------------- 7. uploads ----------------
    def upload_tick(self):
        if not self.uploads_on(): return
        box = [dict(o) for o in self.s.get("outbox", [])]
        today = dt.datetime.now(tz()).replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)
        up_today = [o for o in box if o["status"] == "uploaded" and o.get("uploaded") and parse_time(o["uploaded"]) >= today]
        for o in sorted([o for o in box if o["status"] == "ready"], key=lambda o: o["created"], reverse=True):
            if not os.path.exists(o["file"]): self.patch_outbox(o["id"], status="missing"); continue
            if o["type"] == "short":
                if parse_time(o["created"]) < now() - TD(days=3): self.patch_outbox(o["id"], status="stale"); continue  # old news
                if len([u for u in up_today if u["type"] == "short"]) >= self.cfg["shorts_per_day"]: continue
            if o["type"] == "longform" and [u for u in up_today if u["type"] == "longform"]: continue
            self.upload_one(o)
            self.patch_outbox(o["id"], **{k: o[k] for k in ("status", "video_id", "uploaded", "tries") if k in o})
            break                                                # one per tick; uploads are long

    def upload_one(self, o):
        review("uploading", title=o["title"], file=o["file"])
        try:
            r = YT.upload(o["file"], o["title"], o["description"], o["tags"], "public", recorded=o.get("recorded"))
        except (YT.ApiError, YT.QuotaLimit, RuntimeError, OSError) as e:
            o["tries"] = o.get("tries", 0) + 1
            if o["tries"] >= 3: o["status"] = "failed"
            review("upload failed", title=o["title"], error=str(e)[:300]); return
        vid = r.get("id"); o.update(status="uploaded", video_id=vid, uploaded=iso(now()))
        review("uploaded", title=o["title"], url=f"https://youtu.be/{vid}")
        if r.get("status", {}).get("privacyStatus") == "private":
            self.s.set("uploads_locked", True)
            review("UPLOADS PAUSED", why="YouTube set the upload to private. The API project needs to pass YouTube's audit "
                   "before uploads can be public. Nothing else will be uploaded until `earthlight-content uploads on` is run again.")
            return
        try:
            if o.get("thumb") and os.path.exists(o["thumb"]) and o["type"] != "short": YT.set_thumbnail(vid, o["thumb"])
            if o.get("playlist"): YT.add_to_playlist(self.playlist(o["playlist"], "Earthlight Radio: " + o["playlist"]), vid)
        except Exception as e: review("after-upload step failed", title=o["title"], error=str(e)[:300])
        if o["type"] in ("longform", "recap"):
            try: os.remove(o["file"])                            # big files go once they're on YouTube
            except OSError: pass

    # ---------------- 8. housekeeping ----------------
    def housekeeping(self):
        k = self.cfg["keep"]
        for d in glob.glob(os.path.join(REC, "*")):
            media.prune(d, k["segments_hours"], "*.ts")
        for d in glob.glob(os.path.join(CONTENT, "clips", "*")):
            if os.path.isdir(d) and os.path.getmtime(d) < time.time() - k["clips_days"] * 86400: shutil.rmtree(d, ignore_errors=True)
        media.prune(os.path.join(CONTENT, "thumbs"), 48)
        box = [dict(o) for o in self.s.get("outbox", [])]
        for o in box:
            if parse_time(o["created"]) < now() - TD(days=k["outbox_days"]) and o["status"] != "ready" or \
               (o["status"] == "ready" and o["type"] == "longform" and parse_time(o["created"]) < now() - TD(days=4)):
                for f in (o.get("file"), o.get("thumb")):
                    try:
                        if f: os.remove(f)
                    except OSError: pass
                if o["status"] == "ready": self.patch_outbox(o["id"], status="expired")
        self.s.update("outbox", lambda l: [o for o in (l or []) if parse_time(o["created"]) > now() - TD(days=30)], [])
        self.s.update("events", lambda l: [e for e in (l or []) if parse_time(e["at"]) > now() - TD(days=14)], [])

    # ---------------- 9. the event desk: feeds watched directly ----------------
    def desk_tick(self):
        last = self.s.get("desk_last", {}) or {}
        found, bad = DESK.poll(last)
        self.s.set("desk_last", last)
        for name, err in bad.items(): log("desk feed failed:", name, err)
        if not found: return
        seen = set(self.s.get("desk_seen", []) or [])
        streams = set(active_stations())
        showing = {}
        for slot in sorted(streams):
            if slot != "event" and self.station_of(slot): showing.setdefault(self.station_of(slot), slot)
        dyn = self.s.get("dyn_calendar", {}) or {}
        for ev in found:
            if ev["key"] == "launch" and ev["score"] >= 75:            # big and crewed launches get a dedicated stream
                f = ev["fields"]
                dyn[ev["id"]] = {"id": ev["id"], "key": "launch", "title": T.fit([T.event_phrase(ev), f"{nice_date(ev['at'])}"]),
                                 "at": iso(ev["at"]), "start": iso(ev["at"] - TD(minutes=50)), "end": iso(ev["at"] + TD(minutes=70)),
                                 "source": "Launch Library 2", "url": ev.get("link", ""), "line": T.event_line(ev), "score": ev["score"],
                                 "stations": [], "dedicated": True, "page": "/launch/", "lead_days": 3}
            if ev["id"] in seen or ev["at"] > now() + TD(minutes=10): continue   # future events wait until they start
            seen.add(ev["id"])
            ev["dkey"] = EV.dedupe_key(ev); ev["first"] = True
            log(f"desk: {ev['kind']} · {ev['title']} (score {ev['score']})")
            shown = False
            for sid in ev["stations"]:
                st = self.st(sid)
                if not st or ev["key"] not in (st.get("retitle") or []): continue
                shown = True
                if sid in showing and ev["score"] >= RETITLE_MIN_SCORE:
                    self.retitle(showing[sid], dict(ev, station=sid, stream=showing[sid]))
            if not shown and ev["score"] >= 60:
                review("event with no page to show it", event=ev["title"], type=ev["key"], score=ev["score"],
                       needs=self.catfile.get("_needs_page", {}).get(ev["key"], "a page that shows it"))
        self.s.set("dyn_calendar", {k: v for k, v in dyn.items() if parse_time(v["end"]) > now() - TD(days=1)})
        self.s.set("desk_seen", sorted(seen)[-2000:])

    # ---------------- 10. scheduled events: retitle the stream whose page shows them ----------------
    def event_tick(self):
        """While a big calendar event is on (a meteor shower peak, an eclipse), the slot showing it (Sky) carries it
        in its live title until the event ends."""
        done = set(self.s.get("cal_retitled", []) or [])
        slots = [x for x in active_stations() if self.st(x)]
        for e in self.calendar():
            if not e.get("dedicated") or e["id"] in done or not (e["start"] <= now() < e["end"]): continue
            for slot in slots:
                station = self.station_of(slot)
                if station not in (e.get("stations") or []): continue
                ev = dict(sky.as_event(e, station), at=e["start"], until=e["end"], dkey="cal-" + e["id"], stream=slot,
                          stations=[station], first=True)
                self.retitle(slot, ev)
            done.add(e["id"])
        self.s.set("cal_retitled", sorted(done)[-300:])

    # ---------------- the loop ----------------
    def media_worker(self):
        while not self.stop:
            due = [j for j in self.media_q if j[3] <= now()]
            if not due: time.sleep(5); continue
            job = due[0]; self.media_q.remove(job)
            try:
                if job[0] == "clip":
                    if not self.make_clip(job[1], job[2]):
                        if now() - job[3] < TD(minutes=20): self.media_q.append(job[:3] + (now() + TD(seconds=30),))
                elif job[0] == "longform": self.longform_finish(job[1])
                elif job[0] == "recap": self.make_recap(job[1])
            except Exception as e:
                review("media job failed", job=job[0], error=repr(e)[:400])

    def run(self):
        log("Earthlight content service starting. Mode:", self.cfg["mode"], "· uploads:", self.cfg["uploads"],
            "· YouTube linked:", YT.linked())
        threading.Thread(target=self.media_worker, daemon=True).start()
        up = threading.Thread(target=lambda: None)
        last_house = 0
        signal.signal(signal.SIGTERM, lambda *a: setattr(self, "stop", True))
        while not self.stop:
            for fn in (self.read_logs, self.rot_tick, self.desk_tick, self.revert_titles, self.rotations, self.event_tick, self.chat_tick,
                       self.check_rotation_pages,
                       self.longform_tick, self.recap_tick, self.daily_fill, self.thumbs_tick, self.highlight_tick, self.sponsor_tick):
                try: fn()
                except Exception as e: review("step failed", step=fn.__name__, error=repr(e)[:400])
            if not up.is_alive():
                up = threading.Thread(target=self.upload_tick, daemon=True); up.start()
            if time.time() - last_house > 3600:
                last_house = time.time()
                try: self.housekeeping()
                except Exception as e: review("housekeeping failed", error=repr(e)[:400])
            time.sleep(10)
        if self.lf_proc and self.lf_proc.poll() is None:
            os.killpg(self.lf_proc.pid, signal.SIGTERM)
