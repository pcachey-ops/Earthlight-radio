/* Earthlight Weather, all seasons (Peter 12/23: one weather stream that catches every live storm). Used by /preview/allweather/ only until he approves it.
   Joins the Weather desk (engine/wxdesk3.js) and the Winter Storm Tracker desk (engine/wxwinter.js) and adds what both missed:
   - every thunderstorm, warned or not: NWS NEXRAD storm tracks (Iowa Environmental Mesonet) matched with NOAA GOES lightning, read straight
     from NOAA's own archive in the browser, so a flash is on the map about a minute after it happens
   - tornado AND severe thunderstorm watches, the hail and wind each warning expects, and where its storm is heading
   - SPC storm risk for the next 3 days, SPC and WPC discussions (often the first sign of a watch), wind, heat, fire and dust warnings
   - winter alerts, snow totals and the NOAA Winter Storm Severity Index
   What leads is decided by what is happening, not by the calendar: each stop has a weight and its turn comes sooner the more serious it is.
   Public domain U.S. government data. Uses the page's own data (HY, R, OBS, proj, ring, W_TYPES, FAMS, zone). Not an official warning service. */
"use strict";
const DESK = (() => {
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const LITE = EL.LITE, BASEURL = document.currentScript.src.replace(/wxall\.js.*$/, "globe/ew-day-4k.jpg"), NIGHTURL = BASEURL.replace("ew-day-4k", "ew-night-4k");
  const DATA = "https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/data/wx/";
  const STATE = { AL:"Alabama", AK:"Alaska", AZ:"Arizona", AR:"Arkansas", CA:"California", CO:"Colorado", CT:"Connecticut", DE:"Delaware", DC:"Washington, D.C.",
    FL:"Florida", GA:"Georgia", HI:"Hawaii", ID:"Idaho", IL:"Illinois", IN:"Indiana", IA:"Iowa", KS:"Kansas", KY:"Kentucky", LA:"Louisiana", ME:"Maine",
    MD:"Maryland", MA:"Massachusetts", MI:"Michigan", MN:"Minnesota", MS:"Mississippi", MO:"Missouri", MT:"Montana", NE:"Nebraska", NV:"Nevada",
    NH:"New Hampshire", NJ:"New Jersey", NM:"New Mexico", NY:"New York", NC:"North Carolina", ND:"North Dakota", OH:"Ohio", OK:"Oklahoma", OR:"Oregon",
    PA:"Pennsylvania", RI:"Rhode Island", SC:"South Carolina", SD:"South Dakota", TN:"Tennessee", TX:"Texas", UT:"Utah", VT:"Vermont", VA:"Virginia",
    WA:"Washington", WV:"West Virginia", WI:"Wisconsin", WY:"Wyoming", PR:"Puerto Rico", VI:"U.S. Virgin Islands", GU:"Guam", AS:"American Samoa",
    LM:"Lake Michigan", LS:"Lake Superior", LH:"Lake Huron", LE:"Lake Erie", LO:"Lake Ontario", AM:"Atlantic coastal waters", AN:"Atlantic coastal waters",
    GM:"Gulf coastal waters", PZ:"Pacific coastal waters", PK:"Alaska coastal waters", PH:"Hawaii coastal waters" };
  // the order a newsroom would lead with is the order of W_TYPES on the page; then what each one means (National Weather Service definitions)
  let PRI_ = null; const PRI = { indexOf: ev => (PRI_ = PRI_ || W_TYPES.flatMap(t => t.ev)).indexOf(ev) };   // the page defines W_TYPES after this file loads
  const MEANS = {
    "Special Weather Statement": "The National Weather Service is tracking a strong thunderstorm that is below severe limits.",
    "Special Marine Warning": "A strong thunderstorm or waterspout threatens boats on these waters.",
    "Snow Squall Warning": "A short, intense burst of snow and wind: visibility can drop to near zero and roads can ice over within minutes.",
    "Winter Storm Watch": "A winter storm is possible in the next few days. Watches come before warnings.",
    "Winter Weather Advisory": "Snow, sleet or freezing rain is expected to make travel hazardous, below warning levels.",
    "Extreme Cold Warning": "Dangerously cold air or wind chills are expected. Frostbite and hypothermia can set in quickly.",
    "Cold Weather Advisory": "Cold air or wind chills are expected that can cause frostbite or hypothermia without precautions.",
    "Flood Watch": "Conditions are favorable for flooding. It is not certain, but it is possible.",
    "High Wind Warning": "Sustained winds of 40 mph or more, or gusts of 58 mph or more, are expected.",
    "Extreme Wind Warning": "Extreme sustained winds of a major hurricane, 115 mph or more, are about to begin.",
    "Dust Storm Warning": "Blowing dust is cutting visibility to near zero. Drivers should pull off the road.",
    "Red Flag Warning": "Warm, dry, windy weather: any fire that starts could spread quickly.",
    "Extreme Heat Warning": "Dangerous heat is happening or about to. Drink water and stay out of the sun.",
    "Heat Advisory": "Heat is expected that can cause illness without precautions.",
    "Tornado Warning": "A tornado has been sighted or shown by weather radar. People in the warned area should take shelter now.",
    "Severe Thunderstorm Warning": "A storm with hail one inch or larger, or winds of 58 mph or more, is happening or about to.",
    "Flash Flood Warning": "Never drive into flooded roads. Flash flooding is happening or about to happen.",
    "Flash Flood Emergency": "The National Weather Service's most serious flood message: a severe threat to life from flash flooding.",
    "Flood Warning": "Flooding is happening or about to happen in the warned area.",
    "Winter Storm Warning": "Heavy snow, sleet or freezing rain is expected. Travel could become very difficult or impossible.",
    "Blizzard Warning": "Strong winds with falling or blowing snow are expected to cut visibility to a quarter mile or less for 3 hours or more.",
    "Ice Storm Warning": "A damaging build-up of ice from freezing rain is expected, enough to bring down trees and power lines.",
    "Lake Effect Snow Warning": "Narrow bands of heavy snow off the Great Lakes are expected. Conditions can change within a few miles.",
    "Hurricane Warning": "Hurricane conditions, winds of 74 mph or more, are expected within 36 hours.",
    "Tropical Storm Warning": "Tropical storm conditions, winds of 39 to 73 mph, are expected within 36 hours.",
    "Storm Surge Warning": "Life-threatening rising water moving inland from the coast is expected within 36 hours." };
  /* NOAA WPC Winter Storm Severity Index: the highest impact level from any of its parts over days 1 to 3, as WPC words each level.
     The image is in Web Mercator, laid on the bounds WPC's own map uses. WPC sends no CORS header: it is only drawn, never read. */
  const WSSI_URL = "https://www.wpc.ncep.noaa.gov/wwd/wssi/images/web_CONUS_WSSI_Maximum_Overall.png", WSSI_BOX = [[-125.811668332, 57.560767331], [-64.964629385, 24.714103649]];
  const WSSI_LEV = [["#d2dee6", "Winter weather area: drive carefully"], ["#f9f39f", "Minor: use caution while driving"], ["#f7992f", "Moderate: hazardous driving"],
    ["#e8202a", "Major: avoid travel if possible"], ["#7a52a2", "Extreme: travel is not advised"]];   // WPC's own legend words
  const WS = { cv:null, at:0 };
  function loadWssi(){ const im = new Image(); im.onload = () => { try { const cv = document.createElement("canvas"); cv.width = 1800; cv.height = Math.round(1800 * im.naturalHeight / im.naturalWidth);
      cv.getContext("2d").drawImage(im, 0, 0, cv.width, cv.height); WS.cv = cv; WS.at = new Date(); } catch(e) {} };
    im.src = WSSI_URL + "?t=" + Math.floor(Date.now() / 18e5); }
  const CLS = { HU:"Hurricane", MH:"Major hurricane", TS:"Tropical storm", TD:"Tropical depression", STS:"Subtropical storm", PTC:"Potential tropical cyclone" };
  const COL = { us:"#b9d4ff", air:"#9fd0ff", river:"#c33cff", trop:"#ff5ad2" };
  const US = [[-127, 53.5], [-63, 23.6]];   // the lower 48 and southern Canada

  /* ---- the base: NASA Blue Marble (the Earth Watch texture) laid onto the same Mercator grid as the radar tiles ---- */
  const B = { cv:null, day:null, night:null, x0:0, y0:0, sc:1.5, busy:false, mixAt:0 };
  function plate(url, dark, done){ const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { try { const P = proj(), [l0, t0] = P([-180, 72]), [r0, b0] = P([-50, 10]), sc = B.sc, W = Math.round((r0 - l0) * sc), H = Math.round((b0 - t0) * sc);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), iw = im.naturalWidth, ih = im.naturalHeight;
      const sw = 130 / 360 * iw;   // Alaska and Hawaii included
      for (let py = 0; py < H; py++) { const lat = P.invert([l0, t0 + (py + .5) / sc])[1], sy = (90 - lat) / 180 * ih; g.drawImage(im, 0, Math.max(0, Math.min(ih - 1, sy)), sw, 1, 0, py, W, 1); }
      if (dark) { g.fillStyle = dark; g.fillRect(0, 0, W, H); }
      B.x0 = l0; B.y0 = t0; done(cv); } catch(e) { done(null); } };
    im.onerror = () => done(null); im.src = url; }
  function loadBase(){ if (B.day || B.busy) return; B.busy = true;
    plate(BASEURL, "rgba(3,8,18,.38)", d => { if (!d) { B.busy = false; setTimeout(loadBase, 60000); return; } B.day = d; B.cv = d;
      plate(NIGHTURL, null, n => { B.night = n; B.busy = false; B.mixAt = 0; }); }); }
  // where the Sun is overhead now (NOAA's low-precision formulas), and the day/night blend: full night once the Sun is 6 degrees below the horizon
  function sun(d){ const n = (d - Date.UTC(2000, 0, 1, 12)) / 864e5, L = (280.46 + .9856474 * n) % 360, gm = (357.528 + .9856003 * n) * Math.PI / 180;
    const lam = (L + 1.915 * Math.sin(gm) + .02 * Math.sin(2 * gm)) * Math.PI / 180, eps = (23.439 - 4e-7 * n) * Math.PI / 180;
    const dec = Math.asin(Math.sin(eps) * Math.sin(lam)), ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
    const gmst = (280.46061837 + 360.98564736629 * n) % 360; return { dec, lon: ((ra * 180 / Math.PI - gmst + 540) % 360) - 180 }; }
  function mixBase(){ if (!B.day || !B.night || Date.now() - B.mixAt < 120000) return; B.mixAt = Date.now();
    const P = proj(), W = B.day.width, H = B.day.height, f = 6, mw = Math.ceil(W / f), mh = Math.ceil(H / f), sn = sun(Date.now());
    const m = document.createElement("canvas"); m.width = mw; m.height = mh; const mg = m.getContext("2d"), id = mg.createImageData(mw, mh), sd = Math.sin(sn.dec), cd = Math.cos(sn.dec);
    for (let y = 0; y < mh; y++) { const lat = P.invert([B.x0, B.y0 + (y * f + f / 2) / B.sc])[1] * Math.PI / 180, sl = Math.sin(lat), cl = Math.cos(lat);
      for (let x = 0; x < mw; x++) { const lon = P.invert([B.x0 + (x * f + f / 2) / B.sc, B.y0])[0];
        const cz = sl * sd + cl * cd * Math.cos((lon - sn.lon) * Math.PI / 180), a = Math.max(0, Math.min(1, (0.03 - cz) / 0.135));   // 0 by day, 1 in full night
        id.data[(y * mw + x) * 4 + 3] = Math.round(a * 255); } }
    mg.putImageData(id, 0, 0);
    const out = document.createElement("canvas"); out.width = W; out.height = H; const og = out.getContext("2d");
    const nt = document.createElement("canvas"); nt.width = W; nt.height = H; const ng = nt.getContext("2d");
    ng.drawImage(B.night, 0, 0); ng.globalCompositeOperation = "destination-in"; ng.imageSmoothingEnabled = true; ng.drawImage(m, 0, 0, W, H);
    og.drawImage(B.day, 0, 0); og.drawImage(nt, 0, 0); B.cv = out; }

  /* ---- shapes: each outline is projected and thinned once, then reused, so hundreds of zones cost little to draw ---- */
  const SH = new WeakMap();
  function shape(geo){ let s = SH.get(geo); if (s) return s; const P = proj(), p = new Path2D(); let b = [[1e9, 1e9], [-1e9, -1e9]];
    const ringOf = r => { let lx = 1e9, ly = 1e9, n = 0; for (let i = 0; i < r.length; i++) { const q = P(r[i]); if (!q) continue; const [x, y] = q;
        if (n && i < r.length - 1 && Math.abs(x - lx) < .18 && Math.abs(y - ly) < .18) continue; n++ ? p.lineTo(x, y) : p.moveTo(x, y); lx = x; ly = y;
        if (x < b[0][0]) b[0][0] = x; if (y < b[0][1]) b[0][1] = y; if (x > b[1][0]) b[1][0] = x; if (y > b[1][1]) b[1][1] = y; } if (n) p.closePath(); };
    const walk = g => { if (!g) return; if (g.type === "Feature") walk(g.geometry); else if (g.type === "FeatureCollection") g.features.forEach(walk); else if (g.type === "GeometryCollection") g.geometries.forEach(walk);
      else if (g.type === "Polygon") g.coordinates.forEach(ringOf); else if (g.type === "MultiPolygon") g.coordinates.forEach(q => q.forEach(ringOf)); };
    walk(geo); s = { p, b: b[0][0] < 1e8 ? b : null }; SH.set(geo, s); return s; }

  /* ---- live extra layers (data branch, refreshed by the data mirror every 15 min) ---- */
  const X = { wind:null, windMeta:null, glm:null, snow:null, snowMeta:null, spc:null, caA:[], caC:[], fires:[], firesAt:null, watch:null };
  async function getBin(u){ const r = await fetch(u, { cache:"no-store" }); if (!r.ok) throw r.status; return new Uint8Array(await r.arrayBuffer()); }
  async function loadWind(){ try { const m = await EL.getJSON(DATA + "wind.json?t=" + Math.floor(Date.now() / 6e5)), b = await getBin(DATA + "wind.bin?t=" + Math.floor(Date.now() / 6e5));
    if (b.length === m.nx * m.ny * 2) { X.wind = b; X.windMeta = m; } } catch(e) {} }
  /* Lightning: NOAA's GOES-19 (east of 105 W) and GOES-18 (west) lightning mappers publish a small file every 20 seconds to NOAA's open archive, which
     browsers may read. Every minute the new files are read here, so there is no copy in between that can fall behind. */
  const GL = { f:[], done:new Set(), at:null, from:null, err:0, KEEP: 10 * 60000 }, GLM_BOX = [-128, 22, -62, 52];
  let H5P = null; const h5 = () => H5P = H5P || new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://cdn.jsdelivr.net/npm/jsfive@0.4.2/dist/browser/hdf5.js"; s.onload = () => ok(window.hdf5); s.onerror = () => { H5P = null; no(); }; document.head.appendChild(s); });
  const doy = d => Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1, p2 = (n, w) => String(n).padStart(w || 2, "0");
  async function loadGlm(){ if (document.hidden && !LITE || GL.busy) return; GL.busy = 1;
    try { const H = await h5(), now = Date.now(), since = new Date(Math.max(now - GL.KEEP, GL.at ? GL.at - 60000 : now - (LITE ? 6 : 3) * 60000)); let got = 0;
      await Promise.all([["19", false], ["18", true]].map(async ([sat, west]) => { const base = `https://noaa-goes${sat}.s3.amazonaws.com/`, keys = [];
        for (const h of new Set([since, new Date(now)].map(d => d.toISOString().slice(0, 13)))) { const d = new Date(h + ":00:00Z"), y = d.getUTCFullYear(), pre = `GLM-L2-LCFA/${y}/${p2(doy(d), 3)}/${p2(d.getUTCHours())}/`;
          const s = since > d ? since : d, sa = `${pre}OR_GLM-L2-LCFA_G${sat}_s${y}${p2(doy(d), 3)}${p2(s.getUTCHours())}${p2(s.getUTCMinutes())}${p2(s.getUTCSeconds())}`;
          const x = await (await fetch(`${base}?list-type=2&prefix=${encodeURIComponent(pre)}&start-after=${encodeURIComponent(sa)}`, { cache:"no-store" })).text(); keys.push(...[...x.matchAll(/<Key>([^<]+)<\/Key>/g)].map(m => m[1])); }
        const todo = keys.filter(k => !GL.done.has(k));
        for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(async k => { try { const m = /_s(\d{4})(\d{3})(\d\d)(\d\d)(\d\d)/.exec(k), t = Date.UTC(+m[1], 0, +m[2], +m[3], +m[4], +m[5]);
          const f = new H.File(await (await fetch(base + k)).arrayBuffer(), k), a = f.get("flash_lat"), o = f.get("flash_lon"); GL.done.add(k); got++; GL.at = Math.max(GL.at || 0, t + 20000); GL.from = Math.min(GL.from || 9e15, t);
          if (!a || !a.shape[0]) return; const la = a.value, lo = o.value;
          for (let q = 0; q < la.length; q++) if (lo[q] > GLM_BOX[0] && lo[q] < GLM_BOX[2] && la[q] > GLM_BOX[1] && la[q] < GLM_BOX[3] && (lo[q] < -105) === west) GL.f.push([la[q], lo[q], t]); } catch(e) {} })); }));
      const old = now - GL.KEEP; GL.f = GL.f.filter(q => q[2] > old); GL.from = Math.max(GL.from || 0, old); if (GL.done.size > 600) GL.done = new Set([...GL.done].slice(-200)); GL.err = got ? 0 : GL.err + 1; near(); } catch(e) { GL.err++; }
    GL.busy = 0; }
  // null when there is no reading from the past 5 minutes: old lightning is never shown as current
  const flashes = () => GL.at && Date.now() - GL.at < 5 * 60000 ? GL.f : null, glMin = () => Math.max(1, Math.round((GL.at - GL.from) / 60000));
  /* Where a point is: the Census county map painted once into a small lookup picture (each county its own colour), so a thousand flashes are placed in no time. */
  const WH = { d:null, c:[] , W:1320, H:600 };
  const whx = lo => Math.round((lo + 128) * 20), why = la => Math.round((52 - la) * 20);
  async function loadWhere(){ try { const topo = TW.topo = TW.topo || await EL.getJSON("https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json");
      const cv = document.createElement("canvas"); cv.width = WH.W; cv.height = WH.H; const g = cv.getContext("2d", { willReadFrequently:true }); const P = { stream: s => ({ point: (x, y) => s.point((x + 128) * 20, (52 - y) * 20), lineStart: () => s.lineStart(), lineEnd: () => s.lineEnd(), polygonStart: () => s.polygonStart(), polygonEnd: () => s.polygonEnd() }) }, path = d3.geoPath(P, g);
      const fs = topojson.feature(topo, topo.objects.counties).features; fs.forEach((f, i) => { WH.c[i + 1] = { name: f.properties.name, st: FIPS[String(f.id).padStart(5, "0").slice(0, 2)] }; const v = (i + 1) * 4; g.fillStyle = `rgb(${v >> 16},${v >> 8 & 255},${v & 255})`; g.beginPath(); path(f); g.fill(); });
      WH.d = g.getImageData(0, 0, WH.W, WH.H).data; near(); } catch(e) { setTimeout(loadWhere, 60000); } }
  function where(lo, la){ if (!WH.d) return null; const x = whx(lo), y = why(la); const at = (x, y) => { if (x < 0 || y < 0 || x >= WH.W || y >= WH.H) return 0; const i = (y * WH.W + x) * 4, d = WH.d; if (d[i + 3] < 255) return 0; const v = (d[i] << 16) + (d[i + 1] << 8) + d[i + 2]; return v % 4 ? 0 : v / 4; };
    const c = at(x, y); if (c && WH.c[c] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(q => at(x + q[0], y + q[1]) === c)) return WH.c[c];
    for (const q of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const e = at(x + q[0], y + q[1]); if (e && WH.c[e]) return WH.c[e]; } return null; }   // on a county line: the county next to it
  const FIPS = Object.fromEntries("01AL 02AK 04AZ 05AR 06CA 08CO 09CT 10DE 11DC 12FL 13GA 15HI 16ID 17IL 18IN 19IA 20KS 21KY 22LA 23ME 24MD 25MA 26MI 27MN 28MS 29MO 30MT 31NE 32NV 33NH 34NJ 35NM 36NY 37NC 38ND 39OH 40OK 41OR 42PA 44RI 45SC 46SD 47TN 48TX 49UT 50VT 51VA 53WA 54WV 55WI 56WY 72PR".split(" ").map(s => [s.slice(0, 2), s.slice(2)]));
  /* Every storm the NEXRAD radars are tracking: strength, height, hail estimate and motion (NWS radar storm tracks via Iowa Environmental Mesonet) */
  const CE = { all:[], list:[], at:null, st:[], nst:0 };
  async function loadCells(){ try { const j = await EL.getJSON("https://iem.weather.im/geojson/nexrad_attr.geojson"), now = Date.now();
      const l = (j.features || []).map(f => { const p = f.properties, [lon, lat] = f.geometry.coordinates; return { lon, lat, dbz: +p.max_dbz, top: +p.top, vil: +p.vil, poh: +p.poh, posh: +p.posh, hail: +p.max_size, rot: parseInt(p.meso, 10) || 0, tvs: /TVS/.test(p.tvs), dir: +p.drct, mph: Math.round(+p.sknt * 1.15078), t: new Date(p.valid), radar: p.nexrad }; })
        .filter(c => now - c.t < 20 * 60000 && c.dbz >= 45 && c.lon > -128 && c.lon < -62 && c.lat > 22 && c.lat < 52).sort((a, b) => b.vil - a.vil);
      const keep = []; for (const c of l) if (!keep.some(k => Math.abs(k.lat - c.lat) < .22 && Math.abs(k.lon - c.lon) < .26)) keep.push(c);   // two radars often track the same storm
      CE.all = keep; CE.at = new Date(); near(); } catch(e) {} }
  // a storm counts as a thunderstorm only when the lightning mapper saw a flash within about 12 miles of it in the past minutes
  function near(){ const F = flashes(), m = new Map(); if (F && WH.d) for (const q of F) { const w = where(q[1], q[0]); if (w) m.set(w.st, (m.get(w.st) || 0) + 1); }
    CE.st = [...m].sort((a, b) => b[1] - a[1]); CE.land = CE.st.reduce((s, x) => s + x[1], 0);
    for (const c of CE.all) { c.fl = 0; if (F) for (const q of F) if (Math.abs(q[0] - c.lat) < .18 && Math.abs(q[1] - c.lon) < .21) c.fl++; c.w = where(c.lon, c.lat); }
    CE.list = CE.all.filter(c => c.w && c.fl > 0).sort((a, b) => (b.vil + b.hail * 20 + Math.min(20, b.fl / 3) + b.rot * 2) - (a.vil + a.hail * 20 + Math.min(20, a.fl / 3) + a.rot * 2)); }
  const DIR8 = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"], toward = from => DIR8[Math.round(((+from + 180) % 360) / 45) % 8];
  setTimeout(loadWhere, 800);
  async function loadSnow(){ try { const m = await EL.getJSON(DATA + "ptype.json?t=" + Math.floor(Date.now() / 3e5)); const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { try { // re-lay the plate carree mask onto the map's Mercator grid
      const P = proj(), [l0, t0] = P([m.lon0, m.lat0]), [r0, b0] = P([m.lon0 + m.w * m.d, m.lat0 - m.h * m.d]), sc = .75, W = Math.round((r0 - l0) * sc), H = Math.round((b0 - t0) * sc);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
      for (let py = 0; py < H; py++) { const lat = P.invert([l0, t0 + (py + .5) / sc])[1], sy = (m.lat0 - lat) / m.d; g.drawImage(im, 0, Math.max(0, Math.min(m.h - 1, sy)), m.w, 1, 0, py, W, 1); }
      X.snow = { cv, x0: l0, y0: t0, sc, at: new Date(m.valid) }; X.snowMeta = m; } catch(e) {} };
    im.src = DATA + "ptype.png?t=" + Math.floor(Date.now() / 3e5); } catch(e) {} }
  /* SPC convective outlooks for today and the next 2 days (via Iowa Environmental Mesonet, minutes after SPC sends them) */
  const SPC_L = ["TSTM", "MRGL", "SLGT", "ENH", "MDT", "HIGH"], SPC_N = { TSTM:"General thunderstorms", MRGL:"Marginal risk (1 of 5)", SLGT:"Slight risk (2 of 5)", ENH:"Enhanced risk (3 of 5)", MDT:"Moderate risk (4 of 5)", HIGH:"High risk (5 of 5)" },
    SPC_C = { TSTM:"#7fcf7f", MRGL:"#3fae4a", SLGT:"#ffe066", ENH:"#ffa347", MDT:"#ff5a5a", HIGH:"#ff6bff" };
  const SPC = { d:{} };
  async function loadSpc(){ const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), now = Date.now();
    const get = async (d, valid, cyc) => { try { const j = await EL.getJSON(`https://iem.weather.im/api/1/nws/spc_outlook.geojson?day=${d}&valid=${valid}&cycle=${cyc}`), f = (j.features || []).filter(x => x.properties.category === "CATEGORICAL" && SPC_C[x.properties.threshold] && x.geometry);
        return f.length ? { d, f: f.sort((a, b) => SPC_L.indexOf(a.properties.threshold) - SPC_L.indexOf(b.properties.threshold)), sent: new Date(f[0].properties.product_issue), from: new Date(f[0].properties.issue), to: new Date(f[0].properties.expire) } : null; } catch(e) { return null; } };
    // the newest of the day's updates that covers this moment; between midnight and 12 UTC the outlook still belongs to yesterday's date
    const l1 = (await Promise.all([[day(0), 20], [day(0), 16], [day(0), 13], [day(0), 6], [day(-1), 1], [day(-1), 20]].map(q => get(1, ...q)))).filter(o => o && o.to > now && o.from - now < 864e5).sort((a, b) => b.sent - a.sent);
    if (l1[0]) SPC.d[1] = l1.find(o => o.from <= now) || l1[0]; else if (SPC.d[1] && SPC.d[1].to < now) delete SPC.d[1];
    const base = SPC.d[1] ? new Date(SPC.d[1].to).getTime() - 864e5 : now, dn = n => new Date(base + n * 864e5).toISOString().slice(0, 10);
    for (const [d, cs] of [[2, [17, 7]], [3, [20, 8]]]) { const l = (await Promise.all(cs.map(c => get(d, dn(d - 1), c)))).filter(Boolean).sort((a, b) => b.sent - a.sent); if (l[0]) SPC.d[d] = l[0]; else if (SPC.d[d] && SPC.d[d].from < now) delete SPC.d[d]; } }
  const spcTop = d => { const o = SPC.d[d]; return o && o.to > Date.now() ? o.f[o.f.length - 1].properties.threshold : null; };
  /* SPC mesoscale discussions (severe storms) and WPC precipitation discussions (heavy rain, flash flooding): forecasters' areas to watch in the next hours */
  const MD = { list:[] };
  async function loadMd(){ const out = []; let ok = 0;
    for (const [k, u, who] of [["spc", "spc_mcd", "SPC mesoscale discussion"], ["wpc", "wpc_mpd", "WPC precipitation discussion"]]) { try { const j = await EL.getJSON(`https://iem.weather.im/api/1/nws/${u}.geojson`); ok++;
      for (const f of j.features || []) { const p = f.properties; if (!f.geometry || new Date(p.expire) < Date.now()) continue; const t = String(p.concerning || "").replace(/\s*\.\.\.\s*/g, ": ").toLowerCase().replace(/^\w/, c => c.toUpperCase());
        out.push({ k, who, num: p.num, t, geo: f.geometry, sent: new Date(p.issue), to: new Date(p.expire) }); } } catch(e) {} }
    if (ok) MD.list = out; }
  const mds = () => MD.list.filter(m => m.to > Date.now());
  async function loadCa(){ try { X.caA = (await EL.getJSON(DATA + "ca_alerts.json?t=" + Math.floor(Date.now() / 6e5))).alerts || []; } catch(e) {}
    try { X.caC = (await EL.getJSON(DATA + "ca_cities.json?t=" + Math.floor(Date.now() / 6e5))).cities || []; } catch(e) {} }
  const WFIGS = "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query";
  async function loadFires(){ try { const q = new URLSearchParams({ where:"IncidentTypeCategory='WF' AND IncidentSize>=100", outFields:"IncidentName,IncidentSize,PercentContained,POOState",
      orderByFields:"IncidentSize DESC", resultRecordCount:"60", outSR:"4326", f:"geojson" });
    const j = await EL.getJSON(WFIGS + "?" + q);
    X.fires = (j.features || []).filter(x => x.geometry).map(x => { const p = x.properties; return { name: String(p.IncidentName || "").trim(), acres: Math.round(+p.IncidentSize || 0),
      pct: p.PercentContained == null ? null : Math.round(+p.PercentContained), st: String(p.POOState || "").replace(/^US-/, ""), lon: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] }; });
    X.firesAt = new Date(); } catch(e) { X.firesErr = true; } }
  // people watching the Weather live stream on YouTube: the 10-minute record kept for /analytics/ (stats branch)
  const YT_WEATHER = new URLSearchParams(location.search).get("yt") || "63_KFC_bYVI";
  if (window.ELWATCH) ELWATCH.start({ match: /Weather Radar|Weather/i, id: YT_WEATHER });
  async function loadWatchers(){ try { const j = await EL.getJSON("https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/stats/history.json?t=" + Math.floor(Date.now() / 3e5));
    const pt = (j.points || []).slice(-1)[0], v = pt && pt.v && pt.v[YT_WEATHER]; X.watch = v && v[1] != null && Date.now() / 1000 - pt.t < 3600 ? { n: v[1], t: new Date(pt.t * 1000) } : null; } catch(e) {} }
  const snowOn = () => X.snow && Date.now() - X.snow.at < 60 * 60000 ? X.snow : null, windOn = () => X.wind && Math.abs(Date.now() - new Date(X.windMeta.valid)) < 9 * 36e5;   // copies that fell behind are not drawn as if they were now
  const every = (f, ms) => { setTimeout(f, 1500 + Math.random() * 2000); setInterval(f, ms); };
  every(loadWind, 30 * 60000); every(loadGlm, 60000); every(loadCells, 2 * 60000); every(loadMd, 4 * 60000); every(loadSnow, 5 * 60000); every(loadSpc, 15 * 60000); every(loadCa, 15 * 60000); every(loadFires, 30 * 60000); every(loadWatchers, 5 * 60000); every(loadWssi, 30 * 60000);
  function windAt(lon, lat){ const m = X.windMeta, b = X.wind; if (!m) return null; const fx = (lon - m.lon0) / m.d, fy = (m.lat0 - lat) / m.d;
    if (fx < 0 || fy < 0 || fx >= m.nx - 1 || fy >= m.ny - 1) return null; const x = fx | 0, y = fy | 0, ax = fx - x, ay = fy - y, n = m.nx * m.ny;
    const s2 = o => { const i = y * m.nx + x + o; return (b[i] * (1 - ax) + b[i + 1] * ax) * (1 - ay) + (b[i + m.nx] * (1 - ax) + b[i + m.nx + 1] * ax) * ay; };
    return [s2(0) / 3 - 40, s2(n) / 3 - 40]; }

  /* ---- sharper radar (and county lines) when zoomed in: the same IEM tiles at higher zoom levels ---- */
  const TC = new Map();
  function tile(layer, z, x, y, stamp){ const key = [layer, z, x, y, stamp].join("/"); let t = TC.get(key);
    if (!t) { t = new Image(); t.onerror = () => { t.bad = true; };
      t.src = layer === "c" ? `https://iem.weather.im/c/tile.py/1.0.0/uscounties/${z}/${x}/${y}.png`
        : `https://iem.weather.im/cache/tile.py/1.0.0/nexrad-n0q-900913/${z}/${x}/${y}.png?_=${stamp}`;
      TC.set(key, t); if (TC.size > 260) TC.delete(TC.keys().next().value); }
    return t; }
  const fitZ = v => { for (let z = 8; z > 4; z--) { const s = 256 * Math.pow(2, 4 - z); if ((Math.ceil((v[2] - v[0]) / s) + 1) * (Math.ceil((v[3] - v[1]) / s) + 1) <= 48) return z; } return 4; };   // the sharpest zoom level whose tiles stay within the limit below
  function tiles(g, layer, z, view, stamp, load, alpha){ const s = 256 * Math.pow(2, 4 - z), n = Math.pow(2, z); let c = 0;
    const x0 = Math.max(0, Math.floor((view[0] + 512) / s)), x1 = Math.min(n - 1, Math.floor((view[2] + 512) / s)),
          y0 = Math.max(0, Math.floor((view[1] + 1280) / s)), y1 = Math.min(n - 1, Math.floor((view[3] + 1280) / s));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 48) return false;
    g.globalAlpha = alpha;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = [layer, z, x, y, stamp].join("/");
      const t = load ? tile(layer, z, x, y, stamp) : TC.get(key); if (t && t.complete && t.naturalWidth && !t.bad) { g.drawImage(t, x * s - 512, y * s - 1280, s, s); c++; } }
    g.globalAlpha = 1; return c; }

  /* ---- tornado and severe thunderstorm watches: the counties in every watch in effect, joined into one outline per kind ----
     NWS alerts name the counties; the shapes are the Census county map (us-atlas). */
  const WC = "#ff8a3d", SWC = "#ffc9f0", TW = { topo:null, at:null, TO:{ list:[], shape:null, key:"", n:"Tornado watch", c:WC }, SV:{ list:[], shape:null, key:"", n:"Severe thunderstorm watch", c:SWC } };
  async function loadStormWatch(){ try {
    const j = await FEEDS.get("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&event=Tornado%20Watch,Severe%20Thunderstorm%20Watch", 55), ms = { TO:new Map(), SV:new Map() };
    for (const f of j.features || []) { const a = f.properties, v = /\.(TO|SV)\.A\.(\d{4})\./.exec(((a.parameters || {}).VTEC || []).join(" ")); if (!v) continue;
      const n = +v[2], m = ms[v[1]], ends = new Date(a.ends || a.expires), w = m.get(n) || { n, ends, sent: new Date(a.sent), fips: new Set(), st: new Set() };   // each forecast office sends its own part of the same watch
      if (ends > w.ends) w.ends = ends; if (new Date(a.sent) < w.sent) w.sent = new Date(a.sent);
      for (const u of (a.geocode && a.geocode.UGC) || []) if (/^[A-Z]{2}C\d{3}$/.test(u)) w.st.add(u.slice(0, 2));
      for (const c of (a.geocode && a.geocode.SAME) || []) if (/^0[0-5]\d{4}$/.test(c)) w.fips.add(c.slice(1));
      m.set(n, w); }
    for (const k of ["TO", "SV"]) { const T = TW[k], list = [...ms[k].values()].filter(w => w.fips.size), ids = new Set(list.flatMap(w => [...w.fips])), key = [...ids].sort().join();
      if (ids.size && key !== T.key) { if (!TW.topo) TW.topo = await EL.getJSON("https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json");
        T.shape = topojson.merge(TW.topo, TW.topo.objects.counties.geometries.filter(c => ids.has(String(c.id).padStart(5, "0")))); }
      T.key = key; T.list = list; if (!ids.size) T.shape = null; }
    TW.at = new Date();
  } catch(e) {} }
  every(loadStormWatch, 60000);
  // only watches still in effect, and only while the feed is fresh
  const swatch = k => { const T = TW[k]; if (!TW.at || Date.now() - TW.at > 15 * 60e3 || !T.shape) return null; const l = T.list.filter(w => w.ends > Date.now()); return l.length ? { k, name: T.n, c: T.c, shape: T.shape, l, st: [...new Set(l.flatMap(w => [...w.st]))].sort(), n: new Set(l.flatMap(w => [...w.fips])).size } : null; };
  const torWatch = () => swatch("TO"), watches = () => [swatch("TO"), swatch("SV")].filter(Boolean);

  /* ---- the useful facts inside a group of warnings, read from the National Weather Service's own text: rain, snow, gusts, hail, wind chill,
     which way it is moving, the towns it names. Each fact is [label, short value, the same as a phrase]; "up to" is the highest figure in the group ---- */
  const NUMW = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, twelve:12, eighteen:18 }, numOf = q => +q || NUMW[String(q).toLowerCase()] || 0;
  const NW = "(\\d+(?:\\.\\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen)", D8 = { north:"N", northeast:"NE", east:"E", southeast:"SE", south:"S", southwest:"SW", west:"W", northwest:"NW" };
  // the text of one alert, only the part about this kind of alert ("For the Winter Storm Watch, heavy snow...")
  const said = w => { let t = String(w.desc || w.what || "").replace(/\s+/g, " "); if (/For the [A-Z][\w ]+, /i.test(w.what || "")) { const m = new RegExp("For the " + w.ev + ",(.*?)(?=For the [A-Z]|\\* [A-Z]+\\.\\.\\.|$)", "i").exec(t); if (m) t = m[1]; } return t; };
  function facts(l){ if (l.f && l.f.n === l.length) return l.f; const T = l.map(said), hi = (re, f) => { let b = 0; for (const t of T) { const m = re.exec(t); if (m) b = Math.max(b, f(m)); } return b; }, out = [], fam = l[0].t.fam;
    const big = m => { const n = m[1].match(new RegExp("\\b" + NW + "\\b", "gi")) || []; return Math.max(0, ...n.map(numOf)) * (/^f/i.test(m[2]) ? 12 : 1); }, inn = v => v >= 24 ? `${+(v / 12).toFixed(1)} ft` : `${v} in`;
    if (fam === "flood" || fam === "tropic") { const fell = hi(/((?:between|up to)? ?[\d.]+(?: (?:and|to) [\d.]+)?) (inch)(?:es)? of rain (?:has|have) (?:already )?fallen/i, big), more = hi(/additional rainfall (?:amounts? )?(?:of )?([^.]*?[\d.]+(?: (?:and|to) [\d.]+)?) (inch)/i, big);
      if (fell) out.push(["Rain so far", `Up to ${inn(fell)}`, `up to ${inn(fell)} of rain so far`]); if (more) out.push(["More rain possible", `Up to ${inn(more)}`, `up to ${inn(more)} more possible`]);
      const sv = ["major", "moderate", "minor"].map(k => [k, T.find(t => new RegExp(`\\b${k} flooding is (?:already )?(occurring|forecast|ongoing)`, "i").test(t))]).find(x => x[1]);
      if (sv) { const now = new RegExp(`\\b${sv[0]} flooding is (?:already )?(?:occurring|ongoing)`, "i"), n = T.some(t => now.test(t)); out.push(["Worst flooding", `${cap(sv[0])}, ${n ? "now" : "forecast"}`, `${sv[0]} flooding ${n ? "now" : "forecast"}`]); }
      let cr = null; T.forEach((t, i) => { const c = /crest (?:of|near|around|at|to) ([\d.]+) (?:feet|ft)/i.exec(t), f = /flood stage is ([\d.]+) (?:feet|ft)/i.exec(t); if (c && f && +c[1] > +f[1] && (!cr || c[1] - f[1] > cr.o)) cr = { o: +(c[1] - f[1]).toFixed(1), at: l[i].where }; });
      if (cr) out.push(["Highest crest", `${cr.o} ft over flood`, `river crest ${cr.o} ft above flood stage`]); }
    if (fam === "winter") { const sn = hi(/snow accumulations? (?:of |between |up to |around )*([^.]*?)\b(inch|feet|foot)/i, big), add = T.some(t => /additional snow accum/i.test(t)); if (sn) out.push([add ? "More snow" : "Snow expected", `Up to ${inn(sn)}`, `up to ${inn(sn)} ${add ? "more snow" : "of snow"}`]);
      const ic = T.map(t => /ice accumulations? ([^.]*?(?:inch(?:es)?|glaze))/i.exec(t)).find(Boolean); if (ic && ic[1].length < 34) out.push(["Ice", cap(ic[1].replace(/ of an inch| inch(es)?/, " in").trim().replace(/^of /, "")), `ice ${ic[1].trim()}`]);
      if (T.some(t => /(?:visibilit|whiteout|visib)[^.]*?(?:quarter|1\/4)[ -]mile/i.test(t))) out.push(["Visibility", "Below 1/4 mile", "visibility below 1/4 mile"]); }
    const g = Math.max(0, ...l.map(w => w.gust || 0), hi(/gust(?:s|ing)?\b([^.]*?\d+) (mph)/i, m => { const n = m[1].match(/\d+/g); return +n[n.length - 1]; })), h = Math.max(0, ...l.map(w => w.hail || 0));
    if (g >= 20) out.push(["Wind gusts", `Up to ${g} mph`, `gusts to ${g} mph`]); if (h >= .25) out.push(["Hail", `Up to ${+h.toFixed(2)} in`, `hail to ${+h.toFixed(2)} in`]);
    const wc = hi(/wind chills? (?:values )?(?:as (?:cold|low) as |of |to |down to )*(\d+)(?: to (\d+))? (?:degrees )?below/i, m => Math.max(+m[1], +m[2] || 0)); if (wc) out.push(["Wind chill", `Down to −${wc}°F`, `wind chill to −${wc}°F`]);
    const mv = l.map(motion).find(Boolean), mt = !mv && T.map(t => /moving (north|south|east|west|northeast|northwest|southeast|southwest) at (\d+) mph/i.exec(t)).find(Boolean), dir = mv ? toward(mv.from) : mt ? mt[1].toLowerCase() : "", sp = mv ? mv.mph : mt ? +mt[2] : 0;
    if (dir && l.length === 1) out.push(["Moving", sp ? `${D8[dir]} at ${sp} mph` : "Barely moving", sp ? `moving ${dir} at ${sp} mph` : "barely moving"]);
    out.sort((a, b) => (b[0] === "Moving") - (a[0] === "Moving") && 0); out.n = l.length;
    // the towns the forecaster lists, and the rivers
    const tw = []; for (const w of l) { const m = /(?:locations impacted include|locations that will experience (?:flash )?flooding include|locations in the (?:warning|path)[^.]*include)\.\.\.\s*([\s\S]*?)(?:\.\s|\.$|\n\s*\n|\n- )/i.exec(w.desc || ""); if (m) for (const a of m[1].replace(/\s+/g, " ").split(/, | and /)) if (/^[A-Z][A-Za-z.' -]{2,26}$/.test(a.trim()) && !tw.includes(a.trim())) tw.push(a.trim()); }
    out.towns = tw; out.rivers = [...new Set(l.filter(w => w.ev === "Flood Warning").map(w => /^(.{3,40}? (?:River|Creek|Brook|Bayou|Fork|Run|Branch))\b/.exec(w.where || "")).filter(Boolean).map(m => m[1]))]; l.f = out; return out; }
  /* ---- what to show: the stops, rebuilt each time round ---- */
  const geosOf = w => w.geo ? [w.geo] : w.ugc.map(z => HY.zones[z]).filter(Boolean);
  const stateOf = w => (w.ugc[0] || "").slice(0, 2);
  const pl = a => /(ch|sh|s|x)$/i.test(a) ? a + "es" : /[^aeiou]y$/i.test(a) ? a.slice(0, -1) + "ies" : a + "s";   // watches, advisories
  const plural = (n, a) => `${n.toLocaleString("en-US")} ${n === 1 ? a : pl(a)}`;

  // warning freshness (preview 12/18): a feed that has not refreshed for 15 minutes never shows an all-clear, and ended warnings drop off
  const STALE = () => !HY.at.warn || Date.now() - HY.at.warn > 15 * 60e3;
  const pruneEnded = () => { const n = Date.now(); if (HY.warn.some(w => w.ends && w.ends < n)) HY.warn = HY.warn.filter(w => !w.ends || w.ends >= n); };
  const hm2 = d => `${EL.fmtTime(d)} ${zone(d)}`;
  // end times for a group of warnings: one time when they all match, else the range, plus each area's own end time
  function endInfo(l){ const e = l.map(w => w.ends).filter(Boolean).sort((a, b) => a - b); if (!e.length) return { until: "until further notice" };
    if (e.length < l.length) return { until: `${tfmt(e[e.length - 1])} for some areas · varies by area`, vary: true, by: byArea(l) };
    if (e[0].getTime() === e[e.length - 1].getTime()) return { until: tfmt(e[0]) };
    const day = d => d.toLocaleDateString("en-US", { timeZone: EL.TZ }), same = day(e[0]) === day(e[e.length - 1]);
    const wd = d => d.toLocaleDateString("en-US", { timeZone: EL.TZ, weekday:"short" }), z = e[e.length - 1];
    return { until: same ? `${EL.fmtTime(e[0])} to ${EL.fmtTime(z)} ${zone(z)} ${wd(z)} · varies by area` : `${EL.fmtTime(e[0])} ${wd(e[0])} to ${EL.fmtTime(z)} ${wd(z)} ${zone(z)} · varies by area`, vary: true, by: byArea(l) }; }
  function byArea(l){ return l.slice().sort((a, b) => (a.ends || 9e15) - (b.ends || 9e15)).map(w => `${String(w.area.split(/;\s*/)[0] || "").replace(/, [A-Z]{2}$/, "")} ${w.ends ? EL.fmtTime(w.ends) : "no end time"}`).join(" · "); }
  function wrapT(g, t, w){ const out = []; let l = ""; for (const p of String(t).split(" · ")) { const c = l ? l + " · " + p : p; if (g.measureText(c).width > w && l) { out.push(l); l = p; } else l = c; } if (l) out.push(l); return out; }
  const tfmt = d => d ? `${EL.fmtTime(d)} ${zone(d)} ${d.toLocaleDateString("en-US", { timeZone: EL.TZ, weekday:"short" })}` : "until further notice";
  function bounds(geos){ let b = null; for (const ge of geos) { const q = shape(ge).b; if (!q) continue;
      b = b ? [[Math.min(b[0][0], q[0][0]), Math.min(b[0][1], q[0][1])], [Math.max(b[1][0], q[1][0]), Math.max(b[1][1], q[1][1])]] : q; } return b; }
  function box(b, minW){ // a view around a box, with room around it and a sensible smallest size
    minW = Math.max(minW || 0, 190);   // Peter 12/18: deep zooms looked blurry; stay about four states wide
    let [[x0, y0], [x1, y1]] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(minW, (x1 - x0) * 1.5), h = Math.max(minW * .62, (y1 - y0) * 1.5);
    return { cx, cy, w, h }; }
  const usView = () => { const P = proj(), [a, b] = US.map(p => P(p)); return { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, w: b[0] - a[0], h: b[1] - a[1] }; };
  /* ---- NWS local storm reports: what spotters, the public and weather stations report, as it happens (via Iowa Environmental Mesonet) ---- */
  const LSR = { list:[], at:null };
  const RTYPE = [ // [match on the NWS report type, how to say it, colour, weight]
    [/^TORNADO$/, "Tornado reported", "#ff3030", 100], [/FUNNEL|WATERSPOUT/, "Funnel cloud or waterspout reported", "#ff7070", 70],
    [/FLASH FLOOD|^FLOOD$/, "Flooding reported", "#2fd06a", 75], [/^HAIL$/, "hail", "#7fe0ff", 50], [/TSTM WND GST|NON-TSTM WND GST|MARINE TSTM WIND/, "wind gust", "#ffd23a", 40],
    [/WND DMG/, "Wind damage reported", "#ffb03a", 55], [/BLIZZARD/, "Blizzard reported", "#cfe6ff", 60], [/SNOW SQUALL/, "Snow squall reported", "#cfe6ff", 55],
    [/ICE STORM|FREEZING RAIN|SLEET|SNOW\/ICE DAMAGE/, "Ice reported", "#a8c8ff", 50], [/HEAVY SNOW|^SNOW$/, "snow", "#ffffff", 30], [/HEAVY RAIN/, "rain", "#5ab4ff", 30],
    [/EXTREME COLD|WIND CHILL/, "Extreme cold reported", "#8fb8ff", 30], [/DUST STORM/, "Dust storm reported", "#d8b070", 45]];
  const WINTER_R = /SNOW|BLIZZARD|ICE STORM|FREEZING RAIN|SLEET|EXTREME COLD|WIND CHILL/;
  // the biggest snow total from each place in the past 24 hours, largest first
  const spot = c => String(c).replace(/^([\d.]+) ([NSEW]{1,3}) /, "$1 mi $2 of ");   // "3 SE Mount Saint Helens" is how the NWS writes "3 miles southeast of"
  function totals(){ const m = new Map(); for (const r of LSR.list) if (/SNOW$/.test(r.type) && +r.mag > 0) { const k = r.city + "|" + r.st; if (!m.has(k) || +m.get(k).mag < +r.mag) m.set(k, r); }
    return [...m.values()].sort((a, b) => +b.mag - +a.mag); }
  const inch = m => `${+m} inch${+m === 1 ? "" : "es"}`;
  function rtype(t){ for (const r of RTYPE) if (r[0].test(t)) return r; return null; }
  function rtitle(r){ const ty = rtype(r.type), m = +r.mag, u = (r.unit || "").toLowerCase();
    if (/^HAIL$/.test(r.type) && m) return `${m.toFixed(2).replace(/0$/, "")} inch hail`;
    if (/GST/.test(r.type) && m) return `${Math.round(m)} ${u === "knots" || u === "kt" ? "knot" : "mph"} wind gust`;
    if (/SNOW$/.test(r.type) && m) return `${m} inch${m === 1 ? "" : "es"} of snow`;
    if (/HEAVY RAIN/.test(r.type) && m) return `${m} inch${m === 1 ? "" : "es"} of rain`;
    return ty ? ty[1].replace(/^\w/, c => c.toUpperCase()) : r.type.toLowerCase(); }
  function rweight(r){ const ty = rtype(r.type), m = +r.mag || 0; let w = ty ? ty[3] : 10;
    if (/^HAIL$/.test(r.type)) w += m * 15; if (/GST/.test(r.type)) w += Math.max(0, m - 50); if (/SNOW$/.test(r.type)) w += m * 3;
    const age = (Date.now() - r.t) / 60000; return w + Math.max(0, 40 - age / 3); }
  const RMEANS = { "Tornado reported":"A tornado was seen or confirmed on the ground. The National Weather Service checks reports like this one.",
    "Flooding reported":"Water over roads or into buildings was reported. Most flood deaths happen in vehicles.",
    "wind gust":"A measured gust. At 58 mph or more a thunderstorm counts as severe; gusts like this can bring down trees and power lines.",
    "hail":"Hail one inch across (quarter size) or larger counts as severe.",
    "snow":"Snow total reported by a spotter, the public or a weather station, since the snow began.",
    "Wind damage reported":"Trees, branches or power lines down from wind, reported to the National Weather Service." };
  async function loadLsr(){ try { const j = await EL.getJSON("https://iem.weather.im/geojson/lsr.geojson?hours=24");
      if (!(j.features || []).length) { setTimeout(loadLsr, 30000); return; }   // a whole day with no reports anywhere is an empty answer, not news: keep what we have, ask again
      LSR.list = (j.features || []).map(f => f.properties).filter(p => rtype(p.typetext) && isFinite(+p.lat) && isFinite(+p.lon))
        .map(p => ({ id: p.product_id + "|" + p.lat + "|" + p.lon + "|" + p.typetext, type: p.typetext, mag: p.magnitude, unit: p.unit, city: p.city, st: p.st || p.state,
          county: p.county, src: p.source, remark: p.remark || "", t: new Date(p.valid.endsWith("Z") ? p.valid : p.valid + "Z"), lat: +p.lat, lon: +p.lon }))
        .filter(r => !isNaN(r.t) && Date.now() - r.t < (WINTER_R.test(r.type) ? 24 : 6) * 3600e3);
      LSR.at = new Date(); } catch(e) {} }
  loadLsr(); setInterval(loadLsr, 4 * 60 * 1000);
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const SEEN = new Set();
  // the storm track the forecaster wrote into a warning: where it is and which way it is going ("...storm...247DEG...33KT...30.48,-85.41")
  const motion = w => { const m = /\.\.\.(\d+)DEG\.\.\.(\d+)KT\.\.\.([\d., -]+)/.exec(w.mot || ""); if (!m) return null; const pts = m[3].trim().split(/\s+/).map(q => q.split(",").map(Number)).filter(q => isFinite(q[0]) && isFinite(q[1])).map(([la, lo]) => [lo, la]);
    return pts.length ? { from: +m[1], mph: Math.round(+m[2] * 1.15078), pts } : null; };
  const threat = l => { const g = Math.max(0, ...l.map(w => w.gust || 0)), h = Math.max(0, ...l.map(w => w.hail || 0)); return [g ? `wind gusts to ${g} mph` : "", h >= .25 ? `${h.toFixed(2)} inch hail` : ""].filter(Boolean).join(" · "); };
  const statesOf = geo => { const m = new Map(), b = d3.geoBounds(ring(geo)), sx = (b[1][0] - b[0][0]) / 14, sy = (b[1][1] - b[0][1]) / 14; for (let i = 0; i < 14; i++) for (let k = 0; k < 14; k++) { const p = [b[0][0] + (i + .5) * sx, b[0][1] + (k + .5) * sy]; if (!d3.geoContains(ring(geo), p)) continue; const w = where(...p); if (w) m.set(w.st, (m.get(w.st) || 0) + 1); }
    return [...m].sort((a, b) => b[1] - a[1]).map(x => STATE[x[0]] || x[0]); };
  const famOf = ev => (TYPE_OF[ev] || {}).fam;
  /* the hazard strip: one tile per kind of weather, lit while the National Weather Service (or the lightning mapper) has something for it */
  function hazards(){ const F = flashes(), out = [];
    out.push({ k:"light", n:"LIGHTNING", c:"#fff36a", v: F && WH.d ? CE.land : null, s: F ? "flashes" : "loading", on: F && CE.land > 0 });
    const c = f => { let w = 0, a = 0; for (const x of HY.warn) if (x.t.fam === f) x.t.lvl === "w" ? w++ : a++; return [w, a]; };
    for (const f of FAMS) { let [w, a] = c(f.k); const sw = f.k === "tor" ? swatch("TO") : f.k === "storm" ? swatch("SV") : null; if (sw) a += sw.l.length;
      if (f.k === "tropic" && HY.storms.length) { out.push({ k: f.k, n: f.n, c: f.c, v: HY.storms.length, s: HY.storms.length === 1 ? "storm" : "storms", on: true }); continue; }
      out.push({ k: f.k, n: f.n, c: f.c, v: STALE() ? null : w || a, s: STALE() ? "delayed" : w ? "warning" + (w > 1 ? "s" : "") : a ? (a > 1 ? "watches" : "watch").replace(/^watch(es)?$/, m => f.k === "winter" || f.k === "heat" || f.k === "storm" && !sw ? (a > 1 ? "alerts" : "alert") : m) : "none now", on: w + a > 0 }); }
    return out; }
  // the strongest of each kind of weather in the country now: measured or reported to the National Weather Service, never a guess
  function extremes(){ const o = [], pc = r => `${spot(r.city)}, ${r.st}`, us = LSR.list.filter(r => STATE[r.st]);
    const mph = r => Math.round(+r.mag * (/^k/i.test(r.unit || "") ? 1.15078 : 1)), gs = us.filter(r => /GST|TSTM WIND/.test(r.type) && +r.mag).sort((a, b) => mph(b) - mph(a))[0], hl = us.filter(r => /^HAIL$/.test(r.type) && +r.mag).sort((a, b) => b.mag - a.mag)[0], sn = totals()[0], rn = us.filter(r => /HEAVY RAIN/.test(r.type) && +r.mag).sort((a, b) => b.mag - a.mag)[0];
    if (CE.st.length && CE.land >= 5) o.push(["Most lightning, past " + glMin() + " min", `${STATE[CE.st[0][0]] || CE.st[0][0]}: ${plural(CE.st[0][1], "flash")}`]);
    if (gs) o.push(["Strongest gust reported, past 6 h", `${mph(gs)} mph · ${pc(gs)}`]); if (hl) o.push(["Biggest hail, past 6 h", `${+hl.mag} in · ${pc(hl)}`]);
    if (rn) o.push(["Most rain reported, past 6 h", `${+rn.mag} in · ${pc(rn)}`]); if (sn) o.push(["Most snow, past 24 h", `${+sn.mag} in · ${pc(sn)}`]);
    const ct = OBS.list.filter(q => q.temp != null).sort((a, b) => a.temp - b.temp); if (ct.length > 4) o.push(["Coldest and warmest big city", `${ct[0].city} ${F(ct[0].temp)}° · ${ct[ct.length - 1].city} ${F(ct[ct.length - 1].temp)}°`]);
    return o; }
  function stops(){
    const out = [], P = proj(), radar = R.at ? `${EL.fmtTime(R.at)} ${zone(R.at)}` : "loading", tot = totals(), F = flashes();
    const add = (wt, fam, st) => { st.wt = wt; st.fam = fam; st.key = st.key || st.kind + "|" + st.title; out.push(st); };
    const warnOnly = HY.warn.filter(w => w.t.lvl === "w"), cnt = new Map(); for (const w of HY.warn) cnt.set(w.t, (cnt.get(w.t) || 0) + 1);
    // the whole country
    const W2 = watches();
    add(0, "us", { kind:"us", key:"us", col: COL.us, label:"U.S. WEATHER RIGHT NOW", view: usView(),
      title: STALE() ? "Warning updates delayed" : "U.S. extremes now",
      place: STALE() ? `The National Weather Service feed has not refreshed since ${HY.at.warn ? hm2(HY.at.warn) : "this page opened"} · official warnings: weather.gov/alerts` : "",
      rows: extremes(), big: 6, means: "", src:"National Weather Service · NEXRAD radar " + radar });
    // thunderstorms, warned or not: first where the lightning is, then the strongest storms the radars are tracking
    if (F && CE.st.length && CE.land >= 5) { const pts = F.filter(q => where(q[1], q[0])).map(q => P([q[1], q[0]])), xs = pts.map(p => p[0]).sort((a, b) => a - b), ys = pts.map(p => p[1]).sort((a, b) => a - b), q = (l, f) => l[Math.floor((l.length - 1) * f)];
      add(5, "storm", { kind:"tstm", key:"tstm", col:"#fff36a", label:"THUNDERSTORMS RIGHT NOW", view: box([[q(xs, .03), q(ys, .03)], [q(xs, .97), q(ys, .97)]], 260),
        title: `Thunderstorms in ${CE.st.length > 3 ? plural(CE.st.length, "state") : CE.st.map(s => STATE[s[0]]).join(" and ")}`, place: `${CE.land.toLocaleString("en-US")} lightning flashes over land in the past ${glMin()} minutes`,
        dots: CE.st.slice(0, 4).map(([s, n]) => ["#fff36a", `${STATE[s] || s}: ${plural(n, "flash")}`]), means: "Seen from space by the lightning mappers on NOAA's GOES satellites.", src:`NOAA GOES-19 and GOES-18 · ${hm2(new Date(GL.at))}` }); }
    const cs = new Map(); for (const c of CE.list) if (!cs.has(c.w.st) && cs.size < 3) cs.set(c.w.st, c);
    for (const c of cs.values()) { const [x, y] = P([c.lon, c.lat]);
      add(3.6 + Math.min(2, c.vil / 30), "storm", { kind:"cell", key:"cell|" + c.w.st, col:"#ffe14a", label:"THUNDERSTORM ON RADAR · " + ago(c.t).toUpperCase(), view: { cx: x, cy: y, w: 120, h: 80 }, cell: c, title: `${c.w.name}${countyWord(c.w.st)}, ${STATE[c.w.st]}`,
        place: `${plural(c.fl, "lightning flash")} within about 12 miles in the past ${glMin()} minutes`,
        rows: [["Moving", c.mph >= 5 ? `${toward(c.dir)} at ${c.mph} mph` : "slowly"], ["Height and strength", `${Math.round(c.top).toLocaleString("en-US")},000 ft · ${c.dbz} dBZ`]].concat(c.hail >= .25 ? [["Largest hail (radar estimate)", `${c.hail} inch`]] : c.poh >= 30 ? [["Chance of any hail (radar estimate)", `${c.poh}%`]] : []),
        means: "", src:`NWS NEXRAD ${c.radar} via Iowa Environmental Mesonet · NOAA GOES` }); }
    // every kind of warning, watch and advisory, grouped by kind and state
    const grp = new Map(); for (const w of HY.warn) { const key = w.ev + "|" + stateOf(w); if (!grp.has(key)) grp.set(key, []); grp.get(key).push(w); }
    const gl = [...grp.values()].map(l => ({ l, ev: l[0].ev, st: stateOf(l[0]), b: bounds(l.flatMap(geosOf)) })).filter(x => x.b && !(x.b[1][0] < P([-129, 40])[0] && x.l[0].t.w < 5))
      .sort((a, b) => PRI.indexOf(a.ev) - PRI.indexOf(b.ev) || b.l.length - a.l.length), per = {};
    for (const x of gl) { const t = x.l[0].t; if ((per[x.ev] = (per[x.ev] || 0) + 1) > (t.w >= 8 ? 8 : t.lvl === "w" ? 4 : 2)) continue;
      const areas = [...new Set(x.l.flatMap(w => w.area.split(/;\s*/)).map(a => a.replace(/, [A-Z]{2}$/, "")).filter(Boolean))], sname = STATE[x.st] || x.st, EI = endInfo(x.l), latest = x.l.slice().sort((a, b) => (b.sent || 0) - (a.sent || 0))[0];
      const fast = /^(tor|storm)$/.test(t.fam), mv = x.l.map(motion).find(Boolean), th = threat(x.l), what = x.l.map(w => w.what).filter(Boolean).sort((a, b) => b.length - a.length)[0], imp = latest.impacts || x.l.map(w => w.impacts).find(Boolean);
      const end = x.l.map(w => w.ends).filter(Boolean).sort((a, b) => b - a)[0], name = x.ev === "Special Weather Statement" ? "Strong thunderstorm" : x.ev;
      add(t.w * (1 + Math.min(.4, (x.l.length - 1) * .05)), t.fam, { kind:"warn", key:"warn|" + x.ev + "|" + x.st, col: t.c, label: name.toUpperCase(), view: box(x.b, 30), ids: x.l.map(w => w.id), warn: x.l, ev: name, tor: x.ev === "Tornado Warning", facts: facts(x.l), areas, ends: end, vary: EI.vary,
        title: x.l.length > 1 ? `${x.l.length} ${pl(name)}` : name, where: sname, place: `${sname} · ` + (areas.length > 3 ? areas.slice(0, 3).join(", ") + ` and ${areas.length - 3} more` : areas.join(", ")), sent: latest.sent,
        until: end ? `UNTIL ${tfmt(end).toUpperCase()}${EI.vary ? " (LATEST)" : ""}` : "", onePlace: !fast, move: mv,
        rows: fast ? (facts(x.l).towns.length ? [["Towns in the area (NWS)", facts(x.l).towns.slice(0, 8).join(", ")]] : []).concat(x.l.some(w => w.seen) ? [["Source", x.l.find(w => w.seen).seen]] : []).concat([["Issued", latest.sent ? `${ago(latest.sent)} · ${hm2(latest.sent)}` : "n/a"]])
          : (facts(x.l).towns.length ? [["Towns in the area (NWS)", facts(x.l).towns.slice(0, 8).join(", ")]] : facts(x.l).rivers.length ? [["Rivers", facts(x.l).rivers.slice(0, 8).join(", ")]] : what && !facts(x.l).length ? [["Expected (NWS)", what]] : []).concat(imp ? [["Impacts (NWS)", imp]] : []).concat([["In effect until", EI.until]]),
        means: fast || !(what && imp) ? MEANS[x.ev] || "" : "", src:"National Weather Service · api.weather.gov" });
      const last = out[out.length - 1]; last.fresh = last.sent && Date.now() - last.sent < 15 * 60000 && t.w >= 4;
    }
    // storm watches
    for (const w of W2) { const b = bounds([w.shape]); if (!b) continue; const ev = w.k === "TO" ? "Tornado Warning" : "Severe Thunderstorm Warning", wn = HY.warn.filter(x => x.ev === ev).length, ends = w.l.map(q => q.ends).sort((a, b) => b - a)[0], sent = w.l.map(q => q.sent).sort((a, b) => b - a)[0];
      add(w.k === "TO" ? 6 : 5, w.k === "TO" ? "tor" : "storm", { kind:"watch", key:"watch|" + w.k, wk: w.k, col: w.c, label: w.name.toUpperCase() + " · NWS", view: box(b, 30), ids: w.l.map(q => w.k + "A" + q.n), fresh: Date.now() - sent < 20 * 60000,
        title: w.l.length > 1 ? plural(w.l.length, w.name.toLowerCase()) : `${w.name} ${w.l[0].n}`, place: `${plural(w.n, "county")} · ${w.st.map(z => STATE[z] || z).join(", ")}`,
        rows: [["In effect until", tfmt(ends)], [`${pl(ev)} in the U.S. now`, STALE() ? "Updates delayed" : wn ? String(wn) : "None"]],
        means: w.k === "TO" ? "A watch means tornadoes are possible in and near the area." : "A watch means severe thunderstorms are possible in and near the area.", src:"National Weather Service · api.weather.gov" }); }
    // forecasters' discussions: often the first sign of a watch or of flash flooding
    for (const m of mds()) { const b = shape(m.geo).b, ss = WH.d ? (m.ss = m.ss || statesOf(m.geo)) : []; if (b) add(3.2, m.k === "spc" ? "storm" : "flood", { kind:"md", key:"md|" + m.k + m.num, md: m, col: m.k === "spc" ? "#ff9fe0" : "#5be0a0", label: m.k === "spc" ? "WHERE STORMS COULD TURN SEVERE" : "WHERE HEAVY RAIN COULD FLOOD", view: box(b, 60), ids: ["md" + m.k + m.num],
      title: m.t, place: ss.length ? ss.slice(0, 5).join(", ") : "Outlined on the map", rows: [["Issued", `${ago(m.sent)} · ${hm2(m.sent)}`], ["Valid until", tfmt(m.to)]], means: "A forecasters' discussion of the next few hours, not a warning.", src:`NOAA ${m.who} ${m.num}` }); }
    // storm reports: the biggest and newest
    const seen = {}, reps = LSR.list.slice().sort((a, b) => rweight(b) - rweight(a)).filter(r => { const k = r.city + r.st, s = r.type + r.st; if (seen[k] || seen[s]) return false; return seen[k] = seen[s] = 1; }).filter(r => r !== tot[0]).slice(0, 6);
    for (const r of reps) { const [x, y] = P([r.lon, r.lat]), ty = rtype(r.type), wi = WINTER_R.test(r.type), fr = Date.now() - r.t < 20 * 60000;
      add(1.5 + rweight(r) / 40, wi ? "winter" : /FLOOD|RAIN/.test(r.type) ? "flood" : /TORNADO|FUNNEL/.test(r.type) ? "tor" : "storm", { kind:"report", key:"report|" + r.id, col: ty[2], label: (fr ? "JUST REPORTED · " : "STORM REPORT · ") + ago(r.t).toUpperCase(), view: { cx: x, cy: y, w: 190, h: 118 }, rep: r, title: rtitle(r), place: `${spot(r.city)}, ${STATE[r.st] || r.st}`, fresh: fr, ids: [r.id],
        rows: [["Reported", `${hm2(r.t)} · ${ago(r.t)}`], ["Reported by", String(r.src || "n/a").replace(/^Department of Hig$/i, "Department of Highways")]].concat(/[a-z]{3}/i.test(r.remark) ? [["Note (NWS)", r.remark.replace(/\s+/g, " ").trim()]] : []), means: RMEANS[ty[1]] || "Reported to the National Weather Service. Reports are preliminary.", src:"NWS local storm reports via Iowa Environmental Mesonet" }); }
    // snow totals, and what winter weather could do over the next 3 days
    if (tot.length) { const top = tot.slice(0, 8), l48 = top.filter(r => r.lat < 50 && r.lat > 24 && r.lon > -126), fr = (l48.length ? l48 : top).slice(0, 6), pts = fr.map(r => P([r.lon, r.lat])), b = [[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]];
      add(2.4 + Math.min(2, +top[0].mag / 10), "winter", { kind:"totals", key:"totals", col:"#ffffff", label:"SNOW TOTALS · PAST 24 HOURS", view: box(b, 70), totals: fr, title: `${inch(top[0].mag)}: ${spot(top[0].city)}, ${STATE[top[0].st] || top[0].st}`, place: `The biggest of ${plural(tot.length, "snow report")} in the past 24 hours`,
        rows: top.slice(1, 3).map(r => [`${r.city}, ${r.st}`, inch(r.mag)]), means:"Preliminary reports to the NWS.", src:"NWS local storm reports via Iowa Environmental Mesonet" }); }
    if (WS.cv && HY.warn.some(w => w.t.fam === "winter")) add(2.6, "winter", { kind:"wssi", key:"wssi", col:"#f7992f", label:"WINTER IMPACTS · NEXT 3 DAYS", view: usView(), title:"Where winter weather could disrupt travel", place:"NOAA Winter Storm Severity Index · highest level, days 1 to 3", dots: WSSI_LEV.slice(1).reverse(), means:"", src:"NOAA WPC · wpc.ncep.noaa.gov/wwd/wssi" });
    // storm risk today, tomorrow and the day after
    for (const d of [1, 2, 3]) { const o = SPC.d[d], lv = spcTop(d); if (!lv || SPC_L.indexOf(lv) < (d === 1 ? 0 : 1)) continue; const i = SPC_L.indexOf(lv), b = bounds(o.f.map(f => f.geometry)), wd = o.from.toLocaleDateString("en-US", { timeZone:"America/New_York", weekday:"long" });
      add([1.4, 2.4, 3.4, 5, 7, 9][i] * (d === 1 ? 1 : .75), "storm", { kind:"spc", key:"spc" + d, sd: d, col: SPC_C[lv], label: d === 1 ? "TODAY'S STORM RISK · NOAA SPC" : `${wd.toUpperCase()} STORM RISK · NOAA SPC`, view: box(b, 260), title: SPC_N[lv], place: d === 1 ? "The highest level on today's thunderstorm outlook" : `The highest level on ${wd}'s thunderstorm outlook`,
        dots: o.f.slice().reverse().map(f => f.properties.threshold).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4).map(x => [SPC_C[x], SPC_N[x]]), means:"", src:`NOAA Storm Prediction Center · issued ${tfmt(o.sent)}` }); }
    // the tropics, rivers, airports
    for (const c of HY.storms) { const [x, y] = P([c.lon, c.lat]);
      add(/HU|MH/.test(c.cls) ? 8 : 5, "tropic", { kind:"trop", key:"trop|" + c.id, col: COL.trop, label:"TROPICAL CYCLONE", view: { cx: x, cy: y, w: 260, h: 160 }, storm: c, title: `${CLS[c.cls] || c.cls} ${c.name}`, place: `${Math.abs(c.lat).toFixed(1)}° ${c.lat >= 0 ? "N" : "S"}, ${Math.abs(c.lon).toFixed(1)}° ${c.lon >= 0 ? "E" : "W"}`,
        rows: [["Top winds", isFinite(c.kt) ? `${Math.round(c.kt * 1.15078 / 5) * 5} mph (${c.kt} knots)` : "n/a"], ["Forecast", "White: the NHC forecast cone and track"]], means: "The cone shows where the center of the storm will probably go. Impacts can reach well outside it.", src:"NOAA National Hurricane Center" }); }
    const fl = HY.gauges.filter(r => r.cat === "major" || r.cat === "moderate");
    if (fl.length) { const pts = fl.map(r => P([r.lon, r.lat])), b = [[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]], n = c => HY.gauges.filter(r => r.cat === c).length;
      add(1.8 + Math.min(2, n("major") / 5), "flood", { kind:"river", key:"river", col: COL.river, label:"RIVERS IN FLOOD", view: box(b, 60), gauges: true, title: `${plural(fl.length, "river gauge")} in moderate or major flood`, place: "National Weather Service river gauges at or above flood stage", rows: [["Major flood", String(n("major"))], ["Moderate flood", String(n("moderate"))]],
        means: "Major flooding means extensive flooding of buildings and roads; moderate means some buildings and roads flood.", src:"NWS river gauges (National Water Prediction Service)" }); }
    const wet = OBS.list.filter(o => o.wet).sort((a, b) => b.thunder - a.thunder);
    if (wet.length) add(1.3, "air", { kind:"air", key:"air", col: COL.air, label:"RAIN AND SNOW AT AIRPORTS NOW", view: usView(), air: wet, title: `Rain or snow at ${wet.length} of ${OBS.ok} airports`, place: "Latest reports from major U.S. airports", rows: wet.slice(0, 3).map(o => [o.city, o.d]), means: "", src:"National Weather Service airport observations" });
    return out; }
  const countyWord = st => st === "LA" ? " Parish" : st === "AK" || st === "DC" || st === "PR" ? "" : " County";

  /* ---- the card on the right (the same design as Earth Watch) ---- */
  function wrap(g, text, maxW){ const words = String(text).split(" "), lines = []; let l = ""; for (const w of words) { const t = l ? l + " " + w : w; if (g.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); return lines; }
  const PW = 350, PL = 24, PR = 1920 - 24 - 350, PT = 192, PB = 938, HT = 208, HB = 56;   // HB: the hazard strip over the map   // the two slim side panels
  function panel(g, x, y, w, h){ g.fillStyle = "rgba(5,9,17,.9)"; g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1.2; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 12) : g.rect(x, y, w, h); g.fill(); g.stroke(); }
  function head(g, t, x, y, col){ g.font = `800 15px ${FONT}`; g.fillStyle = col || "rgba(170,190,225,.9)"; g.fillText(t, x, y); }
  function fit(g, t, w){ t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 3 && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; }
  const TZS = [["Eastern", "America/New_York"], ["Central", "America/Chicago"], ["Mountain", "America/Denver"], ["Pacific", "America/Los_Angeles"], ["UTC", "UTC"]];
  const tfm = {}; const clock = (z, d) => (tfm[z] = tfm[z] || new Intl.DateTimeFormat("en-US", { timeZone: z, hour:"numeric", minute:"2-digit" })).format(d);
  const F = c => Math.round(c * 9 / 5 + 32);
  const caCol = ev => /blizzard/.test(ev) ? "#e6f0ff" : /snow|winter|freezing|squall|ice/.test(ev) ? "#ffb3dc" : /rain|flood/.test(ev) ? "#2fd06a" : /wind/.test(ev) ? "#c9a0ff" : /cold/.test(ev) ? "#7fd4ff" : /heat/.test(ev) ? "#ff9f43" : /thunder|tornado/.test(ev) ? "#ffd23a" : "#ff8f8f";
  const caWarn = () => X.caA.filter(a => a.type === "warning");
  const cap = t => String(t).replace(/(^|\s)\w/g, c => c.toUpperCase());
  // warnings grouped by type: count and the states (or provinces) they cover
  function warnGroups(){ const m = new Map();
    for (const w of HY.warn) { const k = w.ev; if (!m.has(k)) m.set(k, { n:0, c: w.t.c, st: new Set(), ev: k }); const x = m.get(k); x.n++; for (const z of w.ugc) x.st.add(z.slice(0, 2)); if (!w.ugc.length) x.st.add(stateOf(w)); }
    const us = [...m.values()].sort((a, b) => (PRI.indexOf(a.ev) + 99) % 99 - (PRI.indexOf(b.ev) + 99) % 99 || b.n - a.n);
    const cm = new Map(); for (const a of caWarn()) { const k = a.ev; if (!cm.has(k)) cm.set(k, { n:0, c: caCol(a.ev), st: new Set(), ev: cap(k) }); const x = cm.get(k); x.n++; if (a.prov) x.st.add(a.prov); }
    return { us, ca: [...cm.values()].sort((a, b) => b.n - a.n) }; }
  // the storms themselves: what, where, how strong, which way, until when. One entry per kind of alert and state, the most serious first
  function stormList(){ const n = Date.now(), out = [];
    for (const s of S.list) { if (s.kind === "warn" && (!s.ends || s.ends > n)) { const f = s.facts, w0 = s.warn[0];
        out.push({ key: s.key, c: s.col, wt: w0.t.w + Math.min(1.5, s.warn.length * .1) + (s.fresh ? 2 : 0), n: s.ev, k: s.warn.length, where: s.where, at: (f.towns.length ? f.towns : f.rivers.length ? f.rivers : s.areas).join(", "),
          f: f.length ? f.map(q => q[2]).join(" · ") : (w0.what || MEANS[w0.ev] || "").split(/\.\s/)[0], t: (s.fresh ? "Just issued · " : "") + (s.ends ? `${s.vary ? "latest ends" : "until"} ${tfmt(s.ends)}` : "until further notice") }); }
      else if (s.kind === "cell") { const c = s.cell; out.push({ key: s.key, c: s.col, wt: 3.7 + c.vil / 60, n: "Thunderstorm on radar", k: 1, where: STATE[c.w.st] || c.w.st, at: c.w.name + countyWord(c.w.st), f: [c.mph >= 5 ? `moving ${toward(c.dir)} at ${c.mph} mph` : "barely moving", plural(c.fl, "lightning flash"), `${Math.round(c.top)},000 ft tall`, c.hail >= .25 ? `hail to ${c.hail} in (radar)` : ""].filter(Boolean).join(" · "), t: "seen " + ago(c.t) }); }
      else if (s.kind === "watch") out.push({ key: s.key, c: s.col, wt: s.wk === "TO" ? 8 : 6, n: s.title, k: 1, where: s.place.split(" · ").pop(), at: s.place.split(" · ")[0], f: s.wk === "TO" ? "tornadoes possible" : "severe thunderstorms possible", t: "until " + s.rows[0][1] });
      else if (s.kind === "trop") out.push({ key: s.key, c: s.col, wt: 9, n: s.title, k: 1, where: "Tropics", at: s.place, f: "top winds " + s.rows[0][1], t: "" }); }
    return out.sort((a, b) => b.wt - a.wt).slice(0, 20); }
  function leftPanel(g, st){ const x = PL + 20, w = PW - 40; let y = PT + 30; panel(g, PL, PT, PW, PB - PT); g.textAlign = "left";
    head(g, "ACTIVE STORMS", x, y);
    if (HY.at.warn) { g.font = `500 14px ${FONT}`; g.fillStyle = STALE() ? "#ffb14a" : "rgba(180,195,225,.75)"; g.fillText(fit(g, `From the NWS · updated ${hm2(HY.at.warn)}`, w), x, y + 20); y += 32; }
    const ca = new Map(); for (const a of caWarn()) { const k = cap(a.ev).replace(/ Warning$/i, ""); if (!ca.has(k)) ca.set(k, new Set()); if (a.prov) ca.get(k).add(a.prov); }
    const foot = PB - 18 - (ca.size ? 64 : 0) - 104;   // storm risk and Canada stay at the bottom
    if (STALE()) { g.font = `700 18px ${FONT}`; g.fillStyle = "#ffb14a"; g.fillText("Updates delayed", x, y + 22); g.font = `500 15px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("Official warnings: weather.gov/alerts", x, y + 44); }
    else { const L = stormList(), N = Math.max(1, Math.floor((foot - 14 - y) / 111)), EH = Math.floor((foot - 14 - y) / N), pg = Math.max(1, Math.ceil(L.length / N)), pi = Math.floor(Date.now() / 12000) % pg;
      if (!L.length) { g.font = `600 18px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("No major warnings right now", x, y + 24); }
      L.slice(pi * N, (pi + 1) * N).forEach((r, i) => { const y0 = y + i * EH; if (r.key === st.key) { g.fillStyle = "rgba(255,255,255,.1)"; g.beginPath(); g.roundRect(PL + 6, y0 + 1, PW - 12, 108, 8); g.fill(); }
        g.fillStyle = r.c; g.fillRect(x - 6, y0 + 9, 5, 92);
        const nm = r.k > 1 ? `${r.k} ${pl(r.n)}` : r.n; let fz = 18; do g.font = `800 ${fz}px ${FONT}`; while (g.measureText(nm).width > w - 10 && --fz > 14); g.fillStyle = r.c; g.fillText(fit(g, nm, w - 10), x + 8, y0 + 23);
        g.font = `700 15px ${FONT}`; g.fillStyle = "#fff"; const wh = r.where + (r.at ? ": " : ""), ww = Math.min(w - 10, g.measureText(wh).width); g.fillText(fit(g, wh, w - 10), x + 8, y0 + 43); g.font = `500 15px ${FONT}`; if (w - 10 - ww > 40) { g.fillStyle = "rgba(225,234,252,.92)"; g.fillText(fit(g, r.at, w - 10 - ww - 2), x + 10 + ww, y0 + 43); }
        g.font = `600 15px ${FONT}`; g.fillStyle = "#ffe9b0"; const fl = wrapT(g, r.f.replace(/^\w/, c => c.toUpperCase()), w - 10), one = fl.length === 1 && g.measureText(fl[0]).width > w - 10 ? wrap(g, fl[0], w - 10) : fl; one.slice(0, 2).forEach((l, j) => g.fillText(fit(g, j === 1 && one.length > 2 ? l + "…" : l, w - 10), x + 8, y0 + 63 + j * 19));
        g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.9)"; g.fillText(fit(g, r.t.replace(/^\w/, c => c.toUpperCase()), w - 10), x + 8, y0 + 63 + Math.min(2, one.length) * 19); });
      if (pg > 1) { g.textAlign = "right"; g.font = `700 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(`${pi + 1} of ${pg}`, x + w, PT + 30); g.textAlign = "left"; } }
    y = foot + 10; head(g, "THUNDERSTORM RISK · NOAA SPC", x, y); y += 2;
    for (const d of [1, 2, 3]) { const lv = spcTop(d), o = SPC.d[d]; y += 24; g.font = `600 15px ${FONT}`; g.fillStyle = "rgba(200,214,240,.85)"; g.fillText(d === 1 ? "Today" : o ? o.from.toLocaleDateString("en-US", { timeZone:"America/New_York", weekday:"short" }) : "Day " + d, x, y);
      g.fillStyle = lv ? SPC_C[lv] : "rgba(160,175,205,.5)"; g.fillRect(x + 56, y - 12, 12, 14); g.fillStyle = "#fff"; g.fillText(fit(g, lv ? SPC_N[lv] : o ? "No risk area issued" : "Loading", w - 78), x + 78, y); }
    if (ca.size) { y += 32; head(g, "CANADA WARNINGS", x, y); g.font = `500 15px ${FONT}`; g.fillStyle = "rgba(225,234,252,.92)"; wrapT(g, [...ca].map(([k, p]) => `${k}${p.size ? " (" + [...p].sort().join(", ") + ")" : ""}`).join(" · "), w).slice(0, 2).forEach((l, i) => g.fillText(fit(g, l, w), x, y + 21 + i * 19)); } }
  /* the map key: every colour and symbol that is on the map right now, drawn the way the map draws it, in a strip under the map */
  const KY = { k:"", at:0, it:[], h:0, x1:0 };
  const RNAME = [[/^TORNADO$/, "Tornado"], [/FUNNEL|WATERSPOUT/, "Funnel cloud"], [/FLOOD/, "Flooding"], [/^HAIL$/, "Hail"], [/GST|TSTM WIND/, "High wind"], [/WND DMG/, "Wind damage"], [/RAIN$/, "Heavy rain"], [/SNOW$/, "Snow"], [/BLIZZARD|SQUALL/, "Blizzard"], [/ICE|SLEET|FREEZING/, "Ice"], [/COLD|CHILL/, "Extreme cold"], [/DUST/, "Dust"]];
  function keyItems(g, st, at){ const x0 = PL + PW, vis = (lo, la) => { const [x, y] = at(lo, la); return x > x0 && x < PR && y > HT + HB && y < PB; }, dim = /^(wssi|spc|totals)$/.test(st.kind), up = q => q.replace(/^\w/, c => c.toUpperCase());
    const warn = [], wat = [], radar = [], rep = [], more = [], idx = [], v = [(x0 - S.ox) / S.k, (HT - S.oy) / S.k, (PR - S.ox) / S.k, (PB - S.oy) / S.k], seen = new Set();
    if (st.kind === "wssi") for (const [c, n] of WSSI_LEV) idx.push(["box", c, n.split(":")[0]]);
    if (st.kind === "spc") { const o = SPC.d[st.sd || 1]; if (o) for (const l of SPC_L.slice().reverse()) if (o.f.some(f => f.properties.threshold === l)) idx.push(["box", SPC_C[l], SPC_N[l]]); }
    for (const w of HY.warn) if (!seen.has(w.t) && !(dim && w.t.w < 6) && geosOf(w).some(q => inView(shape(q).b, v))) seen.add(w.t);
    KY.code = new Set([...seen].filter(t => t.code).map(t => t.k));
    for (const t of W_TYPES) if (seen.has(t)) { if (t.lvl === "w") warn.push(["area", t.c, up(t.n.replace(/ warning$/, ""))]); else wat.push(["area", t.c, t.k === "sps" ? "Strong storm" : t.n.replace("Winter weather advisory", "Winter advisory").replace("Cold weather advisory", "Cold advisory")]); }
    for (const q of watches()) wat.push(["area", q.c, q.name, [6, 4]]);
    if (mds().length && !dim) wat.push(["area", "#ff9fe0", "Severe or flood possible", [1.5, 4]]);
    if (caWarn().some(a => a.geom && inView(shape(a.geom).b, v))) warn.push(["area", "#ffb3dc", "Canada, by type"]);
    if (st.kind !== "spc" && SPC.d[1] && spcTop(1) && (st.kind === "us" || st.fam === "storm")) wat.push(["area", SPC_C[spcTop(1)], "Storm risk today", [4, 3]]);
    radar.push(["scale", "", "Rain, light to heavy"]); if (snowOn() && X.snowMeta.snow_pixels) radar.push(["box", "#dcebff", "Snow"]);
    const F = flashes(); if (F && F.length && !dim) radar.push(["plus", "#fff36a", `Lightning, past ${glMin()} min`]);
    if (CE.list.length && (st.fam === "storm" || st.fam === "tor" || S.k > 3)) radar.push(["ring", "#ffe14a", "Thunderstorm"]);
    if (st.cell || st.warn && st.warn.some(motion)) radar.push(["arrow", "#fff", "Next 30 min"]);
    if (windOn()) radar.push(["wind", "#fff", "Wind"]); if (S.cur && S.cur.w > usView().w * .5) radar.push(["temp", "", "City °F"]);
    const rp = new Map(); let fresh = 0; for (const r of LSR.list) if (vis(r.lon, r.lat)) { const n = (RNAME.find(q => q[0].test(r.type)) || [])[1]; if (n) { if (!rp.has(n)) rp.set(n, rtype(r.type)[2]); if (Date.now() - r.t < 36e5) fresh = 1; } }
    for (const [n, c] of rp) rep.push(["dot", c, n]); if (fresh) rep.push(["ping", "#fff", "Past hour"]);
    const gc = new Set(HY.gauges.filter(r => vis(r.lon, r.lat)).map(r => r.cat)); for (const c of Object.keys(GCAT)) if (gc.has(c)) more.push(["dot", GCAT[c].c, up(GCAT[c].n.replace("River gauge: ", ""))]);
    const fire = X.fires.some(f => vis(f.lon, f.lat)) ? [["flame", "#ff7a2a", "Wildfire, 100+ acres"]] : [], hur = HY.storms.length ? [["area", "#fff", "Hurricane forecast cone"]] : [];
    return [[st.kind === "spc" ? "STORM RISK" : "IMPACTS", idx], ["WARNINGS", warn.concat(hur)], ["ALERTS", wat], ["REPORTS", rep.concat(fire)], ["RIVERS", more], ["RADAR", radar]].filter(q => q[1].length); }
  /* the storm color code, the same as in our Shorts: blue = winter storm watch, pink = winter storm warning (the NWS map colours, brightened).
     Shown only while one of the two is on the map. Words follow the NWS definitions of a watch and a warning */
  function codeBar(g, x0, x1, yb, kinds){ const L = [["wsa", "WINTER STORM WATCH", "possible"], ["wsw", "WINTER STORM WARNING", "expected or now"]].filter(q => kinds.has(q[0])); if (!L.length) return;
    const H0 = 40, gap = 10, w = (x1 - x0 - gap) / 2, y = yb - H0; g.textAlign = "left";
    let fz = 19; const tw = ([, a, b]) => { g.font = `800 ${fz}px ${FONT}`; const p = g.measureText(a + " ").width; g.font = `600 ${fz}px ${FONT}`; return p + g.measureText(b).width; }; while (L.some(q => tw(q) > w - 62) && --fz > 12);
    L.forEach(([k, a, b], i) => { const c = W_TYPES.find(t => t.k === k).c, x = x0 + i * (w + gap); g.fillStyle = "rgba(5,9,17,.9)"; g.beginPath(); g.roundRect(x, y, w, H0, 10); g.fill(); g.strokeStyle = c; g.lineWidth = 2; g.stroke();
      g.fillStyle = c; g.beginPath(); g.roundRect(x + 10, y + 9, 30, H0 - 18, 5); g.fill();
      g.font = `800 ${fz}px ${FONT}`; g.fillStyle = c; g.fillText(a, x + 50, y + 27); const ax = g.measureText(a + " ").width; g.font = `600 ${fz}px ${FONT}`; g.fillStyle = "#fff"; g.fillText(b, x + 50 + ax, y + 27); }); }
  function mapKey(g, st, at, moving){ const now = Date.now(), x0 = PL + PW + 12, x1 = 1280;
    if (!moving && (KY.k !== st.key || now - KY.at > 5000) || !KY.it.length) { KY.k = st.key; KY.at = now; KY.it = keyItems(g, st, at); }
    // the kinds of thing follow each other, a kind's name never alone at the end of a line; the text shrinks a little before it takes a sixth line. A short key keeps one kind per line
    const wdt = q => (q[0] === "scale" ? 62 : 26) + 6 + g.measureText(q[2]).width, flow = tidy => { const rows = [[]]; let x = x0 + 14; for (const [n, l] of KY.it) { g.font = `800 14px ${FONT}`; const lw = tidy ? 98 : g.measureText(n).width + 12; g.font = `600 ${fz}px ${FONT}`;
        if (x > x0 + 14 && (tidy || x + lw + wdt(l[0]) > x1 - 8)) { rows.push([]); x = x0 + 14; } rows[rows.length - 1].push([x, 0, ["name", "", n]]); x += lw; const ix = tidy ? x : x0 + 14;
        for (const q of l) { const wd = wdt(q); if (x + wd > x1 - 8 && x > ix) { rows.push([]); x = ix; } rows[rows.length - 1].push([x, q[0] === "scale" ? 62 : 26, q]); x += wd + 14; } x += 10; } return rows; };
    let fz = 17, rows = flow(true); if (rows.length > 5) do rows = flow(false); while (rows.length > 5 && --fz > 13);
    const rh = 25, h = rows.length * rh + 12, y0 = PB - h; KY.h = h; panel(g, x0, y0, x1 - x0, h); g.textAlign = "left";
    rows.forEach((r, i) => { const cy = y0 + 6 + i * rh + rh / 2; for (const [x, iw, [k, c, n, o]] of r) { if (k === "name") { g.font = `800 14px ${FONT}`; g.fillStyle = "rgba(170,190,225,.95)"; g.fillText(n, x, cy + 5); continue; } const cx = x + 13; g.lineWidth = 2.4;
        if (k === "area") { g.fillStyle = c + "48"; g.fillRect(x + 2, cy - 8, 22, 16); g.strokeStyle = c; if (o) g.setLineDash(o); g.strokeRect(x + 2, cy - 8, 22, 16); g.setLineDash([]); }
        else if (k === "box") { g.fillStyle = c; g.fillRect(x + 2, cy - 8, 22, 16); }
        else if (k === "scale") { const q = g.createLinearGradient(x + 2, 0, x + 60, 0); [["0", "#0a8f1c"], [".35", "#38e038"], [".55", "#ffe800"], [".75", "#ff9000"], [".92", "#e01010"], ["1", "#c000c0"]].forEach(([p, z]) => q.addColorStop(+p, z)); g.fillStyle = q; g.fillRect(x + 2, cy - 7, 58, 14); }
        else if (k === "plus") { g.fillStyle = c; g.fillRect(cx - 1.6, cy - 8, 3.2, 16); g.fillRect(cx - 8, cy - 1.6, 16, 3.2); }
        else if (k === "ring") { g.strokeStyle = c; g.beginPath(); g.arc(cx, cy, 8, 0, 7); g.stroke(); }
        else if (k === "ping") { g.strokeStyle = c; for (const [r2, a] of [[5, 1], [9, .5]]) { g.globalAlpha = a; g.beginPath(); g.arc(cx, cy, r2, 0, 7); g.stroke(); } g.globalAlpha = 1; }
        else if (k === "dot") { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, 6.5, 0, 7); g.fill(); g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 1.2; g.stroke(); }
        else if (k === "arrow") { g.strokeStyle = c; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 2, cy); g.lineTo(x + 24, cy); g.moveTo(x + 16, cy - 6); g.lineTo(x + 24, cy); g.lineTo(x + 16, cy + 6); g.stroke(); }
        else if (k === "wind") { g.strokeStyle = "rgba(255,255,255,.8)"; g.lineWidth = 1.6; g.beginPath(); for (const [a, b] of [[2, -5], [8, 0], [4, 5]]) { g.moveTo(x + a, cy + b); g.lineTo(x + a + 14, cy + b - 2); } g.stroke(); }
        else if (k === "flame") { g.fillStyle = c; g.beginPath(); g.moveTo(cx, cy - 10); g.quadraticCurveTo(cx + 7, cy, cx, cy + 6); g.quadraticCurveTo(cx - 7, cy, cx, cy - 10); g.fill(); }
        else if (k === "temp") { [10, 40, 80].forEach((f, j) => { g.fillStyle = tcol(f); g.beginPath(); g.arc(x + 5 + j * 8, cy, 4, 0, 7); g.fill(); }); }
        g.font = `600 ${fz}px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(n, x + iw + 7, cy + 6); } }); }
  function strip(g, st){ const H = hazards(), x0 = PL + PW + 12, x1 = PR - 12, gap = 6, tw = (x1 - x0 - gap * (H.length - 1)) / H.length; g.textAlign = "left";
    H.forEach((h, i) => { const x = x0 + i * (tw + gap), cur = st.fam === h.k || h.k === "light" && st.kind === "tstm"; g.fillStyle = cur ? "rgba(24,34,56,.95)" : "rgba(5,9,17,.84)"; g.beginPath(); g.roundRect(x, HT, tw, HB, 8); g.fill(); g.strokeStyle = cur ? h.c : "rgba(255,255,255,.12)"; g.lineWidth = cur ? 2.5 : 1.2; g.stroke();
      g.fillStyle = h.on ? h.c : "rgba(160,175,205,.35)"; g.fillRect(x + 8, HT + 9, 5, HB - 18); g.font = `800 13px ${FONT}`; g.fillStyle = h.on ? "#fff" : "rgba(190,204,232,.7)"; g.fillText(h.n, x + 20, HT + 21);
      g.font = `800 24px ${FONT}`; const v = h.v == null ? "–" : h.v > 9999 ? Math.round(h.v / 1000) + "k" : h.v.toLocaleString("en-US"); g.fillStyle = h.on ? h.c : "rgba(190,204,232,.6)"; g.fillText(v, x + 20, HT + 46); const vw = g.measureText(v).width;
      let fz = 13; do g.font = `500 ${fz}px ${FONT}`; while (g.measureText(h.s).width > tw - vw - 28 && --fz > 10); g.fillStyle = "rgba(200,214,240,.85)"; g.fillText(fit(g, h.s, tw - vw - 28), x + 25 + vw, HT + 45); }); }
  function rightPanel(g, st, next, frac){ const x = PR + 20, w = PW - 40; let y = PT + 30; panel(g, PR, PT, PW, PB - PT); g.textAlign = "left";
    // clocks
    const d = new Date(); head(g, "TIME ZONES", x, y); y += 8;
    TZS.forEach(([n, z], i) => { const cx = x + (i % 3) * (w / 3), cy = y + 26 + Math.floor(i / 3) * 50; let fz = 22; do g.font = `800 ${fz}px ${FONT}`; while (g.measureText(clock(z, d)).width > w / 3 - 8 && --fz > 16); g.fillStyle = "#fff"; g.fillText(clock(z, d), cx, cy);
      g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText(n.toUpperCase(), cx, cy + 17); });
    if (window.ELWATCH) { const EW = ELWATCH, cx = x + 2 * (w / 3), cy = y + 76;   // preview pages only (they load engine/watching.js): watching now + most in the past 24 h
      if (EW.now > 0) { g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(EW.now), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING NOW", cx, cy + 17); }
      if (EW.most > 0) { g.font = `600 13px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(`MOST, PAST 24 H: ${EW.most}`, cx, EW.now > 0 ? cy + 34 : cy + 17); } }
    else if (X.watch) { const cx = x + 2 * (w / 3), cy = y + 76; g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(X.watch.n), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING LIVE", cx, cy + 17); }
    y += 128;
    // the stop the camera is on
    g.fillStyle = st.col; g.fillRect(PR, y - 22, 6, 300); g.font = `800 15px ${FONT}`; g.fillStyle = st.col; g.fillText(fit(g, (st.fresh && !/^JUST/.test(st.label) ? "JUST ISSUED · " : "") + (st.until || st.label), w), x, y);
    let fs = 30; g.font = `800 ${fs}px ${FONT}`; let tl = wrap(g, st.title, w); while (tl.length > 2 && fs > 22) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; tl = wrap(g, st.title, w); }
    g.fillStyle = "#fff"; y += 36; for (const l of tl.slice(0, 2)) { g.fillText(l, x, y); y += fs + 4; }
    g.font = `600 18px ${FONT}`; g.fillStyle = "rgba(230,238,255,.92)"; for (const l of st.onePlace ? [fit(g, st.place, w)] : wrap(g, st.place, w).slice(0, 2)) { g.fillText(l, x, y); y += 24; }
    y += 6;
    if (st.facts && st.facts.length) { st.facts.slice(0, 4).forEach(([k, v], i) => { const fx = x + (i % 2) * (w / 2 + 6), fy = y + (i >> 1) * 45, cw = w / 2 - 8; g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.85)"; g.fillText(fit(g, k.toUpperCase(), cw), fx, fy); let z = 19; do g.font = `800 ${z}px ${FONT}`; while (g.measureText(v).width > cw && --z > 13); g.fillStyle = "#ffe9b0"; g.fillText(fit(g, v, cw), fx, fy + 21); }); y += Math.ceil(Math.min(4, st.facts.length) / 2) * 45 + 2; }
    if (st.dots) { for (const [c, t] of st.dots.slice(0, 4)) { g.fillStyle = c; g.beginPath(); g.arc(x + 7, y - 6, 6, 0, 7); g.fill(); g.font = `600 17px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(fit(g, t, w - 22), x + 22, y); y += 26; } }
    else for (const [k, v] of (st.rows || []).slice(0, st.big || 4)) { if (y > PT + 128 + 310 - 50) break; g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 19px ${FONT}`; g.fillStyle = "#fff";
      if ((/\(NWS\)$/.test(k) || /^(In effect until|Rivers)$/.test(k)) && g.measureText(v).width > w) { g.font = `600 16px ${FONT}`; const ls = /\(NWS\)$/.test(k) && !/ · /.test(v) ? wrap(g, v, w) : wrapT(g, v, w), nl = 2; ls.slice(0, nl).forEach((l, i) => g.fillText(i === nl - 1 && ls.length > nl ? fit(g, l + (/ · /.test(v) ? " · …" : "…"), w) : l, x, y + 21 + i * 20)); y += 26 + Math.min(nl, ls.length) * 20; }
      else { g.fillText(fit(g, v, w), x, y + 22); y += 46; } }
    const by = PT + 128 + 310;
    if (st.means) { g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(220,230,250,.85)"; const room = Math.floor((by - 12 - y) / 21), said = st.means.match(/[^.]+(?:\.(?!\s|$)[^.]*)*\.?\s*/g) || [];   // whole sentences only: advice is never cut off halfway
      while (said.length && wrap(g, said.join("").trim(), w).length > room) said.pop();
      if (said.length) for (const l of wrap(g, said.join("").trim(), w)) { y += 21; g.fillText(l, x, y); } } g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, by, w, 3); g.fillStyle = st.col; g.fillRect(x, by, w * Math.min(1, frac), 3);
    g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText(fit(g, "Source: " + st.src, w), x, by + 22); if (next) g.fillText(fit(g, "Next: " + next.title, w), x, by + 42);
    // the list under the card follows the weather: the strongest storms, snow totals, biggest reports, wildfires, city temperatures. The one that fits the stop comes first, then they take turns
    y = by + 80; const L = lists(), it = Math.floor((performance.now() - S.t0) / 8000), fitting = L.filter(q => q.fam.includes(st.fam)), q = fitting.length ? fitting.concat(L.filter(z => !fitting.includes(z)))[it % L.length] : L.length ? L[Math.floor(Date.now() / 9000) % L.length] : null;
    if (q) { head(g, q.t, x, y, q.c); y += 4; for (const [a, b2, c, sub] of q.rows) { y += 27; if (y > PB - 30) break; g.font = `700 17px ${FONT}`; const bw = g.measureText(b2).width; g.fillStyle = "#fff"; { const st2 = (/, [A-Z]{2}$/.exec(a) || [""])[0], cw = w - bw - 14; g.fillText(st2 && g.measureText(a).width > cw ? fit(g, a.slice(0, -4), cw - g.measureText(st2).width) + st2 : fit(g, a, cw), x, y); } g.textAlign = "right"; g.fillStyle = c || q.c; g.fillText(b2, x + w, y); g.textAlign = "left"; if (sub) { y += 19; g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(205,217,242,.9)"; g.fillText(fit(g, sub, w), x, y); } }
      g.font = `500 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText(fit(g, q.src, w), x, Math.min(PB - 10, y + 24)); } }
  // the lists that take turns under the card: four places at a time, two lines each, paging on while the map holds still
  function lists(){ const out = [], note = r => /[a-z]{3}/i.test(r.remark) && !/^\W*(observation site|mesonet|station id|asos|awos|wxstem)/i.test(r.remark) ? " · " + r.remark.replace(/\s+/g, " ").trim() : "";
    const put = (o, max) => { const pages = Math.ceil(Math.min(max, o.rows.length) / 4); for (let i = 0; i < pages; i++) out.push(Object.assign({}, o, { rows: o.rows.slice(i * 4, i * 4 + 4) })); };
    if (CE.list.length) put({ fam:["storm", "tor"], t:"STRONGEST THUNDERSTORMS NOW", c:"#ffe14a", rows: CE.list.slice(0, 12).map(c => [`${c.w.name}, ${c.w.st}`, c.mph >= 5 ? `${D8[toward(c.dir)]} ${c.mph} mph` : "slow", null, `${plural(c.fl, "flash")} · ${Math.round(c.top)},000 ft tall${c.hail >= .25 ? ` · hail to ${c.hail} in` : ""}`]), src:"Radar and lightning · NWS NEXRAD, NOAA GOES" }, 12);
    const rp = LSR.list.filter(r => STATE[r.st] && !WINTER_R.test(r.type) && !/FLOOD|RAIN/.test(r.type)).sort((a, b) => rweight(b) - rweight(a)); if (rp.length) put({ fam:["wind", "tor", "tropic"], t:"WIND AND STORM REPORTS", c:"#ffd23a", rows: rp.slice(0, 12).map(r => [`${spot(r.city)}, ${r.st}`, rtitle(r).replace(" wind gust", "").replace(" inch hail", '" hail').replace(/ reported$/, ""), rtype(r.type)[2], ago(r.t) + note(r)]), src:"Past 6 hours · NWS local storm reports · preliminary" }, 12);
    const wt = LSR.list.filter(r => /FLOOD|HEAVY RAIN/.test(r.type)).sort((a, b) => b.t - a.t); if (wt.length) put({ fam:["flood"], t:"FLOOD AND RAIN REPORTS", c:"#2fd06a", rows: wt.slice(0, 12).map(r => [`${spot(r.city)}, ${r.st}`, /RAIN/.test(r.type) ? +r.mag ? `${+r.mag} in rain` : "Rain" : "Flooding", null, ago(r.t) + note(r)]), src:"Past 6 hours · NWS local storm reports · preliminary" }, 12);
    const tl = totals(); if (tl.length) put({ fam:["winter"], t:"BIGGEST SNOW TOTALS · PAST 24 H", c:"#cfe6ff", rows: tl.slice(0, 12).map(r => [`${spot(r.city)}, ${r.st}`, `${+r.mag} in`, null, (r.county ? cap(String(r.county).toLowerCase()) + countyWord(r.st) + " · " : "") + "measured " + EL.fmtTime(r.t) + " " + zone(r.t)]), src:"NWS local storm reports · preliminary" }, 12);
    if (X.fires.length) put({ fam:["fire"], t:"WILDFIRES · 100+ ACRES", c:"#ff9a5a", rows: X.fires.slice(0, 8).map(f => [`${cap(f.name.toLowerCase())}, ${f.st}`, `${f.acres.toLocaleString("en-US")} ac`]), src:`${X.fires.length} active · National Interagency Fire Center` }, 8);
    const ct = OBS.list.filter(o => o.temp != null).map(o => [o.city, F(o.temp), o]).sort((a, b) => b[1] - a[1]), cr = ([n, f, o]) => [n, `${f}°F`, tcol(f), o.d || ""]; if (ct.length > 8) out.push({ fam:["heat"], t:"WARMEST BIG CITIES NOW", c:"#ffb14a", rows: ct.slice(0, 4).map(cr), src:"Major U.S. airports · National Weather Service" }, { fam:["air"], t:"COLDEST BIG CITIES NOW", c:"#b9d4ff", rows: ct.slice(-4).reverse().map(cr), src:"Major U.S. airports · National Weather Service" });
    return out; }
  // replays (content daemon): in ?stream, log each stop the desk zooms to, so the 12-hour replay is titled after its biggest
  // event and gets a chapter time for each. Console only; nothing is shown or sent from the page.
  const MARK_ON = new URLSearchParams(location.search).has("stream");
  function deskMark(kind, title, id, score){ if (!MARK_ON || !title) return;
    try { console.log("EL_MARK " + JSON.stringify({ at: new Date().toISOString(), station: (window.EL && EL.cfg && EL.cfg.id) || "", kind, title: String(title).slice(0, 140), id: id || "", desk: 1, score: score || 0 })); } catch(e) {} }
  /* ---- the view ---- */
  const MOVE = 2400, HOLD = 24000, HOLD_US = 45000, DW = MOVE + HOLD, AREA = [400, 272, 1520, 806], AREA_L = 1286, SHOWN = new Map();   // the camera frames the map between the two slim side panels
  const ez = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const S = { list:[], i:-1, t0:0, from:null, to:null, cur:null };
  setInterval(() => { if (S.on && Date.now() - S.on > 1500) { S.on = 0; document.body.classList.remove("globeOn"); } }, 500);
  // a brand-new tornado, severe storm or flash flood warning cuts in as soon as the feed has it; everything else waits its turn
  const BREAK_W = 5.5; let firstLook = true;
  function breaking(){ if (firstLook || STALE()) return false; return HY.warn.some(w => w.t.w >= BREAK_W && w.sent && Date.now() - w.sent < 10 * 60000 && !SEEN.has(w.id)) || watches().some(q => q.l.some(z => Date.now() - z.sent < 10 * 60000 && !SEEN.has(q.k + "A" + z.n))); }
  function nextStop(){ const list = S.list = stops(), now = Date.now(), Q = new URLSearchParams(location.search), want = !S.wanted && Q.get("stop"), w0 = want && list.find(s => s.kind === want || s.key === want || s.fam === want && s.kind !== "us");   // ?stop=tstm|cell|warn|watch|md|spc|totals|wssi|report, or a family (tor, storm, flood, winter…), goes there first (for checking)
    if (firstLook) { firstLook = false; for (const w of HY.warn) if (!w.sent || now - w.sent > 5 * 60000) SEEN.add(w.id); }
    // the turn of each stop: its weight times how long since it was last on screen, a little less for the same kind of weather twice in a row. Open on the full map, and back to it after every three zoom-ins
    const score = s => s.wt * Math.min(2400, now - (SHOWN.get(s.key) || now - 1200e3)) / 1000 * (S.to && S.to.fam === s.fam ? .55 : 1) + (s.fresh && s.ids && s.ids.some(id => !SEEN.has(id)) ? 1e6 * s.wt : 0);
    const rank = list.filter(s => s.kind !== "us" && s !== S.to && (!S.to || s.key !== S.to.key)).sort((a, b) => score(b) - score(a)), hot = rank[0] && score(rank[0]) > 1e6; let st;
    if (w0) { st = w0; S.wanted = 1; S.zooms = 1; }
    else if (!S.to || !rank.length || (S.zooms >= 3 && !(hot && breaking()))) { st = list[0]; S.zooms = 0; }
    else { st = rank[0]; S.zooms = (S.zooms || 0) + 1; }
    S.n = (S.n || 0) + 1; SHOWN.set(st.key, now); if (SHOWN.size > 400) SHOWN.delete(SHOWN.keys().next().value); S.next = st.kind === "us" ? rank[0] : S.zooms >= 3 ? list[0] : rank.find(s => s !== st) || list[0];
    if (st.ids) st.ids.forEach(id => SEEN.add(id));
    try { const SC = { "Tornado Warning": 60, "Hurricane Warning": 80, "Blizzard Warning": 45, "Ice Storm Warning": 45, "Flash Flood Warning": 40, "Severe Thunderstorm Warning": 35, "Winter Storm Warning": 35 };
      if (st.kind === "warn") { const ev = st.warn[0].ev || (st.title || "").replace(/^\d+ /, "").replace(/s$/, ""), n = st.warn.length, place = st.where;
        deskMark("Weather warning", `${n > 1 ? n + " " + ev + "s" : ev}, ${place}`, st.ids && st.ids[0], Math.min(90, (SC[ev] || 25) + 3 * (n - 1))); }
      else if (st.kind === "cell") deskMark("Thunderstorm", st.title, "", 20);
      else if (st.kind === "totals") deskMark("Snow totals", st.title, "", 40);
      else if (st.kind === "watch") deskMark("Weather watch", `${st.title}, ${st.place.split(" · ").pop()}`, st.ids[0], 55);
      else if (st.kind === "report") deskMark("Storm report", `${st.title}, ${st.place}`, st.ids && st.ids[0], 30);
      else if (st.kind === "trop") deskMark("Tropical cyclone", st.title, "", 60);
      else if (st.kind === "river") deskMark("Rivers", st.title, "", 25);
    } catch(e) {}
    S.hold = st.kind === "us" ? HOLD_US : /^(air|wssi|totals|tstm|spc)$/.test(st.kind) ? 26000 : HOLD;
    S.from = S.cur || st.view; S.ar0 = S.ar; S.to = st; S.t0 = performance.now(); }
  function draw(g, W, H, tt){
    if (!R.states || !HY.at.warn) return false; pruneEnded();   // wait for the map and the warnings
    loadBase(); mixBase(); S.on = Date.now(); document.body.classList.add("globeOn");
    const ms = performance.now(); if (!S.to || ms - S.t0 > MOVE + S.hold || ms - S.t0 > MOVE + (S.to.fresh ? 11000 : 5000) && ms - (S.bk || 0) > 1000 && (S.bk = ms, breaking())) nextStop();
    const st = S.to, t = ms - S.t0, e = ez(t / MOVE), moving = t < MOVE, a = S.from, b = st.view;
    // zoom out and in along the way when the two places are far apart, like a camera
    const far = Math.hypot(b.cx - a.cx, b.cy - a.cy) > Math.max(a.w, b.w) * .7, lift = far ? Math.sin(Math.PI * e) * .6 : 0;
    const vw = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e) * (1 + lift), vh = Math.exp(Math.log(a.h) + (Math.log(b.h) - Math.log(a.h)) * e) * (1 + lift);
    const cur = { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, w: vw, h: vh }; S.cur = cur;
    const wide = s => !s || /^(us|air|wssi|spc)$/.test(s.kind) ? AREA[2] : AREA_L, AR = (S.ar0 || AREA[2]) + (wide(st) - (S.ar0 || AREA[2])) * e; S.ar = AR;
    const k = Math.min((AR - AREA[0]) / cur.w, (AREA[3] - AREA[1]) / cur.h), ox = (AREA[0] + AR) / 2 - cur.cx * k, oy = (AREA[1] + AREA[3]) / 2 - cur.cy * k;
    S.ox = ox; S.oy = oy; S.k = k;
    const view = [(-ox) / k, (-oy) / k, (W - ox) / k, (H - oy) / k], P = proj(), stamp = Math.floor(Date.now() / 300000);
    // while the camera is still, the map itself is redrawn every 2 seconds and kept; only what moves is drawn each frame
    const lk = st.key + "|" + HY.warn.length + "|" + W; if (moving || LY.k !== lk || ms - LY.at > 2000) { ground(LY.g, W, H, st, { k, ox, oy, view, moving, stamp, P, e }); LY.k = moving ? "" : lk; LY.at = ms; }
    g.drawImage(LY.cv, 0, 0);
    const at = (lon, lat) => { const [x, y] = P([lon, lat]); return [ox + x * k, oy + y * k]; };
    // river gauges, tropical storms, airports: drawn at screen size
    for (const r of HY.gauges) { const [x, y] = at(r.lon, r.lat); if (x < 0 || x > W || y < 0 || y > H) continue; const big = st.gauges && (r.cat === "major" || r.cat === "moderate");
      g.beginPath(); g.arc(x, y, (big ? 5 : 2.5) + GCAT[r.cat].r, 0, 7); g.fillStyle = GCAT[r.cat].c; g.globalAlpha = st.gauges || st.kind === "us" ? 1 : .55; g.fill(); g.globalAlpha = 1; g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1; g.stroke(); }
    for (const c of HY.storms) { const [x, y] = at(c.lon, c.lat); if (x < -50 || x > W + 50 || y < 0 || y > H) continue; const r = 14;
      g.save(); g.translate(x, y); g.rotate(-ms / 600); g.strokeStyle = COL.trop; g.lineWidth = 4;
      for (const an of [0, Math.PI]) { g.beginPath(); g.arc(Math.cos(an) * r * .6, Math.sin(an) * r * .6, r, an + Math.PI * .1, an + Math.PI * .85); g.stroke(); } g.restore(); }
    // storm reports: a dot each, and rings pinging out from the ones in the past hour
    for (const r of LSR.list) { const [x, y] = at(r.lon, r.lat); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue; const ty = rtype(r.type), age = (Date.now() - r.t) / 60000, f = st.rep === r;
      if (age < 60) { const ph = ((ms / 1800) + (r.lat * 7 % 1)) % 1; g.beginPath(); g.arc(x, y, 6 + ph * 30, 0, 7); g.strokeStyle = ty[2]; g.globalAlpha = (1 - ph) * .8; g.lineWidth = 2; g.stroke(); g.globalAlpha = 1; }
      g.beginPath(); g.arc(x, y, f ? 9 : 4.5, 0, 7); g.fillStyle = ty[2]; g.fill(); g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 1.2; g.stroke(); }
    if (st.rep && !moving) { const [x, y] = at(st.rep.lon, st.rep.lat), ph = (ms % 1600) / 1600;
      for (const q of [0, .5]) { const p2 = (ph + q) % 1; g.beginPath(); g.arc(x, y, 14 + p2 * 70, 0, 7); g.strokeStyle = st.col; g.globalAlpha = 1 - p2; g.lineWidth = 3; g.stroke(); } g.globalAlpha = 1;
      g.font = `800 26px ${FONT}`; g.textAlign = "left"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const s2 = `${st.title} · ${spot(st.rep.city)}`, tw = g.measureText(s2).width, tx = x + 26 + tw > PR - 12 ? x - 26 - tw : x + 26; g.strokeText(s2, tx, y - 22); g.fillStyle = "#fff"; g.fillText(s2, tx, y - 22); }
    g.font = `700 19px ${FONT}`; g.textAlign = "left";
    if (st.air) for (const o of st.air) { const [x, y] = at(o.lon, o.lat); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = /snow|sleet|ice|freezing/i.test(o.d) ? "#ffffff" : COL.air; g.fill();
      g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); const s = `${o.city}: ${o.d.toLowerCase()}`;
      g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(s, x + 12, y + 6); g.fillStyle = "#fff"; g.fillText(s, x + 12, y + 6); }
    // lightning: a spark per flash, fading over 10 minutes; one from the past minute and a half flickers
    { const F = flashes(), now = Date.now(); if (F && !/^(wssi|totals|spc)$/.test(st.kind)) { g.fillStyle = "#fff36a"; const s = st.kind === "tstm" ? 1.2 : .9;
      for (let i = 0; i < F.length; i++) { const q = F[i], [x, y] = at(q[1], q[0]); if (x < PL + PW || x > PR || y < 255 || y > H) continue; const age = (now - q[2]) / 60000, nw = age < 1.5; g.globalAlpha = nw ? .75 + .25 * Math.sin(ms / 90 + i * 1.7) : Math.max(.12, .55 - age / 14); const r = (nw ? 5.5 : 3.5) * s;
        g.fillRect(x - 1.2 * s, y - r, 2.4 * s, 2 * r); g.fillRect(x - r, y - 1.2 * s, 2 * r, 2.4 * s); } g.globalAlpha = 1; } }
    // snow totals at each place
    if (st.totals && !moving) { g.font = `800 20px ${FONT}`; g.textAlign = "left"; const bx = []; for (const r of st.totals) { const [x, y] = at(r.lon, r.lat); if (x < PL + PW || x > PR) continue; const s2 = `${+r.mag}" ${spot(r.city)}`, tw = g.measureText(s2).width;
        g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 1.5; g.stroke(); let ty = y + 7; while (bx.some(q => Math.abs(q[1] - ty) < 24 && x + 12 < q[0] + q[2] && x + 12 + tw > q[0])) ty += 24; bx.push([x + 12, ty, tw]);
        g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; g.strokeText(s2, x + 12, ty); g.fillStyle = "#fff"; g.fillText(s2, x + 12, ty); } }
    // where a warned storm is and where it would be in 30 minutes at the speed the forecaster gave
    const arrow = (p, from, mph, c) => { const mi = mph / 2, br = (from + 180) * Math.PI / 180, la2 = p[1] + mi / 69 * Math.cos(br), lo2 = p[0] + mi / 69 * Math.sin(br) / Math.cos(p[1] * Math.PI / 180), [x, y] = at(...p), [x2, y2] = at(lo2, la2), an = Math.atan2(y2 - y, x2 - x);
      g.beginPath(); g.arc(x, y, 9, 0, 7); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "#000"; g.lineWidth = 2; g.stroke(); if (mph < 5) return;
      for (const [lw, cc] of [[8, "rgba(0,0,0,.75)"], [4, c]]) { g.strokeStyle = cc; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(x + 12 * Math.cos(an), y + 12 * Math.sin(an)); g.lineTo(x2, y2); g.moveTo(x2 - 16 * Math.cos(an - .5), y2 - 16 * Math.sin(an - .5)); g.lineTo(x2, y2); g.lineTo(x2 - 16 * Math.cos(an + .5), y2 - 16 * Math.sin(an + .5)); g.stroke(); g.lineCap = "butt"; }
      g.font = `700 17px ${FONT}`; g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText("30 min", x2 + 10, y2 + 5); g.fillStyle = "#fff"; g.fillText("30 min", x2 + 10, y2 + 5); };
    if (st.warn && st.warn.length < 40) { g.save(); g.lineJoin = "round"; g.translate(ox, oy); g.scale(k, k); for (const w of st.warn) for (const ge of geosOf(w)) { const s = shape(ge); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 6 / k; g.stroke(s.p); g.strokeStyle = w.t.c; g.lineWidth = 3.4 / k; g.globalAlpha = st.tor ? .55 + .45 * Math.sin(ms / 260) : 1; g.stroke(s.p); g.globalAlpha = 1; } g.restore(); }   // the warned area's own outline, on top of the lightning
    if (!moving && st.warn) { const used = []; for (const w of st.warn.slice(0, 6)) { const m = motion(w); if (!m) continue; const q = at(...m.pts[Math.floor(m.pts.length / 2)]); if (used.some(u => Math.hypot(u[0] - q[0], u[1] - q[1]) < 90)) continue; used.push(q); arrow(m.pts[Math.floor(m.pts.length / 2)], m.from, m.mph, "#fff"); } }
    // storms on radar: a small ring on each one with lightning; the one on the card with its heading
    for (const c of CE.list) { const [x, y] = at(c.lon, c.lat); if (x < PL + PW || x > PR || y < 260 || y > H) continue; if (st.cell && st.cell.lon === c.lon) continue; g.beginPath(); g.arc(x, y, 5 + c.vil / 6, 0, 7); g.strokeStyle = "rgba(255,225,74,.9)"; g.lineWidth = 2; if (st.fam === "storm" || st.fam === "tor" || k > 3) g.stroke(); }
    if (st.cell && !moving) { const c = st.cell, [x, y] = at(c.lon, c.lat), ph = (ms % 1800) / 1800; g.beginPath(); g.arc(x, y, 18 + ph * 50, 0, 7); g.strokeStyle = st.col; g.globalAlpha = 1 - ph; g.lineWidth = 3; g.stroke(); g.globalAlpha = 1; arrow([c.lon, c.lat], c.dir, c.mph, "#ffe14a"); }
    // the headline over the map: what this stop is, big enough to read on a phone
    const BIG = st.kind === "warn" ? `${st.where}: ${st.title.toLowerCase()}` : st.kind === "watch" ? `${st.title} · ${st.place.split(" · ").pop()}` : st.kind === "tstm" || st.kind === "md" ? st.title : st.kind === "cell" ? `Thunderstorm · ${st.title}` : st.kind === "spc" ? st.label.split(" · ")[0].toLowerCase().replace(/^\w/, c => c.toUpperCase()) + ": " + st.title.toLowerCase() : st.kind === "totals" ? "Biggest snow totals, past 24 hours" : st.kind === "wssi" ? "Winter storm impacts, next 3 days" : null;
    if (BIG && !moving) { const x = (AREA[0] + AREA[2]) / 2, s2 = (st.fresh ? "JUST ISSUED · " : "") + BIG; let fs = 32; g.font = `800 ${fs}px ${FONT}`; while (g.measureText(s2).width > 1040 && fs > 20) g.font = `800 ${--fs}px ${FONT}`; const tw = g.measureText(s2).width, y0 = HT + HB + 8;
      g.fillStyle = "rgba(5,9,17,.86)"; g.fillRect(x - tw / 2 - 20, y0, tw + 40, 48); g.fillStyle = st.col; g.globalAlpha = st.fresh ? .6 + .4 * Math.sin(ms / 200) : 1; g.fillRect(x - tw / 2 - 20, y0, 7, 48); g.globalAlpha = 1; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(s2, x, y0 + 35); g.textAlign = "left"; }
    // wildfires (NIFC, 100+ acres)
    for (const f of X.fires) { const [x, y] = at(f.lon, f.lat); if (x < 0 || x > W || y < 0 || y > H) continue; const r = 4 + Math.min(10, Math.sqrt(f.acres) / 25);
      g.beginPath(); g.moveTo(x, y - r * 1.5); g.quadraticCurveTo(x + r, y, x, y + r * .7); g.quadraticCurveTo(x - r, y, x, y - r * 1.5); g.fillStyle = "#ff7a2a"; g.fill(); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1; g.stroke(); }
    windDraw(g, W, H, at, k, moving);
    // city temperatures: NWS airports (U.S.) and Environment Canada (Canada), on the wide view
    if (cur.w > usView().w * .5) { g.font = `700 17px ${FONT}`; g.textAlign = "left";
      const pts = OBS.list.filter(o => CITY14.has(o.city) && o.temp != null).map(o => [o.city.replace("-Fort Worth", "").replace("-Durham", ""), o.lon, o.lat, o.temp])
        .concat(X.caC.filter(c => c.t != null && c.lat).map(c => [c.name, c.lon, c.lat, c.t]));
      const pip = document.querySelector("#satPip.on"), boxes = pip ? [[1290, 640, 1535, 940]] : [];
      for (const [n, lo, la, tc] of pts) { const [x, y] = at(lo, la), tf = F(tc), s2 = `${n} ${tf}°`, bw = g.measureText(s2).width + 12;
        if (x < PL + PW + 10 || x + bw > PR - 6 || y < 330 || y > PB - 30 - (KY.h || 0)) continue;
        const bx = [x - 6, y - 12, x + bw, y + 12]; if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue; boxes.push(bx);
        g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = tcol(tf); g.fill(); g.lineWidth = 1.2; g.strokeStyle = "rgba(0,0,0,.8)"; g.stroke();
        g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(s2, x + 9, y + 6); g.fillStyle = "#fff"; g.fillText(n, x + 9, y + 6);
        g.fillStyle = tcol(tf); g.fillText(` ${tf}°`, x + 9 + g.measureText(n).width, y + 6); } }
    // a little shade under the page's title
    const tg = g.createLinearGradient(0, 0, 0, 200); tg.addColorStop(0, "rgba(3,6,12,.85)"); tg.addColorStop(1, "rgba(3,6,12,0)"); g.fillStyle = tg; g.fillRect(0, 0, W, 200);
    leftPanel(g, st); mapKey(g, st, at, moving); if (!/^(wssi|spc|totals)$/.test(st.kind)) codeBar(g, PL + PW + 12, 1280, PB - (KY.h || 0) - 8, KY.code || new Set()); strip(g, st); rightPanel(g, st, S.next && S.next !== st ? S.next : null, Math.max(0, t - MOVE) / S.hold);
  }
  const LY = (() => { const cv = document.createElement("canvas"); cv.width = 1920; cv.height = 1080; return { cv, g: cv.getContext("2d"), k:"", at:0 }; })();
  const inView = (b, v) => b && b[1][0] > v[0] && b[0][0] < v[2] && b[1][1] > v[1] && b[0][1] < v[3];
  function ground(g, W, H, st, o){ const { k, ox, oy, view, moving, stamp, P, e } = o; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = "#03060c"; g.fillRect(0, 0, W, H);
    g.save(); try { g.translate(ox, oy); g.scale(k, k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = moving ? "low" : "high";
      if (B.cv) g.drawImage(B.cv, B.x0, B.y0, B.cv.width / B.sc, B.cv.height / B.sc);
      if (!R.p) { const sp = q => new Path2D(d3.geoPath(P)(q)); R.p = { states: sp(R.states), nation: sp(R.nation) }; }
      if (!B.cv) { g.fillStyle = "#0e1d33"; g.fill(R.p.nation); }
      const z = Math.max(4, Math.min(8, Math.floor(4 + Math.log2(k) + .35), fitZ(view))), dash = d => g.setLineDash(d.map(q => q / k));
      // SPC thunderstorm outlook: faint under everything today, full strength on its own stop
      const so = SPC.d[st.sd || 1]; if (so && so.to > Date.now()) { const big = st.kind === "spc"; if (big || st.kind === "us" || st.fam === "storm") for (const f of so.f) { const s = shape(f.geometry), c = SPC_C[f.properties.threshold]; g.fillStyle = c + (big ? "50" : "12"); g.fill(s.p, "evenodd"); g.strokeStyle = c; g.lineWidth = (big ? 3 : 1.4) / k; g.globalAlpha = big ? 1 : .55; if (!big) dash([8, 6]); g.stroke(s.p); g.setLineDash([]); g.globalAlpha = 1; } }
      // radar on its own layer, so the snow areas (NOAA MRMS precipitation type) can be coloured white-blue
      const rg = RL.g, sn = snowOn(); rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, W, H); rg.setTransform(k, 0, 0, k, ox, oy); rg.imageSmoothingEnabled = true;
      const sharp = z > 4 ? tiles(rg, "r", z, view, stamp, !moving, z >= 7 ? .7 : .88) : 0;
      if (!sharp) { rg.globalAlpha = .9; for (const tl of R.tiles) if (tl.im.complete && tl.im.naturalWidth && !tl.im.bad) rg.drawImage(tl.im, (tl.x - 2) * 256, (tl.y - 5) * 256); rg.globalAlpha = 1; }
      if (sn) { rg.globalCompositeOperation = "source-atop"; rg.globalAlpha = .82; rg.drawImage(sn.cv, sn.x0, sn.y0, sn.cv.width / sn.sc, sn.cv.height / sn.sc); rg.globalAlpha = 1; rg.globalCompositeOperation = "source-over"; }
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = st.kind === "spc" ? .5 : 1; g.drawImage(RL.cv, 0, 0); g.restore();
      if (z >= 6) tiles(g, "c", Math.min(z, 7), view, 0, !moving, .45);
      if (st.kind === "wssi" && WS.cv) { const [a0, b0] = WSSI_BOX.map(q => P(q)); g.globalAlpha = .7 * Math.min(1, e * 1.5); g.drawImage(WS.cv, a0[0], a0[1], b0[0] - a0[0], b0[1] - a0[1]); g.globalAlpha = 1; }
      g.strokeStyle = "rgba(220,230,250,.45)"; g.lineWidth = 1.1 / k; g.stroke(R.p.states);
      // every alert: warnings filled, watches and advisories lighter, the one on the card brightest. Least serious first, so a tornado warning is never covered
      const focus = new Set(st.ids || []), one = st.kind === "warn", dim = /^(wssi|spc|totals)$/.test(st.kind);
      for (const w of HY.warn.slice().sort((a, b) => focus.has(a.id) - focus.has(b.id) || a.t.w - b.t.w)) { const f = focus.has(w.id), hi = w.t.lvl === "w"; if (dim && w.t.w < 6) continue;
        for (const ge of geosOf(w)) { const s = shape(ge); if (!inView(s.b, view)) continue; g.fillStyle = w.t.c + (w.t.code ? (f ? "78" : one ? "30" : "66") : f ? "50" : one ? (hi ? "1e" : "0c") : hi ? "38" : "16"); g.fill(s.p, "evenodd"); g.strokeStyle = w.t.c;
          if (w.t.code) { g.lineJoin = "round"; g.globalAlpha = one && !f ? .1 : .28; g.lineWidth = 9 / k; g.stroke(s.p); g.globalAlpha = one && !f ? .5 : 1; g.lineWidth = (f ? 3 : 1.8) / k; g.stroke(s.p); continue; }   // blue watch, pink warning: a soft glow and a bright edge
          g.globalAlpha = f ? 1 : one ? (hi ? .5 : .2) : hi ? .85 : .35; g.lineWidth = (f ? 3 : w.t.w >= 5 ? 2.4 : hi ? 1.4 : .8) / k; g.stroke(s.p); } g.globalAlpha = 1; }
      // watch areas are dashed and discussions dotted, so they never look like a warning
      for (const q of watches()) { const s = shape(q.shape), f = st.kind === "watch" && st.wk === q.k; g.fillStyle = q.c + (f ? "2e" : "18"); g.fill(s.p, "evenodd"); dash([12, 7]); g.strokeStyle = q.c; g.lineWidth = (f ? 3.6 : 2.4) / k; g.globalAlpha = dim ? .4 : 1; g.stroke(s.p); g.setLineDash([]); g.globalAlpha = 1; }
      for (const m of mds()) { const s = shape(m.geo), f = st.md === m; if (!f && dim) continue; const c = m.k === "spc" ? "#ff9fe0" : "#5be0a0"; if (f) { g.fillStyle = c + "26"; g.fill(s.p, "evenodd"); } dash([2, 7]); g.lineCap = "round"; g.strokeStyle = c; g.lineWidth = (f ? 4.5 : 2.4) / k; g.stroke(s.p); g.setLineDash([]); g.lineCap = "butt"; }
      const path = d3.geoPath(P, g);
      for (const c of HY.storms) { for (const f of HY.cone[c.id] || []) if (f.geometry) { const s = shape(f.geometry); g.fillStyle = "rgba(255,255,255,.1)"; g.fill(s.p, "evenodd"); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1.5 / k; g.stroke(s.p); }
        for (const f of HY.track[c.id] || []) if (f.geometry) { g.beginPath(); path(f.geometry); dash([6, 6]); g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2 / k; g.stroke(); g.setLineDash([]); } }
      g.strokeStyle = "rgba(220,230,250,.6)"; g.lineWidth = 1.4 / k; g.stroke(R.p.nation);
      for (const a of caWarn()) if (a.geom) { const s = shape(a.geom), c = caCol(a.ev); if (!inView(s.b, view)) continue; g.fillStyle = c + "2a"; g.fill(s.p, "evenodd"); g.strokeStyle = c; g.globalAlpha = .7; g.lineWidth = 1.2 / k; g.stroke(s.p); g.globalAlpha = 1; }
    } finally { g.restore(); g.setLineDash([]); g.globalAlpha = 1; } }
  const CITY14 = new Set(["New York", "Boston", "Washington", "Atlanta", "Miami", "Chicago", "Detroit", "Minneapolis", "Dallas-Fort Worth", "Houston", "Denver", "Phoenix", "Los Angeles", "San Francisco", "Seattle", "Salt Lake City", "Kansas City"]);
  const tcol = f => f <= 10 ? "#b9a6ff" : f <= 32 ? "#7fc4ff" : f <= 50 ? "#8fe3c0" : f <= 70 ? "#e8e87a" : f <= 85 ? "#ffb14a" : "#ff6a4a";
  const RL = (() => { const cv = document.createElement("canvas"); cv.width = 1920; cv.height = 1080; return { cv, g: cv.getContext("2d") }; })();
  /* ---- wind: particles drifting with the GFS 10 m wind, leaving short trails ---- */
  const WP = { cv:null, g:null, p:[], last:0 };
  function windDraw(g, W, H, at, k, moving){ if (!windOn()) return;
    if (!WP.cv) { WP.cv = document.createElement("canvas"); WP.cv.width = W; WP.cv.height = H; WP.g = WP.cv.getContext("2d"); }
    const P = proj(), now = performance.now(), dt = Math.min(LITE ? 300 : 80, now - (WP.last || now)) / 1000; WP.last = now;
    const N = LITE ? 700 : 1500, wg = WP.g;
    // trails fade; they are cleared while the camera moves, so they never smear
    if (moving) wg.clearRect(0, 0, W, H); else { wg.globalCompositeOperation = "destination-out"; wg.fillStyle = `rgba(0,0,0,${LITE ? .5 : .1})`; wg.fillRect(0, 0, W, H); wg.globalCompositeOperation = "source-over"; }
    const inv = (x, y) => { const q = P.invert([(x - S.ox) / S.k, (y - S.oy) / S.k]); return q; };
    const spawn = () => { const x = Math.random() * W, y = 190 + Math.random() * (H - 190 - 140), q = inv(x, y); return { lon: q[0], lat: q[1], age: Math.random() * 80 | 0 }; };
    while (WP.p.length < N) WP.p.push(spawn());
    const deg = .18 / k;   // degrees a 1 m/s wind carries a particle each second: about 4 px a second on screen at any zoom
    wg.lineWidth = 1.6; wg.strokeStyle = "rgba(255,255,255,.78)"; wg.beginPath();
    for (let i = 0; i < WP.p.length; i++) { let q = WP.p[i]; const v = windAt(q.lon, q.lat);
      if (!v || q.age++ > 90) { WP.p[i] = spawn(); continue; }
      const [x0, y0] = at(q.lon, q.lat); q.lon += v[0] * deg * dt / Math.cos(q.lat * Math.PI / 180); q.lat += v[1] * deg * dt; const [x1, y1] = at(q.lon, q.lat);
      if (x1 < 0 || x1 > W || y1 < 0 || y1 > H) { WP.p[i] = spawn(); continue; }
      if (!moving) { wg.moveTo(x0, y0); wg.lineTo(x1, y1); } }
    wg.stroke(); g.drawImage(WP.cv, 0, 0); }
  // where the desk camera is now (for pages that show a satellite picture of the same place); null when the desk is not on screen
  function here(){ if (!S.cur || !S.on || Date.now() - S.on > 1500) return null; let ll = null; try { ll = proj().invert([S.cur.cx, S.cur.cy]); } catch(e) {}
    const us = usView(); return ll && { lon: ll[0], lat: ll[1], wide: S.cur.w > us.w * .45, kind: S.to && S.to.kind, moving: performance.now() - S.t0 < MOVE }; }
  return { here, torWatch, watches, totals, hazards, flashes, glMin, cells: () => CE.list, lstates: () => CE.st, spc: d => { const l = spcTop(d); return l && { l, n: SPC_N[l], c: SPC_C[l] }; }, debug: { S, GL, CE, SPC, MD, stops, breaking }, view(o){ o = o || {}; return { secs: o.secs || 480, credit:"Map: NASA Blue Marble and Black Marble · wind NOAA GFS · lightning NOAA GOES · snow NOAA MRMS · storm tracks NWS NEXRAD · storm risk NOAA SPC · winter impacts NOAA WPC · wildfires NIFC · Canada: Environment and Climate Change Canada · radar NWS NEXRAD via Iowa Environmental Mesonet · warnings NWS · rivers NWS · tropics NOAA NHC · not an official warning source",
    label:"U.S. weather right now", draw }; } };
})();
