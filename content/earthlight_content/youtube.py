"""YouTube Data API v3 with plain HTTPS (no Google libraries to install or update).

Sign-in uses Google's device flow: the server prints a short code, Peter opens google.com/device on
his phone, signs in and picks the Earthlight Radio channel. No password, stream key or API key ever
passes through chat or this repo. The refresh token is saved in /etc/earthlight/youtube/token.json,
readable only by the earthlight user.

Quota (checked 2026-12-11, developers.google.com/youtube/v3/determine_quota_cost): 10,000 units a day
for everything except uploads and search, which have their own buckets of 100 calls a day.
liveBroadcasts/liveStreams calls cost 1, videos.update 50, thumbnails.set 50, playlistItems.insert 50.
The ledger below counts every call and stops below the limits. The day resets at midnight Pacific."""
import json, os, time, urllib.request, urllib.parse, urllib.error, datetime as dt
from zoneinfo import ZoneInfo
from .util import SECRETS, load_json, save_json, settings, log

API = "https://www.googleapis.com/youtube/v3/"
UPLOAD = "https://www.googleapis.com/upload/youtube/v3/"
SCOPE = "https://www.googleapis.com/auth/youtube"     # the only YouTube scope the device flow allows; it covers uploads
CLIENT = os.path.join(SECRETS, "client.json")
TOKEN = os.path.join(SECRETS, "token.json")
LEDGER = os.path.join(SECRETS, "quota.json")
COST = {("liveBroadcasts", "GET"): 1, ("liveBroadcasts", "POST"): 1, ("liveBroadcasts", "PUT"): 1,
        ("liveBroadcasts/bind", "POST"): 1, ("liveBroadcasts/transition", "POST"): 1, ("liveStreams", "GET"): 1,
        ("videos", "GET"): 1, ("videos", "PUT"): 50, ("thumbnails/set", "POST"): 50, ("playlists", "GET"): 1,
        ("playlists", "POST"): 50, ("playlistItems", "POST"): 50, ("playlistItems", "GET"): 1, ("playlistItems", "DELETE"): 50, ("channels", "GET"): 1}

class ApiError(Exception):
    def __init__(self, status, body):
        self.status, self.body = status, body
        try: self.reason = json.loads(body)["error"]["errors"][0]["reason"]
        except Exception: self.reason = ""
        super().__init__(f"HTTP {status} {self.reason}: {body[:300]}")

class QuotaLimit(Exception): pass

def _post_form(url, data):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}") | {"_status": e.code}

def client():
    c = load_json(CLIENT)
    if not c: raise RuntimeError("No OAuth client yet. Run: earthlight-content login")
    c = c.get("installed") or c.get("web") or c
    return c["client_id"], c.get("client_secret", "")

def login(print_fn=print):
    """Device flow. Shows a code to type at google.com/device, then waits for Peter to approve."""
    cid, secret = client()
    d = _post_form("https://oauth2.googleapis.com/device/code", {"client_id": cid, "scope": SCOPE})
    if "device_code" not in d: raise RuntimeError(f"Google refused the device code request: {d}")
    print_fn(f"\n  On your phone or computer, open  {d['verification_url']}\n  and type this code:  {d['user_code']}\n"
             f"  Sign in with the Google account that owns Earthlight Radio, pick the Earthlight Radio channel, and allow.\n")
    wait, deadline = d.get("interval", 5), time.time() + d.get("expires_in", 1800)
    while time.time() < deadline:
        time.sleep(wait)
        t = _post_form("https://oauth2.googleapis.com/token", {"client_id": cid, "client_secret": secret,
             "device_code": d["device_code"], "grant_type": "urn:ietf:params:oauth:grant-type:device_code"})
        if "access_token" in t:
            t["expires_at"] = time.time() + t.get("expires_in", 3600) - 60
            save_json(TOKEN, t, 0o600); return True
        if t.get("error") == "slow_down": wait += 5
        elif t.get("error") not in ("authorization_pending",): raise RuntimeError(f"Sign-in stopped: {t.get('error')}")
    raise RuntimeError("The code expired. Run login again.")

def linked():
    return bool(load_json(TOKEN, {}).get("refresh_token"))

def access_token():
    t = load_json(TOKEN)
    if not t or not t.get("refresh_token"): raise RuntimeError("Not signed in to YouTube yet (earthlight-content login)")
    if t.get("expires_at", 0) > time.time() and t.get("access_token"): return t["access_token"]
    cid, secret = client()
    r = _post_form("https://oauth2.googleapis.com/token", {"client_id": cid, "client_secret": secret,
                   "refresh_token": t["refresh_token"], "grant_type": "refresh_token"})
    if "access_token" not in r:
        raise RuntimeError(f"YouTube sign-in no longer works ({r.get('error')}). Peter needs to run: earthlight-content login")
    t.update(access_token=r["access_token"], expires_at=time.time() + r.get("expires_in", 3600) - 60)
    save_json(TOKEN, t, 0o600)
    return t["access_token"]

# ---------- quota ledger ----------
def _day():
    return dt.datetime.now(ZoneInfo("America/Los_Angeles")).strftime("%Y-%m-%d")

def ledger():
    l = load_json(LEDGER, {}) or {}
    if l.get("day") != _day(): l = {"day": _day(), "units": 0, "uploads": 0, "calls": {}}
    return l

def spend(units=0, uploads=0, what=""):
    q = settings()["quota"]; l = ledger()
    if l["units"] + units > q["units_per_day"]: raise QuotaLimit(f"daily unit budget reached ({l['units']})")
    if l["uploads"] + uploads > q["uploads_per_day"]: raise QuotaLimit(f"daily upload budget reached ({l['uploads']})")
    l["units"] += units; l["uploads"] += uploads
    l["calls"][what] = l["calls"].get(what, 0) + 1
    save_json(LEDGER, l, 0o600)

def left():
    q, l = settings()["quota"], ledger()
    return q["units_per_day"] - l["units"], q["uploads_per_day"] - l["uploads"]

# ---------- calls ----------
def call(method, path, params=None, body=None, cost=None, data=None, ctype=None):
    cost = COST.get((path, method), 50) if cost is None else cost
    spend(cost, what=f"{method} {path}")
    url = API + path + ("?" + urllib.parse.urlencode(params, doseq=True) if params else "")
    for attempt in range(4):
        hdr = {"Authorization": "Bearer " + access_token()}
        payload = data
        if body is not None: payload, hdr["Content-Type"] = json.dumps(body).encode(), "application/json"
        elif ctype: hdr["Content-Type"] = ctype
        req = urllib.request.Request(url, data=payload, method=method, headers=hdr)
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                raw = r.read(); return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as e:
            err = ApiError(e.code, e.read().decode("utf-8", "replace"))
            if e.code in (500, 502, 503, 504) or err.reason in ("rateLimitExceeded", "backendError"):
                time.sleep(5 * 2 ** attempt); continue
            raise err
        except urllib.error.URLError:
            time.sleep(5 * 2 ** attempt)
    raise RuntimeError(f"{method} {path}: no answer after 4 tries")

def my_streams():
    """The channel's stream keys by their title in YouTube Studio. Only snippet and status are asked for,
    so the stream keys themselves (cdn.ingestionInfo) are never fetched."""
    out, tok = [], None
    while True:
        p = {"part": "snippet,status", "mine": "true", "maxResults": 50}
        if tok: p["pageToken"] = tok
        r = call("GET", "liveStreams", p)
        out += r.get("items", []); tok = r.get("nextPageToken")
        if not tok: return out

def stream_status(stream_id):
    r = call("GET", "liveStreams", {"part": "status", "id": stream_id})
    it = r.get("items") or [{}]
    return it[0].get("status", {})

def broadcast(bid, part="snippet,status,contentDetails"):
    r = call("GET", "liveBroadcasts", {"part": part, "id": bid})
    return (r.get("items") or [None])[0]

def active_broadcast_for(stream_id):
    """The channel's broadcast that is live now on this stream key (None if none). 1 unit."""
    r = call("GET", "liveBroadcasts", {"part": "id,contentDetails", "broadcastStatus": "active", "broadcastType": "all", "maxResults": 50})
    for it in r.get("items", []):
        if (it.get("contentDetails") or {}).get("boundStreamId") == stream_id: return it["id"]
    return None

def create_broadcast(title, description, start, privacy="public"):
    body = {"snippet": {"title": title, "description": description, "scheduledStartTime": start},
            "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False},
            "contentDetails": {"enableAutoStart": False, "enableAutoStop": False, "enableDvr": True,
                               "recordFromStart": True, "enableEmbed": True, "latencyPreference": "normal",
                               "monitorStream": {"enableMonitorStream": False}}}
    return call("POST", "liveBroadcasts", {"part": "snippet,status,contentDetails"}, body)

def bind(bid, stream_id):
    return call("POST", "liveBroadcasts/bind", {"id": bid, "part": "id,contentDetails", "streamId": stream_id})

def transition(bid, status):
    return call("POST", "liveBroadcasts/transition", {"id": bid, "broadcastStatus": status, "part": "status"})

def set_video_meta(vid, title, description=None, tags=None, category=None):
    cur = call("GET", "videos", {"part": "snippet", "id": vid}).get("items") or []
    if not cur: raise RuntimeError(f"video {vid} not found")
    sn = cur[0]["snippet"]
    body = {"id": vid, "snippet": {"title": title, "categoryId": category or sn.get("categoryId") or settings()["category_id"],
            "description": sn.get("description", "") if description is None else description,
            "tags": sn.get("tags", []) if tags is None else tags}}
    return call("PUT", "videos", {"part": "snippet"}, body)

def video_status(vid):
    r = call("GET", "videos", {"part": "status,processingDetails", "id": vid}).get("items") or [{}]
    return r[0]

def set_thumbnail(vid, path):
    with open(path, "rb") as f: data = f.read()
    spend(50, what="POST thumbnails/set")
    req = urllib.request.Request(UPLOAD + "thumbnails/set?videoId=" + vid, data=data, method="POST",
                                 headers={"Authorization": "Bearer " + access_token(), "Content-Type": "image/jpeg"})
    with urllib.request.urlopen(req, timeout=120) as r: return json.loads(r.read() or b"{}")

def playlist(title, description, cache):
    """Find or create a public playlist by exact title (cached in state so it's looked up once)."""
    if title in cache: return cache[title]
    tok = None
    while True:
        p = {"part": "snippet", "mine": "true", "maxResults": 50}
        if tok: p["pageToken"] = tok
        r = call("GET", "playlists", p)
        for it in r.get("items", []):
            if it["snippet"]["title"] == title: cache[title] = it["id"]; return it["id"]
        tok = r.get("nextPageToken")
        if not tok: break
    r = call("POST", "playlists", {"part": "snippet,status"},
             {"snippet": {"title": title, "description": description}, "status": {"privacyStatus": "public"}})
    cache[title] = r["id"]; return r["id"]

def in_playlist(pid, vid):
    r = call("GET", "playlistItems", {"part": "id", "playlistId": pid, "videoId": vid, "maxResults": 1})
    return bool(r.get("items"))

def remove_from_playlist(pid, vid):
    """Take every copy of a video out of a playlist (by its playlist item ids)."""
    r = call("GET", "playlistItems", {"part": "id", "playlistId": pid, "videoId": vid, "maxResults": 10})
    for it in r.get("items", []): call("DELETE", "playlistItems", {"id": it["id"]})
    return len(r.get("items", []))

def swap_in_playlist(pid, new_vid, old_vid=None):
    """Put new_vid where old_vid was (same position), then take old_vid out. Without old_vid there, append."""
    pos = None
    if old_vid:
        r = call("GET", "playlistItems", {"part": "snippet", "playlistId": pid, "videoId": old_vid, "maxResults": 10})
        items = r.get("items", [])
        if items: pos = items[0]["snippet"].get("position")
    if not in_playlist(pid, new_vid):
        sn = {"playlistId": pid, "resourceId": {"kind": "youtube#video", "videoId": new_vid}}
        if pos is not None: sn["position"] = pos
        try: call("POST", "playlistItems", {"part": "snippet"}, {"snippet": sn})
        except ApiError as e:
            if e.status != 409: raise
            add_to_playlist(pid, new_vid)
    if old_vid: remove_from_playlist(pid, old_vid)

def video_tags(vid):
    r = call("GET", "videos", {"part": "snippet", "id": vid}).get("items") or [{}]
    return (r[0].get("snippet") or {}).get("tags", [])

def add_to_playlist(pid, vid, tries=3):
    """YouTube can answer 409 (alreadyExists / aborted) when the video is already there or when a just-ended
    live broadcast is still being processed. Treat 'already there' as done, otherwise wait and try again."""
    for n in range(tries):
        try:
            return call("POST", "playlistItems", {"part": "snippet"},
                        {"snippet": {"playlistId": pid, "resourceId": {"kind": "youtube#video", "videoId": vid}}})
        except ApiError as e:
            if e.status != 409: raise
            try:
                if in_playlist(pid, vid): return {"already": True}
            except Exception: pass
            if n == tries - 1: raise
            time.sleep(15 * (n + 1))

def upload(path, title, description, tags, privacy="public", category=None, recorded=None, chunk=64 << 20):
    """Resumable upload in 64 MB pieces, so a 10-hour file survives a dropped connection."""
    size = os.path.getsize(path)
    spend(0, uploads=1, what="POST videos (upload)")
    meta = {"snippet": {"title": title, "description": description, "tags": tags,
                        "categoryId": category or settings()["category_id"]},
            "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False, "containsSyntheticMedia": False,
                       "embeddable": True}}
    if recorded: meta["recordingDetails"] = {"recordingDate": recorded}
    req = urllib.request.Request(UPLOAD + "videos?uploadType=resumable&part=snippet,status,recordingDetails",
            data=json.dumps(meta).encode(), method="POST",
            headers={"Authorization": "Bearer " + access_token(), "Content-Type": "application/json; charset=UTF-8",
                     "X-Upload-Content-Length": str(size), "X-Upload-Content-Type": "video/mp4"})
    with urllib.request.urlopen(req, timeout=60) as r: session = r.headers["Location"]
    pos, tries = 0, 0
    with open(path, "rb") as f:
        while pos < size:
            f.seek(pos); data = f.read(chunk)
            req = urllib.request.Request(session, data=data, method="PUT", headers={
                "Authorization": "Bearer " + access_token(), "Content-Length": str(len(data)),
                "Content-Range": f"bytes {pos}-{pos + len(data) - 1}/{size}"})
            try:
                with urllib.request.urlopen(req, timeout=600) as r: return json.loads(r.read())
            except urllib.error.HTTPError as e:
                if e.code == 308:
                    rng = e.headers.get("Range"); pos = int(rng.split("-")[1]) + 1 if rng else 0; tries = 0; continue
                if e.code in (500, 502, 503, 504) and tries < 8: tries += 1; time.sleep(10 * tries); pos = _resume_pos(session, size); continue
                raise ApiError(e.code, e.read().decode("utf-8", "replace"))
            except (urllib.error.URLError, TimeoutError, ConnectionError):
                if tries >= 8: raise
                tries += 1; time.sleep(10 * tries); pos = _resume_pos(session, size)
    raise RuntimeError("upload ended without a video id")

def _resume_pos(session, size):
    req = urllib.request.Request(session, data=b"", method="PUT", headers={
        "Authorization": "Bearer " + access_token(), "Content-Length": "0", "Content-Range": f"bytes */{size}"})
    try: urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as e:
        if e.code == 308:
            rng = e.headers.get("Range"); return int(rng.split("-")[1]) + 1 if rng else 0
    return 0

def update_broadcast(bid, title, start):
    """Move a scheduled broadcast (used when a launch time changes)."""
    return call("PUT", "liveBroadcasts", {"part": "snippet"},
                {"id": bid, "snippet": {"title": title, "scheduledStartTime": start}})

def delete_broadcast(bid):
    return call("DELETE", "liveBroadcasts", {"id": bid}, cost=50)

def chat_post(live_chat_id, text):
    """One message in a stream's live chat (50 units)."""
    return call("POST", "liveChat/messages", {"part": "snippet"},
                {"snippet": {"liveChatId": live_chat_id, "type": "textMessageEvent", "textMessageDetails": {"messageText": text[:200]}}},
                cost=50)
