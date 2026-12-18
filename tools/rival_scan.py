"""One-off: public YouTube data for a competitor channel (research only). Env YT_API_KEY."""
import json, os, urllib.parse, urllib.request
KEY = os.environ["YT_API_KEY"]; CH = "UCRy8oMZ4rp6ihJxkl9_5vDg"
def get(path, **q):
    q["key"] = KEY
    r = urllib.request.Request("https://www.googleapis.com/youtube/v3/%s?%s" % (path, urllib.parse.urlencode(q)),
        headers={"Referer": "https://earthlightradio.com/", "User-Agent": "EarthlightRadio-stats"})
    return json.load(urllib.request.urlopen(r, timeout=30))
ch = get("channels", part="snippet,statistics,contentDetails,brandingSettings,topicDetails,status", id=CH)["items"][0]
print("CHANNEL", json.dumps(ch))
up = ch["contentDetails"]["relatedPlaylists"]["uploads"]; ids = []; tok = None
while True:
    p = get("playlistItems", part="contentDetails", playlistId=up, maxResults=50, **({"pageToken": tok} if tok else {}))
    ids += [i["contentDetails"]["videoId"] for i in p["items"]]; tok = p.get("nextPageToken")
    if not tok or len(ids) > 300: break
for i in range(0, len(ids), 50):
    for v in get("videos", part="snippet,statistics,contentDetails,liveStreamingDetails", id=",".join(ids[i:i+50]))["items"]:
        s = v["snippet"]; print("VIDEO", json.dumps({"id": v["id"], "title": s["title"], "pub": s["publishedAt"],
            "desc": s.get("description", "")[:1500], "tags": s.get("tags", []), "dur": v["contentDetails"]["duration"],
            "stats": v.get("statistics"), "live": v.get("liveStreamingDetails"), "lbc": s.get("liveBroadcastContent")}))
pl = get("playlists", part="snippet,contentDetails", channelId=CH, maxResults=50)
for p in pl.get("items", []): print("PLAYLIST", json.dumps({"t": p["snippet"]["title"], "n": p["contentDetails"]["itemCount"]}))
for kind in ("live", "upcoming"):
    try:
        s = get("search", part="snippet", channelId=CH, eventType=kind, type="video", maxResults=25)
        for it in s["items"]: print("SEARCH_" + kind.upper(), it["id"]["videoId"], it["snippet"]["title"])
    except Exception as e: print("SEARCHERR", kind, e)
