/* Earthlight "Tonight's sky" card for big U.S. cities (idea R2, Peter 12/18). Everything is computed in the page:
   - space station passes that can be seen tonight: orbit from the station's published TLE (CelesTrak, mirrored by our data branch),
     propagated with satellite.js; a pass counts when the station is more than 10° up, in sunlight, and the city's sky is dark
     (Sun at least 6° below the horizon);
   - planets up in a dark sky tonight and the Moon: Astronomy Engine (Don Cross, MIT licence);
   - the next meteor shower peak comes from the host page (International Meteor Organization calendar).
   No side effects on load: it only defines window.TONIGHT, so a page that borrows this one can't be taken over by it. */
(function(){
  const CITIES = [["New York", 40.71, -74.01, "America/New_York"], ["Los Angeles", 34.05, -118.24, "America/Los_Angeles"], ["Chicago", 41.88, -87.63, "America/Chicago"],
    ["Houston", 29.76, -95.37, "America/Chicago"], ["Phoenix", 33.45, -112.07, "America/Phoenix"], ["Denver", 39.74, -104.99, "America/Denver"],
    ["Seattle", 47.61, -122.33, "America/Los_Angeles"], ["Miami", 25.76, -80.19, "America/New_York"], ["Atlanta", 33.75, -84.39, "America/New_York"],
    ["Washington, D.C.", 38.91, -77.04, "America/New_York"], ["Boston", 42.36, -71.06, "America/New_York"], ["Dallas", 32.78, -96.80, "America/Chicago"]];
  const load = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  let READY = null, REC = null, TLE_AT = 0;
  function ready(){ return READY || (READY = (async () => {
    if (!window.satellite) await load("https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.min.js");
    if (!window.Astronomy) await load("https://cdn.jsdelivr.net/npm/astronomy-engine@2.1.19/astronomy.browser.min.js"); })()); }
  async function tle(){ if (REC && Date.now() - TLE_AT < 6 * 3600e3) return REC;
    let t = "";   // CelesTrak sends no CORS header: read the copy the data mirror makes every 15 minutes first
    for (const u of ["https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/celestrak/iss.tle", "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"]) {
      try { const r = await fetch(u, { cache:"no-store" }); if (r.ok) { t = await r.text(); if (t.includes("1 25544")) break; } } catch(e) {} }
    const l = t.trim().split(/\r?\n/).map(s => s.trim()), i = l.findIndex(s => s.startsWith("1 25544"));
    if (i < 0) return REC; REC = satellite.twoline2satrec(l[i], l[i + 1]); TLE_AT = Date.now(); return REC; }

  const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"], dir = az => DIRS[Math.round(((az % 360) + 360) % 360 / 45) % 8];
  const fmt = (d, tz) => d.toLocaleTimeString("en-US", { hour:"numeric", minute:"2-digit", timeZone: tz });
  const sunAlt = (obs, d) => { const e = Astronomy.Equator("Sun", d, obs, true, true); return Astronomy.Horizon(d, obs, e.ra, e.dec, "normal").altitude; };

  /* tonight = from sunset (or now, if it is already dark) to the next sunrise */
  function night(obs, now){
    const dark = sunAlt(obs, now) < -0.8;
    const set = dark ? now : Astronomy.SearchRiseSet("Sun", obs, -1, now, 1).date;
    const rise = Astronomy.SearchRiseSet("Sun", obs, +1, set, 1).date;
    return { from: set, to: rise }; }

  function passes(rec, c, n){
    const gd = { latitude: c[1] * Math.PI / 180, longitude: c[2] * Math.PI / 180, height: 0 }, obs = new Astronomy.Observer(c[1], c[2], 0), out = [];
    let cur = null;
    for (let t = n.from.getTime(); t < n.to.getTime(); t += 20e3) {
      const d = new Date(t), pv = satellite.propagate(rec, d); if (!pv || !pv.position) continue;
      const la = satellite.ecfToLookAngles(gd, satellite.eciToEcf(pv.position, satellite.gstime(d))), el = la.elevation * 180 / Math.PI, az = la.azimuth * 180 / Math.PI;
      let ok = el > 10;
      if (ok) { const sv = Astronomy.GeoVector("Sun", d, true), sl = Math.hypot(sv.x, sv.y, sv.z), s = [sv.x / sl, sv.y / sl, sv.z / sl], p = pv.position,
          dot = p.x * s[0] + p.y * s[1] + p.z * s[2], perp = Math.hypot(p.x - dot * s[0], p.y - dot * s[1], p.z - dot * s[2]);
        ok = (dot > 0 || perp > 6378) && sunAlt(obs, d) < -6; }        // station in sunlight, city sky dark
      if (ok) { if (!cur) cur = { start: d, from: dir(az), max: el, end: d, to: dir(az) };
        else { cur.end = d; cur.to = dir(az); if (el > cur.max) cur.max = el; } }
      else if (cur) { out.push(cur); cur = null; } }
    if (cur) out.push(cur);
    return out.filter(p => p.end - p.start >= 60e3); }

  const PLANETS = ["Venus", "Mars", "Jupiter", "Saturn", "Mercury"];
  function planets(c, n){
    const obs = new Astronomy.Observer(c[1], c[2], 0), out = [];
    for (const b of PLANETS) { let first = null, last = null, best = null;
      for (let t = n.from.getTime(); t <= n.to.getTime(); t += 15 * 60e3) { const d = new Date(t);
        if (sunAlt(obs, d) > -9) continue;
        const e = Astronomy.Equator(b, d, obs, true, true), h = Astronomy.Horizon(d, obs, e.ra, e.dec, "normal");
        if (h.altitude > 10) { if (!first) first = d; last = d; if (!best || h.altitude > best.alt) best = { alt: h.altitude, az: h.azimuth, d }; } }
      if (first) out.push({ b, first, last, best, mag: Astronomy.Illumination(b, first).mag }); }
    return out.sort((a, b) => a.mag - b.mag); }

  { const st = document.createElement("style"); st.textContent = "#panel .tsChart{display:block;margin:6px 0 2px}#panel .tsFacts span{display:inline-flex;align-items:center;gap:6px}@media (max-height:500px) and (orientation:landscape){#panel .src,#panel .dots{display:none}}"; document.head.appendChild(st); }
  let I = 0; const CACHE = {};
  async function card(nextShower){
    await ready(); const rec = await tle(); const c = CITIES[I++ % CITIES.length], tz = c[3], now = new Date();
    const key = c[0] + Math.floor(Date.now() / 1800e3);
    if (!CACHE[key]) { const obs = new Astronomy.Observer(c[1], c[2], 0), n = night(obs, now);
      CACHE[key] = { n, ps: rec ? passes(rec, c, n) : null, pl: planets(c, n), moon: Astronomy.Illumination("Moon", now).phase_fraction }; }
    const { n, ps, pl, moon } = CACHE[key], m = EL.moonPhase(now);
    const head = ps && ps.length ? `Space station overhead at ${fmt(ps[0].start, tz)}` : pl.length ? `${pl.length} planet${pl.length > 1 ? "s" : ""} up tonight` : `${m.name} tonight`;
    const s = nextShower && nextShower();
    const facts = [`<span>${moonIcon(moon, m)} ${EL.esc(m.name)} · <b>${Math.round(moon * 100)}%</b></span>`,
      `<span>Dark <b>${fmt(n.from, tz)}–${fmt(n.to, tz)}</b></span>`,
      s ? `<span>${EL.esc(s.name)} <b>${s.at > Date.now() ? EL.untilText(s.at - Date.now()) : "now"}</b></span>` : ""].join("");
    return `<small class="k">Tonight's sky · ${EL.esc(c[0])}</small><h3>${EL.esc(head)}</h3>` + chart(n, ps, pl, tz) +
      `<div class="facts tsFacts">${facts}</div>` +
      `<div class="src">Local times · bars: when each is more than 10° up in a dark sky · station orbit: CelesTrak · computed in this page · weather not included</div>`; }

  /* a timeline of tonight: dark sky from left to right, a bar for each planet while it is up, a mark for each station pass */
  const COL = { Venus:"#fff1b8", Jupiter:"#ffd08a", Mars:"#ff7d5c", Saturn:"#e9d59a", Mercury:"#c8ccd6" };
  function chart(n, ps, pl, tz){
    const W = 560, L = 96, R = 14, t0 = n.from.getTime(), t1 = n.to.getTime(), X = t => L + (W - L - R) * Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const rows = [], rh = 24; let y = 6;
    if (ps) { rows.push(`<text x="0" y="${y + 16}" class="ts-tl" fill="#8fd8ff">Station</text>`);
      if (!ps.length) rows.push(`<text x="${L}" y="${y + 16}" class="ts-tn">no visible pass</text>`);
      ps.slice(0, 4).forEach((p, i) => { const x = X(p.start.getTime()), w = Math.max(6, X(p.end.getTime()) - x);
        rows.push(`<rect x="${x}" y="${y + 3}" width="${w}" height="16" rx="4" fill="#5cc8ff"/>`);
        if (i === 0) { const lab = `${fmt(p.start, tz)} · up to ${Math.round(p.max)}°${ps.length > 1 ? ` · +${ps.length - 1} more` : ""}`, right = x > L + (W - L - R) * .55;
          rows.push(`<text x="${right ? x - 6 : x + w + 6}" y="${y + 16}" class="ts-tv" text-anchor="${right ? "end" : "start"}">${lab}</text>`); } });
      y += rh; }
    for (const p of pl.slice(0, 4)) { const x = X(p.first.getTime()), w = Math.max(6, X(p.last.getTime()) - x), c = COL[p.b] || "#ddd";
      rows.push(`<text x="0" y="${y + 16}" class="ts-tl" fill="${c}">${p.b}</text><rect x="${x}" y="${y + 4}" width="${w}" height="14" rx="7" fill="${c}" opacity=".85"/>` +
        `<text x="${x + w / 2}" y="${y + 15}" class="ts-ti" text-anchor="middle">${dir(p.best.az)}</text>`); y += rh; }
    if (!pl.length) { rows.push(`<text x="0" y="${y + 16}" class="ts-tl">Planets</text><text x="${L}" y="${y + 16}" class="ts-tn">none high in a dark sky</text>`); y += rh; }
    const ticks = []; const h0 = new Date(t0); h0.setMinutes(0, 0, 0);
    for (let t = h0.getTime() + 3600e3; t < t1; t += 3600e3) { const x = X(t), lab = new Date(t).toLocaleTimeString("en-US", { hour:"numeric", timeZone: tz });
      ticks.push(`<line x1="${x}" y1="0" x2="${x}" y2="${y}" stroke="rgba(255,255,255,.08)"/>`);
      if (/^(9|12|3|6) /.test(lab)) ticks.push(`<text x="${x}" y="${y + 16}" class="ts-tx" text-anchor="middle">${lab.replace(" ", "")}</text>`); }
    const nx = X(Date.now()), nowMark = Date.now() > t0 && Date.now() < t1 ? `<line x1="${nx}" y1="0" x2="${nx}" y2="${y}" stroke="#ff5a5a" stroke-width="2"/>` : "";
    return `<svg class="tsChart" viewBox="0 0 ${W} ${y + 22}" width="100%"><style>.tsChart .ts-tl{font:600 15px sans-serif}.tsChart .ts-tv{font:600 14px sans-serif;fill:#e8f1ff}.tsChart .ts-tn{font:14px sans-serif;fill:#8a96b0}.tsChart .ts-ti{font:700 11px sans-serif;fill:#10131c}.tsChart .ts-tx{font:12px sans-serif;fill:#8a96b0}</style>` +
      `<rect x="${L}" y="0" width="${W - L - R}" height="${y}" rx="6" fill="rgba(40,60,120,.25)"/>${ticks.join("")}${rows.join("")}${nowMark}</svg>`; }

  /* the Moon drawn at tonight's phase */
  function moonIcon(f, m, px){ px = px || 20; const r = 9, k = 1 - 2 * f, waxing = m.el < 180;
    const sweep = waxing ? 1 : 0, rx = Math.abs(k) * r;
    return `<svg width="${px}" height="${px}" viewBox="-10 -10 20 20" style="vertical-align:${px > 30 ? "middle" : "-4px"}"><circle r="${r}" fill="#2a3042"/>` +
      `<path d="M0 ${-r} A${r} ${r} 0 0 ${sweep} 0 ${r} A${rx} ${r} 0 0 ${k > 0 ? 1 - sweep : sweep} 0 ${-r}" fill="#f4f1e6"/></svg>`; }

  window.TONIGHT = { card, CITIES, moonIcon };
})();
