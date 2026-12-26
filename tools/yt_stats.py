#!/usr/bin/env python3
"""Records the public counts of the 50 newest @EarthlightRadio uploads and every stream still live (views, and viewers watching now on live streams)
into <out>/history.json, appending one point per run and keeping 7 days. Run by .github/workflows/youtube-stats.yml.
Usage: yt_stats.py <old_dir> <out_dir>   (env YT_API_KEY: a YouTube Data API key; public data only)"""
import json, os, re, sys, time, urllib.parse, urllib.request

KEY = os.environ["YT_API_KEY"]
HANDLE = "@EarthlightRadio"
KEEP = 7 * 86400

def yt(path, **q):
    q["key"] = KEY
    req = urllib.request.Request("https://www.googleapis.com/youtube/v3/" + path + "?" + urllib.parse.urlencode(q),
                                 headers={"Referer": "https://earthlightradio.com/", "User-Agent": "EarthlightRadio-stats"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

def secs(d):
    m = re.match(r"P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?", d or "")
    return (int(m[1] or 0) * 3600 + int(m[2] or 0) * 60 + int(m[3] or 0)) if m else 0

def main(old_dir, out_dir):
    try:
        hist = json.load(open(os.path.join(old_dir, "history.json")))
    except Exception:
        hist = {"points": [], "videos": {}}
    ch = yt("channels", part="contentDetails,statistics", forHandle=HANDLE)["items"][0]
    uploads = ch["contentDetails"]["relatedPlaylists"]["uploads"]
    ids = [x["contentDetails"]["videoId"] for x in yt("playlistItems", part="contentDetails", playlistId=uploads, maxResults=50).get("items", [])]
    # a long-running broadcast falls out of the 50 newest uploads, so keep following every one last seen live until it ends
    ids += [i for i, m in hist["videos"].items() if m.get("type") == "live" and i not in ids]
    v = []
    for n in range(0, len(ids), 50):
        v += yt("videos", part="snippet,statistics,contentDetails,liveStreamingDetails", id=",".join(ids[n:n + 50])).get("items", [])
    now = int(time.time())
    point = {"t": now, "subs": int(ch["statistics"].get("subscriberCount", 0)), "chv": int(ch["statistics"].get("viewCount", 0)), "v": {}}
    for x in v:
        live = x.get("liveStreamingDetails")
        on = x["snippet"].get("liveBroadcastContent") == "live"
        typ = ("live" if on else "past") if live else ("short" if secs(x["contentDetails"].get("duration")) <= 180 else "video")
        hist["videos"][x["id"]] = {"title": x["snippet"]["title"], "type": typ}
        cc = live.get("concurrentViewers", 0) if (live and on) else None  # YouTube omits the field when nobody is watching
        point["v"][x["id"]] = [int(x["statistics"].get("viewCount", 0)), int(cc) if cc is not None else None]
        if on:  # the live title at this moment, so a rotating slot's blocks can be told apart
            point.setdefault("live", {})[x["id"]] = x["snippet"]["title"]
    hist["points"] = [p for p in hist["points"] if p["t"] > now - KEEP] + [point]
    keep = {i for p in hist["points"] for i in p["v"]}
    hist["videos"] = {k: m for k, m in hist["videos"].items() if k in keep}
    hist["updated"] = now
    os.makedirs(out_dir, exist_ok=True)
    json.dump(hist, open(os.path.join(out_dir, "history.json"), "w"), separators=(",", ":"))
    print("points", len(hist["points"]), "videos", len(point["v"]))

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
