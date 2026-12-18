/* "Space right now" full-screen view (competitor idea #5, preview 12/18), for Launch & Sky and Night Sky.
   Left: the Sun now (NOAA GOES-19 SUVI 195 Å image, GOES X-ray flare level, CME arrival predictions from NASA CCMC).
   Middle: NASA Deep Space Network now (which spacecraft each antenna in Goldstone, Madrid and Canberra is talking to).
   Right: asteroids (JPL counts, close approaches in the next 30 days), the latest fireball (JPL CNEOS), gamma-ray bursts (NASA GCN Circulars).
   Data: data branch space/now.json (tools/space_now.py, every 15 min) + NOAA SWPC directly. Only what loaded is drawn.
   Use: views:[ ..., EL_SPACE.view ] after loading this file; EL_SPACE.start() is called by the first draw. */
(function(){
  const Q = new URLSearchParams(location.search);
  const DATA = Q.get("spacedata") || "https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/data/space/now.json";
  const SWPC = "https://services.swpc.noaa.gov/";
  const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
  const S = { d: null, flare: null, sun: null, sunAt: null, started: false };
  async function j(u){ const r = await fetch(u, { cache: "no-store" }); if (!r.ok) throw r.status; return r.json(); }
  async function loadData(){ try { S.d = await j(DATA + "?t=" + Math.floor(Date.now() / 3e5)); } catch(e) {} }
  async function loadFlare(){ try { const a = await j(SWPC + "json/goes/primary/xray-flares-latest.json"); S.flare = a && a[0]; } catch(e) {} }
  function loadCor(){ const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { S.cor = im; }; im.src = SWPC + "images/animations/ccor1/latest.jpg?t=" + Math.floor(Date.now() / 3e5); }
  function loadSun(){ const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => { S.sun = im; S.sunAt = new Date(); };
    im.src = SWPC + "images/animations/suvi/primary/195/latest.png?t=" + Math.floor(Date.now() / 3e5); }
  function start(){ if (S.started) return; S.started = true; const ev = (f, ms) => { f(); setInterval(f, ms); };
    ev(loadData, 10 * 60e3); ev(loadFlare, 5 * 60e3); ev(loadSun, 10 * 60e3); ev(loadCor, 10 * 60e3); }

  // ---------- helpers
  const fmtN = n => n == null ? "" : Math.round(n).toLocaleString("en-US");
  function fit(g, s, w){ s = String(s || ""); if (g.measureText(s).width <= w) return s; while (s.length > 1 && g.measureText(s + "…").width > w) s = s.slice(0, -1); return s + "…"; }
  function box(g, x, y, w, h){ g.save(); g.fillStyle = "rgba(8,13,26,.82)"; g.strokeStyle = "rgba(160,190,255,.18)"; g.lineWidth = 1.5;
    g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 16) : g.rect(x, y, w, h); g.fill(); g.stroke(); g.restore(); }
  function head(g, t, x, y, col, right, w){ g.font = `800 19px ${FONT}`; g.fillStyle = col || "#7fd0ff"; g.textAlign = "left"; g.fillText(t, x, y);
    if (right) { g.font = `600 14px ${FONT}`; g.fillStyle = "rgba(170,188,222,.85)"; g.textAlign = "right"; g.fillText(right, x + w, y); g.textAlign = "left"; } }
  const et = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }) + " ET"; };
  const day = s => { const d = new Date(String(s).replace(" ", "T") + (String(s).length <= 16 ? ":00Z" : "")); return isNaN(d) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };
  const AU = 149597870.7;
  function dist(km){ if (!km) return ""; if (km > 0.05 * AU) return (km / AU).toFixed(km > 10 * AU ? 1 : 2) + " au"; return fmtN(km) + " km"; }
  function light(s){ if (!s) return ""; const one = s / 2; if (one < 60) return one.toFixed(1) + " light-seconds"; if (one < 3600) return (one / 60).toFixed(1) + " light-minutes"; return (one / 3600).toFixed(1) + " light-hours"; }
  const flareWord = c => { const k = String(c || "")[0]; return { X: "strong (X)", M: "moderate (M)", C: "common (C)", B: "quiet (B)", A: "quiet (A)" }[k] || ""; };

  function draw(g, W, H){
    start(); const d = S.d || {};
    g.fillStyle = "#03060d"; g.fillRect(0, 0, W, H);
    const T = 150, B = H - 120, gap = 24, x0 = 48, cw = (W - 2 * x0 - 2 * gap) / 3;
    // ===== Sun
    let x = x0, w = cw; box(g, x, T, w, B - T); let L = x + 22, Wd = w - 44, y = T + 38;
    head(g, "THE SUN RIGHT NOW", L, y, "#ffb347", S.sunAt ? "GOES-19 SUVI · 195 Å" : "", Wd); y += 16;
    const R = Math.min(Wd, 330) / 2, cx = x + w / 2, cy = y + R + 6;
    if (S.sun) { g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.drawImage(S.sun, cx - R * 1.12, cy - R * 1.12, R * 2.24, R * 2.24); g.restore(); }
    else { g.fillStyle = "rgba(255,180,80,.08)"; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); }
    y = cy + R + 40;
    const f = S.flare;
    if (f) { g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText("X-RAY LEVEL NOW (GOES)", L, y);
      g.font = `800 34px ${FONT}`; g.fillStyle = "#fff"; g.fillText(f.current_class || "", L, y + 38); const cwid = g.measureText(f.current_class || "").width;
      g.font = `600 17px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(flareWord(f.current_class), L + cwid + 12, y + 36);
      if (f.max_class) { g.font = `500 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText(fit(g, `Latest flare: ${f.max_class} at ${et(f.max_time)}`, Wd), L, y + 64); }
      y += 100; }
    const cme = d.cme;
    if (cme) { g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText("SOLAR STORM CLOUDS (CMEs) HEADED FOR EARTH", L, y); y += 26;
      const now = Date.now(), up = (cme.arrivals || []).filter(a => Date.parse(a.arrival) > now - 6 * 36e5);
      g.font = `600 17px ${FONT}`;
      if (!up.length) { g.fillStyle = "#fff"; g.fillText("None predicted to reach Earth right now", L, y); y += 24; }
      for (const a of up.slice(0, 3)) { g.fillStyle = "#fff"; g.fillText(fit(g, `${Date.parse(a.arrival) < now ? "Arrived about" : "Predicted to arrive"} ${et(a.arrival)}${a.glancing ? " (glancing blow)" : ""}${a.kp_max ? " · up to Kp " + a.kp_max : ""}`, Wd), L, y); y += 24; }
      g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(170,188,222,.85)"; g.fillText(fit(g, `${cme.cmes_7d || 0} CMEs seen leaving the Sun in the past 7 days · NASA CCMC model`, Wd), L, y + 4); }
    if (S.cor) { const top = y + 30, hh = B - 20 - top - 22; if (hh > 120) { const ww = hh * S.cor.width / S.cor.height, xx = L + (Wd - Math.min(ww, Wd)) / 2, w2 = Math.min(ww, Wd), h2 = w2 * S.cor.height / S.cor.width;
      g.drawImage(S.cor, xx, top, w2, h2); g.font = `500 13px ${FONT}`; g.fillStyle = "rgba(170,188,222,.85)"; g.fillText(fit(g, "Coronagraph (GOES-19 CCOR-1): the Sun is blocked so what it throws off shows", Wd), L, top + h2 + 18); } }
    // ===== Deep Space Network
    x = x0 + cw + gap; box(g, x, T, w, B - T); L = x + 22; y = T + 38;
    head(g, "DEEP SPACE NETWORK NOW", L, y, "#7fd0ff", "NASA DSN", Wd); y += 12;
    g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(170,188,222,.85)"; g.fillText("Which spacecraft NASA's giant antennas are talking to", L, y + 18); y += 36;
    const dsn = d.dsn || [];
    for (const st of ["gdscc", "mdscc", "cdscc"]) {
      const dishes = dsn.filter(x => x.station === st); const place = { gdscc: "Goldstone, California", mdscc: "Madrid, Spain", cdscc: "Canberra, Australia" }[st];
      y += 18; g.font = `800 17px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(place.toUpperCase(), L, y); y += 6;
      if (!dishes.length) { y += 24; g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,212,235,.7)"; g.fillText(d.dsn ? "No antenna tracking right now" : "", L, y); }
      for (const ds of dishes.slice(0, 4)) { const t = ds.targets[0]; y += 30;
        g.font = `800 19px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, t.name, Wd * .55), L, y);
        g.textAlign = "right"; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText(fit(g, [dist(t.km), t.rtlt_s ? light(t.rtlt_s) + " away" : ""].filter(Boolean).join(" · "), Wd * .45), L + Wd, y); g.textAlign = "left";
        y += 18; g.font = `500 13px ${FONT}`; g.fillStyle = "rgba(150,170,205,.85)"; g.fillText(`${ds.dish}${ds.down ? " · receiving" : ""}${ds.up ? " · sending" : ""}`, L, y); }
      y += 8; }
    // ===== Asteroids, fireballs, bursts
    x = x0 + 2 * (cw + gap); box(g, x, T, w, B - T); L = x + 22; y = T + 38;
    head(g, "ASTEROIDS & SPACE ROCKS", L, y, "#b9f27a", "NASA JPL", Wd); y += 18;
    const c = d.counts || {};
    if (c.asteroids) { y += 26; [[c.asteroids, "known asteroids"], [c.neas, "near-Earth asteroids"], [c.comets, "known comets"]].forEach(([n, k], i) => { if (!n) return;
      const cx2 = L + i * (Wd / 3); g.font = `800 ${i ? 22 : 24}px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fmtN(n), cx2, y); g.font = `500 13px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText(k, cx2, y + 18); }); y += 34; }
    const neo = d.neo;
    if (neo) { y += 24; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText(fit(g, `PASSING CLOSE TO EARTH, NEXT 30 DAYS (${neo.count})`, Wd), L, y);
      g.font = `500 13px ${FONT}`; g.textAlign = "right"; g.fillText("Moon distances", L + Wd, y); g.textAlign = "left";
      for (const a of (neo.next || []).slice(0, 10)) { y += 26; g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, a.name.replace(/^\s*\d+\s+/, ""), Wd * .5), L, y);
        g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText(day(a.at), L + Wd * .52, y); g.textAlign = "right"; g.fillStyle = a.ld < 1 ? "#ff9f6b" : "#b9f27a"; g.fillText(a.ld.toFixed(1), L + Wd, y); g.textAlign = "left"; } }
    const fb = (d.fireballs || [])[0];
    if (fb) { y += 40; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText("LATEST FIREBALL SEEN BY U.S. SENSORS", L, y); y += 26;
      const where = fb.lat != null ? `${Math.abs(fb.lat).toFixed(1)}°${fb.lat >= 0 ? "N" : "S"} ${Math.abs(fb.lon).toFixed(1)}°${fb.lon >= 0 ? "E" : "W"}` : "";
      g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, [day(fb.at), where].filter(Boolean).join(" · "), Wd), L, y); y += 22;
      g.font = `500 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText(fit(g, [fb.energy_kt != null ? `${fb.energy_kt} kilotons of energy` : "", fb.alt_km != null ? `${fb.alt_km} km up` : "", fb.kms != null ? `${fb.kms} km/s` : ""].filter(Boolean).join(" · "), Wd), L, y); }
    const grb = d.grb || [];
    if (grb.length) { y += 40; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(170,188,222,.9)"; g.fillText("GAMMA-RAY BURSTS, LATEST REPORTS (NASA GCN)", L, y);
      for (const b of grb.slice(0, Math.max(1, Math.floor((B - 30 - y) / 26)))) { y += 26; if (y > B - 24) break;
        g.font = `700 16px ${FONT}`; g.fillStyle = "#e7b6ff"; g.fillText(b.grb, L, y); const bw = g.measureText(b.grb).width;
        g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(225,234,255,.85)"; g.fillText(fit(g, b.title, Wd - bw - 12), L + bw + 12, y); } }
    // title + sources
    g.textAlign = "left"; g.font = `800 40px ${FONT}`; g.fillStyle = "#fff"; g.fillText("Space right now", x0, 108);
    g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,212,235,.85)";
    g.fillText(fit(g, "Live data: NOAA SWPC (GOES-19), NASA Deep Space Network, NASA JPL CNEOS and Small-Body Database, NASA CCMC DONKI, NASA GCN Circulars" + (d.at ? ` · updated ${et(d.at)}` : ""), W - 2 * x0), x0, B + 34);
  }
  const view = { secs: 45, credit: "Live data drawn in this page", label: "Space right now", draw };
  window.EL_SPACE = { view, start, state: S };
})();
