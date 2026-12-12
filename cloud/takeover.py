#!/usr/bin/env python3
"""Earthlight: which page a slot should show right now because of a calendar takeover.

  takeover.py page <slot>   prints e.g. /christmas/ during a takeover window, else nothing
  takeover.py state <slot>  prints "<event id> <page>" (what the stream script saves at start)
  takeover.py check         restarts every running slot whose takeover window (or part) differs
                            from the one it was started with (run each minute by earthlight-takeover.timer)

events/lineup.json  "takeovers": {"sky": ["christmas", "newyear"]}
events/calendar.json events with key, start, end, page.  Both are copied to /opt/earthlight by setup.sh.
"""
import json, os, re, subprocess, sys, datetime as dt

OPT = os.environ.get("EL_OPT", "/opt/earthlight")
STATE = os.environ.get("STATE_DIR", "/var/lib/earthlight")

def load(name):
    try:
        with open(os.path.join(OPT, name)) as f: return json.load(f)
    except (OSError, ValueError): return {}

def ts(s): return dt.datetime.fromisoformat(s.replace("Z", "+00:00"))

def current(slot, now=None):
    """(event id, page) of the takeover window open now, or ("", "")."""
    now = now or dt.datetime.now(dt.timezone.utc)
    keys = (load("lineup.json").get("takeovers") or {}).get(slot) or []
    for e in load("calendar.json").get("events", []):
        try:
            if e.get("key") in keys and e.get("page") and ts(e["start"]) <= now < ts(e["end"]):
                if re.fullmatch(r"/[a-z0-9-]+/", e["page"]): return (e.get("id", ""), e["page"])
        except (KeyError, ValueError): continue
    return ("", "")

def page(slot, now=None): return current(slot, now)[1]

def state(slot, now=None):
    """What the stream script saves at start; a change (new window or next part) means restart."""
    i, p = current(slot, now)
    return f"{i} {p}".strip()

def check():
    for slot in (load("lineup.json").get("takeovers") or {}):
        unit = f"earthlight@{slot}.service"
        if subprocess.run(["systemctl", "is-active", "-q", unit]).returncode != 0: continue
        try:
            with open(os.path.join(STATE, slot, "takeover")) as f: started = f.read().strip()
        except OSError: started = ""
        if state(slot) != started:
            subprocess.run(["systemctl", "restart", unit])

if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "page": print(page(sys.argv[2]))
    elif len(sys.argv) == 3 and sys.argv[1] == "state": print(state(sys.argv[2]))
    elif len(sys.argv) == 2 and sys.argv[1] == "check": check()
    else: sys.exit(__doc__)
