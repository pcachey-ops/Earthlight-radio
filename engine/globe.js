/* Earthlight live globe: a turning Earth with live events placed where they are happening.
   Stand-alone (no other engine file needed). Drawn in a 2D canvas, no WebGL: the cloud stream computers have no GPU.
   How it stays light: the sphere's pixel-to-map lookup is worked out once; each frame only shifts the longitude
   and mixes the day and night pictures by the Sun's height, at a reduced size that is scaled up (about 5 ms a frame).
   Pictures (public domain): NASA Blue Marble 2002 (day) and NASA Earth at Night 2012 (night), via Wikimedia Commons,
   stored in engine/globe/.
   Live layers, all fetched by this page from free public sources:
     earthquakes M2.5+ last 24 h (USGS) · severe and extreme U.S. weather alerts (NWS) · tropical cyclones (NOAA NHC)
     satellite fire detections last 24 h (NASA FIRMS, MODIS) · rocket launches in the next 7 days (Launch Library 2)
     the International Space Station (CelesTrak orbit + satellite.js) · aurora forecast (NOAA SWPC OVATION)
   Use:  EL_GLOBE.view({ secs })  → a full-screen view for EL.start stations (CFG.views / mapViews)
         EL_GLOBE.overlay(parent, secs, done)  → for pages with their own loop (Space Station)
   ?globe=now on any page that loads this file shows the globe at once (preview). */
(function(){
  "use strict";
  const Q = new URLSearchParams(location.search), STREAM = Q.has("stream"), LITE = (STREAM || Q.has("lite")) && !Q.has("full");
  const BASE = (document.currentScript && document.currentScript.src || "").replace(/globe\.js.*$/, "globe/");
  const RAD = Math.PI / 180, TILT = 14 * RAD;                       // the view looks down from 14° N
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const T = { day:null, night:null, w:0, h:0, loading:null };
  const D = { quakes:[], alerts:[], storms:[], fires:[], fireN:0, launches:[], aurora:[], volcanoes:[], iss:null, at:{}, fresh:[] };
  const SEEN = {};   // kind → Set of ids already on the globe; anything not in it after the first load is new
  const COL = { volcano:"#ff3b3b", quake:"#ff6a3d", alert:"#ffd23f", storm:"#e8f2ff", fire:"#ff9a2e", launch:"#7fd0ff", iss:"#ffffff", aurora:"#3dff9a" };

  /* ---------- pictures ---------- */
  function loadTex(){
    return T.loading || (T.loading = Promise.all(["globe-day.jpg", "globe-night.jpg"].map(f => new Promise((res, rej) => {
      const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = rej; im.src = BASE + f + "?v=1"; })))
      .then(([a, b]) => { const px = im => { const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
          const g = c.getContext("2d"); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
        T.w = a.width; T.h = a.height; T.day = px(a); T.night = px(b); })
      .catch(e => { T.loading = null; throw e; }));
  }

  /* ---------- the sphere: per-pixel lookup, worked out once per size ---------- */
  const G = { r:0, cv:null, g:null, img:null, idx:null, col0:null, row:null, sl:null, cl:null, limb:null, cosT:null };
  function build(r){
    const S = 2 * r, cv = document.createElement("canvas"); cv.width = cv.height = S;
    const g = cv.getContext("2d"), img = g.createImageData(S, S), n = Math.ceil(Math.PI * r * r) + 4 * S;
    const idx = new Uint32Array(n), col0 = new Uint16Array(n), row = new Uint16Array(n), sl = new Float32Array(n), cl = new Float32Array(n), limb = new Float32Array(n);
    const ct = Math.cos(TILT), st = Math.sin(TILT); let k = 0;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const x = (px + .5 - r) / r, y = (r - py - .5) / r, q = x * x + y * y; if (q >= 1) continue;
      const z = Math.sqrt(1 - q), sy = y * ct + z * st, lat = Math.asin(sy), lon = Math.atan2(x, z * ct - y * st);
      idx[k] = (py * S + px) * 4;
      col0[k] = ((lon / (2 * Math.PI)) * T.w + T.w) % T.w | 0;
      row[k] = Math.min(T.h - 1, ((.5 - lat / Math.PI) * T.h) | 0);
      sl[k] = sy; cl[k] = Math.cos(lat);
      limb[k] = .55 + .45 * Math.pow(z, .6);                         // edge of the disc a little darker
      k++; }
    Object.assign(G, { r, cv, g, img, n:k, idx, col0, row, sl, cl, limb, cosT: new Float32Array(T.w) });
  }
  function subSolar(d){ // where the Sun is overhead (low precision, about 0.1°)
    const n = d.getTime() / 864e5 - 10957.5, L = 280.46 + .9856474 * n, gg = 357.528 + .9856003 * n;
    const lam = (L + 1.915 * Math.sin(gg * RAD) + .02 * Math.sin(2 * gg * RAD)) * RAD, eps = 23.439 * RAD;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) / RAD;
    const gmst = (280.46061837 + 360.98564736629 * n) % 360; return { lon: ((ra - gmst) % 360 + 540) % 360 - 180, dec };
  }
  function paint(lonC, now){ // fill the small sphere canvas for a view centred on longitude lonC
    const { n, idx, col0, row, sl, cl, limb, cosT } = G, W = T.w, day = T.day, night = T.night, out = G.img.data, s = subSolar(now);
    for (let c = 0; c < W; c++) cosT[c] = Math.cos(((c + .5) / W * 360 - 180 - s.lon) * RAD);
    const sd = Math.sin(s.dec), cd = Math.cos(s.dec), off = (((lonC + 180) / 360 * W) % W + W) % W | 0;
    for (let k = 0; k < n; k++) {
      let c = col0[k] + off; if (c >= W) c -= W;
      const t = (row[k] * W + c) * 4, h = sl[k] * sd + cl[k] * cd * cosT[c];      // h = sine of the Sun's height there
      let m = (h + .1) * 5; m = m < 0 ? 0 : m > 1 ? 1 : m;                          // twilight band about 11° wide
      const lit = m * (.32 + .68 * (h > 0 ? Math.sqrt(h) : 0)) * limb[k], dk = (1 - m) * 1.15 * limb[k], o = idx[k];
      out[o] = day[t] * lit + night[t] * dk; out[o + 1] = day[t + 1] * lit + night[t + 1] * dk; out[o + 2] = day[t + 2] * lit + night[t + 2] * dk; out[o + 3] = 255; }
    G.g.putImageData(G.img, 0, 0);
  }

  /* ---------- live data ---------- */
  const cache = {};
  async function getJSON(url, ttl, hdr){ const c = cache[url]; if (c && Date.now() - c.t < ttl * 1000) return c.v;
    const r = await fetch(url, hdr ? { headers: hdr } : {}); if (!r.ok) throw new Error(r.status); const v = await r.json(); cache[url] = { t: Date.now(), v }; return v; }
  const LISTS = { quakes:"quake", alerts:"alert", storms:"storm", launches:"launch", volcanoes:"volcano" };
  const safe = (name, fn) => fn().then(() => { D.at[name] = new Date(); if (LISTS[name]) markFresh(LISTS[name], D[name]); }).catch(() => {});
  async function quakes(){ const j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson", 50);
    D.quakes = j.features.filter(f => f.geometry).map(f => ({ kind:"quake", id: f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0], mag: f.properties.mag,
      place: f.properties.place || "", at: new Date(f.properties.time) })).filter(q => isFinite(q.mag)).sort((a, b) => b.mag - a.mag); }
  async function alerts(){ const j = await getJSON("https://api.weather.gov/alerts/active?status=actual&message_type=alert&severity=Extreme,Severe", 100, { Accept:"application/geo+json" });
    D.alerts = j.features.filter(f => f.geometry && f.geometry.coordinates).map(f => { const p = f.properties, ring = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0];
      let la = 0, lo = 0; for (const c of ring) { lo += c[0]; la += c[1]; }
      return { kind:"alert", id: p.id, lat: la / ring.length, lon: lo / ring.length, event: p.event || "", area: String(p.areaDesc || "").split(";")[0].trim(), sev: p.severity, at: new Date(p.sent) }; }); }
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
        place: ((p.location || {}).name) || p.name || "", net: new Date(l.net), status: (l.status || {}).abbrev || "" }; })
      .filter(l => isFinite(l.lat) && isFinite(l.lon) && l.net > now - 3600e3 && l.net < now + 7 * 864e5).sort((a, b) => a.net - b.net); }
  async function aurora(){ const j = await getJSON("https://services.swpc.noaa.gov/json/ovation_aurora_latest.json", 1800);
    D.aurora = j.coordinates.filter(c => c[2] >= 10 && c[0] % 2 === 0 && c[1] % 2 === 0).map(c => [c[1], c[0] > 180 ? c[0] - 360 : c[0], c[2]]); D.auroraAt = new Date(j["Forecast Time"]); }
  async function volcanoes(){ // USGS: U.S. volcanoes above normal alert level (fields are read defensively; ones without a position are left off)
    const j = await getJSON("https://volcanoes.usgs.gov/hans-public/api/volcano/getElevatedVolcanoes", 600), n = (...v) => { for (const x of v) { const f = parseFloat(x); if (isFinite(f)) return f; } return NaN; };
    D.volcanoes = (Array.isArray(j) ? j : []).filter(v => v.volcano_name && v.alert_level).map(v => ({ kind:"volcano", id: v.volcano_name + "|" + v.alert_level + "|" + v.color_code,
      lat: n(v.latitude, v.lat, v.vlat), lon: n(v.longitude, v.lon, v.long, v.vlon), name: v.volcano_name, level: v.alert_level, color: v.color_code || "" })).filter(v => isFinite(v.lat) && isFinite(v.lon)); }
  function markFresh(kind, list){ // the first load fills SEEN; later loads flag what has just been registered
    const s = SEEN[kind], ids = new Set(list.map(x => x.id)); if (!s) { SEEN[kind] = ids;
      if (kind === "quake") for (const q of list) if (Date.now() - q.at < 20 * 60e3) D.fresh.push({ it: q, t: Date.now() });   // reported in the last 20 min: new at start-up too
      return; }
    for (const x of list) if (x.id && !s.has(x.id)) { s.add(x.id); D.fresh.push({ it: x, t: Date.now() }); }
    D.fresh = D.fresh.filter(f => Date.now() - f.t < 30 * 60e3).slice(-12); }
  const ISS = { rec:null };
  async function issInit(){
    if (!window.satellite) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/satellite.js@5.0.0/dist/satellite.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    let t = "";   // CelesTrak sends no CORS header: read the copy the data mirror makes every 15 minutes, then CelesTrak itself
    for (const u of ["https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/celestrak/iss.tle", "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"]) { try { const r = await fetch(u); if (r.ok) { t = await r.text(); if (t.includes("1 25544")) break; } } catch(e) {} }
    const l = t.trim().split(/\r?\n/).map(s => s.trim()), i = l.findIndex(s => s.startsWith("1 25544"));
    if (i < 0) throw 0; ISS.rec = satellite.twoline2satrec(l[i], l[i + 1]); }
  function issNow(d){ if (!ISS.rec) return null; try { const pv = satellite.propagate(ISS.rec, d), gd = satellite.eciToGeodetic(pv.position, satellite.gstime(d));
    return { kind:"iss", lat: satellite.degreesLat(gd.latitude), lon: satellite.degreesLong(gd.longitude), alt: gd.height }; } catch(e) { return null; } }

  let started = false;
  function startData(){ if (started) return; started = true;
    const all = () => { safe("storms", storms); safe("launches", launches); safe("aurora", aurora); safe("volcanoes", volcanoes); };
    all(); setInterval(all, 10 * 60e3);
    safe("quakes", quakes); setInterval(() => safe("quakes", quakes), 60e3);      // USGS updates the feed every minute
    safe("alerts", alerts); setInterval(() => safe("alerts", alerts), 120e3);
    safe("fires", fires); setInterval(() => safe("fires", fires), 60 * 60e3);
    safe("iss", issInit); setInterval(() => safe("iss", issInit), 6 * 3600e3); }

  /* ---------- the tour: what the globe turns to, one event at a time ---------- */
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const tminus = d => { let s = Math.round((d - Date.now()) / 1000); const sign = s < 0 ? "T+" : "T−"; s = Math.abs(s);
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${sign}${h >= 24 ? Math.floor(h / 24) + "d " + (h % 24) + "h" : String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") + ":" + String(x).padStart(2, "0")}`; };
  function describe(x){
    if (x.kind === "quake") return Object.assign({}, x, { title: `M${x.mag.toFixed(1)} earthquake`, sub: `${x.place} · ${ago(x.at)} · USGS` });
    if (x.kind === "alert") return Object.assign({}, x, { title: x.event, sub: `${x.area} · National Weather Service` });
    if (x.kind === "storm") return Object.assign({}, x, { title: x.name, sub: `${isFinite(x.mph) ? x.mph + " mph winds · " : ""}NOAA National Hurricane Center` });
    if (x.kind === "volcano") return Object.assign({}, x, { title: `${x.name}: ${x.level}`, sub: `${x.color ? "Aviation code " + x.color + " · " : ""}USGS Volcano Hazards Program` });
    if (x.kind === "launch") return Object.assign({}, x, { title: `${x.rocket} launch`, sub: `${x.mission ? x.mission + " · " : ""}${x.place} · Launch Library 2` });
    return x; }
  function stops(now){
    const out = [], iss = issNow(now);
    for (const f of D.fresh.slice().reverse()) if (!f.toured) { f.toured = true; return [Object.assign(describe(f.it), { isNew: true })]; }   // something just registered: go there first
    if (iss) out.push(Object.assign(iss, { title:"International Space Station", sub: `${Math.round(iss.alt)} km up · position computed from the CelesTrak orbit` }));
    for (const s of D.storms.slice(0, 3)) out.push(Object.assign({}, s, { title: s.name, sub: `${isFinite(s.mph) ? s.mph + " mph winds · " : ""}NOAA National Hurricane Center` }));
    for (const q of D.quakes.filter(q => q.mag >= 4.5).slice(0, 4)) out.push(describe(q));
    for (const v of D.volcanoes.slice(0, 2)) out.push(describe(v));
    const seen = new Set(); for (const a of D.alerts) { if (seen.has(a.event) || seen.size >= 3) continue; seen.add(a.event);
      const n = D.alerts.filter(x => x.event === a.event).length; out.push(Object.assign({}, a, { title: a.event, sub: `${a.area}${n > 1 ? ` and ${n - 1} more` : ""} · National Weather Service` })); }
    const l = D.launches[0]; if (l) out.push(Object.assign({}, l, { title: `${l.rocket} launch ${tminus(l.net)}`, sub: `${l.mission ? l.mission + " · " : ""}${l.place} · Launch Library 2` }));
    return out;
  }

  /* ---------- one frame ---------- */
  const V = { lon:0, from:0, to:0, t0:0, stop:-1, stopAt:0, list:[], bg:null };
  const DWELL = 9000, MOVE = 1800;
  function easeTo(target, now){ V.from = V.lon; let d = ((target - V.lon) % 360 + 540) % 360 - 180; V.to = V.lon + d; V.t0 = now; }
  function bgFor(W, H, cx, cy, R){ const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    g.fillStyle = "#02040a"; g.fillRect(0, 0, W, H);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // fixed star field
    for (let i = 0; i < 420; i++) { const x = rnd() * W, y = rnd() * H, a = rnd() * .5 + .1; g.fillStyle = `rgba(220,230,255,${a})`; g.fillRect(x, y, rnd() < .1 ? 2 : 1, rnd() < .1 ? 2 : 1); }
    const glow = g.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.12); glow.addColorStop(0, "rgba(110,170,255,.45)"); glow.addColorStop(1, "rgba(110,170,255,0)");
    g.fillStyle = glow; g.beginPath(); g.arc(cx, cy, R * 1.13, 0, 2 * Math.PI); g.fill(); return c; }
  function proj(lat, lon, cx, cy, R){ const rel = (lon - V.lon) * RAD, la = lat * RAD, x = Math.cos(la) * Math.sin(rel), yv = Math.sin(la), zv = Math.cos(la) * Math.cos(rel);
    const ct = Math.cos(TILT), st = Math.sin(TILT); return { x: cx + x * R, y: cy - (yv * ct - zv * st) * R, z: yv * st + zv * ct }; }
  function draw(g, W, H, own){   // own: the globe has the screen to itself (overlay); otherwise the station header, footer and ticker stay
    if (!T.day) { loadTex().catch(() => {}); return false; }
    const now = new Date(), ms = performance.now(), portrait = document.body.classList.contains("portrait");
    const cw = g.canvas.clientWidth || W, ch = g.canvas.clientHeight || H, vis = Math.min(W, H * cw / ch);
    const R = portrait ? vis * .37 : own ? 450 : 385, cx = portrait ? W / 2 : 720, cy = portrait ? H * .5 : own ? 545 : 575;
    LAY.on = Date.now(); document.body.classList.add("globeOn");
    const r = Math.round(R * (LITE ? .62 : .8)); if (G.r !== r) build(r);
    if (!V.bg || V.bg.width !== W || V.bgKey !== cx + "," + R) { V.bg = bgFor(W, H, cx, cy, R); V.bgKey = cx + "," + R; }
    // tour
    if (V.stop < 0 || ms - V.stopAt > DWELL) { const was = V.list[V.stop], nl = stops(now); if (nl.length === 1 && nl[0].isNew) { V.list = nl; V.stop = 0; } else { V.list = nl; V.stop = nl.length ? ((was && was.isNew ? -1 : V.stop) + 1) % nl.length : -1; } V.stopAt = ms;
      const s = V.list[V.stop]; easeTo(s ? s.lon : V.lon + 40, ms); }
    const k = Math.min(1, (ms - V.t0) / MOVE), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; V.lon = V.from + (V.to - V.from) * e;
    paint(V.lon, now);
    g.drawImage(V.bg, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(G.cv, cx - R, cy - R, 2 * R, 2 * R);
    // layers, back to front
    const dot = (p, rad, fill) => { g.beginPath(); g.arc(p.x, p.y, rad, 0, 2 * Math.PI); g.fillStyle = fill; g.fill(); };
    for (const a of D.aurora) { const p = proj(a[0], a[1], cx, cy, R); if (p.z > .05) { g.fillStyle = `rgba(61,255,154,${Math.min(.5, a[2] / 120) * p.z})`; g.fillRect(p.x - 3, p.y - 3, 6, 6); } }
    for (const f of D.fires) { const p = proj(f.lat, f.lon, cx, cy, R); if (p.z > .05) dot(p, Math.min(6, 1.6 + Math.sqrt(f.n) * .6), "rgba(255,154,46,.8)"); }
    for (const a of D.alerts) { const p = proj(a.lat, a.lon, cx, cy, R); if (p.z > .05) { g.save(); g.translate(p.x, p.y); g.rotate(Math.PI / 4); g.fillStyle = a.sev === "Extreme" ? "#ff4fd8" : COL.alert; g.fillRect(-3.5, -3.5, 7, 7); g.restore(); } }
    const pulse = LITE ? .5 : (ms % 1600) / 1600;
    for (const q of D.quakes) { const p = proj(q.lat, q.lon, cx, cy, R); if (p.z <= .05) continue; const rad = Math.max(2.5, (q.mag - 2) * 3.2);
      dot(p, rad, "rgba(255,106,61,.85)"); if (q.mag >= 4.5) { g.beginPath(); g.arc(p.x, p.y, rad + 4 + pulse * 10, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,106,61,${.7 - pulse * .5})`; g.lineWidth = 2; g.stroke(); } }
    for (const s of D.storms) { const p = proj(s.lat, s.lon, cx, cy, R); if (p.z <= .05) continue; g.save(); g.translate(p.x, p.y); g.rotate(-ms / 900);
      g.strokeStyle = COL.storm; g.lineWidth = 3; for (let i = 0; i < 2; i++) { g.beginPath(); g.arc(0, 0, 11, i * Math.PI, i * Math.PI + 2.2); g.stroke(); } g.restore(); dot(p, 4, COL.storm); }
    for (const l of D.launches) { const p = proj(l.lat, l.lon, cx, cy, R); if (p.z <= .05) continue; g.beginPath(); g.moveTo(p.x, p.y - 10); g.lineTo(p.x + 6, p.y + 6); g.lineTo(p.x - 6, p.y + 6); g.closePath(); g.fillStyle = COL.launch; g.fill(); }
    for (const v of D.volcanoes) { const p = proj(v.lat, v.lon, cx, cy, R); if (p.z <= .05) continue; g.beginPath(); g.moveTo(p.x, p.y - 9); g.lineTo(p.x + 8, p.y + 6); g.lineTo(p.x - 8, p.y + 6); g.closePath();
      g.fillStyle = /warning/i.test(v.level) ? "#ff3b3b" : /watch/i.test(v.level) ? "#ff8c1a" : "#ffd23f"; g.fill(); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); }
    for (const f of D.fresh) { const age = (Date.now() - f.t) / 1000; if (age > 600) continue; const p = proj(f.it.lat, f.it.lon, cx, cy, R); if (p.z <= .05) continue;   // just registered: rings for 10 minutes
      for (let i = 0; i < 2; i++) { const ph = ((ms / 2000) + i / 2) % 1; g.beginPath(); g.arc(p.x, p.y, 8 + ph * 46, 0, 2 * Math.PI); g.strokeStyle = `rgba(255,255,255,${.85 * (1 - ph)})`; g.lineWidth = 3; g.stroke(); }
      g.font = `800 18px ${FONT}`; g.textAlign = "center"; g.fillStyle = "#fff"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 6; g.fillText("NEW", p.x, p.y - 30); g.shadowBlur = 0; }
    const iss = issNow(now); if (iss) { const p = proj(iss.lat, iss.lon, cx, cy, R); if (p.z > .05) { dot(p, 6, "#fff"); g.beginPath(); g.arc(p.x, p.y, 12, 0, 2 * Math.PI); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 2; g.stroke(); } }
    // the event in focus: a ring and a label next to it
    const s = V.list[V.stop];
    if (s && k >= 1) { const live = s.kind === "iss" ? iss || s : s, p = proj(live.lat, live.lon, cx, cy, R);
      if (p.z > 0) { g.beginPath(); g.arc(p.x, p.y, 26, 0, 2 * Math.PI); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2.5; g.stroke();
        const title = (s.isNew ? "NEW · " : "") + (s.kind === "launch" ? `${s.rocket} launch ${tminus(s.net)}` : s.title), sub = s.sub;
        const f1 = `700 ${portrait ? 40 : 34}px ${FONT}`, f2 = `500 ${portrait ? 26 : 22}px ${FONT}`; g.font = f1; let w = g.measureText(title).width; g.font = f2; w = Math.max(w, g.measureText(sub).width);
        const maxX = 1230, left = p.x + 40 + w > maxX && p.x - 40 - 30 > maxX - p.x - 40;
        let tx = left ? p.x - 40 : p.x + 40, room = left ? p.x - 70 : maxX - tx, ly = p.y;
        if (portrait) { tx = W / 2; room = vis - 60; ly = cy - R - 52; }   // phones: the label sits above the globe, centred
        const fit = (t, f) => { g.font = f; if (g.measureText(t).width <= room) return t; while (t.length > 4 && g.measureText(t + "…").width > room) t = t.slice(0, -1); return t + "…"; };
        g.textAlign = portrait ? "center" : left ? "right" : "left"; g.shadowColor = "rgba(0,0,0,.95)"; g.shadowBlur = 10;
        g.fillStyle = s.isNew ? "#ffe27a" : "#fff"; g.fillText(fit(title, f1), tx, ly - 4);
        g.fillStyle = "rgba(225,235,255,.9)"; g.fillText(fit(sub, f2), tx, ly + 32); g.shadowBlur = 0; } }
    if (!portrait) side(g, W, H, now, own);

    return true;
  }
  function side(g, W, H, now, own){ // the key on the right: what each mark is, how many there are, and where it comes from
    const x = 1260, y0 = own ? 170 : 290; g.textAlign = "left"; g.shadowColor = "rgba(0,0,0,.9)"; g.shadowBlur = 8;
    g.font = `800 50px ${FONT}`; g.fillStyle = "#fff"; g.fillText("Live events on Earth", x, y0);
    g.font = `500 26px ${FONT}`; g.fillStyle = "rgba(210,222,245,.85)"; g.fillText(`${now.toISOString().slice(11, 16)} UTC · ${now.toUTCString().slice(0, 11)}`, x, y0 + 44);
    const rows = [
      ["quake", `${D.quakes.length} earthquakes M2.5+, last 24 h`, "USGS", D.at.quakes],
      ["alert", `${D.alerts.length} severe or extreme U.S. weather alerts`, "NWS", D.at.alerts],
      ["storm", D.storms.length ? `${D.storms.length} active tropical cyclone${D.storms.length > 1 ? "s" : ""}` : "No active tropical cyclones", "NOAA NHC · Atlantic, East and Central Pacific", D.at.storms],
      ["volcano", `${D.volcanoes.length} U.S. volcanoes above normal`, "USGS Volcano Hazards Program", D.at.volcanoes && D.volcanoes.length ? D.at.volcanoes : null],
      ["fire", `${D.fireN.toLocaleString("en-US")} satellite fire detections, last 24 h`, "NASA FIRMS", D.at.fires],
      ["launch", `${D.launches.length} rocket launches in the next 7 days`, "Launch Library 2", D.at.launches],
      ["aurora", "Aurora forecast, next 30–90 min", "NOAA SWPC", D.at.aurora],
      ["iss", "International Space Station", "CelesTrak", D.at.iss]].filter(r => r[3]);
    let y = y0 + 110;
    for (const [kind, text, src] of rows) { g.fillStyle = COL[kind]; g.beginPath(); g.arc(x + 12, y - 9, 10, 0, 2 * Math.PI); g.fill();
      g.font = `600 28px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(text, x + 38, y); g.font = `400 20px ${FONT}`; g.fillStyle = "rgba(190,205,235,.75)"; g.fillText(src, x + 38, y + 26); y += 72; }
    const fr = D.fresh.slice(-3).reverse(); if (fr.length) { y += 4; g.font = `700 22px ${FONT}`; g.fillStyle = "#ffe27a"; g.fillText("JUST REGISTERED", x, y);
      for (const f of fr) { const d = describe(f.it); y += 34; g.font = `600 24px ${FONT}`; g.fillStyle = "#eef3ff";
        g.fillText(`${d.title} · ${Math.max(0, Math.round((Date.now() - f.t) / 60000))} min ago`.slice(0, 48), x, y); } y += 30; }
    const l = D.launches[0]; if (l) { y += 10; g.font = `600 22px ${FONT}`; g.fillStyle = "rgba(190,205,235,.85)"; g.fillText("NEXT LAUNCH", x, y);
      g.font = `800 44px ${FONT}`; g.fillStyle = COL.launch; g.fillText(tminus(l.net), x, y + 50);
      g.font = `500 24px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(`${l.rocket}${l.mission ? " · " + l.mission : ""}`.slice(0, 44), x, y + 84); }
    if (own) { g.font = `400 18px ${FONT}`; g.fillStyle = "rgba(180,195,225,.6)"; g.fillText("Globe: NASA Blue Marble and Earth at Night (public domain) · day and night computed in this page", x - 1240 + 60, H - 70); }
    g.shadowBlur = 0;
  }

  function view(o){ o = o || {}; startData(); loadTex().catch(() => {});
    return { secs: o.secs || 75, credit: "Globe: NASA Blue Marble and Earth at Night · live events: USGS, NWS, NOAA NHC, NASA FIRMS, Launch Library 2, NOAA SWPC, CelesTrak", label: "Live events on Earth",
      draw(g, W, H){ return draw(g, W, H); } }; }
  function overlay(parent, secs, done){ // for pages that run their own loop: a full-screen canvas for secs seconds
    startData(); return loadTex().then(() => new Promise(res => {
      const c = document.createElement("canvas"); c.width = 1920; c.height = 1080; c.className = "elGlobe";
      c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity 1.5s ease;pointer-events:none;z-index:2";
      parent.appendChild(c); const g = c.getContext("2d"); let last = 0, raf = 0; const fps = LITE ? 4 : 15, t0 = performance.now();
      const loop = now => { raf = requestAnimationFrame(loop); if (now - last < 1000 / fps) return; last = now; draw(g, 1920, 1080, true);
        if (now - t0 > secs * 1000) { cancelAnimationFrame(raf); c.style.opacity = 0; setTimeout(() => { c.remove(); res(); if (done) done(); }, 1600); } };
      if (draw(g, 1920, 1080, true) === false) { c.remove(); res(); if (done) done(); return; }
      requestAnimationFrame(() => { c.style.opacity = 1; }); raf = requestAnimationFrame(loop); })); }

  /* while the globe is on screen the station's side cards step aside (body.globeOn, earthlight.css): the globe is the picture */
  const LAY = { on:0 };
  setInterval(() => { if (LAY.on && Date.now() - LAY.on > 1500) { LAY.on = 0; document.body.classList.remove("globeOn"); } }, 500);
  window.EL_GLOBE = { view, overlay, data: D, start: startData, load: loadTex, ready: () => !!T.day };
  if (Q.get("globe") === "now") addEventListener("load", () => { startData(); setTimeout(() => overlay(document.body, 3600), 1500); });
})();
