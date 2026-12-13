#!/usr/bin/env python3
"""Earthlight: NASA All Sky Fireball Network detections for the Launch & Sky stream.

fireballs.ndc.nasa.gov publishes one page per UTC day listing each fireball its cameras detected (time, shower, speed,
start and end height). It sends no CORS header, so the station page can't read it directly. This small local service
fetches the last three daily pages every 10 minutes and serves them as JSON at http://127.0.0.1:5006/fireballs.json,
for the sky page (sky/index.html, fireballCard) running in this computer's Chrome. Python standard library only.
Run:  python3 fireballs.py [--port 5006]
"""
import argparse, datetime as dt, html, json, re, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=5006); A = ap.parse_args()
ORIGINS = ("https://earthlightradio.com", "https://www.earthlightradio.com", "http://localhost", "http://127.0.0.1")
BASE = "https://fireballs.ndc.nasa.gov/"
EV = re.compile(r"(\d{8}) (\d\d:\d\d:\d\d) UTC (\S+) vel ([\d.]+) km/s(?: beg ([\d.]+) km)?(?: end ([\d.]+) km)?")
STATE = {"json": b'{"ok":false}', "lock": threading.Lock()}

def page(day):
    req = urllib.request.Request(BASE + day.strftime("%Y%m%d") + ".html", headers={"User-Agent": "Earthlight station (earthlightradio.com)"})
    with urllib.request.urlopen(req, timeout=30) as r:
        t = r.read().decode("utf-8", "replace")
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\s+", " ", t)

def refresh():
    today = dt.datetime.now(dt.timezone.utc).date()
    seen, ok = {}, False
    for k in range(3):
        try: text = page(today - dt.timedelta(days=k)); ok = True
        except Exception: continue
        for m in EV.finditer(text):
            d, t, sh, v, b, e = m.groups()
            at = dt.datetime.strptime(d + t, "%Y%m%d%H:%M:%S").replace(tzinfo=dt.timezone.utc)
            seen[at] = {"at": at.isoformat().replace("+00:00", "Z"), "shower": "" if set(sh) <= {"."} else sh,
                        "v": float(v), "beg": float(b) if b else None, "end": float(e) if e else None}
    if not ok: return
    evs = sorted(seen.values(), key=lambda x: x["at"], reverse=True)
    now = dt.datetime.now(dt.timezone.utc)
    day = [x for x in evs if (now - dt.datetime.fromisoformat(x["at"].replace("Z", "+00:00"))).total_seconds() < 86400]
    out = {"ok": True, "fetched": now.isoformat(timespec="seconds").replace("+00:00", "Z"), "source": BASE,
           "last24": len(day), "gem24": sum(1 for x in day if x["shower"] == "GEM"),
           "gem3d": sum(1 for x in evs if x["shower"] == "GEM"), "total3d": len(evs), "latest": evs[:8]}
    with STATE["lock"]: STATE["json"] = json.dumps(out).encode()

def loop():
    while True:
        try: refresh()
        except Exception: pass
        time.sleep(600)

class H(BaseHTTPRequestHandler):
    def cors(self):
        o = self.headers.get("Origin") or ""
        if o.startswith(ORIGINS):
            self.send_header("Access-Control-Allow-Origin", o)
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Vary", "Origin")
    def do_OPTIONS(self):
        self.send_response(204); self.cors()
        self.send_header("Access-Control-Allow-Methods", "GET"); self.send_header("Access-Control-Allow-Headers", "*"); self.end_headers()
    def do_GET(self):
        if self.path.split("?")[0] != "/fireballs.json": self.send_error(404); return
        with STATE["lock"]: data = STATE["json"]
        self.send_response(200); self.cors()
        self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

threading.Thread(target=loop, daemon=True).start()
ThreadingHTTPServer(("127.0.0.1", A.port), H).serve_forever()
