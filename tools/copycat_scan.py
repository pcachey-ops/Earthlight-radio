"""One-off research: public YouTube data on live data/map/weather/space streams. Env YT_API_KEY."""
import json, os, urllib.parse, urllib.request
KEY = os.environ["YT_API_KEY"]
def get(path, **q):
    q["key"] = KEY
    r = urllib.request.Request("https://www.googleapis.com/youtube/v3/%s?%s" % (path, urllib.parse.urlencode(q)),
        headers={"Referer": "https://earthlightradio.com/", "User-Agent": "EarthlightRadio-stats"})
    return json.load(urllib.request.urlopen(r, timeout=30))
QS = ["live earth monitoring real time globe earthquakes volcanoes storms", "live earthquake map 24/7 real time", "live weather radar USA 24/7 storm tracker",
      "live winter storm tracker snow radar map", "live earth from space every satellite real time", "live solar system real time data 24/7",
      "live global events map world monitor 24/7", "live space weather aurora solar flare monitor", "live rocket launch tracker asteroids dashboard 24/7",
      "2027 new year countdown world time zones live", "live flight ship tracker map 24/7", "world right now live map"]
vids = {}
for q in QS:
    try:
        for it in get("search", part="snippet", q=q, eventType="live", type="video", maxResults=50)["items"]:
            vids.setdefault(it["id"]["videoId"], q)
    except Exception as e: print("SEARCHERR", q, e)
ids = list(vids); V = []
for i in range(0, len(ids), 50):
    V += get("videos", part="snippet,statistics,liveStreamingDetails", id=",".join(ids[i:i+50]))["items"]
C = {}
cids = list({v["snippet"]["channelId"] for v in V})
for h in ["orbitnow24", "Engrove", "TheWorldRightNowLive", "EarthlightRadio"]:
    try:
        c = get("channels", part="snippet,statistics,contentDetails", forHandle=h)["items"][0]; cids.append(c["id"])
    except Exception as e: print("HANDLEERR", h, e)
cids = list(dict.fromkeys(cids))
for i in range(0, len(cids), 50):
    for c in get("channels", part="snippet,statistics,contentDetails", id=",".join(cids[i:i+50]))["items"]: C[c["id"]] = c
for cid, c in sorted(C.items(), key=lambda x: x[1]["snippet"]["publishedAt"], reverse=True):
    s, st = c["snippet"], c["statistics"]
    live = [v for v in V if v["snippet"]["channelId"] == cid]
    print("CH|%s|%s|made %s|subs %s|views %s|videos %s|%s" % (s["title"], s.get("customUrl"), s["publishedAt"][:10], st.get("subscriberCount"), st.get("viewCount"), st.get("videoCount"), cid))
    for v in live:
        l = v.get("liveStreamingDetails", {})
        print("   LIVE|%s|now %s|views %s|since %s|%s" % (v["id"], l.get("concurrentViewers"), v["statistics"].get("viewCount"), l.get("actualStartTime", "")[:16], v["snippet"]["title"]))
