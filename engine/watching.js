/* Earthlight "watching now" + "most in the past 24 hours" for a live stream (competitor idea #3, preview 12/18).
   Source: the public YouTube counts recorded every 5 minutes to the stats branch (tools/yt_stats.py -> stats/history.json).
   The stream is found by its live title (match), so it keeps working when the broadcast changes (12-hour replays);
   fallback: a fixed video id (?yt= overrides).
   ELWATCH.start({ match:/Earth Watch/i, id:"yg8_yXVVW2c" }) then read ELWATCH.now / .most / .mostAt (null while unknown). */
(function(){
  const URL0 = "https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/stats/history.json";
  const W = { now: null, most: null, mostAt: null, at: null, vid: null, cfg: null, started: false };
  function vidIn(pt, cfg){
    const live = pt.live || {}, v = pt.v || {};
    if (cfg.yt) return cfg.yt;
    if (cfg.match) for (const id in live) if (cfg.match.test(live[id]) && v[id] && v[id][1] != null) return id;
    return cfg.id && v[cfg.id] && v[cfg.id][1] != null ? cfg.id : null;
  }
  async function load(){
    try {
      const r = await fetch(URL0 + "?t=" + Math.floor(Date.now() / 3e5), { cache: "no-store" }); if (!r.ok) return;
      const j = await r.json(), pts = j.points || [], now = Date.now() / 1000, cfg = W.cfg;
      let most = null, mostAt = null, cur = null, curAt = null, vid = null;
      for (const p of pts) {
        if (p.t < now - 86400) continue;
        const id = vidIn(p, cfg); if (!id) continue; const n = p.v[id] && p.v[id][1]; if (n == null) continue;
        if (most == null || n >= most) { most = n; mostAt = p.t; }
        cur = n; curAt = p.t; vid = id;
      }
      const fresh = curAt && now - curAt < 3600;
      W.now = fresh ? cur : null; W.at = fresh ? new Date(curAt * 1000) : null; W.vid = vid;
      W.most = most; W.mostAt = mostAt ? new Date(mostAt * 1000) : null;
      if (W.onchange) try { W.onchange(W); } catch(e) {}
    } catch(e) {}
  }
  W.start = function(cfg){
    if (W.started) return W; W.started = true;
    const q = new URLSearchParams(location.search).get("yt");
    W.cfg = Object.assign({}, cfg, q ? { yt: q } : {});
    setTimeout(load, 800 + Math.random() * 1500); setInterval(load, 5 * 60e3); return W;
  };
  // "8 watching now · most in past 24 h: 14" (plain text for HTML overlays)
  W.text = function(){
    const a = W.now > 0 ? `${W.now} watching now` : "", b = W.most > 0 ? `most in past 24 h: ${W.most}` : "";   // a zero is left out
    return [a, b].filter(Boolean).join(" · ");
  };
  window.ELWATCH = W;
})();
