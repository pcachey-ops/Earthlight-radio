/* Earthlight Earth Watch world desk 3 (12/24): used by /pulse/ (the live stream) and /preview/earthwatch/.
   New in 3: the weather at every event (nearest airport's report, else NOAA GFS, and the next three days), short real footage in the event card
   (volcano, flood, fire, storm, ...; public domain, always labelled), the place seen from space as a loop, earthquake history from the USGS catalogue,
   weather around the world, and the newest earthquake and warning with a running clock.
   Kept from 2: worldwide volcanoes and GDACS alerts, every event takes a turn, the card holds long enough to read
   (starts on the whole Earth, shorter and wider event stops, wind, lightning, city temperatures, world clocks, people watching, slim side panels).
   earthwatch-globe.js stays as it is: /pulse/ (the live stream) uses it.
   Earthlight Earth Watch globe (preview 12/17): a 24-hour news desk for the planet, built on the live globe (engine/globe-preview.js).
   Differences from globe-preview.js (that file stays as it is: it runs on the live Night, Weather and Earth Watch streams):
     · 4096 px NASA pictures (Blue Marble with topography and bathymetry; Earth at Night) and a water mask for the Sun's glint on the oceans,
       with a bluish haze along the lit limb, so the planet looks like the real thing;
     · Earth events only: earthquakes, flood and flash flood warnings, volcanoes worldwide (Smithsonian/USGS weekly report + USGS alert levels), GDACS disaster alerts, fires seen from space, tropical cyclones,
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
     satellite fire detections last 24 h (NASA FIRMS, MODIS) · volcanoes worldwide (Smithsonian GVP / USGS) · GDACS disaster alerts · launches in the next 7 days
     (Launch Library 2) · the ISS (CelesTrak orbit + satellite.js) · aurora forecast (NOAA SWPC OVATION)
     Weather view: NWS NEXRAD radar mosaic (Iowa Environmental Mesonet tiles) and every active NWS warning outline.
   Use:  EL_GLOBE.view({ secs })                 → the world globe, a full-screen view for EL.start stations (CFG.views / mapViews)
         EL_GLOBE.view({ preset:"weather" })     → the U.S. close up with live radar and warning outlines (Weather)
         EL_GLOBE.overlay(parent, secs, done, o) → for pages with their own loop (Space Station)
   ?globe=now (or ?globe=weather) on any page that loads this file shows it at once (preview). */
(function(){
  "use strict";
  const Q = new URLSearchParams(location.search), STREAM = Q.has("stream"), LITE = (STREAM || Q.has("lite")) && !Q.has("full");
  const BASE = (document.currentScript && document.currentScript.src || "").replace(/[^/]*\.js.*$/, "globe/");
  const RAD = Math.PI / 180;
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const T = { day:null, night:null, w:0, h:0, loading:null };
  const D = { quakes:[], alerts:[], wfloods:[], storms:[], fires:[], fireN:0, launches:[], aurora:[], volcanoes:[], warnings:[], iss:null, at:{}, fresh:[] };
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
    Object.assign(TT, { px, grid: tb, valid: meta.valid, at: new Date(meta.valid.replace("Z", ":00Z")), lo, hi, ver: TT.ver + 1 }); D.at.temps = TT.at;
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
      const lit = m * (.32 + .68 * (h > 0 ? Math.sqrt(h) : 0)) * limb[k], dk = (1 - m) * 1.45 * limb[k], o = idx[k];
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
    D.quakes = j.features.filter(f => f.geometry).map(f => ({ kind:"quake", id: f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], depth: f.geometry.coordinates[2], felt: f.properties.felt, tsunami: f.properties.tsunami, pager: f.properties.alert, sig: f.properties.sig, magType: f.properties.magType, status: f.properties.status, mag: f.properties.mag,
      place: f.properties.place || "", at: new Date(f.properties.time) })).filter(q => isFinite(q.mag)).sort((a, b) => b.mag - a.mag); }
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
    const nhc = l.filter(s => isFinite(s.lat) && isFinite(s.lon)).map(s => ({ kind:"storm", id: s.name, lat: s.lat, lon: s.lon, name: (window.FEEDS && FEEDS.cycloneTitle ? FEEDS.cycloneTitle(s) : `${s.kind} ${s.name}`), mph: s.mph, src:"NOAA National Hurricane Center" }));
    // the rest of the world's tropical cyclones (Indian Ocean, West Pacific, Southern Hemisphere): GDACS
    const W = await worldHaz(), gd = ((W && W.recent) || []).filter(x => /cyclone/i.test(x.type));
    for (const x of gd) { const nm = String(x.name).replace(/^Tropical Cyclone\s+/i, "").replace(/-\d+$/, "");
      if (nhc.some(s => s.name.toLowerCase().includes(nm.toLowerCase()) || Math.hypot(s.lat - x.lat, s.lon - x.lon) < 3)) continue;
      nhc.push({ kind:"storm", id: x.id, lat: x.lat, lon: x.lon, name: `Tropical cyclone ${nm.charAt(0) + nm.slice(1).toLowerCase()}`, mph: (m => m ? Math.round(+m[1] * .621371) : NaN)(String(x.sev || "").match(/([\d.]+)\s*km\/h/)), level: x.level, sev: x.sev, src:"GDACS (UN / European Commission)" }); }
    D.storms = nhc; }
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
        place: ((p.location || {}).name) || p.name || "", net: new Date(l.net), status: (l.status || {}).abbrev || "" }; })
      .filter(l => isFinite(l.lat) && isFinite(l.lon) && l.net > now - 3600e3 && l.net < now + 7 * 864e5).sort((a, b) => a.net - b.net); }
  async function aurora(){ const j = await getJSON("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", 1800);
    D.aurora = j.coordinates.filter(c => c[2] >= 10 && c[0] % 2 === 0 && c[1] % 2 === 0).map(c => [c[1], c[0] > 180 ? c[0] - 360 : c[0], c[2]]); D.auroraAt = new Date(j["Forecast Time"]);
    D.auroraAll = j.coordinates.filter(c => c[2] >= 4).map(c => [c[1], c[0] > 180 ? c[0] - 360 : c[0], c[2]]); }   // every grid point, for Night's glow
  // Worldwide volcanoes and disaster alerts, mirrored every 15 min into the data branch by tools/world_hazards.py:
  // Smithsonian GVP / USGS Weekly Volcanic Activity Report (every volcano reported this week), USGS HANS (U.S. alert levels), GDACS (UN/EC disaster alerts)
  const WORLD_URL = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/hazards/world.json";
  async function worldHaz(){ try { return await getJSON(WORLD_URL, 600); } catch(e) { return null; } }
  const WEEKLY = { "New Eruptive Activity":"New eruption", "Continuing Eruptive Activity":"Erupting", "New Unrest":"New unrest", "Continuing Unrest":"Unrest" };
  async function volcanoes(){ const W = await worldHaz(), byKey = new Map(), key = v => v.vnum || v.name.toLowerCase();
    let us = W && W.usgs;
    if (!us) { try { const j = await getJSON("https://volcanoes.usgs.gov/hans-public/api/volcano/getCapElevated", 600);   // direct, if the mirror is not there yet
      us = (Array.isArray(j) ? j : []).filter(v => isFinite(+v.latitude) && isFinite(+v.longitude) && !/^(NORMAL|UNASSIGNED|)$/i.test(v.alert_level || "")).map(v => ({ vnum: String(v.vnum || ""), name: String(v.volcano_name_appended || "").replace(/\s+Volcano$/, ""),
        country:"United States", lat: +v.latitude, lon: +v.longitude, level: String(v.alert_level).replace(/^./, c => c.toUpperCase()).replace(/(?<=.)[A-Z]+/g, m => m.toLowerCase()), color: String(v.color_code || "").replace(/(?<=.)[A-Z]+/g, m => m.toLowerCase()), text: "", src:"USGS Volcano Hazards Program" })); } catch(e) { us = []; } }
    for (const v of (W && W.weekly) || []) byKey.set(key(v), { kind:"volcano", id:"w" + key(v), vnum: v.vnum, lat: v.lat, lon: v.lon, name: v.name, country: v.country, status: WEEKLY[(String(v.status).match(/(New|Continuing) (Eruptive Activity|Unrest)/i) || [v.status])[0]] || v.status, week: v.week, text: tidy(v.text), src: v.src, level:"", color:"" });
    for (const v of us) { const k = key(v), w = byKey.get(k);
      byKey.set(k, Object.assign(w || { kind:"volcano", id:"u" + k, vnum: v.vnum, lat: v.lat, lon: v.lon, name: v.name, country: v.country, text:"", status:"" },
        { level: v.level, color: v.color, usText: v.text, src: w ? "USGS Volcano Hazards Program · Smithsonian GVP" : v.src, obs: v.obs })); }
    const rank = v => (/warning/i.test(v.level) ? 0 : /watch/i.test(v.level) ? 1 : /^new erupt/i.test(v.status) ? 2 : /^erupt/i.test(v.status) ? 3 : /advisory/i.test(v.level) ? 4 : 5);
    D.volcanoes = [...byKey.values()].filter(v => isFinite(v.lat) && isFinite(v.lon)).sort((a, b) => rank(a) - rank(b));
    D.volcWeek = W && W.weekly && W.weekly[0] ? W.weekly[0].week : ""; }
  const GDTXT = { Red:"Red alert", Orange:"Orange alert", Green:"Green alert" };
  async function alerts(){ // GDACS disaster alerts worldwide (orange and red; earthquakes and volcanoes have their own layers)
    const W = await worldHaz(); let g = W && W.gdacs;
    if (!g) { const j = await getJSON("https://www.gdacs.org/gdacsapi/api/events/geteventlist/MAP", 600), T = { TC:"Tropical cyclone", FL:"Flood", DR:"Drought", WF:"Wildfire", TS:"Tsunami", EQ:"Earthquake", VO:"Volcano" };
      g = (j.features || []).filter(f => f.geometry && f.geometry.type === "Point").map(f => { const p = f.properties || {}; return { id: p.eventtype + p.eventid, type: T[p.eventtype] || p.eventtype, level: String(p.alertlevel || "").replace(/(?<=.)[A-Z]+/g, m => m.toLowerCase()),
        name: p.name || "", country: p.country || "", lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], from: p.fromdate, to: p.todate, sev: (p.severitydata || {}).severitytext || "", src:"GDACS (UN / European Commission)" }; }); }
    D.gdacsAll = g.length;
    const seenF = new Set(); D.wfloods = [...g, ...((W && W.recent) || [])].filter(a => /^flood/i.test(a.type) && !seenF.has(a.id) && seenF.add(a.id)).map(a => ({ kind:"wflood", id: a.id, lat: a.lat, lon: a.lon, level: a.level,
      area: (c => c.length > 2 ? `${c.length} countries` : c.join(", "))(String(a.country || "").split(",").map(x => x.trim()).filter(Boolean)) || a.name, name: a.name, desc: a.sev,
      from: a.from ? new Date(a.from + (/Z|[+-]\d\d:?\d\d$/.test(a.from) ? "" : "Z")) : null })).sort((a, b) => ({ Red:0, Orange:1 }[a.level] ?? 2) - ({ Red:0, Orange:1 }[b.level] ?? 2));
    D.alerts = g.filter(a => /^(red|orange)$/i.test(a.level) && !/^(earthquake|volcano|flood|tropical cyclone)$/i.test(a.type)).map(a => ({ kind:"alert", id: a.id, lat: a.lat, lon: a.lon, event: a.type, level: a.level, sev: /red/i.test(a.level) ? "Extreme" : "Severe",
      area: (c => c.length > 2 ? `${c.length} countries` : c.join(", "))(String(a.country || "").split(",").map(x => x.trim()).filter(Boolean)) || a.name, name: String(a.name || "").replace(/\s*\(.*\)\s*$/, ""), desc: a.sev, from: a.from ? new Date(a.from + (/Z|[+-]\d\d:?\d\d$/.test(a.from) ? "" : "Z")) : null, at: a.from ? new Date(a.from + (/Z|[+-]\d\d:?\d\d$/.test(a.from) ? "" : "Z")) : new Date(), src: a.src }))
      .sort((a, b) => (b.sev === "Extreme") - (a.sev === "Extreme") || b.at - a.at); }
  // Earthlight's own shows for a place: the rotation channel's Volcano block is Kīlauea
  const SHOWS = [{ re: /k[iī]lauea/i, id: "volcano", name: "Volcano · Kīlauea Eruption Tracker" }];
  let SCHED = null; (async () => { try { SCHED = await (await fetch("/preview/rotation/schedule.json?t=" + Math.floor(Date.now() / 600e3))).json(); } catch(e) {} })();
  function showFor(name, nows){ const sh = SHOWS.find(x => x.re.test(name || "")); if (!sh || !SCHED || !SCHED.stations) return null;
    const H = SCHED.block_hours * 3600e3, L = SCHED.stations.length, t = nows.getTime(), n0 = Math.floor(t / H), tz = (window.EL && EL.TZ) || "America/New_York";
    for (let n = n0; n < n0 + L + 1; n++) if (SCHED.stations[((n + (SCHED.offset || 0)) % L + L) % L].id === sh.id) {
      const at = new Date(n * H), tm = new Intl.DateTimeFormat("en-US", { weekday: n * H - t > 20 * 3600e3 ? "short" : undefined, hour:"numeric", minute:"2-digit", timeZone: tz, timeZoneName:"short" }).format(at);
      return [["Also on Earthlight", sh.name], [n === n0 ? "On our rotation channel" : "Next on our rotation channel", n === n0 ? "on now" : tm]]; }
    return null; }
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
    if (set === "iss") { every("iss", issInit, 6 * 3600); return; }   // the close-up needs only the orbit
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
    if (x.kind === "alert") return Object.assign({}, x, { title: x.event, sub: `${x.area} · ${x.level} alert · GDACS` });
    if (x.kind === "warning") return Object.assign({}, x, { title: x.event, sub: `${x.area} · issued ${hm(x.at)}${x.ends ? " · until " + hm(x.ends) : ""} · NWS` });
    if (x.kind === "storm") return Object.assign({}, x, { title: x.name, sub: `${isFinite(x.mph) ? x.mph + " mph winds · " : ""}NOAA National Hurricane Center` });
    if (x.kind === "volcano") return Object.assign({}, x, { title: `${x.name}: ${x.level || x.status}`, sub: `${x.country}${x.color ? " · aviation code " + x.color : ""} · ${x.src}` });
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
      const n = D.alerts.filter(x => x.event === a.event).length; out.push(Object.assign(describe(a), { sub: `${a.area}${n > 1 ? ` and ${n - 1} more` : ""} · GDACS` })); }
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
      [COL.alert, `${D.alerts.length} orange or red disaster alerts worldwide`, "GDACS (UN / European Commission)", D.at.alerts],
      [COL.storm, D.storms.length ? `${D.storms.length} active tropical cyclone${D.storms.length > 1 ? "s" : ""}` : "No active tropical cyclones", "NOAA NHC · GDACS (rest of the world)", D.at.storms],
      [COL.volcano, `${D.volcanoes.length} active volcanoes worldwide`, "Smithsonian GVP / USGS weekly report · USGS alert levels", D.at.volcanoes && D.volcanoes.length ? D.at.volcanoes : null],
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

  // replays (content daemon): in ?stream, log each stop the desk zooms to, so the 12-hour replay is titled after its biggest
  // event and gets a chapter time for each. Console only; nothing is shown or sent from the page.
  const MARK_ON = new URLSearchParams(location.search).has("stream");
  function deskMark(kind, title, id, score){ if (!MARK_ON || !title) return;
    try { console.log("EL_MARK " + JSON.stringify({ at: new Date().toISOString(), station: (window.EL && EL.cfg && EL.cfg.id) || "", kind, title: String(title).slice(0, 140), id: id || "", desk: 1, score: score || 0 })); } catch(e) {} }
  /* ================= Earth Watch: the 24-hour news desk view ================= */
  const EWC = { santa:"#ff5a5f", chat:"#7ff0dc", quake:"#ff6a3d", flood:"#2fd06a", volcano:"#ff3b3b", fire:"#ff9a2e", storm:"#e8f2ff", alert:"#ffd23f", hot:"#ff4a3a", cold:"#a07aff", world:"#7fd0ff" };
  const KIND = { santa:"SANTA TRACKER · CHRISTMAS EVE", chat:"CHAT CHECK-IN · !here", quake:"EARTHQUAKE", flood:"FLOOD", volcano:"VOLCANO", fire:"FIRES SEEN FROM SPACE", storm:"TROPICAL CYCLONE", alert:"DISASTER ALERT", hot:"HOTTEST ON LAND RIGHT NOW", cold:"COLDEST ON LAND RIGHT NOW", world:"EARTH RIGHT NOW" };
  const fmtC = c => `${Math.round(c)} °C · ${Math.round(c * 9 / 5 + 32)} °F`;
  const llTxt = (la, lo) => `${Math.abs(la).toFixed(1)}° ${la >= 0 ? "N" : "S"}, ${Math.abs(lo).toFixed(1)}° ${lo >= 0 ? "E" : "W"}`;
  const local = d => new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: (window.EL && EL.TZ) || "America/New_York", timeZoneName:"short" }).format(d);
  const floods = () => D.warnings.filter(w => /flood/i.test(w.event));
  function volcMeaning(level){ return /warning/i.test(level) ? "USGS Warning: a hazardous eruption is imminent, underway or suspected."
      : /watch/i.test(level) ? "USGS Watch: heightened or escalating unrest, or a minor eruption with limited hazards."
      : "USGS Advisory: the volcano shows signs of unrest above its usual background level."; }
  function ewStops(){ // the running order, like a news desk: the biggest stories first, then the rest of the planet
    const out = [], now = Date.now();
    const qs = D.quakes.filter(q => q.mag >= 4.5).slice(0, 14);
    for (const q of qs) out.push({ kind:"quake", lat:q.lat, lon:q.lon, it:q, zoom: q.mag >= 6 ? 1300 : 1700,
      title:`M${q.mag.toFixed(1)} earthquake`, place:q.place || "location not named",
      rows:[["When", `${ago(q.at)} · ${local(q.at)}`], ["Depth", isFinite(q.depth) ? `${Math.round(q.depth)} km below the surface` : "not given"], ["Where", llTxt(q.lat, q.lon)]],
      means:"Each whole step on the magnitude scale releases about 32 times more energy.", src:"U.S. Geological Survey" });
    for (const f of (D.wfloods || []).slice(0, 10)) out.push({ kind:"flood", lat:f.lat, lon:f.lon, it:f, zoom: 1700, title: `Flood · ${f.area}`, place: f.name,
      rows:[["GDACS alert level", `${f.level} (green, orange or red)`], ["Country", f.area], ["Since", f.from && isFinite(f.from) ? f.from.toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" }) : "not given"]],
      means: (f.desc && !/^Magnitude 0\b/i.test(f.desc) ? f.desc + ". " : "") + "GDACS tracks floods worldwide and rates their likely humanitarian impact.", src:"GDACS (UN / European Commission)" });
    const fl = floods(), byArea = new Map(); for (const w of fl) { const k = w.event + "|" + Math.round(w.lat) + "|" + Math.round(w.lon); if (!byArea.has(k)) byArea.set(k, w); }
    for (const w of [...byArea.values()].sort((a, b) => b.rank - a.rank || b.at - a.at).slice(0, 8)) { const n = fl.filter(x => x.event === w.event).length;
      out.push({ kind:"flood", lat:w.lat, lon:w.lon, it:w, zoom: 2300, title: w.event, place: w.area,
        rows:[["Issued", local(w.at)], ["Until", w.ends ? local(w.ends) : "until further notice"], ["In effect now", `${n} ${w.event.toLowerCase()}${n === 1 ? "" : "s"} in the U.S.`]],
        means: /flash/i.test(w.event) ? "A Flash Flood Warning means a flash flood is happening or about to happen. Move to higher ground." : "A Flood Warning means flooding is happening or is about to happen.", src:"National Weather Service" }); }
    for (const v of D.volcanoes.slice(0, 30)) { const rows = [];
      if (v.level) rows.push(["USGS alert level", v.level + (v.color ? ` · aviation ${v.color}` : "")]);
      if (v.status) rows.push(["This week", v.status + " (Smithsonian / USGS weekly report)"]);
      rows.push(["Country", v.country || "not given"]);
      out.push({ kind:"volcano", lat:v.lat, lon:v.lon, it:v, zoom: 2300, title: v.name, place: [v.country, v.level ? `USGS alert level ${v.level}` : v.status].filter(Boolean).join(" · "),
        rows, means: v.text || v.usText || (v.level ? volcMeaning(v.level) : ""), src: v.src || "Smithsonian Global Volcanism Program", show: true }); }
    for (const st of D.storms.slice(0, 8)) out.push({ kind:"storm", lat:st.lat, lon:st.lon, it:st, zoom: 1100, title: st.name, place: llTxt(st.lat, st.lon),
      rows:[["Winds", isFinite(st.mph) ? `${st.mph} mph · ${Math.round(st.mph * 1.609)} km/h` : "not given"], ["Where", llTxt(st.lat, st.lon)]], means: st.src && /GDACS/.test(st.src) ? (st.sev ? st.sev + ". " : "") + `GDACS ${st.level || ""} alert, from the latest warning centre advisory.` : "Position and winds from the latest National Hurricane Center advisory.", src: st.src || "NOAA National Hurricane Center" });
    const big = [...D.fires].sort((a, b) => b.n - a.n).slice(0, 6);
    for (const f of big) out.push({ kind:"fire", lat:f.lat, lon:f.lon, it:f, zoom: 1700, title:`${f.n.toLocaleString("en-US")} fire detections`, place: `around ${llTxt(f.lat, f.lon)}`,
      rows:[["In this 1° area", `${f.n} in the past 24 hours`], ["Worldwide", `${D.fireN.toLocaleString("en-US")} detections in 24 hours`]],
      means:"Hot spots seen by NASA's MODIS instruments on the Terra and Aqua satellites: wildfires, farm burning and other fires.", src:"NASA FIRMS" });
    for (const a of D.alerts.slice(0, 10)) out.push({ kind:"alert", lat:a.lat, lon:a.lon, it:a, zoom: /drought/i.test(a.event) ? 1100 : 1700, title: `${a.event} · ${a.level} alert`, place: a.name || a.area,
      rows:[["Alert level", `${a.level} (GDACS: ${a.sev === "Extreme" ? "highest of three" : "middle of three"})`], ["Country", a.area || "not given"], ["Since", a.from && isFinite(a.from) ? a.from.toLocaleDateString("en-US", { month:"short", day:"numeric", year:"numeric" }) : "not given"]],
      means: (a.desc ? a.desc + ". " : "") + "GDACS rates the likely humanitarian impact of disasters worldwide: green, orange or red.", src: "GDACS (UN / European Commission)" });
    if (TT.hi) out.push({ kind:"hot", lat:TT.hi.lat, lon:TT.hi.lon, temp:true, zoom: 1100, title: fmtC(TT.hi.c), place: llTxt(TT.hi.lat, TT.hi.lon),
      rows:[["Model time", hm(TT.at)], ["Measured", "2 m above the ground"]], means:"The warmest land point on NOAA's GFS forecast model grid right now (points 1° apart).", src:"NOAA NCEP GFS model" });
    if (TT.lo) out.push({ kind:"cold", lat:TT.lo.lat, lon:TT.lo.lon, temp:true, zoom: 1100, title: fmtC(TT.lo.c), place: llTxt(TT.lo.lat, TT.lo.lon),
      rows:[["Model time", hm(TT.at)], ["Measured", "2 m above the ground"]], means:"The coldest land point on NOAA's GFS forecast model grid right now (points 1° apart).", src:"NOAA NCEP GFS model" });
    out.push({ kind:"world", lat: 15, lon: (subSolar(new Date()).lon + 360) % 360 - 180, temp:true, zoom: 0, title:"Earth right now", place:"air temperature in colour, every live event on top", src:"USGS · NWS · NOAA · NASA" });
    return out;
  }
  function wrap(g, text, maxW){ const words = String(text).split(" "), lines = []; let l = ""; for (const w of words) { const t = l ? l + " " + w : w; if (g.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); return lines; }
  /* ================= Earth Watch world desk (preview 12/18): Weather's new desk, on the whole planet =================
     Starts on the whole Earth (night lights, wind, lightning, city temperatures), visits two events, then back to the whole Earth.
     Slim panels: left = what is happening on Earth now, by type, with places; right = world clocks, people watching, the event in focus. */
  const WXD = Q.get("ewdata") || "https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/data/wx/";
  const YT_EW = Q.get("yt") || "yg8_yXVVW2c";
  const X = { wind:null, wm:null, glm:null, watch:null, started:false };
  async function getBin(u){ const r = await fetch(u, { cache:"no-store" }); if (!r.ok) throw r.status; return new Uint8Array(await r.arrayBuffer()); }
  async function loadWind(){ try { const t = Math.floor(Date.now() / 6e5), m = await getJSON(WXD + "wind_g.json?t=" + t, 600), b = await getBin(WXD + "wind_g.bin?t=" + t);
    if (b.length === m.nx * m.ny * 2) { X.wind = b; X.wm = m; } } catch(e) {} }
  async function loadGlm(){ try { X.glm = await getJSON(WXD + "glm.json?t=" + Math.floor(Date.now() / 3e5), 290); } catch(e) {} }
  async function loadWatch(){ try { const j = await getJSON("https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/stats/history.json?t=" + Math.floor(Date.now() / 3e5), 290);
    const pt = (j.points || []).slice(-1)[0], v = pt && pt.v && pt.v[YT_EW]; X.watch = v && v[1] != null && Date.now() / 1000 - pt.t < 3600 ? { n: v[1], t: new Date(pt.t * 1000) } : null; } catch(e) {} }
  function startX(){ if (X.started) return; X.started = true; if (window.ELWATCH) ELWATCH.start({ match: /Earth Watch|Global Events|Emergency Notifications/i, id: YT_EW }); const ev = (f, ms) => { f(); setInterval(f, ms); }; ev(loadWind, 30 * 60e3); ev(loadWorldWx, 20 * 60e3); cities(); ev(loadGlm, 5 * 60e3); ev(loadWatch, 5 * 60e3); }
  // Real satellite Earth (Peter 12/19): NOAA GOES-19 (East) and GOES-18 (West) full-disk GeoColor images of the past hour, played as a loop and
  // refreshed every 10 minutes, so the clouds move. Events are placed on the disk exactly as the satellite sees them. Off by default; ?real turns it on.
  const GEO = { E:{ sat:"GOES19", name:"GOES-East", sub:-75.2, fr:[] }, W:{ sat:"GOES18", name:"GOES-West", sub:-137.0, fr:[] } },
    GEO_H = 42164 / 6378.137, GEO_E = .151872, GEO_K = Math.asin(6378.137 / 42164), GEO_N = LITE ? 6 : 7, GEO_SZ = LITE ? "678x678" : "1808x1808", geoOn = Q.has("real");   // Peter 12/19: the cloud overlay was too much on the globe; off unless ?real
  async function loadGeo(k){ const s = GEO[k], dir = `https://cdn.star.nesdis.noaa.gov/${s.sat}/ABI/FD/GEOCOLOR/`;
    try { const html = await (await fetch(dir, { cache:"no-store" })).text();
      const names = [...new Set([...html.matchAll(new RegExp(`(\\d{11})_${s.sat}-ABI-FD-GEOCOLOR-${GEO_SZ}\\.jpg`, "g"))].map(m => m[1]))].sort().slice(-GEO_N);
      const keep = s.fr.filter(f => names.includes(f.id)), have = new Set(keep.map(f => f.id));
      for (const id of names) { if (have.has(id)) continue; const im = new Image(); im.src = dir + `${id}_${s.sat}-ABI-FD-GEOCOLOR-${GEO_SZ}.jpg`;
        await new Promise(r => { im.onload = im.onerror = r; });
        if (im.naturalWidth) keep.push({ id, im, at: new Date(Date.UTC(+id.slice(0, 4), 0, +id.slice(4, 7), +id.slice(7, 9), +id.slice(9, 11))) }); }
      s.fr = keep.sort((a, b) => a.id < b.id ? -1 : 1); } catch(e) {} }
  function startGeo(){ if (GEO.started || !geoOn) return; GEO.started = true; const go = () => { loadGeo("E").then(() => loadGeo("W")); }; go(); setInterval(go, 10 * 60e3); }
  function geoFrame(s, ms){ const f = s.fr; if (f.length < 2) return f[0] || null; const step = LITE ? 700 : 500, hold = 2500, t = ms % ((f.length - 1) * step + hold); return f[Math.min(f.length - 1, Math.floor(t / step))]; }
  function geoProj(s, cx, cy, R){ const H = GEO_H; // latitude/longitude -> the point on the disk where the satellite sees it (z > 0: on the side it sees)
    return (lat, lon) => { const la = lat * RAD, dl = (lon - s.sub) * RAD, x = Math.cos(la) * Math.cos(dl), y = Math.cos(la) * Math.sin(dl), z = Math.sin(la);
      return { x: cx + Math.atan(y / (H - x)) / GEO_K * R, y: cy - Math.atan(z / Math.hypot(H - x, y)) / GEO_K * R, z: x - 1 / H }; }; }
  function drawGeo(g, s, cx, cy, R, ms, a){ const f = geoFrame(s, ms); if (!f) return null; const h = R * GEO_E / GEO_K;
    g.save(); g.globalAlpha = a; g.beginPath(); g.arc(cx, cy, R * 1.003, 0, 7); g.clip(); g.beginPath(); g.rect(cx - h, cy - h, 2 * h, 2 * h * .968); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(f.im, cx - h, cy - h, 2 * h, 2 * h); g.restore(); return f; }
  function windAt(lon, lat){ const m = X.wm, b = X.wind; if (!m) return null; const fy = (m.lat0 - lat) / m.d; if (fy < 0 || fy >= m.ny - 1) return null;
    let fx = ((lon - m.lon0) % 360 + 360) % 360 / m.d; const x = fx | 0, y = fy | 0, ax = fx - x, ay = fy - y, x1 = (x + 1) % m.nx, n = m.nx * m.ny;
    const s2 = o => (b[o + y * m.nx + x] * (1 - ax) + b[o + y * m.nx + x1] * ax) * (1 - ay) + (b[o + (y + 1) * m.nx + x] * (1 - ax) + b[o + (y + 1) * m.nx + x1] * ax) * ay;
    return [s2(0) / 3 - 40, s2(n) / 3 - 40]; }
  // air temperature at a place from the GFS grid (1°, nearest four points)
  function tempAt(lat, lon){ const b = TT.grid; if (!b) return null; const gy = Math.max(0, Math.min(179.999, 90 - lat)), gx = ((lon % 360) + 360) % 360, r = gy | 0, c = gx | 0, fy = gy - r, fx = gx - c;
    const v = (rr, cc) => b[rr * 360 + (cc % 360)]; const a = [v(r, c), v(r, c + 1), v(r + 1, c), v(r + 1, c + 1)]; if (a.includes(255)) return null;
    return ((a[0] * (1 - fx) + a[1] * fx) * (1 - fy) + (a[2] * (1 - fx) + a[3] * fx) * fy) / 2 - 70; }
  const CITIES = [["New York",40.71,-74.01],["Los Angeles",34.05,-118.24],["Chicago",41.88,-87.63],["Mexico City",19.43,-99.13],["Toronto",43.65,-79.38],["Vancouver",49.28,-123.12],
    ["Anchorage",61.22,-149.9],["Honolulu",21.31,-157.86],["Miami",25.76,-80.19],["Denver",39.74,-104.99],["Bogotá",4.71,-74.07],["Lima",-12.05,-77.04],["São Paulo",-23.55,-46.63],
    ["Buenos Aires",-34.6,-58.38],["Reykjavík",64.15,-21.94],["Nuuk",64.18,-51.72],["London",51.51,-0.13],["Paris",48.86,2.35],["Madrid",40.42,-3.7],["Berlin",52.52,13.4],["Rome",41.9,12.5],
    ["Moscow",55.76,37.62],["Istanbul",41.01,28.98],["Cairo",30.04,31.24],["Lagos",6.52,3.38],["Nairobi",-1.29,36.82],["Johannesburg",-26.2,28.05],["Kinshasa",-4.44,15.27],
    ["Dubai",25.2,55.27],["Tehran",35.69,51.39],["Delhi",28.61,77.21],["Mumbai",19.08,72.88],["Dhaka",23.81,90.41],["Bangkok",13.76,100.5],["Singapore",1.35,103.82],["Jakarta",-6.2,106.85],
    ["Beijing",39.9,116.4],["Shanghai",31.23,121.47],["Seoul",37.57,126.98],["Tokyo",35.68,139.69],["Manila",14.6,120.98],["Sydney",-33.87,151.21],["Perth",-31.95,115.86],
    ["Auckland",-36.85,174.76],["Yakutsk",62.03,129.73],["Novosibirsk",55.0,82.93],["Ulaanbaatar",47.89,106.91],["McMurdo Station",-77.85,166.67],["Cape Town",-33.92,18.42],["Riyadh",24.71,46.68]];
  const CLOCKS = [["Los Angeles","America/Los_Angeles",34.05,-118.24],["New York","America/New_York",40.71,-74.01],["São Paulo","America/Sao_Paulo",-23.55,-46.63],["London","Europe/London",51.51,-0.13],
    ["Cairo","Africa/Cairo",30.04,31.24],["Delhi","Asia/Kolkata",28.61,77.21],["Tokyo","Asia/Tokyo",35.68,139.69],["Sydney","Australia/Sydney",-33.87,151.21]];
  const sunAlt = (lat, lon, s) => Math.asin(Math.sin(lat * RAD) * Math.sin(s.dec) + Math.cos(lat * RAD) * Math.cos(s.dec) * Math.cos((lon - s.lon) * RAD)) / RAD;
  const fmtCF = c => `${Math.round(c)}°C ${Math.round(c * 9 / 5 + 32)}°F`;
  const tcss = c => `rgb(${tColor(c).map(v => Math.round(Math.min(255, v * .55 + 115))).join(",")})`;   // lighter, for text on the dark globe
  function fitT(g, t, w){ t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 3 && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; }
  function rr(g, x, y, w, h, r){ g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  const shortPlace = p => String(p || "").replace(/^\d+\s*km\s+[NSEW]{1,3}\s+of\s+/i, "").trim();   // "80 km N of Ruteng, Indonesia" → "Ruteng, Indonesia"; "south of Africa" stays
  const PW = 350, PL = 24, PR = 1546, PT = 210, PB = 938;
  function panelBox(g, x, y, w, h){ g.fillStyle = "rgba(6,10,18,.8)"; rr(g, x, y, w, h, 14); g.fill(); g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1.2; g.stroke(); }
  function sym(g, kind, x, y, s){ s = s || 1; g.save(); g.translate(x, y);
    if (kind === "quake") { g.fillStyle = EWC.quake; g.beginPath(); g.arc(0, 0, 7 * s, 0, 7); g.fill(); g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 1.2; g.stroke(); }
    else if (kind === "volcano") { g.fillStyle = EWC.volcano; g.beginPath(); g.moveTo(0, -8 * s); g.lineTo(8 * s, 6 * s); g.lineTo(-8 * s, 6 * s); g.closePath(); g.fill(); }
    else if (kind === "storm") { g.strokeStyle = EWC.storm; g.lineWidth = 3; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(0, 0, 7 * s, i * Math.PI, i * Math.PI + 2.2); g.stroke(); } }
    else if (kind === "fire") { g.fillStyle = EWC.fire; g.beginPath(); g.arc(0, 0, 5 * s, 0, 7); g.fill(); }
    else if (kind === "flood") { g.fillStyle = "rgba(0,210,90,.55)"; g.strokeStyle = "#2fd06a"; g.lineWidth = 1.5; g.fillRect(-7 * s, -6 * s, 14 * s, 12 * s); g.strokeRect(-7 * s, -6 * s, 14 * s, 12 * s); }
    else if (kind === "alert") { g.rotate(Math.PI / 4); g.fillStyle = EWC.alert; g.fillRect(-5 * s, -5 * s, 10 * s, 10 * s); }
    else if (kind === "bolt") { g.fillStyle = "#fff36a"; g.beginPath(); g.moveTo(2 * s, -9 * s); g.lineTo(-5 * s, 1 * s); g.lineTo(0, 1 * s); g.lineTo(-2 * s, 9 * s); g.lineTo(5 * s, -1 * s); g.lineTo(0, -1 * s); g.closePath(); g.fill(); }
    else if (kind === "wind") { g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.6; for (const dy of [-4, 0, 4]) { g.beginPath(); g.moveTo(-9 * s, dy * s); g.quadraticCurveTo(0, (dy - 3) * s, 9 * s, dy * s); g.stroke(); } }
    g.restore(); }

  function leftPanel(g){ const x = PL, w = PW; panelBox(g, x, PT, w, PB - PT); const L = x + 18, Wd = w - 36; let y = PT + 34;
    g.textAlign = "left"; g.font = `800 17px ${FONT}`; g.fillStyle = "#7fd0ff"; g.fillText("ON EARTH RIGHT NOW", L, y); if (D.at.quakes) { g.textAlign = "right"; g.font = `600 13px ${FONT}`; g.fillStyle = GREY; g.fillText(`checked ${Math.max(0, Math.round((Date.now() - D.at.quakes) / 1000))} s ago`, L + Wd, y); g.textAlign = "left"; } y += 14;
    const rows = [];
    const qs = D.quakes, big = qs.filter(q => q.mag >= 4.5);
    if (D.at.quakes) rows.push(["quake", qs.length, "earthquakes M2.5+, past 24 h", big.length ? `${big.length} at M4.5+ · ` + big.slice(0, 3).map(q => `M${q.mag.toFixed(1)} ${shortPlace(q.place)}`).join(" · ") : "none at M4.5+"]);
    if (D.at.volcanoes) { const er = D.volcanoes.filter(v => /erupt/i.test(v.status) || /warning|watch/i.test(v.level)).length;
      rows.push(["volcano", D.volcanoes.length, "active volcanoes this week", (er ? `${er} erupting or on watch: ` : "") + D.volcanoes.slice(0, 3).map(v => v.name).join(", ") || "none reported", 1]); }
    if (D.at.storms) rows.push(["storm", D.storms.length, D.storms.length === 1 ? "tropical cyclone" : "tropical cyclones", D.storms.map(s => s.name + (isFinite(s.mph) ? ` ${s.mph} mph` : "")).join(" · ") || "none active worldwide (NOAA NHC · GDACS)"]);
    if (D.at.fires) rows.push(["fire", D.fireN.toLocaleString("en-US"), "fires seen from space, 24 h", `in ${D.fires.length.toLocaleString("en-US")} areas 1° wide · NASA FIRMS`]);
    if (D.at.warnings || D.at.alerts) { const fl = floods(), wf = D.wfloods || []; rows.push(["flood", wf.length, "floods worldwide", [wf.slice(0, 3).map(f => f.area).join(", "), fl.length ? `+ ${fl.length} U.S. warnings` : ""].filter(Boolean).join(" ") || "none reported (GDACS)", 1]); }
    if (D.at.alerts) { const ev = {}; for (const a of D.alerts) ev[a.event] = (ev[a.event] || 0) + 1; const rd = D.alerts.filter(a => a.sev === "Extreme").length; const ty = {}; for (const a of D.alerts) ty[a.event] = (ty[a.event] || 0) + 1;
      rows.push(["alert", D.alerts.length, "other disaster alerts worldwide", D.alerts.length ? Object.entries(ty).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 ? "s" : ""}`).join(", ") + ` · ${rd} red · GDACS` : "none orange or red (GDACS)", 1]); }
    if (X.glm) rows.push(["bolt", X.glm.flashes.length, "lightning flashes, 15 min", "the Americas · NOAA GOES", 1]);
    const gap = rows.length > 6 ? 37 : 40; for (const [k, n, lab, sub, mx] of rows) { y += gap; sym(g, k, L + 9, y - 9, 1.15);
      g.font = `800 28px ${FONT}`; g.fillStyle = "#fff"; g.fillText(String(n), L + 28, y); const nw = g.measureText(String(n)).width;
      g.font = `600 16px ${FONT}`; g.fillStyle = "rgba(225,234,255,.92)"; g.fillText(fitT(g, lab, Wd - 36 - nw), L + 36 + nw, y - 2);
      g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(170,188,222,.88)"; const ls = mx === 1 ? [fitT(g, sub, Wd - 28)] : wrap(g, sub, Wd - 28).slice(0, 2); ls.forEach((l, i) => g.fillText(i === 1 && wrap(g, sub, Wd - 28).length > 2 ? fitT(g, l + " …", Wd - 28) : l, L + 28, y + 21 + i * 18)); y += 6 + ls.length * 18; }
    // earthquakes per hour, past 24 h
    if (qs.length && PB - 140 - y > 90) { y += rows.length > 6 ? 28 : 34; g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.85)"; g.fillText("EARTHQUAKES PER HOUR · PAST 24 H", L, y); y += 8;
      const nb = 24, cnt = new Array(nb).fill(0), mx = new Array(nb).fill(0), now = Date.now();
      for (const q of qs) { const h = Math.floor((now - q.at) / 36e5); if (h >= 0 && h < nb) { cnt[nb - 1 - h]++; mx[nb - 1 - h] = Math.max(mx[nb - 1 - h], q.mag); } }
      const top = Math.max(1, ...cnt), bh = Math.min(58, PB - 140 - y - 22), bw = Wd / nb;
      for (let i = 0; i < nb; i++) { const hh = Math.max(2, cnt[i] / top * bh); g.fillStyle = mx[i] >= 4.5 ? EWC.quake : "rgba(255,150,100,.55)"; g.fillRect(L + i * bw + 1, y + bh - hh, bw - 2, hh); }
      y += bh + 16; g.font = `500 12px ${FONT}`; g.fillStyle = "rgba(170,188,222,.75)"; g.fillText("24 h ago", L, y); g.textAlign = "right"; g.fillText(`now · most in one hour: ${top}`, L + Wd, y); g.textAlign = "left"; }
    // the key
    const ky = PB - 118; g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(L, ky - 22, Wd, 1);
    g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.85)"; g.fillText("MAP KEY", L, ky);
    const keys = [["quake", "Earthquake"], ["volcano", "Volcano alert"], ["fire", "Fires from space"], ["storm", "Tropical cyclone"], ["flood", "Flood (world · U.S. warning)"], ["bolt", "Lightning"], ["wind", "Wind at 10 m (GFS)"], ["alert", "Disaster alert (GDACS)"]];
    g.font = `500 13px ${FONT}`; keys.forEach(([k, t], i) => { const cx = L + (i % 2) * (Wd / 2), cy = ky + 22 + Math.floor(i / 2) * 22; sym(g, k, cx + 8, cy - 5, .8); g.fillStyle = "rgba(220,230,250,.9)"; g.fillText(fitT(g, t, Wd / 2 - 24), cx + 22, cy); });
  }

  /* ================= the 12/24 upgrade: weather at every event, real footage beside it, the place seen from space, and its history ================= */
  const ENG = BASE.replace(/globe\/$/, "");
  /* weather anywhere: NOAA GFS 1° grids mirrored hourly by tools/gfs_world.py (now + three 24-hour windows) */
  const WW = { m:null, b:null };
  async function loadWorldWx(){ try { const t = Math.floor(Date.now() / 6e5), m = await getJSON(WXD + "world.json?t=" + t, 600); if (WW.m && WW.m.valid === m.valid && WW.m.cycle === m.cycle) return;
    const b = await getBin(WXD + "world.bin?t=" + t); if (b.length === Object.keys(m.layers).length * m.nx * m.ny) { WW.m = m; WW.b = b; } } catch(e) {} }
  function ww(k, lat, lon){ const m = WW.m, l = m && m.layers[k]; if (!l) return null; const v = WW.b[l[0] * m.nx * m.ny + Math.max(0, Math.min(180, Math.round(90 - lat))) * m.nx + Math.round(((lon % 360) + 360) % 360) % m.nx]; return v === 255 ? null : v / l[1] + l[2]; }
  const DIR8 = d => ["N","NE","E","SE","S","SW","W","NW"][Math.round(((d % 360) + 360) % 360 / 45) % 8];
  const skyText = c => c < 12 ? "Clear sky" : c < 37 ? "Mostly clear" : c < 62 ? "Partly cloudy" : c < 87 ? "Mostly cloudy" : "Overcast";
  const wxIcon = t => /thunder/i.test(t) ? "storm" : /snow|ice|sleet|hail/i.test(t) ? "snow" : /rain|drizzle|shower/i.test(t) ? "rain" : /fog|mist|haze|smoke|dust|sand|ash/i.test(t) ? "fog" : /overcast|mostly cloudy|obscured/i.test(t) ? "cloud" : /partly|few|mostly clear/i.test(t) ? "part" : "clear";
  function wxModel(lat, lon){ // the forecast model's weather for this hour
    const c = tempAt(lat, lon); if (c == null) return null; const rate = ww("rate", lat, lon), pt = ww("ptype", lat, lon), cl = ww("cloud", lat, lon), rh = ww("rh", lat, lon), vis = ww("vis", lat, lon), gu = ww("gust", lat, lon), w = windAt(lon, lat);
    let text = ""; if (cl != null) text = pt ? (rate < .5 ? "Light " : rate > 7.6 ? "Heavy " : "") + ["", "rain", "snow", "freezing rain or ice"][pt] : vis < 1 && rh > 95 ? "Fog" : skyText(cl);
    return { c, text: text.charAt(0).toUpperCase() + text.slice(1), rh, cloud: cl, mph: w ? Math.hypot(w[0], w[1]) * 2.237 : null, dir: w ? DIR8(Math.atan2(-w[0], -w[1]) / RAD + 360) : "", gust: gu == null ? null : gu * 2.237, src: "NOAA GFS model" + (WW.m ? ", " + WW.m.valid.slice(11, 16) + " UTC" : "") }; }
  const outlook = (lat, lon) => WW.m ? [0, 1, 2].map(d => ({ hi: ww("hi" + d, lat, lon), lo: ww("lo" + d, lat, lon), mm: ww("pr" + d, lat, lon), sn: ww("sn" + d, lat, lon) })).filter(d => d.hi != null) : [];
  /* the nearest larger city (GeoNames, engine/cities.js): for "how far from people", local time, and which airport network to ask */
  let CITYROWS = null, cityLoad = null;
  function cities(){ return cityLoad || (cityLoad = (window.EL_CITIES ? Promise.resolve() : new Promise(res => { const s = document.createElement("script"); s.src = ENG + "cities.js?v=1"; s.onload = s.onerror = res; document.head.appendChild(s); })).then(() => { const C = window.EL_CITIES; if (!C) return;
      CITYROWS = C.rows.split("\n").map(l => { const [nm, cc, a1, la, lo, tz] = l.split("|"); return { name: nm.split("~")[0], cc, a1, lat: +la, lon: +lo, tz: C.tz[+tz] }; }); })); }
  const REG = (() => { try { return new Intl.DisplayNames(["en"], { type:"region" }); } catch(e) { return null; } })();
  function nearCity(lat, lon){ if (!CITYROWS) return null; let best = null, bd = 1e9; const cl = Math.cos(lat * RAD);
    for (const c of CITYROWS) { const dy = c.lat - lat, dx = ((c.lon - lon + 540) % 360 - 180) * cl, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = c; } }
    const y = Math.sin((lon - best.lon) * RAD) * cl, x = Math.cos(best.lat * RAD) * Math.sin(lat * RAD) - Math.sin(best.lat * RAD) * cl * Math.cos((lon - best.lon) * RAD);
    return Object.assign({ km: kmBetween(best, { lat, lon }), dir: DIR8(Math.atan2(y, x) / RAD + 360), label: best.cc === "US" ? `${best.name}, ${best.a1}` : `${best.name}${REG ? ", " + (REG.of(best.cc) || best.cc) : ""}` }, best); }
  /* what the nearest airport measured (METAR reports via the Iowa Environmental Mesonet): within 120 km and the past 2 hours, else the model speaks */
  const CA_PROV = { "01":"AB","02":"BC","03":"MB","04":"NB","05":"NL","07":"NS","08":"ON","09":"PE","10":"QC","11":"SK","12":"YT","13":"NT","14":"NU" };
  const SKYC = { CLR:"Clear sky", SKC:"Clear sky", CAVOK:"Clear sky", FEW:"Few clouds", SCT:"Partly cloudy", BKN:"Mostly cloudy", OVC:"Overcast", VV:"Sky obscured" };
  function metarText(x){ const w = String(x.wxcodes || ""), h = /\+/.test(w) ? "Heavy " : /(^|\s)-/.test(w) ? "Light " : "";
    const t = /TS/.test(w) ? "Thunderstorm" : /FZ(RA|DZ)/.test(w) ? h + "freezing rain" : /SN|SG|PL/.test(w) ? h + "snow" : /RA/.test(w) ? h + "rain" : /DZ/.test(w) ? "Drizzle" : /VA/.test(w) ? "Volcanic ash" : /FG/.test(w) ? "Fog" : /BR/.test(w) ? "Mist" : /HZ/.test(w) ? "Haze" : /FU/.test(w) ? "Smoke" : /DU|SA/.test(w) ? "Dust" : SKYC[x.skyc1] || "";
    return t.charAt(0).toUpperCase() + t.slice(1); }
  async function obsNear(lat, lon, city){ if (!city || city.km > 700) return null; const net = city.cc === "US" ? city.a1 + "_ASOS" : city.cc === "CA" ? `CA_${CA_PROV[city.a1] || "ON"}_ASOS` : city.cc + "__ASOS";
    const j = await getJSON("https://mesonet.agron.iastate.edu/api/1/currents.json?network=" + net, 600); let best = null;
    for (const x of j.data || []) { if (x.tmpf == null || x.lat == null || !x.utc_valid) continue; const at = Date.parse(x.utc_valid), mins = (Date.now() - at) / 60000; if (mins > 120 || mins < -10) continue;
      const km = kmBetween({ lat, lon }, x); if (km <= 120 && (!best || km < best.km)) best = { x, km, at }; }
    if (!best) return null; const x = best.x; let nm = String(x.name || x.station).replace(/_/g, " ").replace(/\s*\(.*\)\s*/, " ").trim(); if (nm === nm.toUpperCase()) nm = nm.toLowerCase().replace(/(^|[\s\/(-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
    nm = nm.replace(/\s+(intl|international|airport|apt|arpt|asos|awos)\.?$/i, "").replace(/\//g, " / ").replace(/\s+/g, " ");
    return { c: (x.tmpf - 32) * 5 / 9, text: metarText(x), rh: x.relh, mph: x.sknt == null ? null : x.sknt * 1.15078, dir: x.drct == null ? "" : DIR8(x.drct), gust: x.gust ? x.gust * 1.15078 : null, vis: x.vsby, at: best.at, name: nm, km: best.km }; }
  /* U.S. places: the National Weather Service's own forecast for that spot, the next three periods */
  async function nwsFor(st){ const H = { Accept:"application/geo+json" }, p = await getJSON(`https://api.weather.gov/points/${st.lat.toFixed(3)},${st.lon.toFixed(3)}`, 86400, H), f = await getJSON(p.properties.forecast, 1800, H);
    const l = (f.properties.periods || []).filter(x => new Date(x.endTime) > Date.now()).slice(0, 3).map(x => ({ name: x.name, day: x.isDaytime, c: x.temperatureUnit === "F" ? (x.temperature - 32) * 5 / 9 : x.temperature, text: x.shortForecast || "", pop: (x.probabilityOfPrecipitation || {}).value || 0 })); return l.length === 3 ? l : null; }
  /* earthquakes here before: the USGS catalogue, within 300 km */
  async function quakeHist(st){ const base = "https://earthquake.usgs.gov/fdsnws/event/1/", at = `latitude=${st.lat.toFixed(2)}&longitude=${st.lon.toFixed(2)}&maxradiuskm=300`, d30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const [a, b] = await Promise.all([getJSON(`${base}query?format=geojson&${at}&starttime=1900-01-01&orderby=magnitude&limit=1&minmagnitude=5`, 86400), getJSON(`${base}count?format=geojson&${at}&starttime=${d30}&minmagnitude=4.5`, 3600)]);
    const f = a.features && a.features[0]; return { big: f ? { id: f.id, mag: f.properties.mag, year: new Date(f.properties.time).getUTCFullYear(), place: f.properties.place || "" } : null, n30: b.count }; }

  /* real footage beside the event: short public-domain clips (U.S. government), each checked frame by frame, always labelled with what, where and when.
     Made 640 x 360 at 15 frames a second so the stream computers barely notice them. */
  const FOOT = {
    volcano: [
      { f:"volcano-ep57", what:"Kīlauea, Hawaii, at night", date:"Nov 23, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep45", what:"Kīlauea lava, Hawaii", date:"Apr 23, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep48", what:"Kīlauea lava fountain, Hawaii", date:"Jun 1, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep44", what:"Kīlauea lava, Hawaii", date:"Apr 9, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep43", what:"Kīlauea lava fountains, Hawaii", date:"Mar 10, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep46", what:"Kīlauea lava fountain, Hawaii", date:"May 5, 2026", by:"USGS", re:/k[iī]lauea/i },
      { f:"volcano-ep39", what:"Kīlauea, Hawaii, at night", date:"Dec 23, 2025", by:"USGS", re:/k[iī]lauea/i }],
    storm: [
      { f:"storm-franklin", what:"Hurricane Franklin from the Space Station", date:"Aug 29, 2023", by:"NASA", re:/franklin/i },
      { f:"storm-milton", what:"Hurricane Milton from the Space Station", date:"Oct 9, 2024", by:"NASA", re:/milton/i },
      { f:"storm-helene", what:"Hurricane Helene from the Space Station", date:"Sep 26, 2024", by:"NASA", re:/helene/i }],
    quake: [
      { f:"quake-ponce", what:"Quake cracks, Ponce, Puerto Rico", date:"Jan 2020", by:"USGS" },
      { f:"quake-station", what:"USGS earthquake sensor station, San Diego, California", date:"2019", by:"USGS" }],
    flood: [
      { f:"flood-lamar", what:"Lamar River flood, Yellowstone", date:"Jun 13, 2022", by:"NPS", re:/yellowstone|lamar/i },
      { f:"flood-elk", what:"Debris flow near Dayton, Wyoming", date:"Jul 2025", by:"USGS" },
      { f:"flood-yellowstone", what:"Flooded roads and rivers, Yellowstone", date:"Jun 2022", by:"NPS", re:/yellowstone/i },
      { f:"flood-silverado", what:"Flash flood, Orange County, California", date:"Jul 19, 2015", by:"USGS" }],
    fire: [
      { f:"fire-dragon", what:"Dragon Bravo Fire, Grand Canyon", date:"Jul 14, 2025", by:"NPS", re:/dragon bravo/i },
      { f:"fire-redwood", what:"Prescribed burn, Redwood National Park", date:"2016", by:"NPS" },
      { f:"fire-dragon-rim", what:"Dragon Bravo Fire, Grand Canyon", date:"Jul 14, 2025", by:"NPS", re:/dragon bravo/i }],
    drought: [
      { f:"drought-playa", what:"Dry lake bed, Death Valley, California", date:"date not given", by:"NPS" },
      { f:"drought-lakebed", what:"Dry lake bed, Death Valley, California", date:"date not given", by:"NPS" }],
    hot: [
      { f:"hot-sand", what:"Blowing sand, Death Valley, California", date:"date not given", by:"NPS", re:/death valley/i },
      { f:"hot-dunes", what:"Sand dunes, Death Valley, California", date:"date not given", by:"NPS", re:/death valley/i }],
    cold: [{ f:"cold-rim", what:"Snowstorm, Grand Canyon North Rim", date:"Dec 2009", by:"NPS" }]
  };
  const PIP = { el:null, seen:0, cur:null, k:{}, shown:false }, footKind = st => !st ? null : st.kind === "alert" ? (/drought/i.test(st.it && st.it.event || st.title) ? "drought" : /fire/i.test(st.title) ? "fire" : null) : st.kind;
  function pipSet(){ const L = PIP.list, c = L && L.length ? L[PIP.i % L.length] : null; PIP.cur = c; if (!c) return; const v = PIP.el; v.src = ENG + "footage/" + c.f + ".mp4?v=1"; v.load(); if (PIP.shown) v.play().catch(() => {}); }
  function pipFor(st, canvas){ // a new event: line up its clips; a clip of the very place goes first, and every clip gets its turn
    const k = footKind(st), all = FOOT[k] || []; if (!PIP.el) { const v = PIP.el = document.createElement("video"); v.id = "ewPip"; v.muted = true; v.playsInline = true; v.setAttribute("muted", ""); v.preload = "auto";
      v.style.cssText = "position:absolute;left:0;top:0;opacity:0;object-fit:cover;pointer-events:none;background:#05080f;z-index:" + (getComputedStyle(canvas).zIndex || "auto"); v.onended = () => { PIP.i++; pipSet(); }; v.onerror = () => { if (PIP.cur) PIP.cur.bad = true; PIP.list = (PIP.list || []).filter(c => !c.bad); if (PIP.list.length) pipSet(); else PIP.cur = null; };
      canvas.insertAdjacentElement("afterend", v); }
    const ok = all.filter(c => !c.bad), n = PIP.k[k] = (PIP.k[k] || 0) + 1, name = (st.it && st.it.name) || st.title, own = ok.filter(c => c.re && c.re.test(name)); PIP.list = ok.length ? ok.map((c, i) => ok[(i + n - 1) % ok.length]) : []; if (own.length) PIP.list = PIP.list.filter(c => own.includes(c));
    PIP.i = 0; PIP.own = own.length > 0; pipSet(); }
  function pipPlace(canvas, r, a){ const v = PIP.el; if (!v) return; PIP.seen = Date.now(); const on = a > 0 && !!PIP.cur; if (on !== PIP.shown) { PIP.shown = on; if (on) v.play().catch(() => {}); else v.pause(); } if (!on) { v.style.opacity = 0; return; }
    const cw = canvas.clientWidth, ch = canvas.clientHeight, s = Math.max(cw / 1920, ch / 1080), ox = canvas.offsetLeft + (cw - 1920 * s) / 2, oy = canvas.offsetTop + (ch - 1080 * s) / 2;   // the canvas is drawn object-fit: cover
    const key = [r.x, r.y, r.w, r.h, s, ox, oy].join(); if (PIP.key !== key) { PIP.key = key; Object.assign(v.style, { left: ox + r.x * s + "px", top: oy + r.y * s + "px", width: r.w * s + "px", height: r.h * s + "px", borderRadius: `${16 * s}px ${16 * s}px 0 0` }); }
    v.style.opacity = a.toFixed(2); }
  setInterval(() => { if (PIP.shown && Date.now() - PIP.seen > 900) { PIP.shown = false; PIP.el.pause(); PIP.el.style.opacity = 0; } }, 400);   // the globe is off screen: so is its small picture

  /* the place from space: the newest geostationary pictures through NASA GIBS as a short loop (Americas: NOAA GOES; Asia-Pacific: JMA Himawari); elsewhere one VIIRS picture a day */
  const GSAT = [{ k:"E", sub:-75.2, lay:"GOES-East_ABI_GeoColor", name:"NOAA GOES-East", back:60 }, { k:"W", sub:-137, lay:"GOES-West_ABI_GeoColor", name:"NOAA GOES-West", back:120 }, { k:"H", sub:140.7, lay:"Himawari_AHI_Band13_Clean_Infrared", name:"JMA Himawari infrared", back:40 }];
  const SL = {}; let probe = null;
  function dark(im){ if (!probe) { probe = document.createElement("canvas"); probe.width = 16; probe.height = 9; } const g = probe.getContext("2d", { willReadFrequently:true }); g.drawImage(im, 0, 0, 16, 9); const d = g.getImageData(0, 0, 16, 9).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (144 * 3) < 3; }
  function satLoop(st){ const key = st.lat.toFixed(1) + "|" + st.lon.toFixed(1), old = SL[key]; if (old && Date.now() - old.t < 20 * 60e3) return old;
    const ang = s => Math.acos(Math.cos(st.lat * RAD) * Math.cos((st.lon - s.sub) * RAD)) / RAD, s = GSAT.slice().sort((a, b) => ang(a) - ang(b))[0], geo = ang(s) < 62;
    const h = 9, w = h * 16 / 9 / Math.max(.35, Math.cos(st.lat * RAD)), rec = SL[key] = { t: Date.now(), fr: [], name: geo ? s.name : "NASA VIIRS true colour", geo };
    const box = `${(st.lat - h / 2).toFixed(2)},${(st.lon - w / 2).toFixed(2)},${(st.lat + h / 2).toFixed(2)},${(st.lon + w / 2).toFixed(2)}`, ten = Math.floor(Date.now() / 6e5) * 6e5;
    const at = geo ? [150, 120, 90, 60, 30, 0].map(m => new Date(ten - (m + s.back) * 60e3)) : [3, 2, 1].map(d => new Date(Date.now() - d * 864e5)); let night = false, lay = geo ? s.lay : "VIIRS_NOAA20_CorrectedReflectance_TrueColor";
    (async () => { for (let i = 0; i < at.length; i++) await new Promise(res => { const d = at[i]; const im = new Image(); im.crossOrigin = "anonymous"; im.onerror = res; im.onload = () => { try { if (!dark(im)) rec.fr.push({ im, d });
      else if (!night && !(geo && /Infrared/.test(lay))) { night = true; rec.fr = []; i = -1; lay = geo ? lay.replace("GeoColor", "Band13_Clean_Infrared") : "VIIRS_NOAA20_Brightness_Temp_BandI5_Night"; rec.name = geo ? s.name + " infrared" : "NASA VIIRS heat, night"; } } catch(e) {} res(); };
      im.src = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${lay}&CRS=EPSG:4326&BBOX=${box}&WIDTH=512&HEIGHT=288&FORMAT=image/jpeg&TIME=${geo ? d.toISOString().slice(0, 19) + "Z" : d.toISOString().slice(0, 10)}`; }); rec.done = true; })();
    const ks = Object.keys(SL); if (ks.length > 10) delete SL[ks[0]]; return rec; }

  function closeUp(st){ const d = new Date(Date.now() - 864e5), h = 2.4, w = h * 16 / 9 / Math.max(.3, Math.cos(st.lat * RAD)), im = new Image(), rec = { d, im, ok:false }; im.crossOrigin = "anonymous"; im.onload = () => { try { rec.ok = !dark(im); } catch(e) {} };   // yesterday, true colour: for events without footage
    im.src = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&CRS=EPSG:4326&BBOX=${(st.lat - h / 2).toFixed(3)},${(st.lon - w / 2).toFixed(3)},${(st.lat + h / 2).toFixed(3)},${(st.lon + w / 2).toFixed(3)}&WIDTH=1024&HEIGHT=576&FORMAT=image/jpeg&TIME=${d.toISOString().slice(0, 10)}`; return rec; }
  function enrich(st, canvas){ // everything the event's panels need, asked for while the globe is still flying there
    pipFor(st, canvas); st.sat = satLoop(st); if (!PIP.cur) st.close = closeUp(st);
    cities().then(() => { st.city = nearCity(st.lat, st.lon); st.facts = null; if (st.city.cc === "US" && st.city.km < 400) nwsFor(st).then(f => { st.nws = f; }).catch(() => {}); return obsNear(st.lat, st.lon, st.city); }).then(o => { st.obs = o; }).catch(() => {});
    if (st.kind === "quake") quakeHist(st).then(h => { st.hist = h; st.facts = null; }).catch(() => {}); }

  function drawWx(g, k, x, y, s, day){ // weather symbols, drawn (no pictures needed); x, y = centre
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = "round";
    const sun = (cx, cy, r) => { g.fillStyle = "#ffd23f"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = "#ffd23f"; g.lineWidth = 2.4; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4)); g.lineTo(cx + Math.cos(a) * (r + 8), cy + Math.sin(a) * (r + 8)); g.stroke(); } };
    const moon = (cx, cy, r) => { g.fillStyle = "#cfd8ff"; g.beginPath(); g.arc(cx, cy, r, Math.PI * .3, Math.PI * 1.7); g.arc(cx + r * .55, cy, r * .85, Math.PI * 1.6, Math.PI * .4, true); g.closePath(); g.fill(); };
    const cloud = (cx, cy, c) => { g.fillStyle = c; g.beginPath(); g.arc(cx - 9, cy + 2, 7, 0, 7); g.arc(cx, cy - 4, 9.5, 0, 7); g.arc(cx + 10, cy + 2, 7, 0, 7); g.rect(cx - 9, cy, 19, 9); g.fill(); };
    if (k === "clear") (day ? sun : moon)(0, 0, 9); else if (k === "part") { (day ? sun : moon)(-7, -6, 7); cloud(3, 5, "#dfe7f5"); }
    else if (k === "fog") { g.strokeStyle = "#c4cede"; g.lineWidth = 3; for (const dy of [-8, -1, 6]) { g.beginPath(); g.moveTo(-14, dy); g.lineTo(14, dy); g.stroke(); } }
    else { cloud(0, -3, k === "cloud" ? "#c9d3e4" : "#aab7cd"); if (k === "rain") { g.strokeStyle = "#5fb4ff"; g.lineWidth = 2.6; for (const dx of [-8, 0, 8]) { g.beginPath(); g.moveTo(dx + 1, 10); g.lineTo(dx - 2, 17); g.stroke(); } }
      if (k === "snow") { g.fillStyle = "#fff"; for (const [dx, dy] of [[-8, 11], [0, 15], [8, 11]]) { g.beginPath(); g.arc(dx, dy, 2.5, 0, 7); g.fill(); } }
      if (k === "storm") { g.fillStyle = "#ffd23f"; g.beginPath(); g.moveTo(3, 5); g.lineTo(-6, 13); g.lineTo(0, 13); g.lineTo(-3, 20); g.lineTo(7, 11); g.lineTo(1, 11); g.closePath(); g.fill(); } }
    g.restore(); }
  const mmTxt = mm => mm < .5 ? "dry" : mm < 10 ? `${mm.toFixed(0)} mm` : `${Math.round(mm)} mm`, inTxt = mm => `${(mm / 25.4).toFixed(mm < 25 ? 1 : 0)} in`;
  const cf = c => `${Math.round(c)}°C`, ff = c => `${Math.round(c * 9 / 5 + 32)}°F`, GREY = "rgba(170,188,222,.92)";
  const secHead = (g, t, L, y, Wd, right) => { g.textAlign = "left"; g.font = `800 15px ${FONT}`; g.fillStyle = "#7fd0ff"; g.fillText(t, L, y); if (right) { g.textAlign = "right"; g.font = `600 13px ${FONT}`; g.fillStyle = GREY; g.fillText(right, L + Wd, y); g.textAlign = "left"; } };

  function clocksBlock(g, L, Wd, nows, s){ let y = PT + 34; const set = CLOCKS.slice(Math.floor(nows / 12e3) % 2 * 4).slice(0, 4);   // four at a time, the other four 12 seconds later
    secHead(g, "WORLD CLOCKS", L, y, Wd); g.textAlign = "right"; g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(nows.toISOString().slice(11, 19) + " UTC", L + Wd, y); g.textAlign = "left"; y += 10;
    set.forEach(([n, tz, la, lo], i) => { const cx = L + (i % 2) * (Wd / 2), cy = y + 26 + Math.floor(i / 2) * 44; let t = ""; try { t = new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: tz }).format(nows); } catch(e) {}
      const day = sunAlt(la, lo, s) > -.8; g.fillStyle = day ? "#ffd23f" : "#9fb4ff"; g.beginPath(); g.arc(cx + 6, cy - 6, 5, 0, 7); g.fill(); if (!day) { g.fillStyle = "rgba(6,10,18,1)"; g.beginPath(); g.arc(cx + 9, cy - 8, 4.5, 0, 7); g.fill(); }
      g.font = `800 21px ${FONT}`; g.fillStyle = "#fff"; g.fillText(t, cx + 18, cy); g.font = `500 14px ${FONT}`; g.fillStyle = GREY; g.fillText(n, cx + 18, cy + 17); });
    return y + 26 + 2 * 44 - 8; }
  function watchBlock(g, L, Wd, y){ const EW = window.ELWATCH, n = EW ? EW.now : (X.watch && X.watch.n), m = EW ? EW.most : null; if (!(n > 0 || m > 0)) return y;   // watching now + most in the past 24 h (engine/watching.js)
    if (n > 0) { g.font = `800 24px ${FONT}`; g.fillStyle = "#ff6b6b"; const ns = String(n); g.fillText(ns, L, y + 8); const nw = g.measureText(ns).width; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText("watching now", L + nw + 8, y + 6); }
    if (m > 0) { g.textAlign = "right"; g.font = `800 20px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(String(m), L + Wd, y + 8); const mw = g.measureText(String(m)).width; g.font = `600 13px ${FONT}`; g.fillStyle = GREY; g.fillText("most, past 24 h", L + Wd - mw - 8, y + 6); g.textAlign = "left"; }
    return y + 26; }
  function weatherBlock(g, L, Wd, y, st, nows, s){ // the weather where the event is: measured if an airport is near, else NOAA's model; then the next three days
    const mod = wxModel(st.lat, st.lon), o = st.obs, w = o || mod; if (!w) return y; const day = sunAlt(st.lat, st.lon, s) > -.8; let lt = "";
    if (st.city && st.city.km < 1500) try { lt = new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: st.city.tz }).format(nows) + " there"; } catch(e) {}
    secHead(g, "WEATHER THERE NOW", L, y, Wd, lt); y += 48; const text = w.text || (mod && mod.text) || ""; if (text) drawWx(g, wxIcon(text), L + 26, y - 12, 1.5, day);
    const tx = L + (text ? 62 : 0); g.font = `800 38px ${FONT}`; g.fillStyle = tcss(w.c); g.fillText(cf(w.c), tx, y); const tw = g.measureText(cf(w.c)).width; g.font = `700 25px ${FONT}`; g.fillStyle = "#fff"; g.fillText(ff(w.c), tx + tw + 12, y);
    if (text) { y += 27; g.font = `700 19px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fitT(g, text, Wd - 62), tx, y); }
    const cells = []; if (w.mph != null) cells.push(["Wind", w.mph < 1 ? "calm" : `${w.dir ? w.dir + " " : ""}${Math.round(w.mph)} mph`]); const gu = o ? o.gust : mod && mod.gust; if (gu > 5) cells.push(["Gusts", `${Math.round(gu)} mph`]); if (w.rh != null) cells.push(["Humidity", `${Math.round(w.rh)}%`]);
    if (cells.length < 3 && o && o.vis != null) cells.push(["Visibility", o.vis >= 10 ? "10+ miles" : `${+o.vis.toFixed(1)} mi`]); if (cells.length < 3 && !o && mod.cloud != null && !(mod.rate > 0 && mod.cloud < 50)) cells.push(["Cloud", `${Math.round(mod.cloud)}%`]);
    y += 26; const cw = Wd / Math.max(1, cells.length); cells.forEach(([k, v], i) => { g.font = `600 13px ${FONT}`; g.fillStyle = GREY; g.fillText(k, L + i * cw, y); g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fitT(g, v, cw - 2), L + i * cw, y + 21); }); y += 41;
    g.font = `500 13px ${FONT}`; g.fillStyle = GREY; g.fillText(fitT(g, o ? `Measured at ${o.name}, ${Math.round(o.km)} km away, ${Math.max(0, Math.round((Date.now() - o.at) / 60000))} min ago` : w.src, Wd), L, y);
    const nws = st.nws, d = nws ? null : outlook(st.lat, st.lon); if (!nws && d.length !== 3) return y;
    y += 12; g.fillStyle = "rgba(255,255,255,.07)"; rr(g, L - 6, y, Wd + 12, 88, 8); g.fill(); const c3 = Wd / 3;
    for (let i = 0; i < 3; i++) { const cx = L + i * c3; g.font = `700 13px ${FONT}`; g.fillStyle = GREY; g.fillText(fitT(g, nws ? nws[i].name : ["Next 24 h", "24 to 48 h", "48 to 72 h"][i], c3 - 6), cx, y + 19); g.font = `700 17px ${FONT}`;
      if (nws) { const p = nws[i]; g.fillStyle = tcss(p.c); g.fillText(`${cf(p.c)} ${ff(p.c)}`, cx, y + 41); drawWx(g, wxIcon(/thunder/i.test(p.text) ? "thunder" : p.text.replace(/sunny/i, "clear")), cx + 10, y + 63, .62, p.day); g.font = `600 14px ${FONT}`; g.fillStyle = "#e4ecff"; g.fillText(p.pop > 0 ? `${p.pop}% wet` : "dry", cx + 26, y + 69); }
      else { const q = d[i], h = `${Math.round(q.hi)}°`; g.fillStyle = tcss(q.hi); g.fillText(h, cx, y + 41); const hw = g.measureText(h).width; g.fillStyle = tcss(q.lo); g.fillText(`${Math.round(q.lo)}°C`, cx + hw + 7, y + 41); const wet = q.mm >= .5, sn = wet && q.sn > 50; drawWx(g, wet ? sn ? "snow" : "rain" : "clear", cx + 10, y + 63, .62, true); g.font = `600 14px ${FONT}`; g.fillStyle = "#e4ecff"; g.fillText(mmTxt(q.mm), cx + 26, y + 69); } }
    y += 104; g.font = `500 12px ${FONT}`; g.fillStyle = GREY; g.fillText(nws ? "Forecast: National Weather Service" : "Forecast: NOAA GFS model, 100 km grid", L, y);
    return y; }
  function satBlock(g, L, Wd, y, st, ms){ const r = st.sat, room = PB - 48 - y, h = Math.round(Wd * 9 / 16); if (!r || !r.fr.length || room < 120) return; const n = r.fr.length, t = ms % ((n - 1) * 450 + 1800), f = r.fr[Math.min(n - 1, Math.floor(t / 450))];
    const ih = Math.min(h, room - 44), sh = ih / h * 288; y += 24; secHead(g, r.geo ? "FROM SPACE, PAST HOURS" : "FROM SPACE, PAST DAYS", L, y, Wd, r.geo ? f.d.toISOString().slice(11, 16) + " UTC" : f.d.toLocaleDateString("en-US", { month:"short", day:"numeric", timeZone:"UTC" })); y += 8;
    g.drawImage(f.im, 0, (288 - sh) / 2, 512, sh, L, y, Wd, ih); g.strokeStyle = "rgba(255,255,255,.4)"; g.lineWidth = 1; g.strokeRect(L, y, Wd, ih); const cx = L + Wd / 2, cy = y + ih / 2; g.strokeStyle = EWC[st.kind] || "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.stroke();
    g.font = `600 12px ${FONT}`; const cap = r.name + (r.geo ? "" : " · one a day") + " · NASA GIBS", cw = g.measureText(cap).width; g.fillStyle = "rgba(4,8,16,.72)"; g.fillRect(L, y + ih - 20, cw + 12, 20); g.fillStyle = "#e8f0ff"; g.fillText(cap, L + 6, y + ih - 6); }
  const WCITY = ["New York","London","Tokyo","Delhi","Sydney","São Paulo","Lagos","Los Angeles","Paris","Beijing","Cairo","Mexico City","Singapore","Moscow","Johannesburg","Buenos Aires","Istanbul","Mumbai","Seoul","Toronto","Bangkok","Nairobi","Madrid","Jakarta","Chicago","Berlin","Dubai","Manila","Reykjavík","Auckland"];
  function worldWxBlock(g, L, Wd, y, nows, s){ if (!TT.grid) return y; const per = 5, pg = Math.floor(nows / 8e3) % (WCITY.length / per); secHead(g, "WORLD WEATHER NOW", L, y, Wd, WW.m ? "rain, 24 h" : ""); y += 6;
    for (const n of WCITY.slice(pg * per, pg * per + per)) { const c = CITIES.find(x => x[0] === n), m = c && wxModel(c[1], c[2]); if (!m) continue; y += 30; if (m.text) drawWx(g, wxIcon(m.text), L + 13, y - 6, .72, sunAlt(c[1], c[2], s) > -.8);
      g.font = `600 17px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(fitT(g, n, 124), L + 34, y); g.font = `800 17px ${FONT}`; g.fillStyle = tcss(m.c); g.textAlign = "right"; g.fillText(cf(m.c), L + 214, y); g.fillStyle = "#fff"; g.font = `600 15px ${FONT}`; g.fillText(ff(m.c), L + 262, y);
      g.fillStyle = "#9fc6ff"; const mm = ww("pr0", c[1], c[2]); if (mm != null) g.fillText(mmTxt(mm), L + Wd, y); g.textAlign = "left"; }
    y += 20; g.font = `500 12px ${FONT}`; g.fillStyle = GREY; g.fillText("NOAA GFS model" + (WW.m ? " · rain includes melted snow" : ""), L, y);
    if (WW.m) { const best = (k, f) => CITIES.map(c => ({ n: c[0], v: ww(k, c[1], c[2]) })).filter(x => x.v != null && (!f || f(x))).sort((a, b) => b.v - a.v)[0], w = best("pr0"), gu = best("gust"); y += 6;
      for (const [k, v] of [w && w.v >= 1 ? ["Wettest next 24 h", `${w.n} ${Math.round(w.v)} mm`] : null, gu ? ["Strongest gusts now", `${gu.n} ${Math.round(gu.v * 2.237)} mph`] : null].filter(Boolean)) { y += 23; g.font = `600 14px ${FONT}`; g.fillStyle = GREY; g.fillText(k, L, y); g.textAlign = "right"; g.font = `700 15px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fitT(g, v, Wd - 140), L + Wd, y); g.textAlign = "left"; } }
    return y; }
  function rightPanel(g, st, next, frac, nows, ms){ const x = PR, w = PW; panelBox(g, x, PT, w, PB - PT); const L = x + 18, Wd = w - 36, s = subSolar(nows); let y = watchBlock(g, L, Wd, clocksBlock(g, L, Wd, nows, s)); if (!st) return; const col = EWC[st.kind] || "#fff";
    g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(L, y, Wd, 1); y += 26;
    if (st.kind === "world") { y = worldWxBlock(g, L, Wd, y, nows, s) + 34; const top = (S0.list || []).filter(a => a.kind !== "world"), n = Math.floor((PB - 60 - y) / 28);
      if (n > 1) { secHead(g, "BIGGEST STORIES NOW", L, y, Wd); y += 4; const kinds = ["quake", "volcano", "storm", "alert", "flood", "fire", "hot", "cold"], pick = []; for (let r = 0; pick.length < Math.min(n, 8) && r < 3; r++) for (const k of kinds) { const a = top.filter(q => q.kind === k)[r]; if (a && pick.length < n) pick.push(a); }
        for (const a of pick) { y += 28; sym(g, a.kind === "hot" || a.kind === "cold" ? "fire" : a.kind, L + 8, y - 6, .85); g.font = `600 16px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(fitT(g, deskLabel(a), Wd - 26), L + 24, y); } } }
    else { y = weatherBlock(g, L, Wd, y, st, nows, s); satBlock(g, L, Wd, y, st, ms); }
    const fy = PB - 34; g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(L, fy, Wd, 4); g.fillStyle = col; g.fillRect(L, fy, Wd * Math.max(0, Math.min(1, frac)), 4);   // time left on this stop, and what comes next
    if (next) { g.font = `600 14px ${FONT}`; g.fillStyle = GREY; g.fillText(fitT(g, "Next: " + (next.kind === "world" ? "the whole Earth" : KIND[next.kind].toLowerCase() + " · " + next.title), Wd), L, fy + 23); } }

  /* two small boxes under the whole-Earth view: the newest earthquake and the newest U.S. warning, with a running clock */
  function latest(g){ const q = D.quakes.reduce((a, b) => !a || b.at > a.at ? b : a, null), w = D.warnings.reduce((a, b) => !a || b.at > a.at ? b : a, null), run = d => { const s = Math.max(0, Math.round((Date.now() - d) / 1000)); return s < 3600 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s ago` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min ago`; };
    const box = (x, k, col, t, sub, at) => { const bw = 300, y = PB - 96; g.fillStyle = "rgba(6,10,18,.8)"; rr(g, x, y, bw, 96, 12); g.fill(); g.fillStyle = col; rr(g, x, y, 6, 96, 3); g.fill(); g.textAlign = "left"; g.font = `800 13px ${FONT}`; g.fillText(k, x + 18, y + 22);
      g.font = `800 20px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fitT(g, t, bw - 30), x + 18, y + 47); g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(225,234,255,.9)"; g.fillText(fitT(g, sub, bw - 30), x + 18, y + 67); g.fillStyle = "#ffd27a"; g.fillText(run(at), x + 18, y + 87); };
    if (q) box(PL + PW + 14, "NEWEST EARTHQUAKE · USGS", EWC.quake, `M${q.mag.toFixed(1)} ${shortPlace(q.place)}`, `${isFinite(q.depth) ? Math.round(q.depth) + " km deep" : ""}`, q.at);
    if (w) box(PR - 314, "NEWEST U.S. WARNING · NWS", w.color || EWC.alert, w.event, w.area, w.at); }
  /* the event card: the footage or the satellite picture on top, then what it is, the facts and the story */
  const CARD = { x: 1012, y: 224, w: 512, maxH: 712 }, VID = { x: CARD.x, y: CARD.y, w: CARD.w, h: 288 };
  function cardBox(cv){ const cw = cv.clientWidth, ch = cv.clientHeight, vw = ch ? 1080 * cw / ch : 1920, tall = !STREAM && vw < 1080; Object.assign(CARD, tall ? { x: Math.round(960 - Math.min(512, vw - 24) / 2), y: 322, w: Math.round(Math.min(512, vw - 24)), tall } : { x: 1012, y: 224, w: 512, tall });
    Object.assign(VID, { x: CARD.x, y: CARD.y, w: CARD.w, h: Math.round(CARD.w * 9 / 16) }); return tall; }   // upright phones see only the middle of the 16:9 picture
  const kmBetween = (a, b) => { const d = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2; return 12742 * Math.asin(Math.sqrt(d)); };
  const kmMi = km => `${Math.round(km).toLocaleString("en-US")} km · ${Math.round(km * .6214).toLocaleString("en-US")} mi`;
  function cardFacts(st, nows){ const f = (st.rows || []).filter(r => r[0] !== "Where" && !(r[0] === "Country" && st.kind !== "flood")), q = st.kind === "quake" ? st.it : null, near = (km, src) => D.quakes.filter(x => x !== src && kmBetween(x, st) < km), pr0 = ww("pr0", st.lat, st.lon);
    if (q) { const h = st.hist; if (h) { if (h.big) f.push(["Strongest within 300 km since 1900", h.big.id === q.id ? "this one" : `M${h.big.mag.toFixed(1)} in ${h.big.year}`]); f.push(["M4.5+ within 300 km, 30 days", h.n30 === 1 ? "1, this one" : `${h.n30}, this one included`]); }
      f.push(["\"Did you feel it?\"", q.felt ? `${q.felt.toLocaleString("en-US")} report${q.felt === 1 ? "" : "s"} to USGS` : "no reports to USGS yet"]); f.push(["USGS tsunami flag", q.tsunami ? "set: check tsunami.gov" : "not set"]); if (q.pager) f.push(["USGS PAGER alert", String(q.pager).replace(/^./, c => c.toUpperCase())]); }
    if (st.city) f.push(["Nearest larger city", `${st.city.label} · ${Math.round(st.city.km).toLocaleString("en-US")} km`]);
    if (q) { const n = near(500, q), big = n.reduce((a, b) => !a || b.mag > a.mag ? b : a, null); f.push(["Within 500 km, 24 h", `${n.length} other M2.5+` + (big ? ` · largest M${big.mag.toFixed(1)}` : "")]); }
    if (st.kind === "volcano") { const n = near(100); f.push(["M2.5+ earthquakes within 100 km, 24 h", n.length ? `${n.length}, largest M${Math.max(...n.map(x => x.mag)).toFixed(1)}` : "none"]); }
    if (st.kind === "flood" && pr0 != null) f.push(["Rain forecast there, next 24 h", pr0 < .5 ? "none (GFS)" : `${Math.round(pr0)} mm · ${inTxt(pr0)} (GFS)`]);
    if (/drought/i.test(st.title) && pr0 != null) { const t3 = pr0 + (ww("pr1", st.lat, st.lon) || 0) + (ww("pr2", st.lat, st.lon) || 0); f.push(["Rain forecast there, next 3 days", t3 < .5 ? "none (GFS)" : `${Math.round(t3)} mm · ${inTxt(t3)} (GFS)`]); }
    if (st.kind === "fire" || /fire/i.test(st.title)) { const rh = ww("rh", st.lat, st.lon), gu = ww("gust", st.lat, st.lon); if (rh != null) f.push(["Humidity there now", `${Math.round(rh)}% (GFS)`]); if (gu != null) f.push(["Gusts there now", `${Math.round(gu * 2.237)} mph (GFS)`]); }
    if (X.glm && st.lon > -170 && st.lon < -30 && Math.abs(st.lat) < 55) { const n = X.glm.flashes.filter(([la, lo]) => Math.abs(la - st.lat) < 2.5 && kmBetween({ lat: la, lon: lo }, st) < 200).length; if (n) f.push(["Lightning within 200 km, 15 min", `${n.toLocaleString("en-US")} flashes (NOAA GOES)`]); }
    const sh = st.kind === "volcano" ? showFor(st.title, nows) : null; if (sh) f.push(...sh);   // the event has its own Earthlight show
    f.push(["Where", llTxt(st.lat, st.lon)]); return f; }
  function popCard(g, st, a, nows, tc){ const cv = g.canvas; if (a <= 0 || !st || st.kind === "world") { pipPlace(cv, VID, 0); return; } const { x, y, w } = CARD, col = EWC[st.kind] || "#fff", P = 20, iw = w - 2 * P;
    g.save(); g.globalAlpha = a; g.textAlign = "left"; let facts = st.facts || (st.facts = cardFacts(st, nows)); if (CARD.tall) { const o = st.obs || wxModel(st.lat, st.lon); facts = (o ? [["Weather there now", `${cf(o.c)} · ${ff(o.c)}`]] : []).concat(facts).slice(0, 1); } const clip = PIP.cur, still = !clip && st.close && st.close.ok ? st.close : null, top = clip || still ? VID.h + 30 : 0;
    const cw = iw / 2 - 8, cells = []; let row = 0, cl = 0; g.font = `700 17px ${FONT}`;   // two facts to a row; a fact too long for half the card gets a row of its own
    for (const fct of facts) { const wide = g.measureText(fct[1]).width > cw; if (wide && cl) { row++; cl = 0; } cells.push({ fct, row, cl, wide }); if (wide || cl) { row++; cl = 0; } else cl = 1; }
    g.font = `500 16px ${FONT}`; const lines = st.means && !CARD.tall ? wrap(g, st.means, iw) : [], avail = CARD.maxH - top - 122 - 30, keep = Math.min(lines.length, lines.length > 5 ? 5 : lines.length), textH = keep ? keep * 22 + 16 : 0, rowsN = Math.min(row + cl, Math.max(1, Math.floor((avail - textH) / 50))), h = top + 122 + rowsN * 50 + textH + (CARD.tall ? 10 : 30);
    g.fillStyle = "rgba(6,10,18,.92)"; rr(g, x, y, w, h, 16); g.fill(); g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 1.5; g.stroke();
    if (top) { g.save(); rr(g, x, y, w, h, 16); g.clip(); if (still) g.drawImage(still.im, x, y, VID.w, VID.h);   // no fitting footage: the place itself, from space
      g.fillStyle = "#101a2c"; g.fillRect(x, y + VID.h, w, 30); g.restore(); const own = clip && PIP.own, tag = clip ? own ? "RECORDED" : "FILE FOOTAGE" : "SATELLITE"; g.font = `800 13px ${FONT}`; const tw = g.measureText(tag).width; g.fillStyle = "#ffd23f"; rr(g, x + 10, y + VID.h + 6, tw + 14, 19, 4); g.fill(); g.fillStyle = "#101010"; g.fillText(tag, x + 17, y + VID.h + 20);
      const cap = clip ? `${clip.what}, ${clip.date} · ${clip.by}` : `NASA VIIRS true colour · ${still.d.toLocaleString("en-US", { month:"short", day:"numeric", timeZone:"UTC" })} · NASA GIBS`; let cs = 14; do g.font = `600 ${cs}px ${FONT}`; while (g.measureText(cap).width > w - tw - 42 && --cs > 11); g.fillStyle = "#e8f0ff"; g.fillText(fitT(g, cap, w - tw - 42), x + tw + 34, y + VID.h + 20); }
    pipPlace(cv, VID, clip ? a : 0);
    g.fillStyle = col; g.fillRect(x, y + top + (top ? 0 : 14), 7, h - top - (top ? 16 : 28)); let yy = y + top + 30;
    g.font = `800 15px ${FONT}`; g.fillStyle = col; g.fillText(fitT(g, KIND[st.kind] + (st.isNew ? " · JUST REGISTERED" : ""), iw), x + P, yy);
    let fs = 34; g.font = `800 ${fs}px ${FONT}`; while (g.measureText(st.title).width > iw && fs > 22) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; } yy += 38; g.fillStyle = "#fff"; g.fillText(fitT(g, st.title, iw), x + P, yy);
    g.font = `600 18px ${FONT}`; g.fillStyle = "rgba(225,234,255,.92)"; yy += 26; g.fillText(fitT(g, st.place || "", iw), x + P, yy); yy += 12; g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x + P, yy, iw, 1); yy += 6;
    for (const { fct: [k, v], row: ri, cl: ci, wide } of cells) { if (ri >= rowsN) break; const cx = x + P + ci * (cw + 16), cy = yy + ri * 50 + 18, ww2 = wide ? iw : cw; g.font = `600 13px ${FONT}`; g.fillStyle = GREY; g.fillText(fitT(g, k, ww2), cx, cy); g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fitT(g, v, ww2), cx, cy + 21); }
    yy += rowsN * 50 + 10; if (keep) { const pages = Math.ceil(lines.length / keep), pg = Math.min(pages - 1, Math.floor(Math.max(0, tc) / pageMs(keep))); g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(225,234,255,.94)"; yy += 14; lines.slice(pg * keep, pg * keep + keep).forEach((l, i) => g.fillText(l, x + P, yy + i * 22));
      if (pages > 1) for (let i = 0; i < pages; i++) { g.beginPath(); g.arc(x + w - P - (pages - 1 - i) * 14, y + h - 18, 4, 0, 7); g.fillStyle = i === pg ? "#fff" : "rgba(255,255,255,.3)"; g.fill(); } }
    g.font = `500 13px ${FONT}`; g.fillStyle = GREY; if (!CARD.tall) g.fillText(fitT(g, "Source: " + (st.src || ""), iw - 70), x + P, y + h - 13); g.restore(); }
  const pageMs = n => n * 2000, tidy = t => String(t || "").replace(/([A-Za-zÀ-ž])\?s\b/g, "$1's").replace(/`/g, "ʻ");   // two seconds a line
  const deskLabel = a => a.kind === "quake" ? a.title.replace(" earthquake", "") + " · " + shortPlace(a.place) : a.kind === "hot" ? "Hottest on land · " + a.title.split(" · ")[0]
    : a.kind === "cold" ? "Coldest on land · " + a.title.split(" · ")[0] : a.kind === "flood" || a.kind === "alert" ? a.title + " · " + a.place : a.title;
  const S0 = { list: [] }, GO = { fn:null, want:null }, goFit = (x, k) => x.kind === k || (x.title + " " + x.place).toLowerCase().includes(k.toLowerCase());   // EL_EW.go("volcano") or go("kilauea"): straight to an event (previews and checks)
  function ewView(o){ o = o || {}; startData("ew"); startX(); startGeo(); loadTex().catch(() => {});
    const S = { G:{}, lon: -80, lat: 14, i:-1, t0:0, from:null, to:null, bg:null, bgKey:"", zooms: 0, worlds: 0, hold: 0, spin0: 0 };
    const R0 = 372, CX0 = 960, CY0 = 563, TURN = 2000, ZIN = 1400, HOLD = 20000, ZOUT = 1200, WORLD1 = 25000, WORLD = 16000;
    let CY = CY0, CX = CX0;   // the globe slides left while zoomed in, to make room for the event card
    const ez = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    const WP = { p: [], last: 0 }, NP = LITE ? 900 : 1300;
    const dur = st => st.kind === "world" ? st.hold : TURN + ZIN + (st.hold || HOLD) + ZOUT;
    // every event gets a turn before any comes back: kinds take turns (quake, volcano, alert, flood, storm, fire, ...), each in its own order of importance
    const DONE = new Set(), skey = x => x.kind + "|" + x.title + "|" + (+x.lat).toFixed(1) + "|" + (+x.lon).toFixed(1);
    const ORDER = ["quake", "volcano", "alert", "flood", "storm", "fire", "quake", "volcano", "hot", "cold"];
    function pickNext(ev){ let left = ev.filter(x => !DONE.has(skey(x))); if (!left.length) { DONE.clear(); left = ev; if (S.to) left = ev.filter(x => skey(x) !== skey(S.to)) ; if (!left.length) left = ev; }
      for (let k = 0; k < ORDER.length; k++) { const kind = ORDER[(S.i + 1 + k) % ORDER.length], x = left.find(e => e.kind === kind); if (x) { S.i = (S.i + 1 + k) % ORDER.length; return x; } }
      return left[0]; }
    function peekNext(ev){ const i0 = S.i, r = ev.length ? pickNext(ev) : null; S.i = i0; return r; }   // what comes next, without moving on
    // time to read the card: about 50 ms a character, and long enough for every page of the story; never under 16 s or over 36 s
    const readHold = (st, nows) => { const f = cardFacts(st, nows); let n = (st.title || "").length + (st.place || "").length; for (const [k, v] of f) n += String(k).length + String(v).length;
      const lines = Math.ceil((st.means || "").length / 56); return Math.max(16000, Math.min(36000, Math.max(5000 + n * 45, lines > 5 ? Math.ceil(lines / 5) * pageMs(5) + 1000 : 0))); };
    function nextStop(nows, cv){
      const fr = S.to && S.to.kind !== "world" ? freshStop(["quake", "alert", "storm", "volcano"]) : null;   // something just registered: straight there (after the whole-Earth view)
      S0.list = ewStops(); const ev = S0.list.filter(x => x.kind !== "world");
      let st;
      const cp = (window.EL && EL.pins || []).filter(p => p.cmd && p.t > (S.chatT || 0) && Date.now() - p.t < 5 * 60e3).slice(-1)[0];   // "!here <city>" in the live chat: go there next
      if (cp && S.to) { S.chatT = cp.t; let lt = ""; try { lt = new Intl.DateTimeFormat("en-US", { hour:"numeric", minute:"2-digit", timeZone: cp.tz, timeZoneName:"short" }).format(nows); } catch(e) {}
        st = { kind:"chat", lat: cp.lat, lon: cp.lon, zoom: 1300, title: cp.label, place: `${cp.user} said hello from here · live chat`, rows: lt ? [["Local time", lt]] : [],
          means: "Type !here and your city in the live chat and the globe flies to you.", src: "City: GeoNames · live chat" }; }
      else if (GO.want) { const k = GO.want; GO.want = null; st = k === "santa" && window.EL_SANTA ? EL_SANTA.stop() : k === "world" ? null : ev.find(x => goFit(x, k)); if (!st) st = { kind:"world", lat: 14, lon: S.lon, zoom: 0, hold: WORLD, title: "Earth right now", place: "" }; }
      else if (fr) { const it = fr[0], q = it.kind === "quake" && D.quakes.find(x => x.id === it.id); st = ev.find(x => x.it && x.it.id === it.id) || (q && { kind:"quake", lat:q.lat, lon:q.lon, it:q, zoom:1700,
          title:`M${q.mag.toFixed(1)} earthquake`, place:q.place || "location not named", rows:[["When", `${ago(q.at)} · ${local(q.at)}`], ["Depth", isFinite(q.depth) ? `${Math.round(q.depth)} km below the surface` : "not given"], ["Where", llTxt(q.lat, q.lon)]],
          means:"Each whole step on the magnitude scale releases about 32 times more energy.", src:"U.S. Geological Survey" }) || Object.assign({ kind: it.kind, lat: it.lat, lon: it.lon, it, zoom: 1700, title: it.title, place: it.sub, rows: [], src: "" }); st = Object.assign({}, st, { isNew: true }); }
      else if (S.zooms === 2 && window.EL_SANTA && EL_SANTA.now()) { st = EL_SANTA.stop(); S.zooms++; }   // Christmas Eve: every third stop, so the whole Earth that follows shows his trail (engine/santa.js)
      else if (!S.to || S.to.kind !== "world" && (S.zooms >= 3 || !ev.length)) {
        S.zooms = 0; S.worlds++; const c3 = S.worlds % 3, temp = c3 === 0, geo = !temp && geoOn ? (c3 === 1 ? "E" : "W") : null;
        st = { kind:"world", lat: 14, lon: S.lon, temp, geo, zoom: 0, hold: S.worlds === 1 ? WORLD1 : WORLD, title: temp ? "Air temperature right now" : "Earth right now",
          place: temp ? "NOAA GFS model, 2 m above the ground, in colour" : geo ? `real satellite images of the past hour · NOAA ${GEO[geo].name}` : "night lights, wind, lightning and every live event on one globe" }; }
      else { st = pickNext(ev); S.zooms++; }
      if (st.kind !== "world") { DONE.add(skey(st)); st = Object.assign({}, st, { zoom: Math.min(st.kind === "flood" || st.kind === "volcano" || st.kind === "alert" ? 1250 : 1050, st.zoom || 1050) }); st.hold = readHold(st, nows); }
      if (st.kind !== "world" && st.kind !== "chat") try { const it = st.it || {};
        if (st.kind === "quake") deskMark("Earthquake", `M${it.mag.toFixed(1)} ${it.place || ""}`, "quake-" + it.id);
        else if (st.kind === "volcano" && it.level) deskMark("Volcano alert", `${it.name}: ${String(it.level).toUpperCase()}`, "");
        else if (st.kind === "volcano") deskMark("Volcano", `${it.name} ${/erupt/i.test(it.status || "") ? "eruption" : "volcano"}${it.country ? ", " + it.country : ""}`, "", /^new erupt/i.test(it.status || "") ? 45 : /erupt/i.test(it.status || "") ? 35 : 20);
        else if (st.kind === "flood" && it.level) deskMark("Flood", `${it.level} Flood Alert, ${it.area}`, it.id, { Red: 50, Orange: 35 }[it.level] || 20);
        else if (st.kind === "flood") deskMark("Flood", `${st.title}, ${st.place}`, it.id, 20);
        else if (st.kind === "alert" && it.level) deskMark("Disaster alert", `${it.level} ${it.event} Alert, ${it.area}`, it.id, it.sev === "Extreme" ? 45 : 30);
        else if (st.kind === "alert") deskMark("Severe weather", `${st.title}, ${st.place}`, it.id, 25);
        else if (st.kind === "storm") deskMark("Tropical cyclone", st.title, it.id, 55);
        else if (st.kind === "santa") deskMark("Santa tracker", `Santa tracker: ${st.title}`, "", 15);
        else if (st.kind === "fire") deskMark("Fires", `${st.title} ${st.place}`, "", 15);
        else deskMark(KIND[st.kind] || st.kind, `${KIND[st.kind] ? KIND[st.kind].charAt(0) + KIND[st.kind].slice(1).toLowerCase() : ""}: ${st.title}`, "", 15);
      } catch(e) {}
      S.prevGeo = S.to && S.to.kind === "world" && S.to.geo && GEO[S.to.geo].fr.length ? GEO[S.to.geo] : null; S.from = { lon: S.lon, lat: S.lat }; S.to = st; S.t0 = performance.now(); S.spin0 = S.lon; if (st.kind !== "world") enrich(st, cv); }
    function wind(g, proj, inv, Rq, moving, ms){ if (!X.wind) return; const dt = Math.min(.4, (ms - (WP.last || ms)) / 1000); WP.last = ms;
      const pxDeg = Rq * RAD, deg = 1.1 / pxDeg;   // 10 m/s moves about 11 px a second at any zoom
      const spawn = () => { for (let k = 0; k < 6; k++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * Rq * .985, q = inv(CX + Math.cos(a) * r, CY + Math.sin(a) * r); if (q) return { lat: q[0], lon: q[1], age: Math.random() * 40 | 0, h: [], ht: 0 }; } return null; };
      while (WP.p.length < NP) { const p = spawn(); if (!p) break; WP.p.push(p); }
      if (moving) for (const p of WP.p) p.h.length = 0;
      g.lineWidth = 1.5; g.strokeStyle = "rgba(255,255,255,.6)"; g.lineCap = "round"; g.beginPath();
      for (let i = 0; i < WP.p.length; i++) { const q = WP.p[i]; const v = windAt(q.lon, q.lat);
        if (!v || q.age++ > (LITE ? 28 : 110)) { WP.p[i] = spawn() || q; continue; }
        if (ms - q.ht > 180) { q.h.push([q.lat, q.lon]); if (q.h.length > 5) q.h.shift(); q.ht = ms; }
        q.lon += v[0] * deg * dt / Math.max(.2, Math.cos(q.lat * RAD)); q.lat = Math.max(-85, Math.min(85, q.lat + v[1] * deg * dt));
        const pts = q.h.concat([[q.lat, q.lon]]); let first = true;
        for (const [la, lo] of pts) { const p = proj(la, lo); if (p.z <= .08) { first = true; continue; } if (first) { g.moveTo(p.x, p.y); first = false; } else g.lineTo(p.x, p.y); }
        if (proj(q.lat, q.lon).z <= .08) WP.p[i] = spawn() || q; }
      g.stroke(); }
    const draw = (g, W, H) => {
      if (!T.day) { loadTex().catch(() => {}); return false; }
      const nows = new Date(), ms = performance.now(); LAY.on = Date.now(); document.body.classList.add("globeOn");
      if (!S.to || ms - S.t0 > dur(S.to)) nextStop(nows, g.canvas);
      const st = S.to, t = ms - S.t0, world = st.kind === "world", gs = world && st.geo && GEO[st.geo].fr.length ? GEO[st.geo] : null;
      let k1, z = 0, moving;
      if (world) { k1 = ez(t / TURN); const toLon = S.from.lon + ((((st.lon - S.from.lon) % 360) + 540) % 360 - 180);
        S.lon = S.from.lon + (toLon - S.from.lon) * k1 - Math.max(0, t - TURN) / 1000 * (LITE ? 1.6 : 2.2); S.lat = S.from.lat + (st.lat - S.from.lat) * k1; moving = t < TURN;
        if (gs) { const fi = Math.min(1, t / 900); S.lon = S.from.lon + ((((gs.sub - S.from.lon) % 360) + 540) % 360 - 180) * fi; S.lat = S.from.lat * (1 - fi); moving = t < 900; } }
      else { k1 = ez(t / TURN); const HD = st.hold || HOLD, zin = ez((t - TURN) / ZIN), zout = ez((t - TURN - ZIN - HD) / ZOUT);
        const d = ((st.lon - S.from.lon) % 360 + 540) % 360 - 180; S.lon = S.from.lon + d * k1; S.lat = S.from.lat + (Math.max(-60, Math.min(60, st.lat)) - S.from.lat) * k1;
        z = zin * (1 - zout); moving = t < TURN + ZIN || t > TURN + ZIN + HD; }
      const tall = cardBox(g.canvas); CX = Math.round(CX0 - (tall ? 0 : 250) * z); CY = Math.round(CY0 - (tall ? 318 : 0) * z); const R = Math.round(R0 * Math.pow((st.zoom || R0) / R0, z)), tilt = S.lat * RAD, G = S.G;
      const kq = LITE ? .62 : .8, kk = moving && R > 700 ? .34 : kq, Rq = moving && !world ? Math.round(R / 8) * 8 : R;
      if (G.key !== [kk, Rq, CX, CY, W, H, tilt].join()) build(G, kk, Rq, CX, CY, W, H, tilt);
      if (!S.bg || S.bgKey !== [W, H].join()) { S.bg = bgFor(W, H, CX0, CY0, R0); S.bgKey = [W, H].join(); }
      const useTemp = !!st.temp && !!TT.px, geoA = gs ? Math.min(1, t / 900) : 0, prevA = !gs && S.prevGeo ? Math.max(0, 1 - t / 900) : 0; if (geoA < 1) paint(G, S.lon, nows, false, useTemp);
      g.fillStyle = "#02040a"; g.fillRect(0, 0, W, H); g.globalAlpha = Math.max(0, 1 - (R - R0) / 300); g.drawImage(S.bg, 0, 0); g.globalAlpha = 1;
      if (R > R0) { const gl = g.createRadialGradient(CX, CY, Rq * .97, CX, CY, Rq * 1.08); gl.addColorStop(0, "rgba(110,170,255,.4)"); gl.addColorStop(1, "rgba(110,170,255,0)"); g.fillStyle = gl; g.beginPath(); g.arc(CX, CY, Rq * 1.09, 0, 7); g.fill(); }
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; if (geoA < 1) g.drawImage(G.cv, G.x0, G.y0, G.cv.width / G.k, G.cv.height / G.k);
      let gf = null; if (gs) gf = drawGeo(g, gs, CX, CY, Rq, ms, geoA); else if (prevA > 0) drawGeo(g, S.prevGeo, CX0, CY, R0, ms, prevA);
      const ct = Math.cos(tilt), stt = Math.sin(tilt);
      const proj = gs && geoA >= 1 ? geoProj(gs, CX, CY, Rq) : (lat, lon) => { const rel = (lon - S.lon) * RAD, la = lat * RAD, x = Math.cos(la) * Math.sin(rel), yv = Math.sin(la), zv = Math.cos(la) * Math.cos(rel); return { x: CX + x * Rq, y: CY - (yv * ct - zv * stt) * Rq, z: yv * stt + zv * ct }; };
      const inv = (px, py) => { const x = (px - CX) / Rq, y = (CY - py) / Rq, q = x * x + y * y; if (q >= 1) return null; const zz = Math.sqrt(1 - q), sy = y * ct + zz * stt; return [Math.asin(sy) / RAD, S.lon + Math.atan2(x, zz * ct - y * stt) / RAD]; };
      const on = p => p.z > .05 && p.x > -80 && p.x < W + 80 && p.y > -80 && p.y < H + 80, dot = (p, r, f) => { g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = f; g.fill(); };
      const sc = Math.max(1, Math.sqrt(Rq / R0)), ph = LITE ? (Math.floor(ms / 250) % 8) / 8 : (ms % 1800) / 1800;
      if (!gs) wind(g, proj, inv, Rq, moving && !world, ms);
      if (gf) { g.font = `700 17px ${FONT}`; g.textAlign = "center"; g.lineWidth = 4; g.strokeStyle = "rgba(2,6,16,.9)"; const hm = d => d.toISOString().slice(11, 16);
        const cap = `REAL SATELLITE VIEW · NOAA ${gs.name} (${gs.sat.replace("GOES", "GOES-")}) · ${hm(gf.at)} UTC · past hour, looping`; g.strokeText(cap, CX, CY - Rq - 16); g.fillStyle = "#cfe3ff"; g.fillText(cap, CX, CY - Rq - 16); g.textAlign = "left"; }
      for (const w of floods()) { g.beginPath(); let any = false; for (const r of w.rings) { let first = true; for (const c of r) { const p = proj(c[1], c[0]); if (p.z <= 0) { first = true; continue; } any = true; if (first) { g.moveTo(p.x, p.y); first = false; } else g.lineTo(p.x, p.y); } }
        if (any) { g.fillStyle = /flash/i.test(w.event) ? "rgba(0,210,90,.45)" : "rgba(47,208,106,.3)"; g.fill(); g.strokeStyle = "#2fd06a"; g.lineWidth = 1.5; g.stroke(); } }
      for (const f of D.wfloods || []) { const p = proj(f.lat, f.lon); if (!on(p)) continue; const z = 6 * Math.min(1.8, sc); g.fillStyle = f.level === "Red" ? "#ff4a4a" : f.level === "Orange" ? "#ff9a2e" : "#2fd06a"; g.fillRect(p.x - z, p.y - z, 2 * z, 2 * z); g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.strokeRect(p.x - z, p.y - z, 2 * z, 2 * z); }
      { const pins = ((window.EL && EL.pins) || []).filter(q => Date.now() - q.t < 12 * 3600e3), recent = pins.slice(-4);   // chat check-ins
        for (const q of pins) { const p = proj(q.lat, q.lon); if (!on(p)) continue; const fresh = Date.now() - q.t < 120e3, r = (fresh ? 7 + 3 * Math.sin(ms / 200) : 6) * Math.min(1.6, sc);
          g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fillStyle = EWC.chat; g.fill(); g.lineWidth = 2; g.strokeStyle = "#062a2a"; g.stroke();
          if (fresh) { g.beginPath(); g.arc(p.x, p.y, r + 6 + (ms % 1500) / 1500 * 22, 0, 7); g.strokeStyle = `rgba(127,240,220,${1 - (ms % 1500) / 1500})`; g.lineWidth = 2; g.stroke(); }
          if (recent.includes(q)) { g.font = `700 ${Math.round(15 * Math.min(1.4, sc))}px ${FONT}`; g.textAlign = "left"; g.lineWidth = 4; g.strokeStyle = "rgba(2,6,16,.85)"; const t = `${q.user} · ${q.name}`; g.strokeText(t, p.x + r + 6, p.y + 5); g.fillStyle = "#d9fff8"; g.fillText(t, p.x + r + 6, p.y + 5); } } }
      for (const f of D.fires) { const p = proj(f.lat, f.lon); if (on(p)) dot(p, Math.min(9, 1.8 + Math.sqrt(f.n) * .7) * Math.min(2.2, sc * .8), "rgba(255,154,46,.85)"); }
      for (const a of D.alerts) { if (/flood/i.test(a.event)) continue; const p = proj(a.lat, a.lon); if (!on(p)) continue; g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 4); g.fillStyle = a.sev === "Extreme" ? "#ff4fd8" : EWC.alert; g.fillRect(-4.5, -4.5, 9, 9); g.restore(); }
      // lightning: GOES flashes of the past 15 minutes, newest brightest, flickering
      if (X.glm) { const age0 = (Date.now() - new Date(X.glm.at)) / 60000; for (const [la, lo, ago] of X.glm.flashes) { const p = proj(la, lo); if (!on(p)) continue;
        const a = Math.max(.25, 1 - (ago + age0) / 20), fl = (Math.sin(ms / 90 + la * 7 + lo * 3) + 1) / 2; g.globalAlpha = a * (.55 + .45 * fl); sym(g, "bolt", p.x, p.y, .75 * Math.min(1.6, sc)); g.globalAlpha = 1; } }
      for (const q of D.quakes) { const p = proj(q.lat, q.lon); if (!on(p)) continue; const rad = Math.max(3, (q.mag - 2) * 3.4) * Math.min(2, sc * .8);
        dot(p, rad, "rgba(255,106,61,.9)"); g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, rad, 0, 7); g.stroke();
        if (q.mag >= 4.5) { g.beginPath(); g.arc(p.x, p.y, rad + 4 + ph * 16, 0, 7); g.strokeStyle = `rgba(255,106,61,${.75 - ph * .6})`; g.lineWidth = 2; g.stroke(); } }
      for (const v of D.volcanoes) { const p = proj(v.lat, v.lon); if (!on(p)) continue; const s2 = 1.3 * Math.min(1.8, sc); g.beginPath(); g.moveTo(p.x, p.y - 10 * s2); g.lineTo(p.x + 9 * s2, p.y + 7 * s2); g.lineTo(p.x - 9 * s2, p.y + 7 * s2); g.closePath();
        g.fillStyle = /warning/i.test(v.level) ? "#ff3b3b" : /watch/i.test(v.level) ? "#ff8c1a" : "#ffd23f"; g.fill(); g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 1.5; g.stroke(); }
      for (const s2 of D.storms) { const p = proj(s2.lat, s2.lon); if (!on(p)) continue; g.save(); g.translate(p.x, p.y); g.rotate(-ms / 900); g.strokeStyle = EWC.storm; g.lineWidth = 4;
        for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(0, 0, 14 * sc, i * Math.PI, i * Math.PI + 2.2); g.stroke(); } g.restore(); dot(p, 5, EWC.storm); }
      if (window.EL_SANTA) EL_SANTA.trail(g, proj, sc);
      // city air temperatures (GFS), largest-first so labels never overlap
      if (TT.grid) { const boxes = []; const fs = Rq > 600 ? 17 : 14; g.textAlign = "left";
        for (const [n, la, lo] of CITIES) { const p = proj(la, lo); if (p.z < .3 || p.x < PL + PW + 6 || p.x > PR - 6 || p.y < PT || p.y > PB) continue; const c = tempAt(la, lo); if (c == null) continue;
          g.font = `700 ${fs}px ${FONT}`; const tt = `${Math.round(c)}°C ${Math.round(c * 9 / 5 + 32)}°F`, nw = g.measureText(n + " ").width, tw = g.measureText(tt).width, bx = [p.x - 3, p.y - fs - 4, p.x + 10 + nw + tw, p.y + 4];
          if (bx[2] > PR - 4 || boxes.some(b => bx[0] < b[2] && bx[2] > b[0] && bx[1] < b[3] && bx[3] > b[1])) continue; boxes.push(bx);
          g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 7); g.fillStyle = "#fff"; g.fill();
          g.lineWidth = 3.5; g.strokeStyle = "rgba(0,0,0,.85)"; g.lineJoin = "round"; g.strokeText(n, p.x + 7, p.y - 4); g.strokeText(tt, p.x + 7 + nw, p.y - 4);
          g.fillStyle = "#fff"; g.fillText(n, p.x + 7, p.y - 4); g.fillStyle = tcss(c); g.fillText(tt, p.x + 7 + nw, p.y - 4); } }
      if (useTemp) for (const [p0, col] of [[TT.lo, EWC.cold], [TT.hi, EWC.hot]]) { if (!p0) continue; const p = proj(p0.lat, p0.lon); if (!on(p)) continue; dot(p, 9, col); g.strokeStyle = "#fff"; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 9, 0, 7); g.stroke(); }
      for (const f of D.fresh) { const age = (Date.now() - f.t) / 1000; if (age > 600) continue; const p = proj(f.it.lat, f.it.lon); if (!on(p)) continue;
        for (let i = 0; i < 2; i++) { const q = ((ms / 2000) + i / 2) % 1; g.beginPath(); g.arc(p.x, p.y, 10 + q * 50, 0, 7); g.strokeStyle = `rgba(255,255,255,${.85 * (1 - q)})`; g.lineWidth = 3; g.stroke(); }
        g.font = `800 18px ${FONT}`; g.textAlign = "center"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 6; g.fillText("NEW", p.x, p.y - 34); g.shadowBlur = 0; g.textAlign = "left"; }
      // the event in focus: rings and its name beside it
      if (!world && k1 >= 1) { const p = proj(st.lat, st.lon); if (on(p)) { const col = EWC[st.kind] || "#fff";
          for (let i = 0; i < 2; i++) { const q = ((ms / 2400) + i / 2) % 1; g.beginPath(); g.arc(p.x, p.y, 16 + q * 60, 0, 7); g.strokeStyle = col.length === 7 ? col + Math.round((1 - q) * 200).toString(16).padStart(2, "0") : col; g.lineWidth = 2.5; g.stroke(); }
          g.font = `800 24px ${FONT}`; let lab = st.kind === "quake" ? st.title.replace(" earthquake", "") + " · " + shortPlace(st.place) : st.title; lab = fitT(g, lab, 600);
          const lw = g.measureText(lab).width, lx = tall ? p.x - lw / 2 : Math.max(PL + PW + 16, Math.min(p.x - lw / 2, CARD.x - 24 - lw)), ly = p.y - (tall ? 62 : 92); g.fillStyle = "rgba(6,10,18,.72)"; rr(g, lx - 10, ly - 26, lw + 20, 36, 8); g.fill();
          g.fillStyle = "#fff"; g.fillText(lab, lx, ly); } }
      if (window.EL_SANTA) EL_SANTA.draw(g, proj, sc, ms, world);
      leftPanel(g); const evs = S0.list.filter(x => x.kind !== "world");
      const nx = S.to.kind !== "world" && S.zooms >= 3 ? { kind:"world", title:"" } : S.to.kind !== "world" && S.zooms === 2 && window.EL_SANTA && EL_SANTA.now() ? { kind:"santa", title:"where he is now" } : (S.nx && S.nxFor === S.t0 ? S.nx : (S.nxFor = S.t0, S.nx = peekNext(evs)));
      if (!world) popCard(g, st, Math.min(1, Math.max(0, (t - TURN - ZIN * .8) / 500)) * (1 - Math.min(1, Math.max(0, (t - TURN - ZIN - (st.hold || HOLD)) / 400))), nows, t - TURN - ZIN); else { pipPlace(g.canvas, VID, 0); latest(g); }
      rightPanel(g, st, nx, t / dur(st), nows, ms);
      return true; };
    GO.fn = k => { const now = new Date(); S0.list = ewStops(); GO.want = k; S.t0 = -1e9; return S0.list.some(x => goFit(x, k)); };
    return { secs: o.secs || 600, label: "Earth Watch · live events on Earth",
      stop: () => S.to && { kind: S.to.kind, title: S.to.title, name: S.to.it && S.to.it.name, key: S.t0, phase: (performance.now() - S.t0) / dur(S.to) },
      credit: "Globe: NASA Blue Marble and Black Marble · wind and air temperature: NOAA GFS · lightning: NOAA GOES GLM · satellite views: NASA GIBS (VIIRS) · events: USGS, Smithsonian GVP, GDACS, NWS, NOAA NHC, NASA FIRMS · not an official warning source",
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
  window.EL_EW = { view: ewView, data: D, temps: TT, cities: CITIES, wx: wxModel, grid: ww, go: k => GO.fn && GO.fn(k), start: startData, load: loadTex, ready: () => !!T.day };

})();
