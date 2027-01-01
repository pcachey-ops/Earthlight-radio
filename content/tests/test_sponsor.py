import datetime as dt
from earthlight_content import sponsor as SP, highlight as HL, daemon as D
from earthlight_content.util import UTC, now, catalog

AT = dt.datetime(2027, 1, 10, 12, tzinfo=UTC)
PAID = {"name": "Acme", "text": "Radios", "url": "https://acme.example", "from": "2027-01-05", "until": "2027-01-10", "stations": ["storm"]}
DATA = {"house": {"name": "Shop", "text": "Prints", "url": "https://shop.example"}, "sponsors": [PAID]}

def test_paid_sponsor_only_in_its_dates_and_stations():
    assert SP.current("storm", DATA, AT) == (SP.MARK, "Acme: Radios", "https://acme.example")
    assert SP.current("pulse", DATA, AT)[0] == SP.HOUSE and SP.current("storm", DATA, AT + dt.timedelta(days=1))[0] == SP.HOUSE
    assert SP.current("storm", {}, AT) is None

def test_chat_keeps_label_and_link():
    m = SP.chat((SP.MARK, "Acme: " + "x" * 300, "https://acme.example"))
    assert len(m) <= 200 and m.startswith("Paid sponsor: ") and m.endswith("https://acme.example")

def test_description_replaces_its_paragraph_and_lives_with_the_highlight():
    base = "Radar.\n\nMore.\n\nSupport (no ads on the stations): x"
    a = SP.describe(HL.describe(base, "Warnings.", now()), SP.current("pulse", DATA, AT))
    b = SP.describe(HL.describe(a, "New.", now()), SP.current("storm", DATA, AT))
    ps = b.split("\n\n")
    assert ps[0] == "Radar." and ps[1].startswith(HL.MARK) and ps[2].startswith(SP.MARK) and SP.HOUSE not in b and "no ads" not in b
    assert SP.describe(b, SP.current("storm", DATA, AT)) == b and HL.strip(SP.strip(b)) == "Radar.\n\nMore.\n\nSupport: x"

def test_tick_posts_once_per_period(monkeypatch):
    sent, chats = [], []
    class S(dict):
        def update(self, k, fn, d=None): self[k] = fn(self.get(k, d))
        def set(self, k, v): self[k] = v
    p = D.Pipeline.__new__(D.Pipeline); p.s = S(blocks={"weather": {"current": {"bid": "b1"}}}); p.cat, p.catfile = catalog(); p.rotating = set()
    cfg = {"sponsor": {"streams": ["weather"], "chat_hours": 6}, "site": "https://x"}
    monkeypatch.setattr(D.Pipeline, "cfg", cfg)
    monkeypatch.setattr(D.YT, "linked", lambda: True); monkeypatch.setattr(D.SP, "load", lambda s: DATA)
    monkeypatch.setattr(D.YT, "broadcast", lambda *a: {"snippet": {"title": "T", "description": "One.\n\nTwo.", "liveChatId": "c"}})
    monkeypatch.setattr(D.YT, "set_video_meta", lambda *a: sent.append(a)); monkeypatch.setattr(D.YT, "chat_post", lambda *a: chats.append(a))
    monkeypatch.setattr(D, "review", lambda *a, **k: None)
    p.sponsor_tick(); p._spon_try = 0; p.sponsor_tick()
    assert len(sent) == 1 and sent[0][1] == "T" and len(chats) == 1 and chats[0][0] == "c"
    cfg["sponsor"]["streams"] = []; p.s.clear(); p._spon_try = 0; p.sponsor_tick(); assert len(chats) == 1
    # a broadcast the service doesn't manage: chat only, once per period, and again for a new id
    cfg["sponsor"]["chat_ids"] = {"winter": "w1"}
    for _ in range(2): p._spon_try = 0; p.sponsor_tick()
    assert len(chats) == 2 and len(sent) == 1
    cfg["sponsor"]["chat_ids"] = {"winter": "w2"}; p._spon_try = 0; p.sponsor_tick(); assert len(chats) == 3
    p.s["sponsor_last"]["winter"]["chat"] = "2026-01-01T00:00:00Z"; p._spon_try = 0; p.sponsor_tick(); assert len(chats) == 4
    monkeypatch.setattr(D.YT, "broadcast", lambda *a: None); p.s.clear(); p._spon_try = 0; p.sponsor_tick()
    assert len(chats) == 4 and len(sent) == 1
