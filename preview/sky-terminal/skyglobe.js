/* Earthlight Earth Watch globe (preview 12/17): a 24-hour news desk for the planet, built on the live globe (engine/globe-preview.js).
   Differences from globe-preview.js (that file stays as it is: it runs on the live Night, Weather and Earth Watch streams):
     · 4096 px NASA pictures (Blue Marble with topography and bathymetry; Earth at Night) and a water mask for the Sun's glint on the oceans,
       with a bluish haze along the lit limb, so the planet looks like the real thing;
     · Earth events only: earthquakes, flood and flash flood warnings, U.S. volcanoes above normal, fires seen from space, tropical cyclones,
       severe weather alerts, the hottest and coldest places (no launches, ISS or aurora: those have their own stations);
     · the camera flies to each event and zooms in, with NASA's satellite picture of that place from the day before;
     · one card per event on the right, changing with each event (about every 13 s), saying what it is and what it means.
   Original description of the globe engine follows.
   Earthlight live globe: a turning Earth with live events placed where they are happening.
   Stand-alone (no other engine file needed). Drawn in a 2D canvas, no WebGL: the cloud stream computers have no GPU.
   How it stays light: the sphere's pixel-to-map lookup is worked out once per view; the sphere picture is painted again
   only when the view turns, the radar changes or 15 s pass (the day/night line); between those only the marks are drawn.
   Pictures (public domain): NASA Blue Marble 2002 (day) and NASA Earth at Night 2012 (night), via Wikimedia Commons, in engine/globe/.
   Live layers, all fetched by this page from free public sources:
     earthquakes M2.5+ last 24 h (USGS) · severe and extreme U.S. weather alerts (NWS) · tropical cyclones (NOAA NHC)
     satellite fire detections last 24 h (NASA FIRMS, MODIS) · U.S. volcanoes above normal (USGS) · launches in the next 7 days
     (Launch Library 2) · the ISS (CelesTrak orbit + satellite.js) · aurora forecast (NOAA SWPC OVATION)
     Weather view: NWS NEXRAD radar mosaic (Iowa Environmental Mesonet tiles) and every active NWS warning outline.
   Use:  EL_GLOBE.view({ secs })                 → the world globe, a full-screen view for EL.start stations (CFG.views / mapViews)
         EL_GLOBE.view({ preset:"weather" })     → the U.S. close up with live radar and warning outlines (Weather)
         EL_GLOBE.overlay(parent, secs, done, o) → for pages with their own loop (Space Station)
   ?globe=now (or ?globe=weather) on any page that loads this file shows it at once (preview). */
(function(){
  "use strict";
  const Q = new URLSearchParams(location.search), STREAM = Q.has("stream"), LITE = (STREAM || Q.has("lite")) && !Q.has("full");
  const BASE = (document.currentScript && document.currentScript.src || "").replace(/preview\/[^/]+\/[^/]*\.js.*$/, "engine/globe/");
  const RAD = Math.PI / 180;
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const T = { day:null, night:null, w:0, h:0, loading:null };
  const D = { quakes:[], alerts:[], storms:[], fires:[], fireN:0, launches:[], aurora:[], volcanoes:[], warnings:[], iss:null, at:{}, fresh:[] };
  const SEEN = {};   // kind → Set of ids already on the globe; anything not in it after the first load is new
  const COL = { volcano:"#ff3b3b", quake:"#ff6a3d", alert:"#ffd23f", storm:"#e8f2ff", fire:"#ff9a2e", launch:"#7fd0ff", iss:"#ffffff", aurora:"#3dff9a", radar:"#3fd36b" };

  /* ---------- pictures ---------- */
  function loadTex(){
    return T.loading || (T.loading = Promise.all(["ew-day-4k.jpg", "ew-night-4k.jpg", "ew-water.png"].map(f => new Promise((res, rej) => {
      const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = rej; im.src = BASE + f + "?v=1"; })))
      .then(([a, b, w]) => { const px = (im, W, H) => { const c = document.createElement("canvas"); c.width = W || im.width; c.height = H || im.height;
          const g = c.getContext("2d"); g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height).data; };
        T.w = a.width; T.h = a.height; T.day = px(a); T.night = px(b, a.width, a.height);
        const wp = px(w, a.width, a.height); T.water = new Uint8Array(T.w * T.h); for (let i = 0; i < T.water.length; i++) T.water[i] = wp[i * 4]; })
      .catch(e => { T.loading = null; throw e; }));
  }

  /* ---------- radar: NWS NEXRAD composite, web-mercator tiles at zoom 5 (x 4..10, y 10..13 = the lower 48), refreshed every 5 min ---------- */
  const RD = { z:5, x0:4, x1:10, y0:10, y1:13, px:null, w:7 * 256, h:4 * 256, ver:0, at:null, rowOf:null, colOf:null };
  async function radar(){   // ?stream: the latest mosaic only; website: the last 50 minutes too, so the radar loops
    const stamp = Math.floor(Date.now() / 300000), backs = LITE ? [0] : [50, 40, 30, 20, 10, 0];
    const one = async back => { const c = document.createElement("canvas"); c.width = RD.w; c.height = RD.h; const g = c.getContext("2d"), lay = "nexrad-n0q-900913" + (back ? `-m${String(back).padStart(2, "0")}m` : "");
      const jobs = []; for (let x = RD.x0; x <= RD.x1; x++) for (let y = RD.y0; y <= RD.y1; y++) jobs.push(new Promise(res => { const im = new Image(); im.crossOrigin = "anonymous";
        im.onload = () => { g.drawImage(im, (x - RD.x0) * 256, (y - RD.y0) * 256); res(1); }; im.onerror = () => res(0);
        im.src = `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/${lay}/${RD.z}/${x}/${y}.png?_=${stamp}`; }));
      return (await Promise.all(jobs)).some(Boolean) ? { px: g.getImageData(0, 0, RD.w, RD.h).data, at: new Date((stamp - back / 5) * 300000) } : null; };
    const frames = (await Promise.all(backs.map(one))).filter(Boolean); if (!frames.length || frames[frames.length - 1].at.getTime() !== stamp * 300000) throw 0;
    RD.frames = frames; RD.load = (RD.load || 0) + 1; RD.px = frames[frames.length - 1].px; RD.at = frames[frames.length - 1].at; RD.ver = RD.load * 100 + frames.length - 1;
  }
  function radarFrame(ms){ // website: step through the frames, 0.7 s each, holding the newest for 2.5 s
    const f = RD.frames; if (LITE || !f || f.length < 2) return; const t = ms % (f.length * 700 + 1800); let i = Math.min(f.length - 1, Math.floor(t / 700));
    const v = RD.load * 100 + i; if (v !== RD.ver) { RD.ver = v; RD.px = f[i].px; RD.at = f[i].at; } }
  /* ---------- air temperature: NOAA GFS 2 m, mirrored hourly to the data branch (tools/gfs_temp.py), coloured once per update ---------- */
  const TT = { ver:0 }, TMIR = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/gfs/";
  const TSTOPS = [[-40,[110,40,160]],[-30,[90,70,200]],[-20,[50,110,230]],[-10,[40,170,235]],[0,[60,210,200]],[10,[110,215,90]],[20,[240,220,60]],[30,[250,140,40]],[40,[220,40,40]],[50,[150,10,40]]];
  function tColor(c){ if (c <= TSTOPS[0][0]) return TSTOPS[0][1]; for (let i = 1; i < TSTOPS.length; i++) if (c <= TSTOPS[i][0]) { const [a, ca] = TSTOPS[i - 1], [b, cb] = TSTOPS[i], f = (c - a) / (b - a);
      return ca.map((v, j) => v + (cb[j] - v) * f); } return TSTOPS[TSTOPS.length - 1][1]; }
  async function temps(){
    const meta = await getJSON(TMIR + "t2m.json", 1500); if (TT.valid === meta.valid && TT.px) return;
    const [tb, lb] = await Promise.all(["t2m.bin", "land.bin"].map(f => fetch(TMIR + f + "?v=" + encodeURIComponent(meta.valid)).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Uint8Array(b))));
    if (tb.length !== 360 * 181) throw new Error("grid");
    if (!T.day) await loadTex();
    const W = T.w, H = T.h, px = new Uint8ClampedArray(W * H * 4), lut = []; for (let i = 0; i < 255; i++) lut[i] = tColor(i / 2 - 70);
    const at = (r, c) => tb[r * 360 + ((c % 360) + 360) % 360], lf = (r, c) => lb.length === tb.length ? lb[r * 360 + ((c % 360) + 360) % 360] / 250 : 1;
    for (let y = 0; y < H; y++) { const gy = Math.min(179.999, (y + .5) / H * 180), r0 = Math.floor(gy), fy = gy - r0;
      for (let x = 0; x < W; x++) { const gx = ((x + .5) / W * 360 + 180) % 360, c0 = Math.floor(gx), fx = gx - c0;   // texture column 0 is 180 W, grid column 0 is 0 E
        const v00 = at(r0, c0), v01 = at(r0, c0 + 1), v10 = at(r0 + 1, c0), v11 = at(r0 + 1, c0 + 1); if (v00 === 255 || v01 === 255 || v10 === 255 || v11 === 255) continue;
        const v = (v00 * (1 - fx) + v01 * fx) * (1 - fy) + (v10 * (1 - fx) + v11 * fx) * fy, land = (lf(r0, c0) * (1 - fx) + lf(r0, c0 + 1) * fx) * (1 - fy) + (lf(r0 + 1, c0) * (1 - fx) + lf(r0 + 1, c0 + 1) * fx) * fy;
        const col = lut[Math.max(0, Math.min(254, Math.round(v)))], o = (y * W + x) * 4; px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = Math.round(40 + 175 * Math.min(1, land * 1.4)); } }
    let lo = null, hi = null;   // the coldest and hottest land points on the model grid (more than half land)
    for (let r = 0; r < 181; r++) for (let c = 0; c < 360; c++) { const v = tb[r * 360 + c]; if (v === 255 || lf(r, c) < .5) continue;
      const pt = { c: v / 2 - 70, lat: 90 - r, lon: c > 180 ? c - 360 : c }; if (!lo || pt.c < lo.c) lo = pt; if (!hi || pt.c > hi.c) hi = pt; }
    Object.assign(TT, { px, valid: meta.valid, at: new Date(meta.valid.replace("Z", ":00Z")), lo, hi, ver: TT.ver + 1 }); D.at.temps = TT.at;
  }
  function radarMaps(){ // texture row/column → radar pixel row/column (−1 outside), worked out once
    if (RD.rowOf && RD.rowOf.length === T.h) return; RD.rowOf = new Int16Array(T.h); RD.colOf = new Int16Array(T.w);
    for (let r = 0; r < T.h; r++) { const lat = 90 - (r + .5) / T.h * 180, y = (1 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / Math.PI) / 2 * (1 << RD.z) * 256 - RD.y0 * 256;
      RD.rowOf[r] = lat > -85 && lat < 85 && y >= 0 && y < RD.h ? y | 0 : -1; }
    for (let c = 0; c < T.w; c++) { const lon = (c + .5) / T.w * 360 - 180, x = (lon + 180) / 360 * (1 << RD.z) * 256 - RD.x0 * 256; RD.colOf[c] = x >= 0 && x < RD.w ? x | 0 : -1; }
  }

  /* ---------- the sphere: per-pixel lookup for one view (centre latitude, radius, where it sits on the canvas) ---------- */
  function build(G, k, R, cx, cy, W, H, tilt){
    // only the canvas pixels that show the sphere, at k times the canvas size
    const x0 = Math.max(0, Math.floor((cx - R) * k)), y0 = Math.max(0, Math.floor((cy - R) * k)), x1 = Math.min(Math.ceil(W * k), Math.ceil((cx + R) * k)), y1 = Math.min(Math.ceil(H * k), Math.ceil((cy + R) * k));
    const w = x1 - x0, h = y1 - y0, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const g = cv.getContext("2d"), img = g.createImageData(w, h), r = R * k, ccx = cx * k, ccy = cy * k, n = Math.min(w * h, Math.ceil(Math.PI * r * r) + 4 * (w + h));
    const idx = new Uint32Array(n), col0 = new Uint16Array(n), row = new Uint16Array(n), sl = new Float32Array(n), cl = new Float32Array(n), limb = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), nz = new Float32Array(n);
    const ct = Math.cos(tilt), st = Math.sin(tilt); let m = 0;
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const x = (x0 + px + .5 - ccx) / r, y = (ccy - y0 - py - .5) / r, q = x * x + y * y; if (q >= 1 || m >= n) continue;
      const z = Math.sqrt(1 - q), sy = y * ct + z * st, lat = Math.asin(sy), lon = Math.atan2(x, z * ct - y * st);
      idx[m] = (py * w + px) * 4; col0[m] = ((lon / (2 * Math.PI)) * T.w + T.w) % T.w | 0; row[m] = Math.min(T.h - 1, ((.5 - lat / Math.PI) * T.h) | 0);
      sl[m] = sy; cl[m] = Math.cos(lat); limb[m] = .55 + .45 * Math.pow(z, .6); nx[m] = x; ny[m] = y; nz[m] = z; m++; }
    Object.assign(G, { key: [k, R, cx, cy, W, H, tilt].join(), tilt, cv, g, img, n: m, idx, col0, row, sl, cl, limb, nx, ny, nz, x0: x0 / k, y0: y0 / k, k, cosT: new Float32Array(T.w), painted: "" });
  }
  function subSolar(d){ // where the Sun is overhead (low precision, about 0.1°)
    const n = d.getTime() / 864e5 - 10957.5, L = 280.46 + .9856474 * n, gg = 357.528 + .9856003 * n;
    const lam = (L + 1.915 * Math.sin(gg * RAD) + .02 * Math.sin(2 * gg * RAD)) * RAD, eps = 23.439 * RAD;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / RAD;
    const gmst = (280.46061837 + 360.98564736629 * n) % 360; return { lon: ((ra - gmst) % 360 + 540) % 360 - 180, dec };
  }
  function paint(G, lonC, now, withRadar, withTemp){ // fill the sphere picture for a view centred on longitude lonC
    const W = T.w, off = (((lonC + 180) / 360 * W) % W + W) % W | 0, key = off + "|" + Math.floor(now / 15000) + "|" + (withRadar ? RD.ver : 0) + "|" + (withTemp ? TT.ver : 0);
    if (G.painted === key) return; G.painted = key;
    const { n, idx, col0, row, sl, cl, limb, cosT } = G, day = T.day, night = T.night, out = G.img.data, s = subSolar(now);
    for (let c = 0; c < W; c++) cosT[c] = Math.cos(((c + .5) / W * 360 - 180 - s.lon) * RAD);
    const sd = Math.sin(s.dec), cd = Math.cos(s.dec), rp = withRadar && RD.px; if (rp) radarMaps();
    const rRow = RD.rowOf, rCol = RD.colOf, tp = withTemp && TT.px, wat = T.water;
    // the Sun's direction in view space (x right, y up, z toward the viewer), for the glint on the water
    const rel = (s.lon - lonC) * RAD, ctl = Math.cos(G.tilt || 0), stl = Math.sin(G.tilt || 0), sxv = Math.cos(s.dec) * Math.sin(rel), syw = Math.sin(s.dec), szw = Math.cos(s.dec) * Math.cos(rel);
    let hx = sxv, hy = syw * ctl - szw * stl, hz = syw * stl + szw * ctl + 1; const hn = Math.hypot(hx, hy, hz) || 1; hx /= hn; hy /= hn; hz /= hn;
    const { nx, ny, nz } = G;
    for (let k = 0; k < n; k++) {
      let c = col0[k] + off; if (c >= W) c -= W;
      const t = (row[k] * W + c) * 4, h = sl[k] * sd + cl[k] * cd * cosT[c];      // h = sine of the Sun's height there
      let m = (h + .1) * 5; m = m < 0 ? 0 : m > 1 ? 1 : m;                          // twilight band about 11° wide
      const lit = m * (.32 + .68 * (h > 0 ? Math.sqrt(h) : 0)) * limb[k], dk = (1 - m) * 1.15 * limb[k], o = idx[k];
      let r = day[t] * lit + night[t] * dk, gg = day[t + 1] * lit + night[t + 1] * dk, b = day[t + 2] * lit + night[t + 2] * dk;
      if (rp) { const ry = rRow[row[k]], rx = rCol[c]; if (ry >= 0 && rx >= 0) { const q = (ry * RD.w + rx) * 4, a = rp[q + 3] / 255 * .9;
        if (a > 0) { r = r * (1 - a) + rp[q] * a; gg = gg * (1 - a) + rp[q + 1] * a; b = b * (1 - a) + rp[q + 2] * a; } } }
      if (tp) { const q = t, a = tp[q + 3] / 255 * .78; if (a > 0) { const lum = (.62 + .38 * m) * limb[k];   // the colours stay readable on the night side, a little darker
          r = r * (1 - a) + tp[q] * lum * a; gg = gg * (1 - a) + tp[q + 1] * lum * a; b = b * (1 - a) + tp[q + 2] * lum * a; } }
      if (nx) { const wv = wat ? wat[row[k] * W + c] / 255 : 0;
        if (wv > .3 && m > 0 && nz[k] > .35) { const d = nx[k] * hx + ny[k] * hy + nz[k] * hz; if (d > .97) { const sp = Math.pow(d, 400) * wv * m * 150; r += sp; gg += sp * .95; b += sp * .85; } }   // sunglint on the oceans
        const edge = 1 - nz[k]; if (edge > .55) { const hz2 = Math.pow((edge - .55) / .45, 2) * .55 * (.25 + .75 * m); r = r * (1 - hz2) + 110 * hz2; gg = gg * (1 - hz2) + 165 * hz2; b = b * (1 - hz2) + 255 * hz2; } }   // blue haze along the limb
      out[o] = r > 255 ? 255 : r; out[o + 1] = gg > 255 ? 255 : gg; out[o + 2] = b > 255 ? 255 : b; out[o + 3] = 255; }
    G.g.putImageData(G.img, 0, 0);
  }

  /* ---------- live data ---------- */
  const cache = {};
  async function getJSON(url, ttl, hdr){ const c = cache[url]; if (c && Date.now() - c.t < ttl * 1000) return c.v;
    const r = await fetch(url, hdr ? { headers: hdr } : {}); if (!r.ok) throw new Error(r.status); const v = await r.json(); cache[url] = { t: Date.now(), v }; return v; }
  const ring0 = geo => !geo || !geo.coordinates ? null : geo.type === "MultiPolygon" ? geo.coordinates.map(p => p[0]) : [geo.coordinates[0]];
  const centre = rings => { let la = 0, lo = 0, n = 0; for (const r of rings) for (const c of r) { lo += c[0]; la += c[1]; n++; } return [la / n, lo / n]; };
  async function quakes(){ const j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson", 50);
    D.quakes = j.features.filter(f => f.geometry).map(f => ({ kind:"quake", id: f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], depth: f.geometry.coordinates[2], mag: f.properties.mag,
      place: f.properties.place || "", at: new Date(f.properties.time) })).filter(q => isFinite(q.mag)).sort((a, b) => b.mag - a.mag); }
  async function alerts(){ const j = await getJSON("https://api.weather.gov/alerts/active?status=actual&message_type=alert&severity=Extreme,Severe", 100, { Accept:"application/geo+json" });
    D.alerts = j.features.map(f => { const p = f.properties, rings = ring0(f.geometry); if (!rings) return null; const [la, lo] = centre(rings);
      return { kind:"alert", id: p.id, lat: la, lon: lo, event: p.event || "", area: String(p.areaDesc || "").split(";")[0].trim(), sev: p.severity, at: new Date(p.sent) }; }).filter(Boolean); }
  // every active NWS warning with an outline (Weather view), coloured as on the NWS warning map
  const WCOL = [[/^tornado warning/i, "#ff2020", 9], [/^hurricane warning/i, "#dc143c", 9], [/^severe thunderstorm warning/i, "#ffa500", 8], [/^flash flood warning/i, "#00d000", 7],
    [/^blizzard warning/i, "#ff4500", 7], [/^ice storm warning/i, "#c71585", 7], [/^tropical storm warning/i, "#b22222", 6], [/^winter storm warning/i, "#ff69b4", 5],
    [/^lake effect snow warning/i, "#008b8b", 5], [/^flood warning/i, "#00ff00", 4], [/^high wind warning/i, "#daa520", 4], [/^extreme cold warning|^wind chill warning/i, "#4a90ff", 4],
    [/^red flag warning/i, "#ff1493", 4], [/warning/i, "#c8c8c8", 1]];
  // most winter, flood and wind warnings are issued for forecast zones and carry no outline of their own: fetch each zone's outline once
  // (at most 40 new zones per refresh) and keep it in localStorage, since zone outlines don't change
  const ZONES = {};
  async function zoneRings(urls){ const out = []; let fetched = 0;
    for (const u of urls) { let z = ZONES[u];
      if (z === undefined) { try { const c = localStorage.getItem("el_zone_" + u); if (c) z = ZONES[u] = JSON.parse(c); } catch(e) {} }
      if (z === undefined && fetched < 40) { fetched++; try { const j = await getJSON(u, 86400, { Accept:"application/geo+json" }), r = ring0(j.geometry);
          z = ZONES[u] = r ? r.map(ring => ring.filter((c, i) => i % Math.max(1, Math.floor(ring.length / 60)) === 0).map(c => [+c[0].toFixed(3), +c[1].toFixed(3)])) : null;   // thinned to about 60 points
          try { localStorage.setItem("el_zone_" + u, JSON.stringify(z)); } catch(e) {} } catch(e) { z = undefined; } }
      if (z) out.push(...z); }
    return out.length ? out : null; }
  const MARINE = /gale|^storm warning|freezing spray|marine|hurricane force wind|small craft|hazardous seas/i;   // sea-only warnings are left off the land view
  async function warnings(){ const j = await getJSON("https://api.weather.gov/alerts/active?status=actual", 100, { Accept:"application/geo+json" });
    for (const f of j.features) if (!f.geometry && /warning/i.test(f.properties.event || "") && !MARINE.test(f.properties.event || "") && (f.properties.affectedZones || []).length)
      f.geometry = { type:"MultiPolygon", coordinates: ((await zoneRings(f.properties.affectedZones)) || []).map(r => [r]) };
    D.warnings = j.features.map(f => { const p = f.properties, rings = f.geometry && f.geometry.coordinates && f.geometry.coordinates.length ? ring0(f.geometry) : null, w = WCOL.find(x => x[0].test(p.event || ""));
      if (!rings || !w || !/warning/i.test(p.event || "") || MARINE.test(p.event || "")) return null; const [la, lo] = centre(rings);
      return { kind:"warning", id: p.id, rings, lat: la, lon: lo, event: p.event, color: w[1], rank: w[2], area: String(p.areaDesc || "").split(";")[0].trim(), at: new Date(p.sent), ends: p.ends ? new Date(p.ends) : null }; })
      .filter(Boolean).sort((a, b) => b.rank - a.rank || b.at - a.at); }
  async function storms(){ let l;
    if (window.FEEDS && FEEDS.cyclones) l = await FEEDS.cyclones();
    else { const j = await getJSON("https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/nhc/CurrentStorms.json", 600);
      l = (j.activeStorms || []).map(x => ({ name: x.name, kind: x.classification, mph: Math.round(+x.intensity * 1.15078 / 5) * 5, lat: +x.latitudeNumeric, lon: +x.longitudeNumeric })); }
    D.storms = l.filter(s => isFinite(s.lat) && isFinite(s.lon)).map(s => ({ kind:"storm", id: s.name, lat: s.lat, lon: s.lon, name: (window.FEEDS && FEEDS.cycloneTitle ? FEEDS.cycloneTitle(s) : `${s.kind} ${s.name}`), mph: s.mph })); }
  async function fires(){ // NASA FIRMS MODIS worldwide, last 24 h, confidence 50%+, merged into 1° cells so the globe draws a few hundred dots
    const r = await fetch("https://firms.modaps.eosdis.nasa.gov/data/active_fire/modis-c6.1/csv/MODIS_C6_1_Global_24h.csv"); if (!r.ok) throw 0;
    const lines = (await r.text()).trim().split(/\r?\n/), h = lines.shift().split(","), ia = h.indexOf("latitude"), io = h.indexOf("longitude"), ic = h.indexOf("confidence");
    const cells = {}; let n = 0;
    for (const ln of lines) { const v = ln.split(","), la = +v[ia], lo = +v[io]; if (!isFinite(la) || +v[ic] < 50) continue; n++;
      const key = Math.floor(la) + "," + Math.floor(lo); (cells[key] = cells[key] || { kind:"fire", lat: Math.floor(la) + .5, lon: Math.floor(lo) + .5, n: 0 }).n++; }
    D.fires = Object.values(cells); D.fireN = n; }
  async function launches(){ // shares the Launch station's cache, so the free Launch Library limit is not used twice
    const path = "upcoming/?limit=20&mode=normal&hide_recent_previous=true", k = "el_ll_" + path; let v = null;
    try { const c = JSON.parse(localStorage.getItem(k) || "null"); if (c && Date.now() - c.t < 20 * 60e3) v = c.v; } catch(e) {}
    if (!v) { try { v = await getJSON("https://ll.thespacedevs.com/2.2.0/launch/" + path, 1200); try { localStorage.setItem(k, JSON.stringify({ t: Date.now(), v })); } catch(e) {} }
      catch(e) { try { v = (JSON.parse(localStorage.getItem(k) || "null") || {}).v; } catch(e2) {} if (!v) throw e; } }
    const now = Date.now();
    D.launches = (v.results || []).map(l => { const p = l.pad || {}, c = (l.rocket && l.rocket.configuration) || {};
      return { kind:"launch", id: l.id, lat: +p.latitude, lon: +p.longitude, rocket: c.name || (l.name || "").split("|")[0].trim(), mission: ((l.mission || {}).name) || (l.name || "").split("|")[1] || "",
        place: ((p.location || {}).name) || p.name || "", net: new Date(l.net), status: (l.status || {}).abbrev || "",
        statusName: (l.status || {}).name || "", pad: p.name || "", provider: ((l.launch_service_provider || {}).name) || "", orbit: (((l.mission || {}).orbit) || {}).name || "",
        desc: ((l.mission || {}).description) || "", ws: l.window_start ? new Date(l.window_start) : null, we: l.window_end ? new Date(l.window_end) : null, webcast: !!l.webcast_live,
        family: c.family || "", country: ((p.location || {}).country_code) || "" }; })
      .filter(l => isFinite(l.lat) && isFinite(l.lon) && l.net > now - 3600e3 && l.net < now + 14 * 864e5).sort((a, b) => a.net - b.net); }
  async function aurora(){ const j = await getJSON("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", 1800);
    D.aurora = j.coordinates.filter(c => c[2] >= 10 && c[0] % 2 === 0 && c[1] % 2 === 0).map(c => [c[1], c[0] > 180 ? c[0] - 360 : c[0], c[2]]); D.auroraAt = new Date(j["Forecast Time"]);
    D.auroraAll = j.coordinates.filter(c => c[2] >= 4).map(c => [c[1], c[0] > 180 ? c[0] - 360 : c[0], c[2]]); }   // every grid point, for Night's glow
  async function volcanoes(){ // USGS: U.S. volcanoes above normal alert level (fields are read defensively; ones without a position are left off)
    const j = await getJSON("https://volcanoes.usgs.gov/hans-public/api/volcano/getElevatedVolcanoes", 600), n = (...v) => { for (const x of v) { const f = parseFloat(x); if (isFinite(f)) return f; } return NaN; };
    D.volcanoes = (Array.isArray(j) ? j : []).filter(v => v.volcano_name && v.alert_level).map(v => ({ kind:"volcano", id: v.volcano_name + "|" + v.alert_level + "|" + v.color_code,
      lat: n(v.latitude, v.lat, v.vlat), lon: n(v.longitude, v.lon, v.long, v.vlon), name: v.volcano_name, level: v.alert_level, color: v.color_code || "" })).filter(v => isFinite(v.lat) && isFinite(v.lon)); }
  function markFresh(kind, list){ // the first load fills SEEN; later loads flag what has just been registered
    const s = SEEN[kind], ids = new Set(list.map(x => x.id)); if (!s) { SEEN[kind] = ids;
      if (kind === "quake") for (const q of list) if (Date.now() - q.at < 20 * 60e3) D.fresh.push({ it: q, t: Date.now() });   // reported in the last 20 min: new at start-up too
      return; }
    for (const x of list) if (x.id && !s.has(x.id)) { s.add(x.id); D.fresh.push({ it: x, t: Date.now() }); }
    D.fresh = D.fresh.filter(f => Date.now() - f.t < 30 * 60e3).slice(-16); }
  const ISS = { rec:null };
  async function issInit(){
    if (!window.satellite) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    let t = "";   // CelesTrak sends no CORS header: read the copy the data mirror makes every 15 minutes, then CelesTrak itself
    for (const u of ["https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/celestrak/iss.tle", "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"]) { try { const r = await fetch(u); if (r.ok) { t = await r.text(); if (t.includes("1 25544")) break; } } catch(e) {} }
    const l = t.trim().split(/\r?\n/).map(s => s.trim()), i = l.findIndex(s => s.startsWith("1 25544"));
    if (i < 0) throw 0; ISS.rec = satellite.twoline2satrec(l[i], l[i + 1]); }
  function issNow(d){ if (!ISS.rec) return null; try { const pv = satellite.propagate(ISS.rec, d), gd = satellite.eciToGeodetic(pv.position, satellite.gstime(d));
    return { kind:"iss", lat: satellite.degreesLat(gd.latitude), lon: satellite.degreesLong(gd.longitude), alt: gd.height }; } catch(e) { return null; } }

  const LISTS = { quakes:"quake", alerts:"alert", storms:"storm", launches:"launch", volcanoes:"volcano", warnings:"warning" };
  const safe = (name, fn) => fn().then(() => { D.at[name] = new Date(); if (LISTS[name]) markFresh(LISTS[name], D[name]); }).catch(() => {});
  const STARTED = {};
  function startData(set){
    const every = (name, fn, s) => { if (STARTED[name]) return; STARTED[name] = 1; safe(name, fn); setInterval(() => safe(name, fn), s * 1000); };
    if (set === "temp") { every("temps", temps, 1800); set = "world"; }   // the temperature view keeps every live event on top
    if (set === "ew") { every("temps", temps, 1800); every("quakes", quakes, 60); every("alerts", alerts, 120); every("warnings", warnings, 150);
      every("storms", storms, 600); every("volcanoes", volcanoes, 600); every("fires", fires, 3600); return; }
    if (set === "night") { every("aurora", aurora, 600); return; }
    if (set === "iss") { every("iss", issInit, 6 * 3600); return; }
    if (set === "sky") { every("launches", launches, 900); every("iss", issInit, 6 * 3600); return; }   // Launch & Sky: launches, the ISS, and the sky drawn in the page   // the close-up needs only the orbit
    if (set === "weather") { every("warnings", warnings, 100); every("radar", radar, 300); every("storms", storms, 600); return; }
    every("storms", storms, 600); every("launches", launches, 600); every("aurora", aurora, 600); every("volcanoes", volcanoes, 600);
    every("quakes", quakes, 60);      // USGS updates the feed every minute
    every("alerts", alerts, 120); every("fires", fires, 3600); every("iss", issInit, 6 * 3600); }

  /* ---------- words ---------- */
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const tminus = d => { let s = Math.round((d - Date.now()) / 1000); const sign = s < 0 ? "T+" : "T−"; s = Math.abs(s);
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${sign}${h >= 24 ? Math.floor(h / 24) + "d " + (h % 24) + "h" : String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(x).padStart(2, "0")}`; };
  const hm = d => d.toISOString().slice(11, 16) + " UTC";
  function describe(x){
    if (x.kind === "quake") return Object.assign({}, x, { title: `M${x.mag.toFixed(1)} earthquake`, sub: `${x.place} · ${ago(x.at)} · USGS` });
    if (x.kind === "alert") return Object.assign({}, x, { title: x.event, sub: `${x.area} · National Weather Service` });
    if (x.kind === "warning") return Object.assign({}, x, { title: x.event, sub: `${x.area} · issued ${hm(x.at)}${x.ends ? " · until " + hm(x.ends) : ""} · NWS` });
    if (x.kind === "storm") return Object.assign({}, x, { title: x.name, sub: `${isFinite(x.mph) ? x.mph + " mph winds · " : ""}NOAA National Hurricane Center` });
    if (x.kind === "volcano") return Object.assign({}, x, { title: `${x.name}: ${x.level}`, sub: `${x.color ? "Aviation code " + x.color + " · " : ""}USGS Volcano Hazards Program` });
    if (x.kind === "launch") return Object.assign({}, x, { title: `${x.rocket} launch`, sub: `${x.mission ? x.mission + " · " : ""}${x.place} · Launch Library 2` });
    return x; }
  function freshStop(kinds){ for (const f of D.fresh.slice().reverse()) if (!f.toured && kinds.includes(f.it.kind)) { f.toured = true; return [Object.assign(describe(f.it), { isNew: true })]; } return null; }
  function tempStops(){ const out = [], f = c => `${Math.round(c)} °C · ${Math.round(c * 9 / 5 + 32)} °F`, ll = p => `${Math.abs(p.lat)}° ${p.lat >= 0 ? "N" : "S"}, ${Math.abs(p.lon)}° ${p.lon >= 0 ? "E" : "W"}`;
    if (TT.lo) out.push({ kind:"temp", lat: TT.lo.lat, lon: TT.lo.lon, title: `Coldest on land: ${f(TT.lo.c)}`, sub: `${ll(TT.lo)} · NOAA GFS model, ${hm(TT.at)}` });
    if (TT.hi) out.push({ kind:"temp", lat: TT.hi.lat, lon: TT.hi.lon, title: `Hottest on land: ${f(TT.hi.c)}`, sub: `${ll(TT.hi)} · NOAA GFS model, ${hm(TT.at)}` });
    return out; }
  function worldStops(now){
    const out = [], iss = issNow(now);
    if (iss) out.push(Object.assign(iss, { title:"International Space Station", sub: `${Math.round(iss.alt)} km up · position computed from the CelesTrak orbit` }));
    for (const s of D.storms.slice(0, 3)) out.push(describe(s));
    for (const q of D.quakes.filter(q => q.mag >= 4.5).slice(0, 4)) out.push(describe(q));
    for (const v of D.volcanoes.slice(0, 2)) out.push(describe(v));
    const seen = new Set(); for (const a of D.alerts) { if (seen.has(a.event) || seen.size >= 3) continue; seen.add(a.event);
      const n = D.alerts.filter(x => x.event === a.event).length; out.push(Object.assign(describe(a), { sub: `${a.area}${n > 1 ? ` and ${n - 1} more` : ""} · National Weather Service` })); }
    const l = D.launches[0]; if (l) out.push(describe(l));
    return out;
  }
  function weatherStops(){ // the newest warning of each kind, strongest kinds first
    const out = [], seen = new Set();
    for (const w of D.warnings) { if (seen.has(w.event) || out.length >= 6) continue; seen.add(w.event); out.push(describe(w)); }
    for (const s of D.storms) out.push(describe(s));
    return out;
  }

  /* ---------- presets ---------- */
  const PRESETS = {
    world:   { tilt: 14, kinds:["quake", "alert", "storm", "launch", "volcano"], stops: worldStops, layers:"world", title:"Live events on Earth", turn:true },
    weather: { tilt: 38, lon: -96, kinds:["warning", "storm"], stops: weatherStops, layers:"weather", title:"U.S. weather right now", turn:false, radar:true,
               geo: (W, H, portrait, vis) => portrait ? { R: vis * 1.05, cx: W / 2, cy: H * .58 } : { R: 1250, cx: 880, cy: 610 } },
    iss:     { tilt: 20, kinds:[], stops: () => [], layers:"iss", title:"International Space Station", turn:false, follow:"iss",
               geo: (W, H, portrait, vis, own) => portrait ? { R: vis * .6, cx: W / 2, cy: H * .52 } : { R: 640, cx: 760, cy: own ? 560 : 600 } },
    temp:    { tilt: 14, kinds:["quake", "alert", "storm", "launch", "volcano"], stops: tempStops, layers:"temp", title:"Air temperature", turn:true },
    night:   { tilt: 30, kinds:[], stops: () => [], layers:"night", title:"The night side of Earth", turn:false, follow:"midnight",   // calm: no events, no tour
               geo: (W, H, portrait, vis, own) => portrait ? { R: vis * .44, cx: W / 2, cy: H * .5 } : { R: 470, cx: 760, cy: own ? 545 : 580 } }
  };

  /* ---------- drawing one frame ---------- */
  function bgFor(W, H, cx, cy, R){ const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#02040a"; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // fixed star field
    for (let i = 0; i < 420; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * .5 + .1; g.fillStyle = `rgba(220,230,255,${a})`; g.fillRect(x, y, rnd() < .1 ? 2 : 1, rnd() < .1 ? 2 : 1); }
    const glow = g.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.12); glow.addColorStop(0, "rgba(110,170,255,.45)"); glow.addColorStop(1, "rgba(110,170,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 1.13, 0, 2 * Math.PI); g.fill(); return c; }
  /* while the globe is on screen the station's side cards step aside (body.globeOn, earthlight.css): the globe is the picture */
  const LAY = { on:0 };
  setInterval(() => { if (LAY.on && Date.now() - LAY.on > 1500) { LAY.on = 0; document.body.classList.remove("globeOn"); } }, 500);
  const DWELL = 9000, MOVE = 1800;

  function makeView(o){
    const P = PRESETS[o.preset || "world"], S = { G:{}, lon: P.lon != null ? P.lon : -40, from:0, to:0, t0:0, stop:-1, stopAt:0, list:[], bg:null, bgKey:"" };
    S.from = S.to = S.lon; let tilt = P.tilt * RAD, ct = Math.cos(tilt), st = Math.sin(tilt);
    const proj = (lat, lon, cx, cy, R) => { const rel = (lon - S.lon) * RAD, la = lat * RAD, x = Math.cos(la) * Math.sin(rel), yv = Math.sin(la), zv = Math.cos(la) * Math.cos(rel);
      return { x: cx + x * R, y: cy - (yv * ct - zv * st) * R, z: yv * st + zv * ct }; };
    return function draw(g, W, H, own){   // own: the globe has the screen to itself (overlay); otherwise the station header, footer and ticker stay
      if (!T.day) { loadTex().catch(() => {}); return false; }
      const now = new Date(), ms = performance.now(), portrait = document.body.classList.contains("portrait");
      const cw = g.canvas.clientWidth || W, ch = g.canvas.clientHeight || H, vis = Math.min(W, H * cw / ch);
      if (P.follow === "iss") { if (!STARTED.iss) startData("iss"); const p = issNow(now);   // the view rides along under the station
        if (p) { S.lon = p.lon; const want = Math.max(-40, Math.min(40, Math.round(p.lat / 5) * 5)) * RAD; if (Math.abs(want - tilt) > 1e-6) { tilt = want; ct = Math.cos(tilt); st = Math.sin(tilt); } } }
      if (P.follow === "midnight") { if (!STARTED.aurora) startData("night");   // centred on local midnight, which moves west 15° an hour; on the website it also sways slowly
        S.lon = subSolar(now).lon + 180 + (LITE ? 0 : 12 * Math.sin(ms / 40000)); const n = now.getUTCMonth(), want = (n >= 3 && n <= 8 ? -1 : 1) * Math.abs(P.tilt) * RAD;   // the hemisphere in its long nights
        if (Math.abs(want - tilt) > 1e-6) { tilt = want; ct = Math.cos(tilt); st = Math.sin(tilt); } }
      const geo = o.pip ? { R: W * .44, cx: W / 2, cy: H / 2 } : P.geo ? P.geo(W, H, portrait, vis, own) : portrait ? { R: vis * .37, cx: W / 2, cy: H * .5 } : own ? { R: 450, cx: 720, cy: 545 } : { R: 385, cx: 720, cy: 575 };
      const { R, cx, cy } = geo, G = S.G, k = R * (W / vis) > 560 ? .5 : LITE ? .62 : .8;   // a big globe is already past the texture's detail: fewer pixels, same picture
      if (!o.pip) { LAY.on = Date.now(); document.body.classList.add("globeOn"); }
      if (G.key !== [k, R, cx, cy, W, H, tilt].join()) build(G, k, R, cx, cy, W, H, tilt);
      if (!S.bg || S.bgKey !== [W, H, cx, cy, R].join()) { S.bg = bgFor(W, H, cx, cy, R); S.bgKey = [W, H, cx, cy, R].join(); }
      // the tour: what the globe turns to (or, on a fixed view, points at), one event at a time; something just registered goes first
      if (S.stop < 0 || ms - S.stopAt > DWELL) { const was = S.list[S.stop], fr = freshStop(P.kinds);
        if (fr) { S.list = fr; S.stop = 0; } else { S.list = P.stops(now); S.stop = S.list.length ? ((was && was.isNew ? -1 : S.stop) + 1) % S.list.length : -1; }
        S.stopAt = ms; const s = S.list[S.stop]; if (P.turn) { S.from = S.lon; const tgt = s ? s.lon : S.lon + 40, d = ((tgt - S.lon) % 360 + 540) % 360 - 180; S.to = S.lon + d; S.t0 = ms; } }
      const kk = P.turn ? Math.min(1, (ms - S.t0) / MOVE) : 1, e = kk < .5 ? 2 * kk * kk : 1 - Math.pow(-2 * kk + 2, 2) / 2; if (P.turn) S.lon = S.from + (S.to - S.from) * e;
      if (P.turn && kk >= 1 && !LITE) S.lon = S.to + (ms - S.t0 - MOVE) / 1000 * .6;   // website: keeps turning slowly while it rests on an event
      if (P.radar) radarFrame(ms);
      paint(G, S.lon, now, P.radar, P.layers === "temp");
      g.drawImage(S.bg, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(G.cv, G.x0, G.y0, G.cv.width / G.k, G.cv.height / G.k);
      const dot = (p, rad, fill) => { g.beginPath(); g.arc(p.x, p.y, rad, 0, 2 * Math.PI); g.fillStyle = fill; g.fill(); };
      const pulse = LITE ? .5 : (ms % 1600) / 1600, onScreen = p => p.z > .05 && p.x > -50 && p.x < W + 50 && p.y > -50 && p.y < H + 50;
      if (P.layers === "temp") for (const [p0, col] of [[TT.lo, "rgb(160,120,255)"], [TT.hi, "rgb(255,80,60)"]]) { if (!p0) continue; const p = proj(p0.lat, p0.lon, cx, cy, R); if (p.z <= .05) continue;
        g.beginPath(); g.arc(p.x, p.y, 7, 0, 2 * Math.PI); g.fillStyle = col; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke(); if (!LITE) { const ph = (ms % 2000) / 2000; g.beginPath(); g.arc(p.x, p.y, 10 + ph * 24, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,255,255,${.7 * (1 - ph)})`; g.stroke(); } }
      if (P.layers === "night") nightLayer(g, now, proj, cx, cy, R, W, H, portrait, own, ms);
      if (P.layers === "iss") issLayer(g, now, proj, cx, cy, R, W, H, portrait || !!o.pip, own);
      if (P.layers === "world" || P.layers === "temp") {
        for (const a of D.aurora) { const p = proj(a[0], a[1], cx, cy, R); if (p.z > .05) { g.fillStyle = `rgba(61,255,154,${Math.min(.5, a[2] / 120) * p.z})`; g.fillRect(p.x - 3, p.y - 3, 6, 6); } }
        for (const f of D.fires) { const p = proj(f.lat, f.lon, cx, cy, R); if (p.z > .05) dot(p, Math.min(6, 1.6 + Math.sqrt(f.n) * .6), "rgba(255,154,46,.8)"); }
        for (const a of D.alerts) { const p = proj(a.lat, a.lon, cx, cy, R); if (p.z > .05) { g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 4); g.fillStyle = a.sev === "Extreme" ? "#ff4fd8" : COL.alert; g.fillRect(-3.5, -3.5, 7, 7); g.restore(); } }
        for (const q of D.quakes) { const p = proj(q.lat, q.lon, cx, cy, R); if (p.z <= .05) continue; const rad = Math.max(2.5, (q.mag - 2) * 3.2);
          dot(p, rad, "rgba(255,106,61,.85)"); if (q.mag >= (LITE ? 4.5 : 3)) { g.beginPath(); g.arc(p.x, p.y, rad + 4 + pulse * 10, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,106,61,${.7 - pulse * .5})`; g.lineWidth = 2; g.stroke(); } }
        for (const v of D.volcanoes) { const p = proj(v.lat, v.lon, cx, cy, R); if (p.z <= .05) continue; g.beginPath(); g.moveTo(p.x, p.y - 9); g.lineTo(p.x + 8, p.y + 6); g.lineTo(p.x - 8, p.y + 6); g.closePath();
          g.fillStyle = /warning/i.test(v.level) ? "#ff3b3b" : /watch/i.test(v.level) ? "#ff8c1a" : "#ffd23f"; g.fill(); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); }
        for (const l of D.launches) { const p = proj(l.lat, l.lon, cx, cy, R); if (p.z <= .05) continue; g.beginPath(); g.moveTo(p.x, p.y - 10); g.lineTo(p.x + 6, p.y + 6); g.lineTo(p.x - 6, p.y + 6); g.closePath(); g.fillStyle = COL.launch; g.fill(); }
      } else {   // weather: every warning outline, the strongest drawn last (on top)
        for (let i = D.warnings.length - 1; i >= 0; i--) { const w = D.warnings[i]; g.beginPath(); let any = false;
          for (const r of w.rings) { let first = true; for (const c of r) { const p = proj(c[1], c[0], cx, cy, R); if (p.z <= 0) { first = true; continue; } any = true;
            if (first) { g.moveTo(p.x, p.y); first = false; } else g.lineTo(p.x, p.y); } g.closePath(); }
          if (!any) continue; const br = LITE ? 0 : Math.sin(ms / 700 + i) * .5 + .5;   // website: the outlines breathe
          g.fillStyle = w.color + (LITE ? "2a" : Math.round(28 + br * (w.rank >= 7 ? 60 : 24)).toString(16).padStart(2, "0")); g.fill(); g.strokeStyle = w.color; g.lineWidth = (w.rank >= 7 ? 2.5 : 1.5) + br * (LITE ? 0 : 1.5); g.stroke(); }
      }
      for (const s of D.storms) { const p = proj(s.lat, s.lon, cx, cy, R); if (!onScreen(p)) continue; g.save(); g.translate(p.x, p.y); g.rotate(-ms / 900);
        g.strokeStyle = COL.storm; g.lineWidth = 3; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(0, 0, 11, i * Math.PI, i * Math.PI + 2.2); g.stroke(); } g.restore(); dot(p, 4, COL.storm); }
      for (const f of D.fresh) { const age = (Date.now() - f.t) / 1000; if (age > 600 || !P.kinds.includes(f.it.kind)) continue; const p = proj(f.it.lat, f.it.lon, cx, cy, R); if (!onScreen(p)) continue;   // just registered: rings for 10 minutes
        for (let i = 0; i < 2; i++) { const ph = ((ms / 2000) + i / 2) % 1; g.beginPath(); g.arc(p.x, p.y, 8 + ph * 46, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,255,255,${.85 * (1 - ph)})`; g.lineWidth = 3; g.stroke(); }
        g.font = `800 18px ${FONT}`; g.textAlign = "center"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 6; g.fillText("NEW", p.x, p.y - 30); g.shadowBlur = 0; }
      const iss = P.layers === "world" || P.layers === "temp" ? issNow(now) : null;
      if (iss) { const p = proj(iss.lat, iss.lon, cx, cy, R); if (p.z > .05) { dot(p, 6, "#fff"); g.beginPath(); g.arc(p.x, p.y, 12, 0, 2 * Math.PI); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 2; g.stroke(); } }
      // the event in focus: a ring and a label next to it
      const s = S.list[S.stop];
      if (s && kk >= 1) { const live = s.kind === "iss" ? iss || s : s, p = proj(live.lat, live.lon, cx, cy, R);
        if (onScreen(p)) { g.beginPath(); g.arc(p.x, p.y, 26, 0, 2 * Math.PI); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2.5; g.stroke();
          const title = (s.isNew ? "NEW · " : "") + (s.kind === "launch" ? `${s.rocket} launch ${tminus(s.net)}` : s.title), sub = s.sub;
          const f1 = `700 ${portrait ? 40 : 34}px ${FONT}`, f2 = `500 ${portrait ? 26 : 22}px ${FONT}`; g.font = f1; let w = g.measureText(title).width; g.font = f2; w = Math.max(w, g.measureText(sub).width);
          const maxX = P.layers === "world" || P.layers === "temp" ? 1230 : 1440, left = p.x + 40 + w > maxX && p.x - 40 - 30 > maxX - p.x - 40;
          let tx = left ? p.x - 40 : p.x + 40, room = left ? p.x - 70 : maxX - tx, ly = p.y;
          if (portrait) { tx = W / 2; room = vis - 60; ly = P.layers === "world" ? cy - R - 52 : H * .3; }   // phones: the label sits above, centred
          const fit = (t, f) => { g.font = f; if (g.measureText(t).width <= room) return t; while (t.length > 4 && g.measureText(t + "…").width > room) t = t.slice(0, -1); return t + "…"; };
          g.textAlign = portrait ? "center" : left ? "right" : "left"; g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 10;
          g.fillStyle = s.isNew ? "#ffe27a" : "#fff"; g.fillText(fit(title, f1), tx, ly - 4);
          g.fillStyle = "rgba(225,235,255,.9)"; g.fillText(fit(sub, f2), tx, ly + 32); g.shadowBlur = 0; } }
      if (!portrait && P.layers === "temp") sideTemp(g, W, H, now, own, P);
      else if (!portrait && P.layers !== "iss" && P.layers !== "night") (P.layers === "world" ? sideWorld : sideWeather)(g, W, H, now, own, P);
      return true;
    };
  }
  const NL = {};
  /* Night: the aurora oval as NOAA forecasts it, a soft glow; one quiet panel */
  function nightLayer(g, now, proj, cx, cy, R, W, H, portrait, own, ms){
    // drawn small and scaled up, so the forecast grid becomes a soft glow instead of rows of dots
    const q = 8, A = NL.c || (NL.c = document.createElement("canvas")); if (A.width !== Math.ceil(W / q)) { A.width = Math.ceil(W / q); A.height = Math.ceil(H / q); }
    const a2 = A.getContext("2d"), br = LITE ? 1 : .8 + .2 * Math.sin(ms / 3000); a2.clearRect(0, 0, A.width, A.height); a2.globalCompositeOperation = "lighter";
    for (const a of D.auroraAll || D.aurora) { const p = proj(a[0], a[1], cx, cy, R); if (p.z <= .05) continue; const v = Math.min(1, a[2] / 50) * Math.sqrt(p.z) * br;
      if (v < .02) continue; a2.fillStyle = `rgba(61,255,154,${(.16 * v).toFixed(3)})`; a2.beginPath(); a2.arc(p.x / q, p.y / q, 1.2, 0, 2 * Math.PI); a2.fill(); }
    g.save(); g.globalCompositeOperation = "lighter"; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(A, 0, 0, W, H);
    g.restore(); if (portrait) return;
    const lon = ((subSolar(now).lon + 360) % 360) - 180, x = 1440, y0 = own ? 200 : 300, nh = D.aurora.filter(a => a[0] > 0), sh = D.aurora.filter(a => a[0] < 0);
    const top = l => l.reduce((m, a) => Math.max(m, a[2]), 0);
    head(g, x, y0, now, "Night side now"); let y = y0 + 110;
    const row = (k, v) => { g.font = `600 20px ${FONT}`; g.fillStyle = "rgba(190,205,235,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 34px ${FONT}`; g.fillStyle = "#fff"; g.fillText(v, x, y + 40); y += 84; };
    row("Midnight now at", `${Math.abs(lon).toFixed(0)}° ${lon >= 0 ? "E" : "W"} longitude`);
    if (D.aurora.length) { row("Aurora chance, north", `up to ${top(nh)}%`); row("Aurora chance, south", `up to ${top(sh)}%`); }
    g.font = `400 18px ${FONT}`; g.fillStyle = "rgba(190,205,235,.7)";
    g.fillText(D.auroraAt ? `Green: NOAA SWPC OVATION forecast for ${hm(D.auroraAt)}` : "Aurora: NOAA SWPC OVATION", x, y + 6);
    g.fillText("Lights: NASA Earth at Night", x, y + 32); g.shadowBlur = 0;
  }
  /* ISS close-up: the ground track 45 minutes back (solid) and ahead (dotted), the station, and its numbers, all computed from the orbit */
  const TR = { at:0, back:[], ahead:[] };
  function issLayer(g, now, proj, cx, cy, R, W, H, portrait, own){
    const p = issNow(now); if (!p) return;
    if (Date.now() - TR.at > 20000) { TR.at = Date.now(); TR.back = []; TR.ahead = [];
      for (let m = -45; m <= 45; m++) { const q = issNow(new Date(now.getTime() + m * 60000)); if (q) (m <= 0 ? TR.back : TR.ahead).push(q); } }
    const line = (pts, dash, color) => { g.beginPath(); let first = true; for (const q of pts) { const s = proj(q.lat, q.lon, cx, cy, R); if (s.z <= 0) { first = true; continue; }
        if (first) { g.moveTo(s.x, s.y); first = false; } else g.lineTo(s.x, s.y); } g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = 3; g.stroke(); g.setLineDash([]); };
    const ms = performance.now(); line(TR.back, [], "rgba(255,214,120,.9)"); g.lineDashOffset = LITE ? 0 : -ms / 40; line(TR.ahead, [8, 10], "rgba(255,255,255,.75)"); g.lineDashOffset = 0;
    const s = proj(p.lat, p.lon, cx, cy, R); g.beginPath(); g.arc(s.x, s.y, 9, 0, 2 * Math.PI); g.fillStyle = "#fff"; g.fill();
    g.beginPath(); g.arc(s.x, s.y, 22, 0, 2 * Math.PI); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 2.5; g.stroke();
    if (!LITE) for (let i = 0; i < 2; i++) { const ph = ((ms / 1800) + i / 2) % 1; g.beginPath(); g.arc(s.x, s.y, 14 + ph * 40, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,255,255,${.6 * (1 - ph)})`; g.lineWidth = 2; g.stroke(); }
    const q = issNow(new Date(now.getTime() + 60000)), kmh = q ? Math.round(gc(p.lat, p.lon, q.lat, q.lon) * (6371 + p.alt) / 6371 * 60) : NaN;
    const sun = subSolar(now), h = Math.sin(p.lat * RAD) * Math.sin(sun.dec) + Math.cos(p.lat * RAD) * Math.cos(sun.dec) * Math.cos((p.lon - sun.lon) * RAD);
    const lit = h > -Math.sqrt(1 - Math.pow(6371 / (6371 + p.alt), 2));   // the station sees the Sun until Earth's shadow covers it, a little after sunset below
    const over = (window.ISS && ISS.over) || (window.ISSMOD && ISSMOD.S && ISSMOD.S.over && ISSMOD.S.over.long) || "";
    if (portrait) return;
    const x = 1440, y0 = own ? 170 : 290; head(g, x, y0, now, "Space Station now");
    let y = y0 + 110; const row = (k, v) => { g.font = `600 20px ${FONT}`; g.fillStyle = "rgba(190,205,235,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 36px ${FONT}`; g.fillStyle = "#fff"; g.fillText(v, x, y + 40); y += 84; };
    if (over) row("Over", over.replace(/^over /i, "").slice(0, 26));
    row("Position", `${Math.abs(p.lat).toFixed(1)}° ${p.lat >= 0 ? "N" : "S"}, ${Math.abs(p.lon).toFixed(1)}° ${p.lon >= 0 ? "E" : "W"}`);
    row("Altitude", `${Math.round(p.alt)} km`); if (isFinite(kmh)) row("Speed", `${kmh.toLocaleString("en-US")} km/h`);
    row("Station", lit ? "In sunlight" : "In Earth's shadow");
    g.font = `400 18px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText("Solid: last 45 min · dotted: next 45 min", x, y + 4); g.fillText("Computed from the CelesTrak orbit", x, y + 28); g.shadowBlur = 0; }
  const gc = (a, b, c, d) => { const x = Math.sin((c - a) * RAD / 2) ** 2 + Math.cos(a * RAD) * Math.cos(c * RAD) * Math.sin((d - b) * RAD / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(x)); };
  function head(g, x, y0, now, title){ g.textAlign = "left"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 8;
    g.font = `800 50px ${FONT}`; g.fillStyle = "#fff"; g.fillText(title, x, y0);
    g.font = `500 26px ${FONT}`; g.fillStyle = "rgba(210,222,245,.85)"; g.fillText(`${now.toISOString().slice(11, 16)} UTC · ${now.toUTCString().slice(0, 11)}`, x, y0 + 44); }
  function rows(g, x, y, list, big){ for (const [color, text, src] of list) { g.fillStyle = color; g.beginPath(); g.arc(x + 12, y - 9, 10, 0, 2 * Math.PI); g.fill();
      g.font = `600 ${big ? 28 : 25}px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(text, x + 38, y); g.font = `400 ${big ? 20 : 18}px ${FONT}`; g.fillStyle = "rgba(190,205,235,.75)"; g.fillText(src, x + 38, y + 25); y += big ? 72 : 64; } return y; }
  function justIn(g, x, y, kinds, max){ const fr = D.fresh.filter(f => kinds.includes(f.it.kind)).slice(-3).reverse(); if (!fr.length) return y;
    y += 4; g.font = `700 22px ${FONT}`; g.fillStyle = "#ffe27a"; g.fillText("JUST REGISTERED", x, y);
    for (const f of fr) { const d = describe(f.it); y += 34; g.font = `600 24px ${FONT}`; g.fillStyle = "#eef3ff";
      g.fillText(`${d.title} · ${Math.max(0, Math.round((Date.now() - f.t) / 60000))} min ago`.slice(0, max || 48), x, y); } return y + 30; }
  function sideTemp(g, W, H, now, own, P){ // colour key: °C and °F, coldest and hottest, the model time
    const x = 1300, y0 = own ? 170 : 290; head(g, x, y0, now, P.title); let y = y0 + 100; const bw = 480, bh = 26;
    const gr = g.createLinearGradient(x, 0, x + bw, 0); for (const [c, col] of TSTOPS) gr.addColorStop((c + 40) / 90, `rgb(${col.join(",")})`);
    g.fillStyle = gr; g.fillRect(x, y, bw, bh); g.font = `600 18px ${FONT}`; g.fillStyle = "rgba(225,235,255,.9)"; g.textAlign = "center";
    for (const c of [-40, -20, 0, 20, 40]) { const xx = x + (c + 40) / 90 * bw; g.fillText(`${c}°C`, xx, y + bh + 24); g.fillStyle = "rgba(190,205,235,.7)"; g.fillText(`${Math.round(c * 9 / 5 + 32)}°F`, xx, y + bh + 46); g.fillStyle = "rgba(225,235,255,.9)"; }
    g.textAlign = "left"; y += bh + 100;
    const row = (k, p, col) => { if (!p) return; g.fillStyle = col; g.beginPath(); g.arc(x + 12, y - 9, 10, 0, 2 * Math.PI); g.fill(); g.font = `600 20px ${FONT}`; g.fillStyle = "rgba(190,205,235,.85)"; g.fillText(k.toUpperCase(), x + 34, y - 2);
      g.font = `700 34px ${FONT}`; g.fillStyle = "#fff"; g.fillText(`${Math.round(p.c)} °C · ${Math.round(p.c * 9 / 5 + 32)} °F`, x + 34, y + 38); y += 90; };
    row("Coldest on land", TT.lo, "rgb(110,40,160)"); row("Hottest on land", TT.hi, "rgb(220,40,40)");
    g.font = `400 18px ${FONT}`; g.fillStyle = "rgba(190,205,235,.7)";
    g.fillText(TT.at ? `Air temperature 2 m above ground · NOAA GFS model for ${hm(TT.at)}` : "Loading NOAA GFS model temperatures", x, y); g.fillText("Coldest and hottest: model grid points, 1° apart", x, y + 26); g.shadowBlur = 0; }
  function sideWorld(g, W, H, now, own, P){ // the key on the right: what each mark is, how many there are, and where it comes from
    const x = 1260, y0 = own ? 170 : 290; head(g, x, y0, now, P.title);
    let y = rows(g, x, y0 + 110, [
      [COL.quake, `${D.quakes.length} earthquakes M2.5+, last 24 h`, "USGS", D.at.quakes],
      [COL.alert, `${D.alerts.length} severe or extreme U.S. weather alerts`, "NWS", D.at.alerts],
      [COL.storm, D.storms.length ? `${D.storms.length} active tropical cyclone${D.storms.length > 1 ? "s" : ""}` : "No active tropical cyclones", "NOAA NHC · Atlantic, East and Central Pacific", D.at.storms],
      [COL.volcano, `${D.volcanoes.length} U.S. volcanoes above normal`, "USGS Volcano Hazards Program", D.at.volcanoes && D.volcanoes.length ? D.at.volcanoes : null],
      [COL.fire, `${D.fireN.toLocaleString("en-US")} satellite fire detections, last 24 h`, "NASA FIRMS", D.at.fires],
      [COL.launch, `${D.launches.length} rocket launches in the next 7 days`, "Launch Library 2", D.at.launches],
      [COL.aurora, "Aurora forecast, next 30–90 min", "NOAA SWPC", D.at.aurora],
      [COL.iss, "International Space Station", "CelesTrak", D.at.iss]].filter(r => r[3]), true);
    y = justIn(g, x, y, P.kinds);
    const l = D.launches[0]; if (l) { y += 10; g.font = `600 22px ${FONT}`; g.fillStyle = "rgba(190,205,235,.85)"; g.fillText("NEXT LAUNCH", x, y);
      g.font = `800 44px ${FONT}`; g.fillStyle = COL.launch; g.fillText(tminus(l.net), x, y + 50);
      g.font = `500 24px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(`${l.rocket}${l.mission ? " · " + l.mission : ""}`.slice(0, 44), x, y + 84); }
    if (own) { g.font = `400 18px ${FONT}`; g.fillStyle = "rgba(180,195,225,.6)"; g.fillText("Globe: NASA Blue Marble and Earth at Night (public domain) · day and night computed in this page", 80, H - 70); }
    g.shadowBlur = 0;
  }
  function sideWeather(g, W, H, now, own, P){ // counts of each kind of warning now in effect, strongest kinds first
    const x = 1470, y0 = own ? 170 : 290; head(g, x, y0, now, "U.S. weather now");
    const by = {}; for (const w of D.warnings) (by[w.event] = by[w.event] || { n: 0, color: w.color, rank: w.rank }).n++;
    const cut = t => t.length > 30 ? t.slice(0, 29) + "…" : t;
    const list = Object.entries(by).sort((a, b) => b[1].rank - a[1].rank || b[1].n - a[1].n).slice(0, 7).map(([ev, v]) => [v.color, cut(`${v.n} ${ev.replace(/ Warning$/, "")}`), `warning${v.n > 1 ? "s" : ""} · National Weather Service`]);
    if (!list.length && D.at.warnings) list.push(["#c8c8c8", "No active NWS warnings", "National Weather Service"]);
    if (D.at.radar) list.push([COL.radar, "Radar", `NEXRAD mosaic ${hm(RD.at)} · IEM`]);
    if (D.storms.length) list.push([COL.storm, `${D.storms.length} tropical cyclone${D.storms.length > 1 ? "s" : ""}`, "NOAA NHC"]);
    justIn(g, x, rows(g, x, y0 + 110, list), P.kinds, 30); g.shadowBlur = 0;
  }

  /* ================= Earth Watch: the 24-hour news desk view ================= */
  const EWC = { launch:"#ffb347", lineup:"#ffb347", shower:"#9fc4ff", iss:"#7fe3ff", moon:"#e9ecf5", eclipse:"#ffd27f", quake:"#ff6a3d", flood:"#2fd06a", volcano:"#ff3b3b", fire:"#ff9a2e", storm:"#e8f2ff", alert:"#ffd23f", hot:"#ff4a3a", cold:"#a07aff", world:"#7fd0ff" };
  const KIND = { launch:"NEXT LAUNCH", lineup:"LAUNCH SCHEDULE", shower:"METEOR SHOWER", iss:"SPACE STATION NOW", moon:"THE MOON TONIGHT", eclipse:"NEXT ECLIPSE", quake:"EARTHQUAKE", flood:"FLOOD", volcano:"VOLCANO", fire:"FIRES SEEN FROM SPACE", storm:"TROPICAL CYCLONE", alert:"SEVERE WEATHER", hot:"HOTTEST ON LAND RIGHT NOW", cold:"COLDEST ON LAND RIGHT NOW", world:"EARTH RIGHT NOW" };
  const fmtC = c => `${Math.round(c)} °C · ${Math.round(c * 9 / 5 + 32)} °F`;
  const llTxt = (la, lo) => `${Math.abs(la).toFixed(1)}° ${la >= 0 ? "N" : "S"}, ${Math.abs(lo).toFixed(1)}° ${lo >= 0 ? "E" : "W"}`;
  const local = d => new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: (window.EL && EL.TZ) || "America/New_York", timeZoneName:"short" }).format(d);
  const floods = () => D.warnings.filter(w => /flood/i.test(w.event));
  function volcMeaning(level){ return /warning/i.test(level) ? "USGS Warning: a hazardous eruption is imminent, underway or suspected."
      : /watch/i.test(level) ? "USGS Watch: heightened or escalating unrest, or a minor eruption with limited hazards."
      : "USGS Advisory: the volcano shows signs of unrest above its usual background level."; }
  let SKYO = {};
  function ewStops(){ // Launch & Sky running order: the next launches, each on its pad; the launch schedule; the ISS; the next meteor shower; the Moon; the next eclipse
    const out = [], now = Date.now(), L = D.launches.filter(l => l.net > now - 1800e3);
    const fmtD = d => d.toLocaleString("en-US", { weekday:"short", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZone: (window.EL && EL.TZ) || "America/New_York", timeZoneName:"short" });
    L.slice(0, 4).forEach((l, i) => out.push({ kind:"launch", lat:l.lat, lon:l.lon, it:l, zoom: 2300, label: i ? "COMING UP" : "NEXT LAUNCH",
      title: l.rocket, place: `${l.mission ? l.mission + " · " : ""}${l.provider || l.place}`,
      rows:[["Countdown", () => tminus(l.net) + (l.status === "Go" ? " · GO for launch" : l.statusName ? " · " + l.statusName : "")], ["Liftoff (NET)", fmtD(l.net)],
            ["Pad", `${l.pad}${l.place ? ", " + l.place.split(",")[0] : ""}`], ["Orbit", l.orbit || "not given"]],
      means: l.desc ? l.desc.replace(/\s+/g, " ").slice(0, 260) : "", src:"Launch Library 2 (The Space Devs) · NET: no earlier than" }));
    if (L.length > 1) out.push({ kind:"lineup", lat: 28.5, lon: -80.6, zoom: 0, noSat:true, title:`${L.length} launches in the next 14 days`, place:"Every orbital launch attempt worldwide",
      rows: L.slice(0, 5).map(l => [`${l.rocket} · ${(l.place || "").split(",")[0]}`, () => tminus(l.net) + " · " + fmtD(l.net).replace(/^\w+, /, "")]), src:"Launch Library 2 (The Space Devs)" });
    const iss = issNow(new Date()); if (iss) out.push({ kind:"iss", lat: iss.lat, lon: iss.lon, zoom: 1300, noSat:true, title:"International Space Station", place:`Over ${llTxt(iss.lat, iss.lon)} right now`,
      rows:[["Altitude", `${Math.round(iss.alt)} km (${Math.round(iss.alt * .621)} miles)`], ["Speed", "about 28,000 km/h (17,500 mph)"], ["One orbit", "about 92 minutes"]],
      means:"Position computed from NORAD's latest orbit data. It circles Earth about 16 times a day.", src:"CelesTrak (NORAD orbit data)" });
    const sh = (SKYO.showers ? SKYO.showers() : []).filter(x => x.at > now - 864e5).sort((a, b) => a.at - b.at)[0];
    if (sh) { const north = sh.dec > 0; out.push({ kind:"shower", lat: north ? 45 : -30, lon: (subSolar(new Date()).lon + 540) % 360 - 180, zoom: 0, noSat:true,
      title:`${sh.name} meteor shower`, place:`Peak ${fmtD(sh.at).replace(/, \d+:\d+ [AP]M/, "")} · best before dawn${sh.dec > 40 ? ", Northern Hemisphere" : sh.dec < -20 ? ", Southern Hemisphere" : ""}`,
      rows:[["Peak in", () => tminus(sh.at).replace("T−", "")], ["At peak", `about ${sh.zhr} meteors an hour`], ["Speed", `${sh.v} km/s`], ["Comes from", sh.parent]],
      means:"Counts are for a dark sky. Get away from city lights and give your eyes 20 minutes.", src:"International Meteor Organization · NASA" }); }
    if (window.EL && EL.moonPhase) { const m = EL.moonPhase(new Date()); out.push({ kind:"moon", lat: 20, lon: (subSolar(new Date()).lon + 540) % 360 - 180, zoom: 0, noSat:true,
      title: m.name, place:`${Math.round(m.illum * 100)}% of the Moon is lit tonight`, rows:[["Full moon", () => fmtD(EL.nextPhase(180))], ["New moon", () => fmtD(EL.nextPhase(0))]],
      means: m.illum > .6 ? "A bright Moon washes out fainter meteors. Look away from it." : "A dim Moon means darker skies for meteors and stars.", src:"Computed in this page" }); }
    const ec = (SKYO.eclipses ? SKYO.eclipses() : []).filter(e => e.at > now).sort((a, b) => a.at - b.at)[0];
    if (ec) { const m = /\(?([\d.]+)° ([NS]), ([\d.]+)° ([EW])/.exec(ec.where || ""), lat = m ? (+m[1]) * (m[2] === "S" ? -1 : 1) : 0, lon = m ? (+m[3]) * (m[4] === "W" ? -1 : 1) : 0;
      out.push({ kind:"eclipse", lat, lon, zoom: 0, noSat:true, title: ec.kind, place: ec.where, rows:[["When", fmtD(ec.at)], ["In", () => tminus(ec.at).replace("T−", "")], ["Length", ec.dur]], src:"NASA Goddard eclipse tables" }); }
    return out.length ? out : [{ kind:"lineup", lat: 28.5, lon: -80.6, zoom: 0, noSat:true, title:"Loading launches", place:"Launch Library 2", rows:[], src:"Launch Library 2" }];
  }
  // NASA's satellite picture of the place, from yesterday (NASA GIBS, VIIRS true colour; fires add the thermal anomaly layer)
  const SAT = {};
  function satFor(st){ if (!st || st.kind === "world" || st.noSat) return null; const key = st.kind + "|" + st.lat.toFixed(1) + "|" + st.lon.toFixed(1); if (SAT[key]) return SAT[key];
    const d = new Date(Date.now() - 864e5).toISOString().slice(0, 10), h = st.kind === "launch" ? .9 : st.kind === "storm" ? 9 : st.kind === "hot" || st.kind === "cold" ? 4 : 2.2, w = h * 4 / 3 / Math.max(.3, Math.cos(st.lat * RAD));
    const layers = "VIIRS_NOAA20_CorrectedReflectance_TrueColor" + (st.kind === "fire" ? ",VIIRS_NOAA20_Thermal_Anomalies_375m_All" : "");
    const u = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${layers}&CRS=EPSG:4326&BBOX=${(st.lat - h / 2).toFixed(3)},${(st.lon - w / 2).toFixed(3)},${(st.lat + h / 2).toFixed(3)},${(st.lon + w / 2).toFixed(3)}&WIDTH=640&HEIGHT=480&FORMAT=image/jpeg&TIME=${d}`;
    const im = new Image(), rec = SAT[key] = { im, ok:false, date:d, km: Math.round(h * 111) }; im.onload = () => { rec.ok = true; }; im.onerror = () => { rec.bad = true; }; im.src = u;
    const ks = Object.keys(SAT); if (ks.length > 40) delete SAT[ks[0]]; return rec; }
  function wrap(g, text, maxW){ const words = String(text).split(" "), lines = []; let l = ""; for (const w of words) { const t = l ? l + " " + w : w; if (g.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); return lines; }
  function ewCard(g, W, H, st, next, frac){ // the card on the right: what this is, the facts, what it means, the source; a bar for the time left
    if (!st) return; const x = 1290, w = 560, y0 = 262; g.save(); g.textAlign = "left";
    g.fillStyle = "rgba(6,10,18,.84)"; g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(x - 30, y0 - 30, w + 60, 640, 18) : g.rect(x - 30, y0 - 30, w + 60, 640); g.fill(); g.stroke();
    const col = EWC[st.kind] || "#fff"; g.fillStyle = col; g.fillRect(x - 30, y0 - 30, 8, 640);
    g.font = `800 20px ${FONT}`; g.fillStyle = col; g.fillText((st.label || KIND[st.kind]) + (st.isNew ? " · JUST REGISTERED" : ""), x, y0 + 8);
    let fs = 50; g.font = `800 ${fs}px ${FONT}`; while (g.measureText(st.title).width > w && fs > 30) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; }
    g.fillStyle = "#fff"; g.fillText(st.title, x, y0 + 68);
    g.font = `600 26px ${FONT}`; g.fillStyle = "rgba(230,238,255,.92)"; let y = y0 + 110; for (const l of wrap(g, st.place, w).slice(0, 2)) { g.fillText(l, x, y); y += 34; }
    if (st.kind === "world") { y += 14; for (const [c, t] of [[EWC.quake, `${D.quakes.length} earthquakes M2.5+ in 24 h`], [EWC.flood, `${floods().length} flood warnings (U.S.)`], [EWC.volcano, `${D.volcanoes.length} U.S. volcanoes above normal`, "volcanoes"],
        [EWC.fire, `${D.fireN.toLocaleString("en-US")} fires seen from space, 24 h`, "fires"], [EWC.storm, D.storms.length ? `${D.storms.length} tropical cyclone${D.storms.length > 1 ? "s" : ""}` : "No tropical cyclones", "storms"], [EWC.alert, `${D.alerts.length} severe or extreme U.S. alerts`, "alerts"]].filter(r => !r[2] || D.at[r[2]]).filter(r => !/^\d+ flood/.test(r[1]) || D.at.warnings).filter(r => !/earthquakes M2/.test(r[1]) || D.at.quakes)) {
        g.fillStyle = c; g.beginPath(); g.arc(x + 10, y - 8, 9, 0, 7); g.fill(); g.font = `600 25px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(t, x + 32, y); y += 44; }
      if (TT.hi && TT.lo) { g.font = `600 22px ${FONT}`; g.fillStyle = "rgba(230,238,255,.85)"; g.fillText(`Hottest ${fmtC(TT.hi.c)} · coldest ${fmtC(TT.lo.c)}`, x, y + 6); y += 40; }
      const gr = g.createLinearGradient(x, 0, x + w, 0); for (const [c, cc] of TSTOPS) gr.addColorStop(Math.max(0, Math.min(1, (c + 40) / 90)), `rgb(${cc.join(",")})`); g.fillStyle = gr; g.fillRect(x, y + 4, w, 14);
      g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,212,235,.8)"; g.fillText("−40 °C", x, y + 40); g.textAlign = "right"; g.fillText("50 °C", x + w, y + 40); g.textAlign = "left"; y += 50;
    } else {
      y += 12; for (const [k, v] of st.rows || []) { g.font = `700 17px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 28px ${FONT}`; g.fillStyle = "#fff";
        let t = String(typeof v === "function" ? v() : v); while (g.measureText(t).width > w && t.length > 4) t = t.slice(0, -2); g.fillText(t, x, y + 34); y += 70; }
      if (st.means) { y += 4; g.font = `700 17px ${FONT}`; g.fillStyle = col; g.fillText("WHAT IT MEANS", x, y); g.font = `500 23px ${FONT}`; g.fillStyle = "rgba(230,238,255,.9)"; y += 32;
        for (const l of wrap(g, st.means, w).slice(0, 4)) { g.fillText(l, x, y); y += 30; } }
    }
    g.font = `500 17px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText("Source: " + st.src, x, y0 + 560);
    if (next) { g.fillText("Next: " + (next.label || KIND[next.kind] || "").toLowerCase() + " · " + String(next.title).slice(0, 40), x, y0 + 588); }
    g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, y0 + 602, w, 4); g.fillStyle = col; g.fillRect(x, y0 + 602, w * Math.min(1, frac), 4);
    g.restore(); }
  function ewInset(g, st, a){ const s = satFor(st); if (!s || !s.ok || a <= 0) return; const x = 70, y = 600, w = 400, h = 300; g.save(); g.globalAlpha = a;
    g.fillStyle = "rgba(6,10,18,.85)"; g.fillRect(x - 8, y - 40, w + 16, h + 76); g.drawImage(s.im, x, y, w, h);
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2; g.beginPath(); g.arc(x + w / 2, y + h / 2, 16, 0, 7); g.moveTo(x + w / 2 - 30, y + h / 2); g.lineTo(x + w / 2 - 18, y + h / 2); g.moveTo(x + w / 2 + 18, y + h / 2); g.lineTo(x + w / 2 + 30, y + h / 2); g.stroke();
    g.font = `700 16px ${FONT}`; g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText("SATELLITE VIEW", x, y - 14);
    g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(200,212,235,.85)"; g.fillText(`NASA VIIRS (NOAA-20) true colour · ${s.date} · about ${s.km} km tall`, x, y + h + 24); g.restore(); }

  function ewView(o){ o = o || {}; SKYO = o; startData("sky"); loadTex().catch(() => {});
    const S = { G:{}, Gw:{}, lon: -40, lat: 12, list:[], i:-1, t0:0, from:null, to:null, bg:null, bgKey:"" };
    const R0 = 430, CX = 700, CY = 575, TURN = 2200, ZIN = 1600, HOLD = 9000, ZOUT = 1400, DW = TURN + ZIN + HOLD + ZOUT;
    const ez = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const draw = (g, W, H) => {
      if (!T.day) { loadTex().catch(() => {}); return false; }
      const now = new Date(), ms = performance.now(); LAY.on = Date.now(); document.body.classList.add("globeOn");
      if (S.i < 0 || ms - S.t0 > DW) { const fr = freshStop(["quake", "alert", "storm", "volcano"]); let st;
        if (fr) { const it = fr[0]; st = ewStops().find(x => x.it && x.it.id === it.id) || Object.assign({ kind: it.kind, lat: it.lat, lon: it.lon, it, zoom: 1700, title: it.title, place: it.sub, rows: [], src: "" }, {}); st.isNew = true; }
        else { S.list = ewStops(); S.i = (S.i + 1) % Math.max(1, S.list.length); st = S.list[S.i]; }
        S.from = { lon: S.lon, lat: S.lat }; S.to = st; S.t0 = ms; satFor(st); }
      const st = S.to, t = ms - S.t0, k1 = ez(t / TURN), zin = ez((t - TURN) / ZIN), zout = ez((t - TURN - ZIN - HOLD) / ZOUT);
      let d = ((st.lon - S.from.lon) % 360 + 540) % 360 - 180; S.lon = S.from.lon + d * k1; S.lat = S.from.lat + (Math.max(-65, Math.min(65, st.lat)) - S.from.lat) * k1;
      if (!LITE && t > TURN + ZIN) S.lon += 0;   // hold still while zoomed: the satellite picture and card are read here
      const zoomR = st.zoom ? st.zoom : R0, z = st.zoom ? zin * (1 - zout) : 0, R = Math.round(R0 * Math.pow(zoomR / R0, z));
      const tilt = S.lat * RAD, kq = R > 900 ? .5 : LITE ? .62 : .8, G = S.G;
      // a zooming globe is drawn at a coarser grid while it moves, then sharp when it rests
      const moving = (t < TURN + ZIN) || (t > TURN + ZIN + HOLD), kk = moving && R > 700 ? .34 : kq, Rq = moving ? Math.round(R / 8) * 8 : R;
      if (G.key !== [kk, Rq, CX, CY, W, H, tilt].join()) build(G, kk, Rq, CX, CY, W, H, tilt);
      if (!S.bg || S.bgKey !== [W, H].join()) { S.bg = bgFor(W, H, CX, CY, R0); S.bgKey = [W, H].join(); }
      const useTemp = !!st.temp && !!TT.px; paint(G, S.lon, now, false, useTemp);
      g.fillStyle = "#02040a"; g.fillRect(0, 0, W, H); g.globalAlpha = Math.max(0, 1 - (R - R0) / 300); g.drawImage(S.bg, 0, 0); g.globalAlpha = 1;
      if (R > R0) { const gl = g.createRadialGradient(CX, CY, Rq * .97, CX, CY, Rq * 1.08); gl.addColorStop(0, "rgba(110,170,255,.4)"); gl.addColorStop(1, "rgba(110,170,255,0)"); g.fillStyle = gl; g.beginPath(); g.arc(CX, CY, Rq * 1.09, 0, 7); g.fill(); }
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(G.cv, G.x0, G.y0, G.cv.width / G.k, G.cv.height / G.k);
      const ct = Math.cos(tilt), stt = Math.sin(tilt);
      const proj = (lat, lon) => { const rel = (lon - S.lon) * RAD, la = lat * RAD, x = Math.cos(la) * Math.sin(rel), yv = Math.sin(la), zv = Math.cos(la) * Math.cos(rel); return { x: CX + x * Rq, y: CY - (yv * ct - zv * stt) * Rq, z: yv * stt + zv * ct }; };
      const on = p => p.z > .05 && p.x > -80 && p.x < W + 80 && p.y > -80 && p.y < H + 80, dot = (p, r, f) => { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = f; g.fill(); };
      const sc = Math.max(1, Math.sqrt(Rq / R0)), ph = LITE ? (Math.floor(ms / 250) % 8) / 8 : (ms % 1800) / 1800;
      // floods: the warning areas, filled
      for (const w of floods()) { g.beginPath(); let any = false; for (const r of w.rings) { let first = true; for (const c of r) { const p = proj(c[1], c[0]); if (p.z <= 0) { first = true; continue; } any = true; if (first) { g.moveTo(p.x, p.y); first = false; } else g.lineTo(p.x, p.y); } g.closePath(); }
        if (any) { g.fillStyle = /flash/i.test(w.event) ? "rgba(0,210,90,.45)" : "rgba(47,208,106,.3)"; g.fill(); g.strokeStyle = "#2fd06a"; g.lineWidth = 1.5; g.stroke(); } }
      for (const f of D.fires) { const p = proj(f.lat, f.lon); if (on(p)) dot(p, Math.min(9, 1.8 + Math.sqrt(f.n) * .7) * Math.min(2.2, sc * .8), "rgba(255,154,46,.85)"); }
      for (const a of D.alerts) { if (/flood/i.test(a.event)) continue; const p = proj(a.lat, a.lon); if (!on(p)) continue; g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 4); g.fillStyle = a.sev === "Extreme" ? "#ff4fd8" : EWC.alert; g.fillRect(-4.5, -4.5, 9, 9); g.restore(); }
      for (const q of D.quakes) { const p = proj(q.lat, q.lon); if (!on(p)) continue; const rad = Math.max(3, (q.mag - 2) * 3.4) * Math.min(2, sc * .8);
        dot(p, rad, "rgba(255,106,61,.9)"); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, rad, 0, 7); g.stroke();
        if (q.mag >= 4.5) { g.beginPath(); g.arc(p.x, p.y, rad + 4 + ph * 16, 0, 7); g.strokeStyle = `rgba(255,106,61,${.75 - ph * .6})`; g.lineWidth = 2; g.stroke(); } }
      for (const v of D.volcanoes) { const p = proj(v.lat, v.lon); if (!on(p)) continue; const s2 = 1.3 * Math.min(1.8, sc); g.beginPath(); g.moveTo(p.x, p.y - 10 * s2); g.lineTo(p.x + 9 * s2, p.y + 7 * s2); g.lineTo(p.x - 9 * s2, p.y + 7 * s2); g.closePath();
        g.fillStyle = /warning/i.test(v.level) ? "#ff3b3b" : /watch/i.test(v.level) ? "#ff8c1a" : "#ffd23f"; g.fill(); g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 1.5; g.stroke(); }
      for (const s2 of D.storms) { const p = proj(s2.lat, s2.lon); if (!on(p)) continue; g.save(); g.translate(p.x, p.y); g.rotate(-ms / 900); g.strokeStyle = EWC.storm; g.lineWidth = 4;
        for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(0, 0, 14 * sc, i * Math.PI, i * Math.PI + 2.2); g.stroke(); } g.restore(); dot(p, 5, EWC.storm); }
      if (useTemp) for (const [p0, col] of [[TT.lo, EWC.cold], [TT.hi, EWC.hot]]) { if (!p0) continue; const p = proj(p0.lat, p0.lon); if (!on(p)) continue; dot(p, 9, col); g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 9, 0, 7); g.stroke(); }
      for (const f of D.fresh) { const age = (Date.now() - f.t) / 1000; if (age > 600) continue; const p = proj(f.it.lat, f.it.lon); if (!on(p)) continue;
        for (let i = 0; i < 2; i++) { const q = ((ms / 2000) + i / 2) % 1; g.beginPath(); g.arc(p.x, p.y, 10 + q * 50, 0, 7); g.strokeStyle = `rgba(255,255,255,${.85 * (1 - q)})`; g.lineWidth = 3; g.stroke(); }
        g.font = `800 18px ${FONT}`; g.textAlign = "center"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 6; g.fillText("NEW", p.x, p.y - 34); g.shadowBlur = 0; g.textAlign = "left"; }
      // launch pads (orange triangles) and the ISS (cyan) on the globe
      for (const l of D.launches) { const p = proj(l.lat, l.lon); if (!on(p)) continue; g.beginPath(); g.moveTo(p.x, p.y - 11); g.lineTo(p.x + 7, p.y + 7); g.lineTo(p.x - 7, p.y + 7); g.closePath(); g.fillStyle = EWC.launch; g.fill(); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.2; g.stroke(); }
      { const ip = issNow(now); if (ip) { const p = proj(ip.lat, ip.lon); if (on(p)) { g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fillStyle = EWC.iss; g.fill(); g.font = `700 18px ${FONT}`; g.fillStyle = "#dff8ff"; g.fillText("ISS", p.x + 11, p.y + 6); } } }
      // the event in focus: crosshair rings and its name on the globe
      if (st.kind !== "world" && k1 >= 1) { const p = proj(st.lat, st.lon); if (on(p)) { const col = EWC[st.kind] || "#fff";
          for (let i = 0; i < 3; i++) { const q = ((ms / 2400) + i / 3) % 1; g.beginPath(); g.arc(p.x, p.y, 20 + q * 90, 0, 7); g.strokeStyle = col.length === 7 ? col + Math.round((1 - q) * 200).toString(16).padStart(2, "0") : col; g.lineWidth = 3; g.stroke(); }
          g.beginPath(); g.arc(p.x, p.y, 20, 0, 7); g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.stroke();
          g.font = `800 30px ${FONT}`; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 10; let lab = st.kind === "quake" ? st.title.replace(" earthquake", "") + " · " + st.place : st.title;
          while (g.measureText(lab).width > 1180 - p.x - 40 && lab.length > 6) lab = lab.slice(0, -2); if (lab !== st.title) lab = lab.replace(/.$/, "…");
          g.fillText(lab, Math.min(p.x + 36, 1180 - g.measureText(lab).width), p.y - 30); g.shadowBlur = 0; } }
      ewInset(g, st, z > .95 ? Math.min(1, (t - TURN - ZIN) / 600) * (1 - zout) : 0);
      const nx = S.list.length ? S.list[(S.i + 1) % S.list.length] : null; ewCard(g, W, H, st, nx, t / DW);
      return true; };
    return { secs: o.secs || 600, label: "Launch & Sky · launch control",
      credit: "Globe: NASA Blue Marble and Earth at Night · pad views: NASA GIBS (VIIRS) · launches: Launch Library 2 (The Space Devs) · ISS: CelesTrak · eclipses: NASA GSFC · meteor showers: IMO",
      draw(g, W, H){ return draw(g, W, H); } }; }

  function view(o){ o = o || {}; const P = PRESETS[o.preset || "world"]; startData(P.layers); loadTex().catch(() => {}); const draw = makeView(o);
    return { secs: o.secs || 75, label: P.title + (P.layers === "iss" ? " · ground track" : ""),
      credit: P.layers === "temp" ? "Globe: NASA Blue Marble and Earth at Night · air temperature: NOAA NCEP GFS model" : P.layers === "night" ? "Globe: NASA Blue Marble and Earth at Night · aurora: NOAA SWPC OVATION forecast" : P.layers === "weather" ? "Globe: NASA Blue Marble and Earth at Night · radar: NWS NEXRAD via Iowa Environmental Mesonet · warnings: National Weather Service · NOAA NHC"
        : "Globe: NASA Blue Marble and Earth at Night · live events: USGS, NWS, NOAA NHC, NASA FIRMS, Launch Library 2, NOAA SWPC, CelesTrak",
      draw(g, W, H){ return draw(g, W, H); } }; }
  function overlay(parent, secs, done, o){ // for pages that run their own loop: a full-screen canvas for secs seconds
    o = o || {}; startData(PRESETS[o.preset || "world"].layers); const draw = makeView(o);
    return loadTex().then(() => new Promise(res => {
      const c = document.createElement("canvas"); c.width = 1920; c.height = 1080; c.className = "elGlobe";
      c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.5s ease;pointer-events:none;z-index:2";
      parent.appendChild(c); const g = c.getContext("2d"); let last = 0, raf = 0; const fps = LITE ? 4 : 15, t0 = performance.now();
      const tick = f => LITE ? setTimeout(() => f(performance.now()), 1000 / fps) : requestAnimationFrame(f), untick = id => LITE ? clearTimeout(id) : cancelAnimationFrame(id);   // ?stream: a timer, so the page makes no 60 Hz frames
      const loop = now => { raf = tick(loop); if (now - last < 1000 / fps - 5) return; last = now; draw(g, 1920, 1080, true);
        if (now - t0 > secs * 1000) { untick(raf); c.style.opacity = 0; setTimeout(() => { c.remove(); res(); if (done) done(); }, 1600); } };
      if (draw(g, 1920, 1080, true) === false) { c.remove(); res(); if (done) done(); return; }
      requestAnimationFrame(() => { c.style.opacity = 1; }); raf = tick(loop); })); }

  function pip(parent, o){ // a small live globe in a corner while footage plays (ISS trial): 2 fps on streams, 12 on the website; it waits while a full-screen view is up
    o = Object.assign({ preset:"iss" }, o, { pip:true }); startData(o.preset === "iss" ? "iss" : "world"); const c = document.createElement("canvas"); c.width = c.height = 400; c.id = "globePip";
    parent.appendChild(c); const g = c.getContext("2d"), draw = makeView(o), fps = LITE ? 2 : 12; let raf = 0;
    const loop = () => { raf = setTimeout(loop, 1000 / fps);   // a timer, not requestAnimationFrame: no 60 Hz page frames on the GPU-less servers
      const hide = document.body.classList.contains("globeOn") || document.body.classList.contains("portrait") || (o.hidden && o.hidden());
      c.classList.toggle("on", !hide && !!T.day); if (!hide) draw(g, 400, 400, false); };
    loadTex().catch(() => {}); loop(); return { el: c, stop(){ clearTimeout(raf); c.remove(); } }; }
  window.EL_SKYG = { issNow, view: ewView, data: D, temps: TT, start: startData, load: loadTex, ready: () => !!T.day };

})();
