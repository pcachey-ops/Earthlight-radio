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

  let I = 0; const CACHE = {};
  async function card(nextShower){
    await ready(); const rec = await tle(); const c = CITIES[I++ % CITIES.length], tz = c[3], now = new Date();
    const key = c[0] + Math.floor(Date.now() / 1800e3);
    if (!CACHE[key]) { const obs = new Astronomy.Observer(c[1], c[2], 0), n = night(obs, now);
      CACHE[key] = { n, ps: rec ? passes(rec, c, n) : null, pl: planets(c, n), moon: Astronomy.Illumination("Moon", now).phase_fraction }; }
    const { n, ps, pl, moon } = CACHE[key], m = EL.moonPhase(now), rows = [];
    rows.push(["Dark sky", `${fmt(n.from, tz)} to ${fmt(n.to, tz)}`]);
    if (ps) rows.push(["Space station", ps.length ? ps.slice(0, 2).map(p => `${fmt(p.start, tz)} · ${p.from} to ${p.to} · up to ${Math.round(p.max)}°`).join("<br>") : "no visible pass tonight"]);
    rows.push(["Planets", pl.length ? pl.slice(0, 4).map(p => `${p.b} · ${dir(p.best.az)} · ${fmt(p.first, tz)} to ${fmt(p.last, tz)}`).join("<br>") : "none high in a dark sky tonight"]);
    rows.push(["Moon", `${m.name} · ${Math.round(moon * 100)}% lit`]);
    const s = nextShower && nextShower(); if (s) rows.push(["Next meteor shower", `${s.name} · peak ${s.at > Date.now() ? EL.untilText(s.at - Date.now()) : "now"} · about ${s.zhr} an hour`]);
    const head = ps && ps.length ? `Space station overhead at ${fmt(ps[0].start, tz)}` : pl.length ? `${pl[0].b} is up tonight` : `${m.name} tonight`;
    return `<small class="k">Tonight's sky · ${EL.esc(c[0])}</small><h3>${EL.esc(head)}</h3>` +
      `<table>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</table>` +
      `<div class="src">Local times · station passes: more than 10° up, in sunlight, Sun 6° or more below the horizon, from the published orbit (CelesTrak) · planets more than 10° up in a dark sky · computed in this page with satellite.js and Astronomy Engine · weather not included</div>`; }
  window.TONIGHT = { card, CITIES };
})();
