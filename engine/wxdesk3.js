/* Fork (12/18) of engine/weatherdesk.js. Used by /preview/weather/ and, since Peter approved it 12/18 8:26 PM ET, by /storm/ (the Weather stream).
   Peter 12/18 (competitor "America Right Now"): full-screen map with slim side panels, NASA Black Marble night lights with the live
   day/night line, GFS wind particles, city temperatures (NWS + Environment Canada), warnings listed per type with their states,
   U.S. time-zone clocks + UTC, people watching, SPC thunderstorm risk, GOES lightning, MRMS snow colour, NIFC wildfires, Canada.
   Extra layers come from the data branch (tools/wx_extra.py, tools/wx_canada.py via .github/workflows/data-mirror.yml).
   --- original header ---
   Earthlight Weather news desk (12/17, Peter: "each stream should provide a specific and searchable experience.
   More like news, but agile and updating regularly").
   One U.S. map on a real satellite base (NASA Blue Marble, the Earth Watch texture) with the live NWS NEXRAD radar and every
   tornado, severe storm, flood, winter and tropical warning. It visits each active warning in turn, zooming in with sharper radar
   and county lines, while a card explains it: what was issued, where, until when, what it means. Then rivers in flood, airports
   with rain or snow, tropical storms, and back to the whole country.
   Uses the page's own data (HY, R, OBS, proj, ring, W_TYPES, zone from /storm/). On /storm/ (the Weather stream) since 12/17, after Peter approved the preview. */
"use strict";
const DESK = (() => {
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const LITE = EL.LITE, BASEURL = document.currentScript.src.replace(/wxdesk2\.js.*$/, "globe/ew-day-4k.jpg"), NIGHTURL = BASEURL.replace("ew-day-4k", "ew-night-4k");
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
  const PRI = ["Tornado Warning", "Flash Flood Emergency", "Hurricane Warning", "Storm Surge Warning", "Tropical Storm Warning", "Severe Thunderstorm Warning",
    "Flash Flood Warning", "Blizzard Warning", "Ice Storm Warning", "Winter Storm Warning", "Flood Warning", "Lake Effect Snow Warning"];
  const MEANS = {
    "Tornado Warning": "A tornado has been sighted or shown by weather radar. People in the warned area should take shelter now.",
    "Severe Thunderstorm Warning": "A storm with hail one inch or larger, or winds of 58 mph or more, is happening or about to.",
    "Flash Flood Warning": "Flash flooding is happening or about to happen. Turn around, don't drown: never drive into flooded roads.",
    "Flash Flood Emergency": "The National Weather Service's most serious flood message: a severe threat to life from flash flooding.",
    "Flood Warning": "Flooding is happening or about to happen in the warned area.",
    "Winter Storm Warning": "Heavy snow, sleet or freezing rain is expected. Travel could become very difficult or impossible.",
    "Blizzard Warning": "Strong winds with falling or blowing snow are expected to cut visibility to a quarter mile or less for 3 hours or more.",
    "Ice Storm Warning": "A damaging build-up of ice from freezing rain is expected, enough to bring down trees and power lines.",
    "Lake Effect Snow Warning": "Narrow bands of heavy snow off the Great Lakes are expected. Conditions can change within a few miles.",
    "Hurricane Warning": "Hurricane conditions, winds of 74 mph or more, are expected within 36 hours.",
    "Tropical Storm Warning": "Tropical storm conditions, winds of 39 to 73 mph, are expected within 36 hours.",
    "Storm Surge Warning": "Life-threatening rising water moving inland from the coast is expected within 36 hours." };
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
  // people watching the Weather live stream on YouTube: the 10-minute record kept for /analytics/ (stats branch)
  const YT_WEATHER = new URLSearchParams(location.search).get("yt") || "63_KFC_bYVI";
  if (window.ELWATCH) ELWATCH.start({ match: /Weather Radar|Weather/i, id: YT_WEATHER });
  async function loadWatch(){ try { const j = await EL.getJSON("https://raw.githubusercontent.com/pcachey-ops/Earthlight-radio/stats/history.json?t=" + Math.floor(Date.now() / 3e5));
    const pt = (j.points || []).slice(-1)[0], v = pt && pt.v && pt.v[YT_WEATHER]; X.watch = v && v[1] != null && Date.now() / 1000 - pt.t < 3600 ? { n: v[1], t: new Date(pt.t * 1000) } : null; } catch(e) {} }
  const every = (f, ms) => { setTimeout(f, 1500 + Math.random() * 2000); setInterval(f, ms); };
  every(loadWind, 30 * 60000); every(loadGlm, 5 * 60000); every(loadSnow, 5 * 60000); every(loadSpc, 15 * 60000); every(loadCa, 15 * 60000); every(loadFires, 30 * 60000); every(loadWatch, 5 * 60000);
  function windAt(lon, lat){ const m = X.windMeta, b = X.wind; if (!m) return null; const fx = (lon - m.lon0) / m.d, fy = (m.lat0 - lat) / m.d;
    if (fx < 0 || fy < 0 || fx >= m.nx - 1 || fy >= m.ny - 1) return null; const x = fx | 0, y = fy | 0, ax = fx - x, ay = fy - y, n = m.nx * m.ny;
    const s2 = o => { const i = y * m.nx + x + o; return (b[i] * (1 - ax) + b[i + 1] * ax) * (1 - ay) + (b[i + m.nx] * (1 - ax) + b[i + m.nx + 1] * ax) * ay; };
    return [s2(0) / 3 - 40, s2(n) / 3 - 40]; }

  /* ---- sharper radar (and county lines) when zoomed in: the same IEM tiles at higher zoom levels ---- */
  const TC = new Map();
  function tile(layer, z, x, y, stamp){ const key = [layer, z, x, y, stamp].join("/"); let t = TC.get(key);
    if (!t) { t = new Image(); t.onerror = () => { t.bad = true; };
      t.src = layer === "c" ? `https://mesonet.agron.iastate.edu/c/tile.py/1.0.0/uscounties/${z}/${x}/${y}.png`
        : `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/${z}/${x}/${y}.png?_=${stamp}`;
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

  /* ---- tornado watches (Peter 12/22): the counties in every tornado watch in effect, joined into one outline ----
     NWS alerts name the counties; the shapes are the Census county map (us-atlas), loaded only while a watch is in effect. */
  const WC = "#ff8a3d", TW = { list:[], at:null, shape:null, key:"", topo:null };
  async function loadTorWatch(){ try {
    const j = await FEEDS.get("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update&event=Tornado%20Watch", 180);
    const m = new Map();   // one entry per watch number: each forecast office sends its own part of the same watch
    for (const f of j.features || []) { const a = f.properties, v = /\.TO\.A\.(\d{4})\./.exec(((a.parameters || {}).VTEC || []).join(" ")); if (!v) continue;
      const n = +v[1], ends = new Date(a.ends || a.expires), w = m.get(n) || { n, ends, sent: new Date(a.sent), fips: new Set(), st: new Set() };
      if (ends > w.ends) w.ends = ends; if (new Date(a.sent) < w.sent) w.sent = new Date(a.sent);
      for (const u of (a.geocode && a.geocode.UGC) || []) if (/^[A-Z]{2}C\d{3}$/.test(u)) w.st.add(u.slice(0, 2));
      for (const c of (a.geocode && a.geocode.SAME) || []) if (/^0[0-5]\d{4}$/.test(c)) w.fips.add(c.slice(1));
      m.set(n, w); }
    const list = [...m.values()].filter(w => w.fips.size), ids = new Set(list.flatMap(w => [...w.fips])), key = [...ids].sort().join();
    if (ids.size && key !== TW.key) { if (!TW.topo) TW.topo = await EL.getJSON("https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json");
      TW.shape = topojson.merge(TW.topo, TW.topo.objects.counties.geometries.filter(c => ids.has(String(c.id).padStart(5, "0")))); }
    TW.key = key; TW.list = list; TW.at = new Date(); if (!ids.size) TW.shape = null;
  } catch(e) {} }
  every(loadTorWatch, 3 * 60000);
  // only watches still in effect, and only while the feed is fresh
  const torWatch = () => { if (!TW.at || Date.now() - TW.at > 15 * 60e3 || !TW.shape) return null; const l = TW.list.filter(w => w.ends > Date.now()); return l.length ? { l, st: [...new Set(l.flatMap(w => [...w.st]))].sort(), n: new Set(l.flatMap(w => [...w.fips])).size } : null; };

  /* ---- what to show: the stops, rebuilt each time round ---- */
  const geosOf = w => w.geo ? [w.geo] : w.ugc.map(z => HY.zones[z]).filter(Boolean);
  const stateOf = w => (w.ugc[0] || "").slice(0, 2);
  const plural = (n, a) => `${n.toLocaleString("en-US")} ${a}${n === 1 ? "" : "s"}`;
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
  async function loadLsr(){ try { const j = await EL.getJSON("https://mesonet.agron.iastate.edu/geojson/lsr.geojson?hours=6");
      LSR.list = (j.features || []).map(f => f.properties).filter(p => rtype(p.typetext) && isFinite(+p.lat) && isFinite(+p.lon))
        .map(p => ({ id: p.product_id + "|" + p.lat + "|" + p.lon + "|" + p.typetext, type: p.typetext, mag: p.magnitude, unit: p.unit, city: p.city, st: p.st || p.state,
          county: p.county, src: p.source, remark: p.remark || "", t: new Date(p.valid.endsWith("Z") ? p.valid : p.valid + "Z"), lat: +p.lat, lon: +p.lon }))
        .filter(r => !isNaN(r.t) && Date.now() - r.t < 6 * 3600e3);
      LSR.at = new Date(); } catch(e) {} }
  loadLsr(); setInterval(loadLsr, 4 * 60 * 1000);
  const ago = d => { const m = Math.max(0, Math.round((Date.now() - d) / 60000)); return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
  const SEEN = new Set();
  function stops(){
    const out = [], P = proj(), radar = R.at ? `${EL.fmtTime(R.at)} ${zone(R.at)}` : "loading";
    // 1. the whole country: how many warnings, of which kinds
    const cnt = {}; for (const w of HY.warn) cnt[w.t.k] = (cnt[w.t.k] || 0) + 1;
    out.push({ kind:"us", col: COL.us, label:"U.S. WEATHER RIGHT NOW", view: usView(),
      title: STALE() ? "Warning updates delayed" : HY.warn.length ? `${plural(HY.warn.length, "weather warning")} in effect` : "No major warnings in effect",
      place: STALE() ? `The National Weather Service feed has not refreshed since ${HY.at.warn ? hm2(HY.at.warn) : "this page opened"} · official warnings: weather.gov/alerts`
        : HY.warn.length ? `From the National Weather Service, live · updated ${hm2(HY.at.warn)}` : `No tornado, severe storm, flood, winter or tropical warnings right now · updated ${hm2(HY.at.warn)}`,
      dots: (tw => tw ? [[WC, `${plural(tw.l.length, "tornado watch").replace("watchs", "watches")} · ${tw.st.join(", ")}`]] : [])(torWatch()).concat(W_TYPES.filter(t => cnt[t.k]).map(t => [t.c, `${plural(cnt[t.k], t.n.toLowerCase())}`])).concat(OBS.ok ? [[COL.air, `Rain or snow at ${OBS.wet} of ${OBS.ok} major airports`]] : []),
      means: "Warnings mean the danger is happening or about to happen. Follow your local National Weather Service office and officials.",
      src:"National Weather Service · NEXRAD radar " + radar });
    // 2. each warning, grouped by kind and state, most serious first
    const grp = new Map();
    for (const w of HY.warn) { const key = w.ev + "|" + stateOf(w); if (!grp.has(key)) grp.set(key, []); grp.get(key).push(w); }
    const gl = [...grp.values()].map(l => ({ l, ev: l[0].ev, st: stateOf(l[0]), b: bounds(l.flatMap(geosOf)) })).filter(x => x.b)
      .sort((a, b) => (PRI.indexOf(a.ev) + 99) % 99 - (PRI.indexOf(b.ev) + 99) % 99 || b.l.length - a.l.length);
    const per = {}, pick = [];
    for (const x of gl) { if ((per[x.ev] = (per[x.ev] || 0) + 1) > (x.ev === "Tornado Warning" ? 6 : 3)) continue; pick.push(x); if (pick.length >= 7) break; }
    for (const x of pick) { const areas = [...new Set(x.l.flatMap(w => w.area.split(/;\s*/)).map(a => a.replace(/, [A-Z]{2}$/, "")).filter(Boolean))], ends = x.l.map(w => w.ends).filter(Boolean).sort((a, b) => b - a)[0];
      const sname = STATE[x.st] || x.st, EI = endInfo(x.l);
      out.push({ kind:"warn", col: x.l[0].t.c, label: x.ev.toUpperCase(), view: box(x.b, x.ev === "Tornado Warning" ? 14 : 30), ids: x.l.map(w => w.id), warn: x.l,
        title: x.l.length > 1 ? `${x.l.length} ${x.ev}s` : x.ev, place: (areas.length > 4 ? areas.slice(0, 4).join(", ") + ` and ${areas.length - 4} more` : areas.join(", ")) + (sname ? ` · ${sname}` : ""),
        sent: x.l.map(w => w.sent).filter(Boolean).sort((a, b) => b - a)[0],
        rows: [["Issued", (s => s ? `${ago(s)} · ${EL.fmtTime(s)} ${zone(s)}` : "n/a")(x.l.map(w => w.sent).filter(Boolean).sort((a, b) => b - a)[0])], ["In effect until", EI.until]].concat(EI.by ? [["Ends by area", EI.by]] : []).concat([["Areas covered", plural(areas.length, "county or zone").replace("county or zones", "counties or zones")], ["Radar", radar]]),
        means: MEANS[x.ev] || "", src:"National Weather Service · api.weather.gov", tor: x.ev === "Tornado Warning" });
      const last = out[out.length - 1]; last.fresh = last.sent && Date.now() - last.sent < 20 * 60000; if (last.fresh) last.label = "JUST ISSUED · " + last.label;
    }
    // 2b. storm reports: the biggest and newest, each a stop of its own, mixed in with the warnings
    const seenCity = new Set(), reps = LSR.list.slice().sort((a, b) => rweight(b) - rweight(a)).filter(r => { const k = r.city + r.st; if (seenCity.has(k)) return false; seenCity.add(k); return true; }).slice(0, 5);
    const rstops = reps.map(r => { const [x, y] = P([r.lon, r.lat]), ty = rtype(r.type), title = rtitle(r);
      return { kind:"report", col: ty[2], label: (Date.now() - r.t < 20 * 60000 ? "JUST REPORTED · " : "STORM REPORT · ") + ago(r.t).toUpperCase(), view: { cx: x, cy: y, w: 190, h: 118 }, rep: r,
        title, place: `${r.city}, ${STATE[r.st] || r.st}`, fresh: Date.now() - r.t < 20 * 60000, ids: [r.id],
        rows: [["Reported", `${EL.fmtTime(r.t)} ${zone(r.t)} · ${ago(r.t)}`], ["Reported by", r.src || "n/a"]].concat(/[a-z]{3}/i.test(r.remark) ? [["Note", r.remark.replace(/\s+/g, " ").slice(0, 60)]] : []),
        means: RMEANS[ty[1]] || "Reported to the National Weather Service. Reports are preliminary.", src:"NWS local storm reports via Iowa Environmental Mesonet" }; });
    { const w = out.splice(1); let i = 0, j = 0; while (i < w.length || j < rstops.length) { if (i < w.length) out.push(w[i++]); if (j < rstops.length) out.push(rstops[j++]); } }
    // 2c. the tornado watch area, first after the full map
    { const tw = torWatch(), b = tw && bounds([TW.shape]); if (b) { const tn = HY.warn.filter(w => w.ev === "Tornado Warning").length, ends = tw.l.map(w => w.ends).sort((a, b) => b - a)[0], sent = tw.l.map(w => w.sent).sort((a, b) => b - a)[0];
      out.splice(1, 0, { kind:"watch", col: WC, label:"TORNADO WATCH · NWS", view: box(b, 30), ids: tw.l.map(w => "TOA" + w.n), fresh: Date.now() - sent < 20 * 60000,
        title: tw.l.length > 1 ? `${tw.l.length} tornado watches` : `Tornado watch ${tw.l[0].n}`, place: `${tw.n} ${tw.n === 1 ? "county" : "counties"} · ${tw.st.map(z => STATE[z] || z).join(", ")}`,
        rows: [["In effect until", tfmt(ends)], ["Tornado warnings in the U.S. now", STALE() ? "Updates delayed" : tn ? String(tn) : "None"]],
        means: "A watch means tornadoes are possible in and near the area.", src:"National Weather Service · api.weather.gov" }); } }
    // 3. the tropics
    for (const c of HY.storms) { const [x, y] = P([c.lon, c.lat]);
      out.push({ kind:"trop", col: COL.trop, label:"TROPICAL CYCLONE", view: { cx: x, cy: y, w: 150, h: 95 }, storm: c, title: `${CLS[c.cls] || c.cls} ${c.name}`,
        place: `${Math.abs(c.lat).toFixed(1)}° ${c.lat >= 0 ? "N" : "S"}, ${Math.abs(c.lon).toFixed(1)}° ${c.lon >= 0 ? "E" : "W"}`,
        rows: [["Top winds", isFinite(c.kt) ? `${Math.round(c.kt * 1.15078 / 5) * 5} mph (${c.kt} knots)` : "n/a"], ["Forecast", "White: the NHC forecast cone and track"]],
        means: "The cone shows where the center of the storm will probably go. Impacts can reach well outside it.", src:"NOAA National Hurricane Center" }); }
    // 4. rivers in flood (NWS river gauges)
    const fl = HY.gauges.filter(r => r.cat === "major" || r.cat === "moderate");
    if (fl.length) { const pts = fl.map(r => P([r.lon, r.lat])), b = [[Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))], [Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1]))]];
      const n = c => HY.gauges.filter(r => r.cat === c).length;
      out.push({ kind:"river", col: COL.river, label:"RIVERS IN FLOOD", view: box(b, 60), gauges: true, title: `${plural(fl.length, "river gauge")} in moderate or major flood`,
        place: "National Weather Service river gauges at or above flood stage",
        rows: [["Major flood", String(n("major"))], ["Moderate flood", String(n("moderate"))], ["Minor flood", String(n("minor"))]],
        means: "Major flooding means extensive flooding of buildings and roads; moderate means some buildings and roads flood.", src:"NWS river gauges (National Water Prediction Service)" }); }
    // 5. airports with rain or snow right now
    const wet = OBS.list.filter(o => o.wet);
    if (wet.length) out.push({ kind:"air", col: COL.air, label:"RAIN AND SNOW RIGHT NOW", view: usView(), air: wet, title: `Rain or snow at ${wet.length} of ${OBS.ok} airports`,
      place: "Latest reports from major U.S. airports", rows: wet.slice(0, 3).map(o => [o.city, o.d]), means: "", src:"National Weather Service airport observations" });
    out.push(out[0]);   // and back to the whole country
    out[0].dots = out[0].dots.concat(LSR.at ? [["#ffd23a", `${plural(LSR.list.length, "storm report")} in the past 6 hours`]] : []);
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
  const caCol = ev => /blizzard/.test(ev) ? "#e6f0ff" : /snow|winter|freezing|squall|ice/.test(ev) ? "#5aa8ff" : /rain|flood/.test(ev) ? "#2fd06a" : /wind/.test(ev) ? "#c9a0ff" : /cold/.test(ev) ? "#7fd4ff" : /heat/.test(ev) ? "#ff9f43" : /thunder|tornado/.test(ev) ? "#ffd23a" : "#ff8f8f";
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
  function leftPanel(g){ const x = PL + 20, w = PW - 40; let y = PT + 30; panel(g, PL, PT, PW, PB - PT); g.textAlign = "left";
    const G = warnGroups(), tw = torWatch(); if (tw) G.us.splice(G.us.length && G.us[0].ev === "Tornado Warning" ? 1 : 0, 0, { n: tw.l.length, c: WC, st: new Set(tw.st), ev:"Tornado Watch" });
    head(g, tw ? "WARNINGS + TORNADO WATCHES · U.S." : "WARNINGS IN EFFECT · U.S.", x, y);
    if (HY.at.warn) { g.font = `500 14px ${FONT}`; g.fillStyle = STALE() ? "#ffb14a" : "rgba(180,195,225,.75)"; g.fillText(`NWS feed updated ${hm2(HY.at.warn)}`, x, y + 20); y += 20; }
    y += 12;
    if (STALE()) { g.font = `700 18px ${FONT}`; g.fillStyle = "#ffb14a"; g.fillText("Updates delayed", x, y + 22); g.font = `500 15px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("Official warnings: weather.gov/alerts", x, y + 44); y += 56; }
    else if (!G.us.length) { g.font = `600 19px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText("None of the major types right now", x, y + 22); y += 34; }
    for (const r of G.us.slice(0, 7)) { y += 30; g.fillStyle = r.c; g.fillRect(x, y - 15, 12, 18); g.font = `700 20px ${FONT}`; g.fillStyle = "#fff";
      g.fillText(fit(g, r.ev.replace(/ Warning$/, ""), w - 70), x + 22, y); g.textAlign = "right"; g.fillText(String(r.n), x + w, y); g.textAlign = "left";
      g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.85)"; y += 22; g.fillText(fit(g, [...r.st].sort().join(", "), w - 22), x + 22, y); }
    if (G.us.length > 7) { y += 24; g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.8)"; g.fillText(`and ${G.us.length - 7} more types`, x + 22, y); }
    // the key: only what is on the map now. Its height decides how many Canada rows fit above it and the storm risk
    const rows = [["#7fe07f", "Radar: rain (NWS NEXRAD)"]].concat(X.snowMeta && X.snowMeta.snow_pixels ? [["#e8f2ff", "Radar: snow (NOAA MRMS)"]] : [])
      .concat(tw ? [[WC, "Tornado watch area (dashed)"]] : []).concat(X.glm && X.glm.flashes.length ? [["#fff36a", "Lightning, past 15 min (GOES)"]] : []).concat(LSR.list.length ? [["#ffd23a", "Storm report (rings: past hour)"]] : [])
      .concat(X.fires.length ? [["#ff7a2a", "Wildfire, 100+ acres (NIFC)"]] : []).concat(X.wind ? [["rgba(255,255,255,.75)", "Wind, 10 m (NOAA GFS)"]] : []);
    const ky = PB - 18 - rows.length * 25, caN = Math.max(0, Math.min(4, Math.floor((ky - 8 - 24 - 90 - (y + 52)) / 49)));
    if (G.ca.length && caN) { y += 40; head(g, "WARNINGS IN EFFECT · CANADA", x, y); y += 12;
      for (const r of G.ca.slice(0, caN)) { y += 28; g.fillStyle = r.c; g.fillRect(x, y - 15, 12, 18); g.font = `700 19px ${FONT}`; g.fillStyle = "#fff";
        g.fillText(fit(g, r.ev.replace(/ Warning$/i, ""), w - 70), x + 22, y); g.textAlign = "right"; g.fillText(String(r.n), x + w, y); g.textAlign = "left";
        g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.85)"; y += 21; g.fillText(fit(g, [...r.st].sort().join(", "), w - 22), x + 22, y); } }
    const sp = spcTop(); y += 40; head(g, "TODAY'S THUNDERSTORM RISK · NOAA SPC", x, y); y += 28; g.font = `700 19px ${FONT}`;
    if (sp) { g.fillStyle = sp.stroke || "#5b5"; g.fillRect(x, y - 15, 12, 18); g.fillStyle = "#fff"; g.fillText(fit(g, sp.LABEL === "TSTM" ? "General thunderstorms only" : sp.LABEL2, w - 22), x + 22, y);
      g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(200,214,240,.8)"; y += 22; g.fillText(`Highest level in effect · until ${EL.fmtTime(new Date(sp.EXPIRE_ISO))} ${zone(new Date(sp.EXPIRE_ISO))}`, x + 22, y); }
    else { g.fillStyle = "#dfe8ff"; g.fillText(X.spc ? "No thunderstorm areas outlined" : "Loading", x, y); }
    g.font = `500 16px ${FONT}`;
    rows.forEach(([c, n], i) => { const yy = ky + 18 + i * 25; g.fillStyle = c; g.fillRect(x, yy - 12, 16, 12); g.fillStyle = "rgba(235,242,255,.92)"; g.fillText(n, x + 26, yy); }); head(g, "MAP KEY", x, ky - 8); }
  function rightPanel(g, st, next, frac){ const x = PR + 20, w = PW - 40; let y = PT + 30; panel(g, PR, PT, PW, PB - PT); g.textAlign = "left";
    // clocks
    const d = new Date(); head(g, "TIME ZONES", x, y); y += 8;
    TZS.forEach(([n, z], i) => { const cx = x + (i % 3) * (w / 3), cy = y + 26 + Math.floor(i / 3) * 50; g.font = `800 22px ${FONT}`; g.fillStyle = "#fff"; g.fillText(clock(z, d), cx, cy);
      g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText(n.toUpperCase(), cx, cy + 17); });
    if (window.ELWATCH) { const EW = ELWATCH, cx = x + 2 * (w / 3), cy = y + 76;   // preview pages only (they load engine/watching.js): watching now + most in the past 24 h
      if (EW.now > 0) { g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(EW.now), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING NOW", cx, cy + 17); }
      if (EW.most > 0) { g.font = `600 13px ${FONT}`; g.fillStyle = "#ffd27a"; g.fillText(`MOST, PAST 24 H: ${EW.most}`, cx, EW.now > 0 ? cy + 34 : cy + 17); } }
    else if (X.watch) { const cx = x + 2 * (w / 3), cy = y + 76; g.font = `800 22px ${FONT}`; g.fillStyle = "#ff6b6b"; g.fillText(String(X.watch.n), cx, cy); g.font = `600 13px ${FONT}`; g.fillStyle = "rgba(170,190,225,.85)"; g.fillText("WATCHING LIVE", cx, cy + 17); }
    y += 128;
    // the stop the camera is on
    g.fillStyle = st.col; g.fillRect(PR, y - 22, 6, 300); g.font = `800 15px ${FONT}`; g.fillStyle = st.col; g.fillText(fit(g, st.label, w), x, y);
    let fs = 30; g.font = `800 ${fs}px ${FONT}`; let tl = wrap(g, st.title, w); while (tl.length > 2 && fs > 22) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; tl = wrap(g, st.title, w); }
    g.fillStyle = "#fff"; y += 36; for (const l of tl.slice(0, 2)) { g.fillText(l, x, y); y += fs + 4; }
    g.font = `600 18px ${FONT}`; g.fillStyle = "rgba(230,238,255,.92)"; for (const l of wrap(g, st.place, w).slice(0, 2)) { g.fillText(l, x, y); y += 24; }
    y += 6;
    if (st.dots) { for (const [c, t] of st.dots.slice(0, 4)) { g.fillStyle = c; g.beginPath(); g.arc(x + 7, y - 6, 6, 0, 7); g.fill(); g.font = `600 17px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(fit(g, t, w - 22), x + 22, y); y += 26; } }
    else for (const [k, v] of (st.rows || []).slice(0, (st.means ? 2 : 3) + ((st.rows || []).some(r => r[0] === "Ends by area") ? 1 : 0))) { g.font = `700 13px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 19px ${FONT}`; g.fillStyle = "#fff";
      if (k === "Ends by area" || (k === "In effect until" && g.measureText(v).width > w)) { g.font = `600 16px ${FONT}`; const ls = wrapT(g, v, w), nl = k === "Ends by area" ? 1 : 2; ls.slice(0, nl).forEach((l, i) => g.fillText(i === nl - 1 && ls.length > nl ? fit(g, l + " · …", w) : l, x, y + 21 + i * 20)); y += 26 + Math.min(nl, ls.length) * 20; }
      else { g.fillText(fit(g, v, w), x, y + 22); y += 46; } }
    const by = PT + 128 + 310;
    if (st.means) { g.font = `500 16px ${FONT}`; g.fillStyle = "rgba(220,230,250,.85)"; for (const l of wrap(g, st.means, w)) { if (y + 21 > by - 12) break; y += 21; g.fillText(l, x, y); } } g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, by, w, 3); g.fillStyle = st.col; g.fillRect(x, by, w * Math.min(1, frac), 3);
    g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText(fit(g, "Source: " + st.src, w), x, by + 22); if (next) g.fillText(fit(g, "Next: " + next.title, w), x, by + 42);
    // wildfires, lightning, Canada cities
    y = by + 84; head(g, "WILDFIRES · NIFC", x, y, "#ff9a5a");
    if (!X.fires.length) { g.font = `600 17px ${FONT}`; g.fillStyle = "#dfe8ff"; g.fillText(X.firesAt ? "No active fires of 100+ acres" : X.firesErr ? "Not available right now" : "Loading", x, y + 26); y += 26; }
    else { g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(200,214,240,.8)"; g.fillText(`${X.fires.length} active of 100+ acres · largest:`, x, y + 22); y += 22;
      for (const f of X.fires.slice(0, 4)) { y += 26; g.font = `700 17px ${FONT}`; g.fillStyle = "#fff"; g.fillText(fit(g, `${cap(f.name.toLowerCase())}, ${f.st}`, w - 150), x, y);
        g.textAlign = "right"; g.font = `600 16px ${FONT}`; g.fillStyle = "#ffd0b0"; g.fillText(`${f.acres.toLocaleString("en-US")} ac · ${f.pct == null ? "n/a" : f.pct + "%"}`, x + w, y); g.textAlign = "left"; } }
    y += 40; head(g, "LIGHTNING · GOES", x, y, "#fff36a"); g.font = `600 17px ${FONT}`; g.fillStyle = "#fff";
    const nf = X.glm ? X.glm.flashes.filter(f => f[0] > 20 && f[1] > -130).length : null;
    g.fillText(nf == null ? "Loading" : `${nf.toLocaleString("en-US")} flashes on the map, past 15 min`, x, y + 26);
    if (X.glm) { g.font = `500 14px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; const t = new Date(X.glm.at); g.fillText(`as of ${EL.fmtTime(t)} ${zone(t)}`, x, y + 46); }
    // warmest and coldest of the cities on the map
    const ct = OBS.list.filter(o => o.temp != null).map(o => [o.city, F(o.temp)]).concat(X.caC.filter(c => c.t != null).map(c => [c.name, F(c.t)])).sort((a, b) => b[1] - a[1]);
    if (ct.length > 4 && y + 120 < PB) { y += 86; head(g, "BIG CITIES RIGHT NOW · NWS + ENV. CANADA", x, y); g.font = `700 17px ${FONT}`;
      g.fillStyle = tcol(ct[0][1]); g.fillText(fit(g, `Warmest: ${ct[0][0]} ${ct[0][1]}°F`, w), x, y + 26);
      const lo = ct[ct.length - 1]; g.fillStyle = tcol(lo[1]); g.fillText(fit(g, `Coldest: ${lo[0]} ${lo[1]}°F`, w), x, y + 50); } }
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
    const want = !S.wanted && new URLSearchParams(location.search).get("stop"), w0 = want && list.find(s => s.kind === want);   // ?stop=watch goes there first (for checking)
    if (w0) S.wanted = 1;
    // Peter 12/18: open on the full map, and come back to it after every two zoom-ins; the full map holds 30 s, a zoom 15 s (Peter 12/18 11:13 PM: "hold it for 15 seconds")
    let st;
    if (w0) { st = w0; S.zooms = 1; }
    else if (!S.to || (S.to.kind !== "us" && S.zooms >= 2)) { st = list[0]; S.zooms = 0; }
    else { const fresh = list.find(s => (s.tor || s.fresh) && s.ids && s.ids.some(id => !SEEN.has(id)));   // a new tornado warning, or anything issued or reported in the past 20 minutes, goes to the front
      if (fresh) st = fresh; else { S.list = list; do { S.i = (S.i + 1) % list.length; } while (list[S.i].kind === "us" && list.length > 2); st = list[S.i]; }
      S.zooms = (S.zooms || 0) + 1; }
    if (st.ids) st.ids.forEach(id => SEEN.add(id));
    try { const SC = { "Tornado Warning": 60, "Hurricane Warning": 80, "Blizzard Warning": 45, "Ice Storm Warning": 45, "Flash Flood Warning": 40, "Severe Thunderstorm Warning": 35, "Winter Storm Warning": 35 };
      if (st.kind === "warn") { const ev = st.warn[0].ev || (st.title || "").replace(/^\d+ /, "").replace(/s$/, ""), n = st.warn.length, place = String(st.place || "").split(" · ").pop();
        deskMark("Weather warning", `${n > 1 ? n + " " + ev + "s" : ev}, ${place}`, st.ids && st.ids[0], Math.min(90, (SC[ev] || 25) + 3 * (n - 1))); }
      else if (st.kind === "report") deskMark("Storm report", `${st.title}, ${st.place}`, st.ids && st.ids[0], 30);
      else if (st.kind === "trop") deskMark("Tropical cyclone", st.title, "", 60);
      else if (st.kind === "river") deskMark("Rivers", st.title, "", 25);
    } catch(e) {}
    S.hold = st.kind === "us" || st.kind === "air" ? HOLD_US : HOLD;
    S.from = S.cur || st.view; S.to = st; S.t0 = performance.now(); S.next = st.kind !== "us" && S.zooms >= 2 ? list[0] : list.slice((S.i || 0) + 1).concat(list).find(s => s.kind !== "us" && s !== st) || list[0]; }
  function draw(g, W, H, tt){
    if (!R.states || !HY.at.warn) return false; pruneEnded();   // wait for the map and the warnings
    loadBase(); mixBase(); S.on = Date.now(); document.body.classList.add("globeOn");
    const ms = performance.now(); if (!S.to || ms - S.t0 > MOVE + S.hold) nextStop();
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
      if (R.states) { g.beginPath(); path(R.states); g.strokeStyle = "rgba(220,230,250,.45)"; g.lineWidth = 1.1 / k; g.stroke(); }
      // every warning; the one on the card drawn brighter
      const focus = new Set(st.ids || []), pulse = .55 + .35 * Math.sin(ms / 260);
      for (const w of HY.warn) { const f = focus.has(w.id); for (const ge of geosOf(w)) { g.beginPath(); path(ring(ge));
        g.fillStyle = w.t.c + (f ? "55" : st.kind === "warn" ? "1e" : "38"); g.fill(); g.strokeStyle = w.t.c; g.globalAlpha = f ? (w.t.k === "tor" ? pulse + .1 : 1) : st.kind === "warn" ? .45 : .85;
        g.lineWidth = (f ? 3 : 1.6) / k; g.stroke(); g.globalAlpha = 1; } }
      // the tornado watch area: a dashed outline, so it never looks like a warning
      if (torWatch()) { const f = st.kind === "watch"; g.beginPath(); path(TW.shape); g.fillStyle = WC + (f ? "2e" : "1c"); g.fill(); g.setLineDash([12 / k, 7 / k]); g.strokeStyle = WC; g.lineWidth = (f ? 3.4 : 2.2) / k; g.globalAlpha = f || st.kind === "us" ? 1 : .6; g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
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
    g.font = `700 19px ${FONT}`; g.textAlign = "left";
    if (st.air) for (const o of st.air) { const [x, y] = at(o.lon, o.lat); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = /snow|sleet|ice|freezing/i.test(o.d) ? "#ffffff" : COL.air; g.fill();
      g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); const s = `${o.city}: ${o.d.toLowerCase()}`;
      g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(s, x + 12, y + 6); g.fillStyle = "#fff"; g.fillText(s, x + 12, y + 6); }
    if (st.kind === "watch" && !moving) { g.font = `800 26px ${FONT}`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const s = `Tornado watch · ${torWatch() ? torWatch().st.map(z => STATE[z] || z).join(", ") : ""}`, x = (AREA[0] + AREA[2]) / 2; g.strokeText(s, x, AREA[1] + 20); g.fillStyle = "#fff"; g.fillText(s, x, AREA[1] + 20); g.textAlign = "left"; }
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
        if (x < PL + PW + 10 || x + bw > PR - 6 || y < 200 || y > 925) continue;
        const bx = [x - 6, y - 12, x + bw, y + 12]; if (boxes.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) continue; boxes.push(bx);
        g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fillStyle = tcol(tf); g.fill(); g.lineWidth = 1.2; g.strokeStyle = "rgba(0,0,0,.8)"; g.stroke();
        g.lineWidth = 5; g.lineJoin = "round"; g.strokeText(s2, x + 9, y + 6); g.fillStyle = "#fff"; g.fillText(n, x + 9, y + 6);
        g.fillStyle = tcol(tf); g.fillText(` ${tf}°`, x + 9 + g.measureText(n).width, y + 6); } }
    // a little shade under the page's title
    const tg = g.createLinearGradient(0, 0, 0, 200); tg.addColorStop(0, "rgba(3,6,12,.85)"); tg.addColorStop(1, "rgba(3,6,12,0)"); g.fillStyle = tg; g.fillRect(0, 0, W, 200);
    leftPanel(g); rightPanel(g, st, S.next && S.next !== st ? S.next : null, Math.max(0, t - MOVE) / S.hold);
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
  return { here, torWatch, view(o){ o = o || {}; return { secs: o.secs || 480, credit:"Map: NASA Blue Marble and Black Marble · wind NOAA GFS · lightning NOAA GOES · snow NOAA MRMS · storm risk NOAA SPC · wildfires NIFC · Canada: Environment and Climate Change Canada · radar NWS NEXRAD via Iowa Environmental Mesonet · warnings NWS · rivers NWS · tropics NOAA NHC · not an official warning source",
    label:"U.S. weather right now", draw }; } };
})();
