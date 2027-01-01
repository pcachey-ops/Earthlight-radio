"""The text sponsor message (events/sponsor.json) for the live chat and the descriptions. The pages' scroll bar reads the
same file (engine/ticker.js), so all three always name the same sponsor. A paid sponsor is always labeled as one."""
from .desk import getj
from . import titles as T
from .util import now

MARK, HOUSE = "PAID SPONSOR · ", "TODAY'S SPONSOR · "          # open the description paragraph this module owns
OLD = " (no ads on the stations)"                               # in descriptions written before there was a sponsor line

def current(station, data, at=None):
    """(label, "Name: text", url) to show on this station now, or None."""
    at = at or now(); day = f"{at:%Y-%m-%d}"
    paid = [s for s in data.get("sponsors") or [] if s.get("name") and s.get("text") and s.get("from", "9") <= day <= s.get("until", "")
            and (not s.get("stations") or station in s["stations"])]
    s = paid[int(at.timestamp() // 3600) % len(paid)] if paid else data.get("house") or {}
    if not s.get("text"): return None
    url = s.get("url") or ""
    return (MARK if paid else HOUSE, (f"{s['name']}: " if s.get("name") else "") + s["text"], url if url.startswith("https://") else "")

def load(site):
    return getj(site + "/events/sponsor.json")

def chat(cur):
    """One message, at most 200 characters. The label and the link are never cut."""
    label, text, url = cur
    head = "Paid sponsor: " if label == MARK else "Today's sponsor: "
    tail = " " + url if url else ""
    room = 200 - len(head) - len(tail)
    return head + (text if len(text) <= room else text[:room - 1].rstrip() + "…") + tail

def strip(desc):
    return "\n\n".join(p for p in desc.split("\n\n") if not p.startswith((MARK, HOUSE)))

def describe(desc, cur):
    """The sponsor paragraph, after the first line and the RIGHT NOW paragraph. The rest is left as it is."""
    ps = strip(desc.replace(OLD, "")).split("\n\n")
    if cur:
        label, text, url = cur
        ps.insert(2 if len(ps) > 1 and ps[1].startswith("RIGHT NOW · ") else 1, label + text + (f"\n{url}" if url else ""))
    return "\n\n".join(ps)[:T.MAX_DESC]
