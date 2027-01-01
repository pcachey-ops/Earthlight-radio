"""Paths, settings, state, logging and time helpers shared by every part of the pipeline."""
import json, os, sys, time, threading, datetime as dt
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_CONTENT = os.path.dirname(HERE)
ETC = os.environ.get("EL_ETC", "/etc/earthlight")
VAR = os.environ.get("EL_VAR", "/var/lib/earthlight")
CONTENT = os.path.join(VAR, "content")          # state, outbox, clips, long-form renders
REC = os.path.join(VAR, "rec")                  # rolling 60-second segments of each live stream
SETTINGS_FILE = os.path.join(ETC, "content.json")
SECRETS = os.path.join(ETC, "youtube")          # OAuth client + token, readable by the earthlight user only
UTC = dt.timezone.utc

DEFAULTS = {
    # review: everything is made and written to the outbox, but NOTHING is sent to YouTube.
    # live:   titles, restarts, thumbnails and playlists go to YouTube. Peter switches this once, by hand.
    "mode": "review",
    # hold: Shorts, long videos and recaps are rendered but not uploaded. YouTube locks videos uploaded
    # by an API project that has not passed its audit as private for good, so stay on hold until it passes.
    "uploads": "hold",
    # on: the rotation page's switches (EL_BLOCK) retitle that stream's live broadcast even in review mode.
    # Only titles and descriptions of the rotation slot's current broadcast; nothing else is sent. (Peter 12/17)
    "rotation_titles": "off",
    # Event replays (Peter 12/18, competitor idea #1): streams listed here end their broadcast every 12 hours and start
    # a new one with the same title, description and thumbnail, even in review mode. The finished broadcast stays up as a
    # replay titled after the biggest event the desk showed in it, with chapter timestamps for every event.
    "replays": {"streams": [], "label": "Live Replay"},
    # Peter 12/24: a stream's name never changes, the highlight after it does. Streams listed here get a fresh highlight in
    # the live title and description every few hours, even in review mode (about 51 quota units each time).
    "highlights": {"streams": [], "hours": 3},
    # The text sponsor (events/sponsor.json) in the live chat and the description of the streams listed here, even in review
    # mode. A chat message costs 50 quota units; the description is only rewritten when the message changes (51 units).
    # chat_ids: {"name": "VIDEO_ID"} for a live broadcast this service doesn't manage: the chat message only.
    "sponsor": {"streams": [], "chat_hours": 6, "chat_ids": {}},
    "timezone": "America/New_York",
    "rotation_hours": [6, 18],         # local start times of the 12-hour blocks
    "rotation_stagger_min": 7,         # stations restart a few minutes apart, never all at once
    "shorts_per_day": 3,
    "shorts_min_gap_hours": 2,
    "retitles_per_day": 12,
    "longform": {"enabled": True, "start_hour": 21, "hours_cycle": [10, 8, 9], "video_kbps": 2500,
                 "max_cpu_load": 0.7},
    "recap": {"enabled": True, "weekday": 6, "hour": 18, "min_events": 3},   # Sunday 6 PM local
    "quota": {"units_per_day": 4500, "uploads_per_day": 20},   # per server; YouTube allows 10,000 and 100 for the channel (two servers)
    # On-screen chat: the station pages read the live chat with an API key from the same Google Cloud project.
    # Per server, shared by the pages that show chat (earthlight-content chat-key). 500 units = 100 reads a day;
    # raise it after the YouTube API quota extension (the audit form) is granted.
    "chat_units_per_day": 500,
    "keep": {"segments_hours": 3, "clips_days": 9, "outbox_days": 10},
    "chat_schedule_hours": 6, "category_id": "28",                # Science & Technology
    "thumb_refresh_hours": 3,          # new thumbnail with the page's current live number (EL_STAT); 0 = only at restarts
    "site": "https://earthlightradio.com",
    "stations": {}                      # per-station overrides of stations.json, e.g. {"iss": {"stream_title": "ISS key"}}
}

def load_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as f: return json.load(f)
    except (OSError, ValueError): return default

def save_json(path, obj, mode=0o644):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f: json.dump(obj, f, indent=2, ensure_ascii=False)
    os.chmod(tmp, mode); os.replace(tmp, path)

def merge(a, b):
    out = dict(a)
    for k, v in (b or {}).items():
        out[k] = merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out

def settings():
    return merge(DEFAULTS, load_json(SETTINGS_FILE, {}))

def catalog():
    """stations.json from the repo, with any per-station overrides from /etc/earthlight/content.json."""
    cat = load_json(os.path.join(REPO_CONTENT, "stations.json"))
    over = settings().get("stations", {})
    return {k: merge(v, over.get(k, {})) for k, v in cat["stations"].items()}, cat

def tz():
    return ZoneInfo(settings()["timezone"])

def now():
    return dt.datetime.now(UTC)

def parse_time(s):
    return dt.datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(UTC)

def iso(t):
    return t.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")

def nice_date(t, zone=None):
    t = t.astimezone(zone or tz()); return f"{t:%b} {t.day}, {t.year}"

def nice_utc(t):
    t = t.astimezone(UTC); return f"{t:%H:%M} UTC, {t:%b} {t.day}, {t.year}"

_lock = threading.Lock()
def log(*a):
    with _lock:
        print(f"[{dt.datetime.now():%F %T}]", *a, flush=True)

class State:
    """Small JSON state file (what was made, uploaded, retitled; which broadcast is live per station)."""
    def __init__(self, path=None):
        self.path = path or os.path.join(CONTENT, "state.json")
        self.lock = threading.RLock()
        self.d = load_json(self.path, {}) or {}
    def get(self, k, default=None):
        with self.lock: return self.d.get(k, default)
    def set(self, k, v):
        with self.lock: self.d[k] = v; save_json(self.path, self.d, 0o600)
    def update(self, k, fn, default=None):
        with self.lock:
            v = fn(self.d.get(k, default)); self.d[k] = v; save_json(self.path, self.d, 0o600); return v
