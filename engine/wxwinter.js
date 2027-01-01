/* Earthlight Winter Storm & Snow Tracker (preview 12/19, /preview/winter/ only; not on any stream).
   Fork of engine/wxdesk3.js (the Weather desk) for a second weather stream, Peter 12/19: snowfall totals, blizzard, winter storm and
   ice warnings, and road and travel impacts, from public U.S. government data only:
   - NWS winter warnings, watches and advisories (api.weather.gov), with each one's own "WHAT" (expected amounts) and "IMPACTS" (travel) text
   - NWS local storm reports of snow, ice, blizzards and snow squalls, past 24 hours (via Iowa Environmental Mesonet)
   - NOAA Weather Prediction Center Winter Storm Severity Index (WSSI), days 1 to 3, with WPC's own wording for each level
   - NWS NEXRAD radar with NOAA MRMS snow colouring, GFS wind, NWS and Environment Canada city temperatures
   Uses the page's own data (HY, R, OBS, proj, ring, W_TYPES, zone). Not an official warning service. */
"use strict";
const DESK = (() => {
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const LITE = EL.LITE, BASEURL = document.currentScript.src.replace(/wxwinter\.js.*$/, "globe/ew-day-4k.jpg"), NIGHTURL = BASEURL.replace("ew-day-4k", "ew-night-4k");
  const DATA = "https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/data/wx/";
  const STATE = { AL:"Alabama", AK:"Alaska", AZ:"Arizona", AR:"Arkansas", CA:"California", CO:"Colorado", CT:"Connecticut", DE:"Delaware", DC:"Washington, D.C.",
    FL:"Florida", GA:"Georgia", HI:"Hawaii", ID:"Idaho", IL:"Illinois", IN:"Indiana", IA:"Iowa", KS:"Kansas", KY:"Kentucky", LA:"Louisiana", ME:"Maine",
    MD:"Maryland", MA:"Massachusetts", MI:"Michigan", MN:"Minnesota", MS:"Mississippi", MO:"Missouri", MT:"Montana", NE:"Nebraska", NV:"Nevada",
    NH:"New Hampshire", NJ:"New Jersey", NM:"New Mexico", NY:"New York", NC:"North Carolina", ND:"North Dakota", OH:"Ohio", OK:"Oklahoma", OR:"Oregon",
    PA:"Pennsylvania", RI:"Rhode Island", SC:"South Carolina", SD:"South Dakota", TN:"Tennessee", TX:"Texas", UT:"Utah", VT:"Vermont", VA:"Virginia",
    WA:"Washington", WV:"West Virginia", WI:"Wisconsin", WY:"Wyoming", PR:"Puerto Rico", VI:"U.S. Virgin Islands", GU:"Guam", AS:"American Samoa",
    LM:"Lake Michigan", LS:"Lake Superior", LH:"Lake Huron", LE:"Lake Erie", LO:"Lake Ontario", AM:"Atlantic coastal waters", AN:"Atlantic coastal waters",
    GM:"Gulf coastal waters", PZ:"Pacific coastal waters", PK:"Alaska coastal waters", PH:"Hawaii coastal waters" };
  // the order a newsroom would lead with, then what each warning means (National Weather Service definitions)
  // the order a winter newsroom would lead with, then what each one means (National Weather Service definitions)
  const PRI = ["Blizzard Warning", "Ice Storm Warning", "Snow Squall Warning", "Extreme Cold Warning", "Wind Chill Warning", "Winter Storm Warning", "Lake Effect Snow Warning",
    "Winter Storm Watch", "Extreme Cold Watch", "Winter Weather Advisory", "Cold Weather Advisory", "Wind Chill Advisory"];
  const MEANS = {
    "Blizzard Warning": "Strong winds with falling or blowing snow are expected to cut visibility to a quarter mile or less for 3 hours or more.",
    "Ice Storm Warning": "A damaging build-up of ice from freezing rain is expected, enough to bring down trees and power lines.",
    "Snow Squall Warning": "A short, intense burst of snow and wind: visibility can drop to near zero and roads can ice over within minutes.",
    "Winter Storm Warning": "Heavy snow, sleet or freezing rain is expected. Travel could become very difficult or impossible.",
    "Lake Effect Snow Warning": "Narrow bands of heavy snow off the Great Lakes are expected. Conditions can change within a few miles.",
    "Winter Storm Watch": "A winter storm with heavy snow, sleet or freezing rain is possible in the next few days. Watches come before warnings.",
    "Winter Weather Advisory": "Snow, blowing snow, sleet or freezing rain is expected to make travel hazardous, below warning levels.",
    "Extreme Cold Warning": "Dangerously cold air or wind chills are expected. Frostbite and hypothermia can set in quickly.",
    "Extreme Cold Watch": "Dangerously cold air or wind chills are possible in the next few days.",
    "Cold Weather Advisory": "Cold air or wind chills are expected that can cause frostbite or hypothermia without precautions.",
    "Wind Chill Warning": "Dangerously cold wind chills are expected. Frostbite and hypothermia can set in quickly.",
    "Wind Chill Advisory": "Cold wind chills are expected that can cause frostbite or hypothermia without precautions." };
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

  /* ---- live extra layers (data branch, refreshed by the data mirror every 15 min) ---- */
  const X = { wind:null, windMeta:null, glm:null, snow:null, snowMeta:null, spc:null, caA:[], caC:[], fires:[], firesAt:null, watch:null };
  async function getBin(u){ const r = await fetch(u, { cache:"no-store" }); if (!r.ok) throw r.status; return new Uint8Array(await r.arrayBuffer()); }
  async function loadWind(){ try { const m = await EL.getJSON(DATA + "wind.json?t=" + Math.floor(Date.now() / 6e5)), b = await getBin(DATA + "wind.bin?t=" + Math.floor(Date.now() / 6e5));
    if (b.length === m.nx * m.ny * 2) { X.wind = b; X.windMeta = m; } } catch(e) {} }
  async function loadGlm(){ try { X.glm = await EL.getJSON(DATA + "glm.json?t=" + Math.floor(Date.now() / 3e5)); } catch(e) {} }
  async function loadSnow(){ try { const m = await EL.getJSON(DATA + "ptype.json?t=" + Math.floor(Date.now() / 3e5)); const im = new Image(); im.crossOrigin = "anonymous";
    im.onload = () => { try { // re-lay the plate carree mask onto the map's Mercator grid
      const P = proj(), [l0, t0] = P([m.lon0, m.lat0]), [r0, b0] = P([m.lon0 + m.w * m.d, m.lat0 - m.h * m.d]), sc = .75, W = Math.round((r0 - l0) * sc), H = Math.round((b0 - t0) * sc);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d");
      for (let py = 0; py < H; py++) { const lat = P.invert([l0, t0 + (py + .5) / sc])[1], sy = (m.lat0 - lat) / m.d; g.drawImage(im, 0, Math.max(0, Math.min(m.h - 1, sy)), m.w, 1, 0, py, W, 1); }
      X.snow = { cv, x0: l0, y0: t0, sc }; X.snowMeta = m; } catch(e) {} };
    im.src = DATA + "ptype.png?t=" + Math.floor(Date.now() / 3e5); } catch(e) {} }
  async function loadSpc(){ try { X.spc = await EL.getJSON(DATA + "spc_day1.geojson?t=" + Math.floor(Date.now() / 6e5)); } catch(e) {} }
  async function loadCa(){ try { X.caA = (await EL.getJSON(DATA + "ca_alerts.json?t=" + Math.floor(Date.now() / 6e5))).alerts || []; } catch(e) {}
    try { X.caC = (await EL.getJSON(DATA + "ca_cities.json?t=" + Math.floor(Date.now() / 6e5))).cities || []; } catch(e) {} }
  const WFIGS = "https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0/query";
  async function loadFires(){ try { const q = new URLSearchParams({ where:"IncidentTypeCategory='WF' AND IncidentSize>=100", outFields:"IncidentName,IncidentSize,PercentContained,POOState",
      orderByFields:"IncidentSize DESC", resultRecordCount:"60", outSR:"4326", f:"geojson" });
    const j = await EL.getJSON(WFIGS + "?" + q);
    X.fires = (j.features || []).filter(x => x.geometry).map(x => { const p = x.properties; return { name: String(p.IncidentName || "").trim(), acres: Math.round(+p.IncidentSize || 0),
      pct: p.PercentContained == null ? null : Math.round(+p.PercentContained), st: String(p.POOState || "").replace(/^US-/, ""), lon: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] }; });
    X.firesAt = new Date(); } catch(e) { X.firesErr = true; } }
  const every = (f, ms) => { setTimeout(f, 1500 + Math.random() * 2000); setInterval(f, ms); };
  every(loadWind, 30 * 60000); every(loadSnow, 5 * 60000); every(loadCa, 15 * 60000); every(loadWssi, 30 * 60000);   // no lightning, wildfires or thunderstorm risk on the winter desk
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
  function tiles(g, layer, z, view, stamp, load, alpha){ const s = 256 * Math.pow(2, 4 - z), n = Math.pow(2, z); let c = 0;
    const x0 = Math.max(0, Math.floor((view[0] + 512) / s)), x1 = Math.min(n - 1, Math.floor((view[2] + 512) / s)),
          y0 = Math.max(0, Math.floor((view[1] + 1280) / s)), y1 = Math.min(n - 1, Math.floor((view[3] + 1280) / s));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 48) return false;
    g.globalAlpha = alpha;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = [layer, z, x, y, stamp].join("/");
      const t = load ? tile(layer, z, x, y, stamp) : TC.get(key); if (t && t.complete && t.naturalWidth && !t.bad) { g.drawImage(t, x * s - 512, y * s - 1280, s, s); c++; } }
    g.globalAlpha = 1; return c; }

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
  function bounds(geos){ const P = proj(), path = d3.geoPath(P); let b = null;
    for (const ge of geos) { try { const q = path.bounds(ring(ge)); if (!isFinite(q[0][0])) continue;
      b = b ? [[Math.min(b[0][0], q[0][0]), Math.min(b[0][1], q[0][1])], [Math.max(b[1][0], q[1][0]), Math.max(b[1][1], q[1][1])]] : q; } catch(e) {} }
    return b; }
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
    "snow":"Snow total reported by a spotter, the public or a weather station, since the snow began.", "Ice reported":"Ice from freezing rain or sleet, reported to the National Weather Service.",
    "Blizzard reported":"Blizzard conditions reported to the National Weather Service.", "Snow squall reported":"A snow squall reported to the National Weather Service.",
    "Wind damage reported":"Trees, branches or power lines down from wind, reported to the National Weather Service." };
  async function loadLsr(){ try { const j = await EL.getJSON("https://iem.weather.im/geojson/lsr.geojson?hours=24");
      if (!(j.features || []).length) { setTimeout(loadLsr, 30000); return; }   // a whole day with no reports anywhere is an empty answer, not news: keep what we have, ask again
      LSR.list = (j.features || []).map(f => f.properties).filter(p => rtype(p.typetext) && isFinite(+p.lat) && isFinite(+p.lon))
        .map(p => ({ id: p.product_id + "|" + p.lat + "|" + p.lon + "|" + p.typetext, type: p.typetext, mag: p.magnitude, unit: p.unit, city: p.city, st: p.st || p.state,
          county: p.county, src: p.source, remark: p.remark || "", t: new Date(p.valid.endsWith("Z") ? p.valid : p.valid + "Z"), lat: +p.lat, lon: +p.lon }))
        .filter(r => !isNaN(r.t) && Date.now() - r.t < 24 * 3600e3 && WINTER_R.test(r.type));
      LSR.at = new Date(); } catch(e) {} }
  loadLsr(); setInterval(loadLsr, 4 * 60 * 1000);
  /* ---- Midwest and Great Lakes focus (Peter 12/22): on only while the National Weather Service has a winter storm, blizzard, ice storm or
     lake effect snow warning, or a winter storm watch, in these 12 states (the Census Bureau's Midwest). It drops out by itself when they end. ---- */
  const MW = new Set("IA IL IN KS MI MN MO ND NE OH SD WI".split(" ")), MW_LEAD = /^(Blizzard Warning|Ice Storm Warning|Winter Storm Warning|Lake Effect Snow Warning|Winter Storm Watch)$/;
  const inMW = w => w.ugc.some(z => MW.has(z.slice(0, 2)));
  const mwView = () => { const P = proj(), a = P([-103.5, 49.4]), b = P([-80.5, 36.6]); return { cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2, w: b[0] - a[0], h: b[1] - a[1] }; };
  // the largest forecast snow range and gust written in the alerts themselves ("snow accumulations between 6 and 15 inches", "gusting as high as 55 mph")
  function mwMax(l){ let sn = null, gu = null;
    for (const w of l) { for (const m of String(w.what).matchAll(/snow accumulations?(?: of)?(?: between)? (\d+) (?:and|to) (\d+) inches/gi)) if (!sn || +m[2] > sn.hi || (+m[2] === sn.hi && +m[1] > sn.lo)) sn = { lo: +m[1], hi: +m[2], w };
      for (const m of String(w.what).matchAll(/gust(?:s|ing)?(?: as high as| up to)? (?:(\d+) to )?(\d+) mph/gi)) if (!gu || +m[2] > gu.v) gu = { v: +m[2], w }; }
    return { sn, gu }; }
  const place1 = w => { const p = w.area.split(/;\s*/), st = (w.ugc.find(z => MW.has(z.slice(0, 2))) || "").slice(0, 2); return `${p[0].replace(/, [A-Z]{2}$/, "")}${p.length > 1 ? " area" : ""}, ${st}`; };
  /* Snow through Christmas Eve: the snowfall amounts in the National Weather Service forecast grid at each city, added up from now to midnight Central on Dec 24.
     A city with less than 0.1 inch shows its own NWS forecast words for Dec 24 instead. Not loaded or shown after Dec 24. */
  const EVE = { list:[], at:null, url:{} }, EVE_DAY = () => `${new Date().getUTCFullYear()}-12-24`, EVE_END = () => Date.parse(EVE_DAY() + "T06:00:00Z") + 864e5;
  const EVE_CITY = [["Minneapolis", 44.98, -93.27], ["Duluth", 46.79, -92.10], ["Marquette", 46.55, -87.40], ["Green Bay", 44.51, -88.01], ["Chicago", 41.88, -87.63], ["Grand Rapids", 42.96, -85.67],
    ["Detroit", 42.33, -83.05], ["Des Moines", 41.59, -93.62], ["Omaha", 41.26, -95.93], ["Kansas City", 39.10, -94.58], ["Indianapolis", 39.77, -86.16]];
  const eveTime = () => { const e = EVE_END(), n = Date.now(); return n < e && n > e - 7 * 864e5; };
  const eveOn = () => eveTime() && EVE.list.length > 0 && Date.now() - EVE.at < 4 * 36e5;
  function gridSum(vals, t0, t1){ let mm = 0;   // each value is an amount over its own period; a period that is partly outside counts by its share
    for (const v of vals || []) { const [s, d] = String(v.validTime).split("/"), m = /P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/.exec(d || ""), a = Date.parse(s), len = ((+(m && m[1]) || 0) * 24 + (+(m && m[2]) || 0)) * 36e5; if (!len || !(v.value > 0)) continue;
      mm += v.value * Math.max(0, Math.min(a + len, t1) - Math.max(a, t0)) / len; }
    return mm / 25.4; }
  const inTxt = v => v < 1 ? `${v.toFixed(1)} in` : `${(Math.round(v * 2) / 2)} in`;
  async function loadEve(){ if (!eveTime()) return; const day = EVE_DAY(), out = [];
    await Promise.all(EVE_CITY.map(async ([city, lat, lon]) => { try {
      const u = EVE.url[city] = EVE.url[city] || (await EL.getJSON(`https://api.weather.gov/points/${lat},${lon}`)).properties;
      const [gr, fc] = await Promise.all([EL.getJSON(u.forecastGridData), EL.getJSON(u.forecast)]);
      const sf = gr.properties.snowfallAmount, ps = fc.properties.periods.filter(p => String(p.startTime).startsWith(day)), p = ps.find(x => x.isDaytime) || ps[0]; if (!sf || !sf.values || !sf.values.length || !p) return;
      out.push({ city, lat, lon, temp: p.temperature, short: String(p.shortForecast).split(/ then /i)[0], snow: gridSum(sf.values, Date.now(), EVE_END()) }); } catch(e) {} }));
    if (out.length) { EVE.list = out; EVE.at = new Date(); } }
  every(loadEve, 60 * 60000);
  function mwStops(){ if (STALE()) return [];
    const all = HY.warn.filter(inMW), lead = all.filter(w => MW_LEAD.test(w.ev)); if (!lead.length) return [];
    const cnt = new Map(); for (const w of all) { const c = cnt.get(w.ev) || { n:0, c: w.t.c }; c.n++; cnt.set(w.ev, c); }
    const kinds = [...cnt].sort((a, b) => (PRI.indexOf(a[0]) + 99) % 99 - (PRI.indexOf(b[0]) + 99) % 99), top = kinds.find(k => MW_LEAD.test(k[0])), M = mwMax(lead);
    const sts = [...new Set(lead.flatMap(w => w.ugc.map(z => z.slice(0, 2))))].filter(z => MW.has(z)).sort();
    const eve0 = Date.parse(EVE_DAY() + "T06:00:00Z"), eve = Date.now() < eve0 + 864e5 ? all.filter(w => w.ends && w.ends > eve0 && (!w.onset || w.onset < eve0 + 864e5)).length : 0;   // Dec 24 in U.S. Central time
    const out = [{ kind:"midwest", col: top[1].c, label:"MIDWEST · RIGHT NOW", view: mwView(), ids: all.map(w => w.id), big: `Midwest: ${plural(top[1].n, top[0].toLowerCase())}`,
      title: plural(top[1].n, top[0]), place: sts.map(z => sts.length > 3 ? z : STATE[z]).join(", "),
      dots: kinds.filter(k => k[0] !== top[0]).slice(0, 1).map(([k, c]) => [c.c, plural(c.n, k.toLowerCase())])
        .concat(eve ? [["#ffd23f", `${eve} of ${all.length} run into Christmas Eve`]] : [])
        .concat(M.sn ? [["#ffffff", `Most snow forecast: ${M.sn.lo} to ${M.sn.hi} inches`]] : []).concat(M.gu ? [["#cfe6ff", `Top gust forecast: ${M.gu.v} mph`]] : []),
      means: M.sn ? `Most snow: ${place1(M.sn.w)}` : "", src:"National Weather Service · api.weather.gov" }];
    if (eveOn()) { const l = EVE.list.slice().sort((a, b) => b.snow - a.snow), sn = l.filter(c => c.snow >= .1);
      if (sn.length) out.push({ kind:"eve", col:"#ffd23f", label:"NOW THROUGH CHRISTMAS EVE", view: mwView(), eve: l,
        title: `${sn[0].city}: about ${inTxt(sn[0].snow).replace(/ in$/, sn[0].snow === 1 ? " inch" : " inches")} of snow forecast`, place: `Snow in the forecast for ${sn.length} of ${l.length} Midwest cities`,
        rows: sn.slice(1, 4).map(c => [c.city, `about ${inTxt(c.snow)}`]), means:"", src:`NWS forecast · ${hm2(EVE.at)}` }); }
    return out; }
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const SEEN = new Set();
  function stops(){
    const out = [], P = proj(), radar = R.at ? `${EL.fmtTime(R.at)} ${zone(R.at)}` : "loading";
    const snowAir = OBS.list.filter(o => /snow|sleet|ice pellets|freezing/i.test(o.d)), tot = totals();
    // 1. the whole country: how many winter warnings, watches and advisories, of which kinds
    const cnt = {}; for (const w of HY.warn) cnt[w.t.k] = (cnt[w.t.k] || 0) + 1;
    out.push({ kind:"us", col: COL.us, label:"U.S. WINTER WEATHER RIGHT NOW", view: usView(),
      title: STALE() ? "Alert updates delayed" : HY.warn.length ? `${plural(HY.warn.length, "winter alert")} in effect` : "No winter warnings or advisories in effect",
      place: STALE() ? `The National Weather Service feed has not refreshed since ${HY.at.warn ? hm2(HY.at.warn) : "this page opened"} · official warnings: weather.gov/alerts`
        : `Warnings, watches and advisories from the National Weather Service, live · updated ${hm2(HY.at.warn)}`,
      dots: W_TYPES.filter(t => cnt[t.k]).map(t => [t.c, `${plural(cnt[t.k], t.n.toLowerCase())}`])
        .concat(OBS.ok ? [["#ffffff", `Snow or ice at ${snowAir.length} of ${OBS.ok} major airports`]] : []),
      means: "Warnings mean the danger is happening or about to happen. Follow your local National Weather Service office and officials.",
      src:"National Weather Service · NEXRAD radar " + radar });
    // 2. the biggest snow totals reported in the past 24 hours
    if (tot.length) { const top = tot.slice(0, 8), l48 = top.filter(r => r.lat < 50 && r.lat > 24 && r.lon > -126), fr = (l48.length ? l48 : top).slice(0, 6), pts = fr.map(r => P([r.lon, r.lat])),
        b = [[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]];
      out.push({ kind:"totals", col:"#ffffff", label:"SNOW TOTALS · PAST 24 HOURS", view: box(b, 70), totals: fr, ids: top.map(r => r.id),
        title: `${inch(top[0].mag)} near ${top[0].city}, ${STATE[top[0].st] || top[0].st}`, place: `The biggest of ${plural(tot.length, "snow report")} in the past 24 hours`,
        rows: top.slice(1, 3).map(r => [`${r.city}, ${r.st}`, inch(r.mag)]),
        means: "Preliminary reports to the NWS.",
        src:"NWS local storm reports via Iowa Environmental Mesonet" }); }
    // 3. each winter alert, grouped by kind and state, most serious first; its expected amounts and travel impacts are the National Weather Service's own words
    const grp = new Map();
    for (const w of HY.warn) { const key = w.ev + "|" + stateOf(w); if (!grp.has(key)) grp.set(key, []); grp.get(key).push(w); }
    const gl = [...grp.values()].map(l => ({ l, ev: l[0].ev, st: stateOf(l[0]), b: bounds(l.flatMap(geosOf)) })).filter(x => x.b)
      .sort((a, b) => (PRI.indexOf(a.ev) + 99) % 99 - (PRI.indexOf(b.ev) + 99) % 99 || MW.has(b.st) - MW.has(a.st) || b.l.length - a.l.length);
    const per = {}, pick = [];
    for (const x of gl) { if ((per[x.ev] = (per[x.ev] || 0) + 1) > (/Advisory/.test(x.ev) ? 2 : 4)) continue; pick.push(x); if (pick.length >= 8) break; }
    for (const x of pick) { const areas = [...new Set(x.l.flatMap(w => w.area.split(/;\s*/)).map(a => a.replace(/, [A-Z]{2}$/, "")).filter(Boolean))];
      const sname = STATE[x.st] || x.st, EI = endInfo(x.l), latest = x.l.slice().sort((a, b) => (b.sent || 0) - (a.sent || 0))[0];
      const what = x.l.map(w => w.what).filter(Boolean).sort((a, b) => b.length - a.length)[0], imp = latest.impacts || x.l.map(w => w.impacts).find(Boolean);
      out.push({ kind:"warn", col: x.l[0].t.c, label: x.ev.toUpperCase(), view: box(x.b, 30), ids: x.l.map(w => w.id), warn: x.l,
        title: x.l.length > 1 ? `${x.l.length} ${pl(x.ev)}` : x.ev, place: (areas.length > 4 ? areas.slice(0, 4).join(", ") + ` and ${areas.length - 4} more` : areas.join(", ")) + (sname ? ` · ${sname}` : ""),
        sent: latest.sent,
        // the end time goes on the label line, so the card has room for the forecaster's own words: what is expected, and what it does to travel
        until: (l => l ? `UNTIL ${tfmt(l).toUpperCase()}${EI.vary ? " (LATEST)" : ""}` : "")(x.l.map(w => w.ends).filter(Boolean).sort((a, b) => b - a)[0]), onePlace: true,
        rows: (what ? [["Expected (NWS)", what]] : []).concat(imp ? [["Travel and impacts (NWS)", imp]] : []).concat([["In effect until", EI.until]]),
        means: what && imp ? "" : (MEANS[x.ev] || ""), src:"National Weather Service · api.weather.gov" });
      const last = out[out.length - 1]; last.fresh = last.sent && Date.now() - last.sent < 20 * 60000; if (last.fresh) last.label = "JUST ISSUED · " + last.label;
    }
    // 3b. storm reports: the newest blizzard, ice and squall reports and the biggest snow, mixed in with the alerts
    const seenCity = new Set(), reps = LSR.list.slice().sort((a, b) => rweight(b) - rweight(a)).filter(r => { const k = r.city + r.st; if (seenCity.has(k)) return false; seenCity.add(k); return true; }).filter(r => r !== tot[0]).slice(0, 3);
    const rstops = reps.map(r => { const [x, y] = P([r.lon, r.lat]), ty = rtype(r.type), title = rtitle(r);
      return { kind:"report", col: ty[2], label: (Date.now() - r.t < 20 * 60000 ? "JUST REPORTED · " : "WINTER REPORT · ") + ago(r.t).toUpperCase(), view: { cx: x, cy: y, w: 190, h: 118 }, rep: r,
        title, place: `${r.city}, ${STATE[r.st] || r.st}`, fresh: Date.now() - r.t < 20 * 60000, ids: [r.id],
        rows: [["Reported", `${EL.fmtTime(r.t)} ${zone(r.t)} · ${ago(r.t)}`], ["Reported by", r.src || "n/a"]].concat(/[a-z]{3}/i.test(r.remark) ? [["Note", r.remark.replace(/\s+/g, " ").slice(0, 60)]] : []),
        means: RMEANS[ty[1]] || "Reported to the National Weather Service. Reports are preliminary.", src:"NWS local storm reports via Iowa Environmental Mesonet" }; });
    { const w = out.splice(2); let i = 0, j = 0; while (i < w.length || j < rstops.length) { if (i < w.length) out.push(w[i++]); if (j < rstops.length) out.push(rstops[j++]); } }
    // 4. what the next 3 days could do to daily life and travel: the WPC Winter Storm Severity Index
    if (WS.cv) out.push({ kind:"wssi", col:"#f7992f", label:"WINTER IMPACTS · NEXT 3 DAYS", view: usView(), title:"Where winter weather could disrupt travel",
      place:"NOAA Winter Storm Severity Index · highest level, days 1 to 3", dots: WSSI_LEV.slice(1).reverse(),
      means:"", src:"NOAA WPC Winter Storm Severity Index · wpc.ncep.noaa.gov/wwd/wssi" });
    // 5. airports reporting snow or ice right now
    if (snowAir.length) out.push({ kind:"air", col:"#ffffff", label:"SNOW AND ICE RIGHT NOW", view: usView(), air: snowAir, title: `Snow or ice at ${snowAir.length} of ${OBS.ok} airports`,
      place: "Latest reports from major U.S. airports", rows: snowAir.slice(0, 3).map(o => [o.city, o.d]), means: "", src:"National Weather Service airport observations" });
    out.splice(1, 0, ...mwStops());   // the Midwest, while it has winter storm warnings
    out.push(out[0]);   // and back to the whole country
    out[0].dots = out[0].dots.concat(LSR.at ? [["#cfe6ff", `${plural(LSR.list.length, "snow, ice or blizzard report")} in the past 24 hours`]] : []);
    return out; }

  /* ---- the card on the right (the same design as Earth Watch) ---- */
  function wrap(g, text, maxW){ const words = String(text).split(" "), lines = []; let l = ""; for (const w of words) { const t = l ? l + " " + w : w; if (g.measureText(t).width > maxW && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); return lines; }
  const PW = 350, PL = 24, PR = 1920 - 24 - 350, PT = 192, PB = 938;   // the two slim side panels
  function panel(g, x, y, w, h){ g.fillStyle = "rgba(5,9,17,.8)"; g.strokeStyle = "rgba(255,255,255,.12)"; g.lineWidth = 1.2; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 12) : g.rect(x, y, w, h); g.fill(); g.stroke(); }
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
  function spcTop(){ const f = (X.spc && X.spc.features) || []; if (!f.length) return null; const ord = ["TSTM", "MRGL", "SLGT", "ENH", "MDT", "HIGH"];
    return f.slice().sort((a, b) => ord.indexOf(b.properties.LABEL) - ord.indexOf(a.properties.LABEL))[0].properties; }
  function leftPanel(g, st){ const x = PL + 20, w = PW - 40; let y = PT + 30; panel(g, PL, PT, PW, PB - PT); g.textAlign = "left";
    const G = warnGroups(); head(g, "WINTER ALERTS IN EFFECT · U.S.", x, y);
    if (HY.at.warn) { g.font = `500 14px ${FONT}`; g.fillStyle = STALE() ? "#ffb14a" : "rgba(180,195,225,.75)"; g.fillText(`NWS feed updated ${hm2(HY.at.warn)}`, x, y + 20); y += 20; }
    y += 12;
    if (STALE()) { g.font = `700 18px ${FONT}`; g.fillStyle = "#ffb14a"; g.fillText("Updates delayed", x, y + 22); g.font = `500 15px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("Official warnings: weather.gov/alerts", x, y + 44); y += 56; }
    else if (!G.us.length) { g.font = `600 19px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("No winter alerts right now", x, y + 22); y += 34; }
    for (const r of G.us.slice(0, 7)) { y += 30; g.fillStyle = r.c; g.fillRect(x, y - 15, 12, 18); g.font = `700 20px ${FONT}`; g.fillStyle = "#fff";
      g.fillText(fit(g, r.ev, w - 70), x + 22, y); g.textAlign = "right"; g.fillText(String(r.n), x + w, y); g.textAlign = "left";
      g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.85)"; y += 22; g.fillText(fit(g, [...r.st].sort().join(", "), w - 22), x + 22, y); }
    if (G.us.length > 7) { y += 24; g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.8)"; g.fillText(`and ${G.us.length - 7} more types`, x + 22, y); }
    if (G.ca.length) { y += 40; head(g, "WARNINGS IN EFFECT · CANADA", x, y); y += 12;
      for (const r of G.ca.slice(0, 4)) { if (y + 60 > PB - 150) break; y += 28; g.fillStyle = r.c; g.fillRect(x, y - 15, 12, 18); g.font = `700 19px ${FONT}`; g.fillStyle = "#fff";
        g.fillText(fit(g, r.ev.replace(/ Warning$/i, ""), w - 70), x + 22, y); g.textAlign = "right"; g.fillText(String(r.n), x + w, y); g.textAlign = "left";
        g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.85)"; y += 21; g.fillText(fit(g, [...r.st].sort().join(", "), w - 22), x + 22, y); } }
    // the coldest big cities right now (NWS airports and Environment Canada)
    const ct = coldList(); if (ct.length && y + 150 < PB - 200) { y += 40; head(g, "COLDEST BIG CITIES NOW · NWS + ENV. CANADA", x, y); y += 4;
      for (const [n, f] of ct.slice(0, 3)) { y += 26; g.font = `700 18px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, n, w - 70), x, y); g.textAlign = "right"; g.fillStyle = tcol(f); g.fillText(`${f}°F`, x + w, y); g.textAlign = "left"; } }
    // the key: only what is on the map now
    const on = {}; for (const w of HY.warn) on[w.t.k] = 1;
    const rows = st && st.kind === "wssi" ? WSSI_LEV.map(([c, n]) => [c, "WSSI · " + n.split(":")[0]]) : [["#7fe07f", "Radar: rain (NWS NEXRAD)"]].concat(X.snowMeta && X.snowMeta.snow_pixels ? [["#e8f2ff", "Radar: snow (NOAA MRMS)"]] : [])
      .concat(LSR.list.length ? [["#ffffff", "Snow or ice report (rings: past hour)"]] : [])
      .concat(X.wind ? [["rgba(255,255,255,.75)", "Wind, 10 m (NOAA GFS)"]] : []);
    let ky = PB - 18 - rows.length * 25; head(g, "MAP KEY", x, ky - 8); g.font = `500 16px ${FONT}`;
    rows.forEach(([c, n], i) => { const yy = ky + 18 + i * 25; g.fillStyle = c; g.fillRect(x, yy - 12, 16, 12); g.fillStyle = "rgba(235,242,255,.92)"; g.fillText(n, x + 26, yy); }); }
  /* the storm color code, the same as in our Shorts: blue = winter storm watch, pink = winter storm warning (the NWS map colours, brightened).
     Shown only while one of the two is on the map. Words follow the NWS definitions of a watch and a warning */
  function codeBar(g, x0, x1, yb, kinds){ const L = [["wsa", "WINTER STORM WATCH", "possible"], ["wsw", "WINTER STORM WARNING", "expected or now"]].filter(q => kinds.has(q[0])); if (!L.length) return;
    const H0 = 40, gap = 10, w = (x1 - x0 - gap) / 2, y = yb - H0; g.textAlign = "left";
    let fz = 19; const tw = ([, a, b]) => { g.font = `800 ${fz}px ${FONT}`; const p = g.measureText(a + " ").width; g.font = `600 ${fz}px ${FONT}`; return p + g.measureText(b).width; }; while (L.some(q => tw(q) > w - 62) && --fz > 12);
    L.forEach(([k, a, b], i) => { const c = W_TYPES.find(t => t.k === k).c, x = x0 + i * (w + gap); g.fillStyle = "rgba(5,9,17,.9)"; g.beginPath(); g.roundRect(x, y, w, H0, 10); g.fill(); g.strokeStyle = c; g.lineWidth = 2; g.stroke();
      g.fillStyle = c; g.beginPath(); g.roundRect(x + 10, y + 9, 30, H0 - 18, 5); g.fill();
      g.font = `800 ${fz}px ${FONT}`; g.fillStyle = c; g.fillText(a, x + 50, y + 27); const ax = g.measureText(a + " ").width; g.font = `600 ${fz}px ${FONT}`; g.fillStyle = "#fff"; g.fillText(b, x + 50 + ax, y + 27); }); }
  function rightPanel(g, st, next, frac){ const x = PR + 20, w = PW - 40; let y = PT + 30; panel(g, PR, PT, PW, PB - PT); g.textAlign = "left";
    // clocks
    const d = new Date(); head(g, "TIME ZONES", x, y); y += 8;
    TZS.forEach(([n, z], i) => { const cx = x + (i % 3) * (w / 3), cy = y + 26 + Math.floor(i / 3) * 50; g.font = `800 19px ${FONT}`; g.fillStyle = "#fff"; g.fillText(clock(z, d), cx, cy);
      g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText(n.toUpperCase(), cx, cy + 17); });
    if (false) { const EW = ELWATCH, cx = x + 2 * (w / 3), cy = y + 76;   // preview pages only (they load engine/watching.js): watching now + most in the past 24 h
      if (EW.now > 0) { g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(EW.now), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING NOW", cx, cy + 17); }
      if (EW.most > 0) { g.font = `600 13px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(`MOST, PAST 24 H: ${EW.most}`, cx, EW.now > 0 ? cy + 34 : cy + 17); } }
    else if (X.watch) { const cx = x + 2 * (w / 3), cy = y + 76; g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(X.watch.n), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING LIVE", cx, cy + 17); }
    y += 128;
    // the stop the camera is on
    g.fillStyle = st.col; g.fillRect(PR, y - 22, 6, 300); g.font = `800 15px ${FONT}`; g.fillStyle = st.col; g.fillText(fit(g, st.until ? (st.fresh ? "JUST ISSUED · " : "") + st.until : st.label, w), x, y);
    let fs = 30; g.font = `800 ${fs}px ${FONT}`; let tl = wrap(g, st.title, w); while (tl.length > 2 && fs > 22) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; tl = wrap(g, st.title, w); }
    g.fillStyle = "#fff"; y += 36; for (const l of tl.slice(0, 2)) { g.fillText(l, x, y); y += fs + 4; }
    g.font = `600 18px ${FONT}`; g.fillStyle = "rgba(230,238,255,.92)"; for (const l of wrap(g, st.place, w).slice(0, st.onePlace ? 1 : 2)) { g.fillText(st.onePlace ? fit(g, st.place, w) : l, x, y); y += 24; }
    y += 6;
    if (st.dots) { for (const [c, t] of st.dots.slice(0, 4)) { g.fillStyle = c; g.beginPath(); g.arc(x + 7, y - 6, 6, 0, 7); g.fill(); g.font = `600 17px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(fit(g, t, w - 22), x + 22, y); y += 26; } }
    else for (const [k, v] of (st.rows || []).slice(0, (st.means ? 2 : 3) + ((st.rows || []).some(r => r[0] === "Ends by area") ? 1 : 0))) { if (y > PT + 128 + 310 - 50) break; g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 19px ${FONT}`; g.fillStyle = "#fff";
      if (k === "Ends by area" || k === "Expected (NWS)" || k === "Travel and impacts (NWS)" || (k === "In effect until" && g.measureText(v).width > w)) { g.font = `600 16px ${FONT}`; const ls = /\(NWS\)$/.test(k) ? wrap(g, v, w) : wrapT(g, v, w), nl = k === "Ends by area" ? 1 : 2; ls.slice(0, nl).forEach((l, i) => g.fillText(i === nl - 1 && ls.length > nl ? fit(g, l + " · …", w) : l, x, y + 21 + i * 20)); y += 26 + Math.min(nl, ls.length) * 20; }
      else { g.fillText(fit(g, v, w), x, y + 22); y += 46; } }
    const by = PT + 128 + 310;
    if (st.means) { g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(220,230,250,.85)"; for (const l of wrap(g, st.means, w)) { if (y + 21 > by - 12) break; y += 21; g.fillText(l, x, y); } } g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, by, w, 3); g.fillStyle = st.col; g.fillRect(x, by, w * Math.min(1, frac), 3);
    g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText(fit(g, "Source: " + st.src, w), x, by + 22); if (next) g.fillText(fit(g, "Next: " + next.title, w), x, by + 42);
    // the biggest snow totals of the past 24 hours, always on screen
    y = by + 84; head(g, "BIGGEST SNOW TOTALS · PAST 24 H", x, y, "#cfe6ff"); const tl2 = totals();
    if (!tl2.length) { g.font = `600 17px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText(LSR.at ? "No snow totals reported" : "Loading", x, y + 26); }
    else for (const r of tl2.slice(0, 7)) { y += 27; if (y > PB - 14) break; g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, `${r.city}, ${r.st}`, w - 80), x, y);
      g.textAlign = "right"; g.fillStyle = "#cfe6ff"; g.fillText(`${+r.mag}"`, x + w, y); g.textAlign = "left"; }
    if (tl2.length && y + 24 < PB) { g.font = `500 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText("NWS storm reports · preliminary", x, y + 22); } }
  function coldList(){ return OBS.list.filter(o => o.temp != null).map(o => [o.city, F(o.temp)]).concat(X.caC.filter(c => c.t != null).map(c => [c.name, F(c.t)])).sort((a, b) => a[1] - b[1]); }
  // replays (content daemon): in ?stream, log each stop the desk zooms to, so the 12-hour replay is titled after its biggest
  // event and gets a chapter time for each. Console only; nothing is shown or sent from the page.
  const MARK_ON = new URLSearchParams(location.search).has("stream");
  function deskMark(kind, title, id, score){ if (!MARK_ON || !title) return;
    try { console.log("EL_MARK " + JSON.stringify({ at: new Date().toISOString(), station: (window.EL && EL.cfg && EL.cfg.id) || "", kind, title: String(title).slice(0, 140), id: id || "", desk: 1, score: score || 0 })); } catch(e) {} }
  /* ---- the view ---- */
  const MOVE = 2400, HOLD = 15000, HOLD_US = 30000, DW = MOVE + HOLD, AREA = [400, 190, 1540, 935];   // the camera frames the map between the two slim side panels
  const ez = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const S = { list:[], i:-1, t0:0, from:null, to:null, cur:null };
  setInterval(() => { if (S.on && Date.now() - S.on > 1500) { S.on = 0; document.body.classList.remove("globeOn"); } }, 500);
  function nextStop(){ const list = stops();
    // Peter 12/18: open on the full map, and come back to it after every two zoom-ins; the full map holds 30 s, a zoom 15 s (Peter 12/18 11:13 PM: "hold it for 15 seconds")
    let st;
    const want = !S.wanted && new URLSearchParams(location.search).get("stop"), w0 = want && list.find(s => s.kind === want);   // ?stop=wssi|totals|warn|report goes there as soon as it is ready (for checking)
    const mw = list.find(s => s.kind === "midwest"), home = s => s.kind === "us" || s.kind === "midwest";
    if (w0) { st = w0; S.zooms = 1; S.wanted = true; }
    else if (S.to && S.to.kind === "us" && mw) { st = mw; S.zooms = 0; }   // the full map, then the Midwest, then two zoom-ins
    else if (!S.to || (!home(S.to) && S.zooms >= 2)) { st = list[0]; S.zooms = 0; }
    else { const fresh = list.find(s => (s.tor || s.fresh) && s.ids && s.ids.some(id => !SEEN.has(id)));   // a new tornado warning, or anything issued or reported in the past 20 minutes, goes to the front
      if (fresh) st = fresh; else { S.list = list; do { S.i = (S.i + 1) % list.length; } while (home(list[S.i]) && list.some(s => !home(s))); st = list[S.i]; }
      S.zooms = (S.zooms || 0) + 1; }
    if (st.ids) st.ids.forEach(id => SEEN.add(id));
    try { const SC = { "Tornado Warning": 60, "Hurricane Warning": 80, "Blizzard Warning": 45, "Ice Storm Warning": 45, "Flash Flood Warning": 40, "Severe Thunderstorm Warning": 35, "Winter Storm Warning": 35 };
      if (st.kind === "totals") deskMark("Snow totals", `${st.title}`, st.ids && st.ids[0], 40);
      else if (st.kind === "warn") { const ev = st.warn[0].ev || (st.title || "").replace(/^\d+ /, "").replace(/s$/, ""), n = st.warn.length, place = String(st.place || "").split(" · ").pop();
        deskMark("Weather warning", `${n > 1 ? n + " " + ev + "s" : ev}, ${place}`, st.ids && st.ids[0], Math.min(90, (SC[ev] || 25) + 3 * (n - 1))); }
      else if (st.kind === "midwest") deskMark("Weather warning", `${st.title}, Midwest`, "midwest", 88);
      else if (st.kind === "report") deskMark("Storm report", `${st.title}, ${st.place}`, st.ids && st.ids[0], 30);
      else if (st.kind === "trop") deskMark("Tropical cyclone", st.title, "", 60);
      else if (st.kind === "river") deskMark("Rivers", st.title, "", 25);
    } catch(e) {}
    S.hold = st.kind === "us" || st.kind === "air" || st.kind === "wssi" || st.kind === "totals" || st.kind === "midwest" || st.kind === "eve" ? HOLD_US : HOLD;
    S.from = S.cur || st.view; S.to = st; S.t0 = performance.now(); S.next = st.kind === "us" && mw ? mw : !home(st) && S.zooms >= 2 ? list[0] : list.slice((S.i || 0) + 1).concat(list).find(s => !home(s) && s !== st) || list[0]; }
  function draw(g, W, H, tt){
    if (document.body.classList.contains("wcOn") && S.to) { S.on = Date.now(); return; }   // the White Christmas segment covers the map (whitexmas.js)
    if (!R.states || !HY.at.warn) return false; pruneEnded();   // wait for the map and the warnings
    loadBase(); mixBase(); S.on = Date.now(); document.body.classList.add("globeOn");
    const ms = performance.now(); if (!S.to || ms - S.t0 > MOVE + S.hold) nextStop(); document.body.classList.toggle("eveMap", S.to.kind === "eve");
    const st = S.to, t = ms - S.t0, e = ez(t / MOVE), moving = t < MOVE, a = S.from, b = st.view;
    // zoom out and in along the way when the two places are far apart, like a camera
    const far = Math.hypot(b.cx - a.cx, b.cy - a.cy) > Math.max(a.w, b.w) * .7, lift = far ? Math.sin(Math.PI * e) * .6 : 0;
    const vw = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e) * (1 + lift), vh = Math.exp(Math.log(a.h) + (Math.log(b.h) - Math.log(a.h)) * e) * (1 + lift);
    const cur = { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, w: vw, h: vh }; S.cur = cur;
    const k = Math.min((AREA[2] - AREA[0]) / cur.w, (AREA[3] - AREA[1]) / cur.h), ox = (AREA[0] + AREA[2]) / 2 - cur.cx * k, oy = (AREA[1] + AREA[3]) / 2 - cur.cy * k;
    S.ox = ox; S.oy = oy; S.k = k;
    const view = [(-ox) / k, (-oy) / k, (W - ox) / k, (H - oy) / k], P = proj(), stamp = Math.floor(Date.now() / 300000);
    g.fillStyle = "#03060c"; g.fillRect(0, 0, W, H);
    g.save(); try { g.translate(ox, oy); g.scale(k, k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      if (B.cv) g.drawImage(B.cv, B.x0, B.y0, B.cv.width / B.sc, B.cv.height / B.sc);
      const path = d3.geoPath(P, g);
      if (!B.cv && R.nation) { g.beginPath(); path(R.nation); g.fillStyle = "#0e1d33"; g.fill(); }
      const z = Math.max(4, Math.min(8, Math.floor(4 + Math.log2(k) + .35)));
      // SPC thunderstorm outlook areas, faint, under everything else
      if (X.spc) for (const f of X.spc.features || []) { g.beginPath(); path(ring(f.geometry)); g.fillStyle = (f.properties.fill || "#c1e9c1") + "22"; g.fill(); g.setLineDash([8 / k, 6 / k]); g.strokeStyle = f.properties.stroke || "#5b5"; g.lineWidth = 1.6 / k; g.globalAlpha = .8; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      // radar, drawn on its own layer so the snow areas (NOAA MRMS precipitation type) can be coloured white-blue
      const rg = RL.g; rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, W, H); rg.setTransform(k, 0, 0, k, ox, oy); rg.imageSmoothingEnabled = true;
      if (z <= 5) { rg.globalAlpha = .9; for (const tl of R.tiles) if (tl.im.complete && tl.im.naturalWidth && !tl.im.bad) rg.drawImage(tl.im, (tl.x - 2) * 256, (tl.y - 5) * 256); rg.globalAlpha = 1; }   // the coarse country-wide radar looks blocky up close
      if (z > 4) tiles(rg, "r", z, view, stamp, !moving, z >= 7 ? .7 : .88);   // up close the radar is see-through, so the ground and the roads show
      if (X.snow) { rg.globalCompositeOperation = "source-atop"; rg.globalAlpha = .82; rg.drawImage(X.snow.cv, X.snow.x0, X.snow.y0, X.snow.cv.width / X.snow.sc, X.snow.cv.height / X.snow.sc);
        rg.fillStyle = "rgba(120,170,255,.25)"; rg.globalAlpha = 1; rg.globalCompositeOperation = "source-over"; }
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(RL.cv, 0, 0); g.restore();
      if (z >= 6) tiles(g, "c", Math.min(z, 7), view, 0, !moving, .45);
      if (st.kind === "wssi" && WS.cv) { const [a0, b0] = WSSI_BOX.map(q => P(q)); g.globalAlpha = .7 * Math.min(1, e * 1.5); g.drawImage(WS.cv, a0[0], a0[1], b0[0] - a0[0], b0[1] - a0[1]); g.globalAlpha = 1; }
      if (R.states) { g.beginPath(); path(R.states); g.strokeStyle = "rgba(220,230,250,.45)"; g.lineWidth = 1.1 / k; g.stroke(); }
      // every warning; the one on the card drawn brighter
      const focus = new Set(st.ids || []), pulse = .55 + .35 * Math.sin(ms / 260);
      for (const w of HY.warn) { const f = focus.has(w.id); for (const ge of geosOf(w)) { g.beginPath(); path(ring(ge));
        g.fillStyle = w.t.c + (w.t.code ? (f ? "78" : st.kind === "warn" ? "30" : "66") : f ? "55" : st.kind === "warn" ? "1e" : "38"); g.fill(); g.strokeStyle = w.t.c;
        if (w.t.code) { g.lineJoin = "round"; const lo = st.kind === "warn" && !f; g.globalAlpha = lo ? .1 : .28; g.lineWidth = 9 / k; g.stroke(); g.globalAlpha = lo ? .5 : 1; g.lineWidth = (f ? 3 : 1.8) / k; g.stroke(); g.globalAlpha = 1; continue; }   // blue watch, pink warning: a soft glow and a bright edge
        g.globalAlpha = f ? (w.t.k === "tor" ? pulse + .1 : 1) : st.kind === "warn" ? .45 : .85;
        g.lineWidth = (f ? 3 : 1.6) / k; g.stroke(); g.globalAlpha = 1; } }
      for (const c of HY.storms) { for (const f of HY.cone[c.id] || []) if (f.geometry) { g.beginPath(); path(ring(f.geometry)); g.fillStyle = "rgba(255,255,255,.1)"; g.fill(); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1.5 / k; g.stroke(); }
        for (const f of HY.track[c.id] || []) if (f.geometry) { g.beginPath(); path(f.geometry); g.setLineDash([6 / k, 6 / k]); g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2 / k; g.stroke(); g.setLineDash([]); } }
      if (R.nation) { g.beginPath(); path(R.nation); g.strokeStyle = "rgba(220,230,250,.6)"; g.lineWidth = 1.4 / k; g.stroke(); }
      // Environment Canada warnings, coloured by kind
      for (const a of caWarn()) if (a.geom) { g.beginPath(); path(ring(a.geom)); const c = caCol(a.ev); g.fillStyle = c + "33"; g.fill(); g.strokeStyle = c; g.globalAlpha = .8; g.lineWidth = 1.4 / k; g.stroke(); g.globalAlpha = 1; }
    } finally { g.restore(); g.setLineDash([]); g.globalAlpha = 1; }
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
      g.font = `800 26px ${FONT}`; g.textAlign = "left"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const s2 = `${st.title} · ${st.rep.city}`, tw = g.measureText(s2).width, tx = x + 26 + tw > PR - 12 ? x - 26 - tw : x + 26; g.strokeText(s2, tx, y - 22); g.fillStyle = "#fff"; g.fillText(s2, tx, y - 22); }
    if (st.totals && !moving) { g.font = `800 20px ${FONT}`; g.textAlign = "left"; const bx = [];
      for (const r of st.totals) { const [x, y] = at(r.lon, r.lat); if (x < PL + PW || x > PR) continue; const s2 = `${+r.mag}" ${r.city}`, tw = g.measureText(s2).width;
        g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = "#fff"; g.fill(); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 1.5; g.stroke();
        let ty = y + 7; while (bx.some(q => Math.abs(q[1] - ty) < 24 && x + 12 < q[0] + q[2] && x + 12 + tw > q[0])) ty += 24; bx.push([x + 12, ty, tw]);
        g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; g.strokeText(s2, x + 12, ty); g.fillStyle = "#fff"; g.fillText(s2, x + 12, ty); } }
    // Christmas Eve: each city with its forecast snow, or its sky and temperature when no snow amount is forecast
    if (st.eve && !moving) { g.textAlign = "left"; g.lineJoin = "round"; const bx = [];
      for (const c of st.eve) { const [x, y] = at(c.lon, c.lat); if (x < PL + PW || x > PR) continue; const a = c.city, wet = c.snow >= .1, b2 = wet ? `${inTxt(c.snow)} snow` : `Dec 24: ${c.temp}°F`;
        g.font = `800 22px ${FONT}`; const tw = Math.max(g.measureText(a).width, g.measureText(b2).width); let tx = x + 13, ty = y + 2; if (tx + tw > PR - 10) tx = x - 13 - tw;
        while (bx.some(q => Math.abs(q[1] - ty) < 50 && tx < q[0] + q[2] + 8 && tx + tw + 8 > q[0])) ty += 12; bx.push([tx, ty, tw]);
        g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = wet ? "#fff" : "#ffd23f"; g.fill(); g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 1.5; g.stroke();
        g.lineWidth = 6; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(a, tx, ty); g.fillStyle = "#fff"; g.fillText(a, tx, ty); g.strokeText(b2, tx, ty + 24); g.fillStyle = wet ? "#9fd8ff" : "#ffe6a8"; g.fillText(b2, tx, ty + 24); } }
    if ((st.kind === "midwest" || st.kind === "eve") && !moving) { const s2 = st.kind === "eve" ? "Snow forecast through Christmas Eve" : st.big, x = (AREA[0] + AREA[2]) / 2;
      let fs = 36; g.font = `800 ${fs}px ${FONT}`; while (g.measureText(s2).width > 1080 && fs > 22) g.font = `800 ${--fs}px ${FONT}`; const tw = g.measureText(s2).width;
      g.fillStyle = "rgba(5,9,17,.84)"; g.fillRect(x - tw / 2 - 22, 200, tw + 44, 54); g.fillStyle = st.col; g.fillRect(x - tw / 2 - 22, 200, 7, 54); g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(s2, x, 239); g.textAlign = "left"; }
    g.font = `700 19px ${FONT}`; g.textAlign = "left";
    if (st.air) for (const o of st.air) { const [x, y] = at(o.lon, o.lat); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = /snow|sleet|ice|freezing/i.test(o.d) ? "#ffffff" : COL.air; g.fill();
      g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); const s = `${o.city}: ${o.d.toLowerCase()}`;
      g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(s, x + 12, y + 6); g.fillStyle = "#fff"; g.fillText(s, x + 12, y + 6); }
    // the label over the warning on the card
    if (st.kind === "warn" && !moving) { const [x, y] = [(AREA[0] + AREA[2]) / 2, (AREA[1] + AREA[3]) / 2 - b.h * k / 1.5 / 2 - 18], s = st.place.split(" · ").pop() + " · " + st.label.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      g.font = `800 26px ${FONT}`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const yy = Math.max(AREA[1] + 20, y); g.strokeText(s, x, yy); g.fillStyle = "#fff"; g.fillText(s, x, yy); g.textAlign = "left"; }
    // wildfires (NIFC, 100+ acres)
    for (const f of X.fires) { const [x, y] = at(f.lon, f.lat); if (x < 0 || x > W || y < 0 || y > H) continue; const r = 4 + Math.min(10, Math.sqrt(f.acres) / 25);
      g.beginPath(); g.moveTo(x, y - r * 1.5); g.quadraticCurveTo(x + r, y, x, y + r * .7); g.quadraticCurveTo(x - r, y, x, y - r * 1.5); g.fillStyle = "#ff7a2a"; g.fill(); g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1; g.stroke(); }
    // lightning (GOES GLM): a spark per flash, brightest when newest
    if (X.glm) { const age0 = (Date.now() - new Date(X.glm.at)) / 60000; g.fillStyle = "#fff36a";
      for (const [la, lo, ago] of X.glm.flashes) { const [x, y] = at(lo, la); if (x < 0 || x > W || y < 0 || y > H) continue; const a = Math.max(.25, 1 - (ago + age0) / 20);
        g.globalAlpha = a; g.fillRect(x - 1.5, y - 4, 3, 8); g.fillRect(x - 4, y - 1.5, 8, 3); } g.globalAlpha = 1; }
    windDraw(g, W, H, at, k, moving);
    // city temperatures: NWS airports (U.S.) and Environment Canada (Canada), on the wide view
    if (cur.w > usView().w * .5) { g.font = `700 17px ${FONT}`; g.textAlign = "left";
      const pts = OBS.list.filter(o => CITY14.has(o.city) && o.temp != null).map(o => [o.city.replace("-Fort Worth", "").replace("-Durham", ""), o.lon, o.lat, o.temp])
        .concat(X.caC.filter(c => c.t != null && c.lat).map(c => [c.name, c.lon, c.lat, c.t]));
      const pip = document.querySelector("#satPip.on"), boxes = pip ? [[1290, 640, 1535, 940]] : [];
      for (const [n, lo, la, tc] of pts) { const [x, y] = at(lo, la), tf = F(tc), s2 = `${n} ${tf}°`, bw = g.measureText(s2).width + 12;
        if (x < PL + PW + 10 || x + bw > PR - 6 || y < 254 || y > 925) continue;
        const bx = [x - 6, y - 12, x + bw, y + 12]; if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue; boxes.push(bx);
        g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = tcol(tf); g.fill(); g.lineWidth = 1.2; g.strokeStyle = "rgba(0,0,0,.8)"; g.stroke();
        g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(s2, x + 9, y + 6); g.fillStyle = "#fff"; g.fillText(n, x + 9, y + 6);
        g.fillStyle = tcol(tf); g.fillText(` ${tf}°`, x + 9 + g.measureText(n).width, y + 6); } }
    // a little shade under the page's title
    const tg = g.createLinearGradient(0, 0, 0, 200); tg.addColorStop(0, "rgba(3,6,12,.85)"); tg.addColorStop(1, "rgba(3,6,12,0)"); g.fillStyle = tg; g.fillRect(0, 0, W, 200);
    if (!/^(wssi|totals|eve)$/.test(st.kind)) codeBar(g, PL + PW + 12, 1280, st.kind === "midwest" ? 304 : 246, new Set(HY.warn.filter(w => w.t.code).map(w => w.t.k)));
    leftPanel(g, st); rightPanel(g, st, S.next && S.next !== st ? S.next : null, Math.max(0, t - MOVE) / S.hold);
  }
  const CITY14 = new Set(["New York", "Boston", "Washington", "Atlanta", "Miami", "Chicago", "Detroit", "Minneapolis", "Dallas-Fort Worth", "Houston", "Denver", "Phoenix", "Los Angeles", "San Francisco", "Seattle", "Salt Lake City", "Kansas City"]);
  const tcol = f => f <= 10 ? "#b9a6ff" : f <= 32 ? "#7fc4ff" : f <= 50 ? "#8fe3c0" : f <= 70 ? "#e8e87a" : f <= 85 ? "#ffb14a" : "#ff6a4a";
  const RL = (() => { const cv = document.createElement("canvas"); cv.width = 1920; cv.height = 1080; return { cv, g: cv.getContext("2d") }; })();
  /* ---- wind: particles drifting with the GFS 10 m wind, leaving short trails ---- */
  const WP = { cv:null, g:null, p:[], last:0 };
  function windDraw(g, W, H, at, k, moving){ if (!X.wind) return;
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
  return { here, totals, view(o){ o = o || {}; return { secs: o.secs || 480, credit:"Map: NASA Blue Marble and Black Marble · wind NOAA GFS · snow NOAA MRMS · winter impacts NOAA WPC WSSI · Canada: Environment and Climate Change Canada · radar NWS NEXRAD via Iowa Environmental Mesonet · alerts and snow reports NWS · not an official warning source",
    label:"U.S. winter weather right now", draw }; } };
})();
