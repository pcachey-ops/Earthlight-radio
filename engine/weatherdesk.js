/* Earthlight Weather news desk (12/17, Peter: "each stream should provide a specific and searchable experience.
   More like news, but agile and updating regularly").
   One U.S. map on a real satellite base (NASA Blue Marble, the Earth Watch texture) with the live NWS NEXRAD radar and every
   tornado, severe storm, flood, winter and tropical warning. It visits each active warning in turn, zooming in with sharper radar
   and county lines, while a card explains it: what was issued, where, until when, what it means. Then rivers in flood, airports
   with rain or snow, tropical storms, and back to the whole country.
   Uses the page's own data (HY, R, OBS, proj, ring, W_TYPES, zone from /storm/). On /storm/ (the Weather stream) since 12/17, after Peter approved the preview. */
"use strict";
const DESK = (() => {
  const FONT = '-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
  const LITE = EL.LITE, BASEURL = document.currentScript.src.replace(/weatherdesk\.js.*$/, "globe/ew-day-4k.jpg");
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
  const US = [[-125.5, 49.8], [-66.5, 24.2]];

  /* ---- the base: NASA Blue Marble (the Earth Watch texture) laid onto the same Mercator grid as the radar tiles ---- */
  const B = { cv:null, x0:0, y0:0, sc:1.5, busy:false };
  function loadBase(){ if (B.cv || B.busy) return; B.busy = true; const im = new Image();
    im.onload = () => { try { const P = proj(), [l0, t0] = P([-180, 72]), [r0, b0] = P([-50, 10]), sc = B.sc, W = Math.round((r0 - l0) * sc), H = Math.round((b0 - t0) * sc);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("2d"), iw = im.naturalWidth, ih = im.naturalHeight;
      const sx = 0, sw = 130 / 360 * iw;   // Alaska and Hawaii included
      for (let py = 0; py < H; py++) { const lat = P.invert([l0, t0 + (py + .5) / sc])[1], sy = (90 - lat) / 180 * ih; g.drawImage(im, sx, Math.max(0, Math.min(ih - 1, sy)), sw, 1, 0, py, W, 1); }
      g.fillStyle = "rgba(3,8,18,.38)"; g.fillRect(0, 0, W, H);   // a little darker, so the radar and the warnings read first
      B.cv = cv; B.x0 = l0; B.y0 = t0; } catch(e) {} B.busy = false; };
    im.onerror = () => { B.busy = false; setTimeout(loadBase, 60000); }; im.src = BASEURL; }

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

  /* ---- what to show: the stops, rebuilt each time round ---- */
  const geosOf = w => w.geo ? [w.geo] : w.ugc.map(z => HY.zones[z]).filter(Boolean);
  const stateOf = w => (w.ugc[0] || "").slice(0, 2);
  const plural = (n, a) => `${n.toLocaleString("en-US")} ${a}${n === 1 ? "" : "s"}`;
  const tfmt = d => d ? `${EL.fmtTime(d)} ${zone(d)} ${d.toLocaleDateString("en-US", { timeZone: EL.TZ, weekday:"short" })}` : "until further notice";
  function bounds(geos){ const P = proj(), path = d3.geoPath(P); let b = null;
    for (const ge of geos) { try { const q = path.bounds(ring(ge)); if (!isFinite(q[0][0])) continue;
      b = b ? [[Math.min(b[0][0], q[0][0]), Math.min(b[0][1], q[0][1])], [Math.max(b[1][0], q[1][0]), Math.max(b[1][1], q[1][1])]] : q; } catch(e) {} }
    return b; }
  function box(b, minW){ // a view around a box, with room around it and a sensible smallest size
    let [[x0, y0], [x1, y1]] = b, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(minW || 46, (x1 - x0) * 1.5), h = Math.max((minW || 46) * .62, (y1 - y0) * 1.5);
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
      title: HY.warn.length ? `${plural(HY.warn.length, "weather warning")} in effect` : "No major warnings in effect",
      place: HY.warn.length ? "From the National Weather Service, live" : "No tornado, severe storm, flood, winter or tropical warnings right now",
      dots: W_TYPES.filter(t => cnt[t.k]).map(t => [t.c, `${plural(cnt[t.k], t.n.toLowerCase())}`]).concat(OBS.ok ? [[COL.air, `Rain or snow at ${OBS.wet} of ${OBS.ok} major airports`]] : []),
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
      const sname = STATE[x.st] || x.st;
      out.push({ kind:"warn", col: x.l[0].t.c, label: x.ev.toUpperCase(), view: box(x.b, x.ev === "Tornado Warning" ? 14 : 30), ids: x.l.map(w => w.id), warn: x.l,
        title: x.l.length > 1 ? `${x.l.length} ${x.ev}s` : x.ev, place: (areas.length > 4 ? areas.slice(0, 4).join(", ") + ` and ${areas.length - 4} more` : areas.join(", ")) + (sname ? ` · ${sname}` : ""),
        sent: x.l.map(w => w.sent).filter(Boolean).sort((a, b) => b - a)[0],
        rows: [["Issued", (s => s ? `${ago(s)} · ${EL.fmtTime(s)} ${zone(s)}` : "n/a")(x.l.map(w => w.sent).filter(Boolean).sort((a, b) => b - a)[0])], ["In effect until", tfmt(ends)], ["Areas covered", plural(areas.length, "county or zone").replace("county or zones", "counties or zones")], ["Radar", radar]],
        means: MEANS[x.ev] || "", src:"National Weather Service · api.weather.gov", tor: x.ev === "Tornado Warning" });
      const last = out[out.length - 1]; last.fresh = last.sent && Date.now() - last.sent < 20 * 60000; if (last.fresh) last.label = "JUST ISSUED · " + last.label;
    }
    // 2b. storm reports: the biggest and newest, each a stop of its own, mixed in with the warnings
    const seenCity = new Set(), reps = LSR.list.slice().sort((a, b) => rweight(b) - rweight(a)).filter(r => { const k = r.city + r.st; if (seenCity.has(k)) return false; seenCity.add(k); return true; }).slice(0, 5);
    const rstops = reps.map(r => { const [x, y] = P([r.lon, r.lat]), ty = rtype(r.type), title = rtitle(r);
      return { kind:"report", col: ty[2], label: (Date.now() - r.t < 20 * 60000 ? "JUST REPORTED · " : "STORM REPORT · ") + ago(r.t).toUpperCase(), view: { cx: x, cy: y, w: 40, h: 25 }, rep: r,
        title, place: `${r.city}, ${STATE[r.st] || r.st}`, fresh: Date.now() - r.t < 20 * 60000, ids: [r.id],
        rows: [["Reported", `${EL.fmtTime(r.t)} ${zone(r.t)} · ${ago(r.t)}`], ["Reported by", r.src || "n/a"]].concat(/[a-z]{3}/i.test(r.remark) ? [["Note", r.remark.replace(/\s+/g, " ").slice(0, 60)]] : []),
        means: RMEANS[ty[1]] || "Reported to the National Weather Service. Reports are preliminary.", src:"NWS local storm reports via Iowa Environmental Mesonet" }; });
    { const w = out.splice(1); let i = 0, j = 0; while (i < w.length || j < rstops.length) { if (i < w.length) out.push(w[i++]); if (j < rstops.length) out.push(rstops[j++]); } }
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
  function card(g, st, next, frac){ const x = 1290, w = 560, y0 = 262, col = st.col; g.save(); g.textAlign = "left";
    g.fillStyle = "rgba(6,10,18,.86)"; g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 1.5; g.beginPath(); g.roundRect ? g.roundRect(x - 30, y0 - 30, w + 60, 640, 18) : g.rect(x - 30, y0 - 30, w + 60, 640); g.fill(); g.stroke();
    g.fillStyle = col; g.fillRect(x - 30, y0 - 30, 8, 640);
    g.font = `800 20px ${FONT}`; g.fillStyle = col; g.fillText(st.label, x, y0 + 8);
    let fs = 48; g.font = `800 ${fs}px ${FONT}`; let tl = wrap(g, st.title, w);
    while (tl.length > 2 && fs > 30) { fs -= 2; g.font = `800 ${fs}px ${FONT}`; tl = wrap(g, st.title, w); }
    g.fillStyle = "#fff"; let y = y0 + 64; for (const l of tl.slice(0, 2)) { g.fillText(l, x, y); y += fs + 6; }
    g.font = `600 24px ${FONT}`; g.fillStyle = "rgba(230,238,255,.92)"; y += 6; for (const l of wrap(g, st.place, w).slice(0, 3)) { g.fillText(l, x, y); y += 32; }
    y += 14;
    if (st.dots) { for (const [c, t] of st.dots.slice(0, 6)) { g.fillStyle = c; g.beginPath(); g.arc(x + 10, y - 8, 9, 0, 7); g.fill(); g.font = `600 24px ${FONT}`; g.fillStyle = "#eef3ff"; g.fillText(t, x + 32, y); y += 40; } }
    else for (const [k, v] of st.rows || []) { g.font = `700 16px ${FONT}`; g.fillStyle = "rgba(180,195,225,.8)"; g.fillText(k.toUpperCase(), x, y); g.font = `700 27px ${FONT}`; g.fillStyle = "#fff";
      let t = String(v); while (g.measureText(t).width > w && t.length > 4) t = t.slice(0, -2); g.fillText(t, x, y + 32); y += 66; }
    if (st.means && y < y0 + 440) { y += 4; g.font = `700 16px ${FONT}`; g.fillStyle = col; g.fillText("WHAT IT MEANS", x, y); g.font = `500 22px ${FONT}`; g.fillStyle = "rgba(230,238,255,.9)"; y += 30;
      for (const l of wrap(g, st.means, w).slice(0, Math.max(1, Math.floor((y0 + 540 - y) / 29)))) { g.fillText(l, x, y); y += 29; } }
    g.font = `500 17px ${FONT}`; g.fillStyle = "rgba(180,195,225,.7)"; g.fillText("Source: " + st.src, x, y0 + 560);
    if (next) g.fillText("Next: " + String(next.title).slice(0, 48), x, y0 + 588);
    g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, y0 + 602, w, 4); g.fillStyle = col; g.fillRect(x, y0 + 602, w * Math.min(1, frac), 4);
    g.restore(); }

  /* ---- the view ---- */
  const MOVE = 2400, HOLD = 11000, DW = MOVE + HOLD, AREA = [30, 160, 1240, 930];
  const ez = x => x <= 0 ? 0 : x >= 1 ? 1 : x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  const S = { list:[], i:-1, t0:0, from:null, to:null, cur:null };
  setInterval(() => { if (S.on && Date.now() - S.on > 1500) { S.on = 0; document.body.classList.remove("globeOn"); } }, 500);
  function nextStop(){ const list = stops();
    const fresh = list.find(s => (s.tor || s.fresh) && s.ids && s.ids.some(id => !SEEN.has(id)));   // a new tornado warning, or anything issued or reported in the past 20 minutes, goes to the front
    let st; if (fresh) st = fresh; else { S.list = list; S.i = (S.i + 1) % list.length; st = list[S.i]; if (S.i === list.length - 1) S.i = -1; }
    if (st.ids) st.ids.forEach(id => SEEN.add(id));
    S.from = S.cur || st.view; S.to = st; S.t0 = performance.now(); S.next = fresh ? list[(S.i + 1) % list.length] : list[(S.i + 1 + list.length) % list.length]; }
  function draw(g, W, H, tt){
    if (!R.states || !HY.at.warn) return false;   // wait for the map and the warnings
    loadBase(); S.on = Date.now(); document.body.classList.add("globeOn");
    const ms = performance.now(); if (!S.to || ms - S.t0 > DW) nextStop();
    const st = S.to, t = ms - S.t0, e = ez(t / MOVE), moving = t < MOVE, a = S.from, b = st.view;
    // zoom out and in along the way when the two places are far apart, like a camera
    const far = Math.hypot(b.cx - a.cx, b.cy - a.cy) > Math.max(a.w, b.w) * .7, lift = far ? Math.sin(Math.PI * e) * .6 : 0;
    const vw = Math.exp(Math.log(a.w) + (Math.log(b.w) - Math.log(a.w)) * e) * (1 + lift), vh = Math.exp(Math.log(a.h) + (Math.log(b.h) - Math.log(a.h)) * e) * (1 + lift);
    const cur = { cx: a.cx + (b.cx - a.cx) * e, cy: a.cy + (b.cy - a.cy) * e, w: vw, h: vh }; S.cur = cur;
    const k = Math.min((AREA[2] - AREA[0]) / cur.w, (AREA[3] - AREA[1]) / cur.h), ox = (AREA[0] + AREA[2]) / 2 - cur.cx * k, oy = (AREA[1] + AREA[3]) / 2 - cur.cy * k;
    const view = [(-ox) / k, (-oy) / k, (W - ox) / k, (H - oy) / k], P = proj(), stamp = Math.floor(Date.now() / 300000);
    g.fillStyle = "#03060c"; g.fillRect(0, 0, W, H);
    g.save(); try { g.translate(ox, oy); g.scale(k, k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      if (B.cv) g.drawImage(B.cv, B.x0, B.y0, B.cv.width / B.sc, B.cv.height / B.sc);
      const path = d3.geoPath(P, g);
      if (!B.cv && R.nation) { g.beginPath(); path(R.nation); g.fillStyle = "#0e1d33"; g.fill(); }
      const z = Math.max(4, Math.min(8, Math.floor(4 + Math.log2(k) + .35)));
      // radar: the country-wide tiles the page already has, then sharper tiles once the camera rests
      if (z <= 5) { g.globalAlpha = .9; for (const tl of R.tiles) if (tl.im.complete && tl.im.naturalWidth && !tl.im.bad) g.drawImage(tl.im, (tl.x - 2) * 256, (tl.y - 5) * 256); g.globalAlpha = 1; }   // the coarse country-wide radar looks blocky up close
      if (z > 4) tiles(g, "r", z, view, stamp, !moving, z >= 7 ? .7 : .88);   // up close the radar is see-through, so the ground and the roads show
      if (z >= 6) tiles(g, "c", Math.min(z, 7), view, 0, !moving, .45);
      if (R.states) { g.beginPath(); path(R.states); g.strokeStyle = "rgba(220,230,250,.45)"; g.lineWidth = 1.1 / k; g.stroke(); }
      // every warning; the one on the card drawn brighter
      const focus = new Set(st.ids || []), pulse = .55 + .35 * Math.sin(ms / 260);
      for (const w of HY.warn) { const f = focus.has(w.id); for (const ge of geosOf(w)) { g.beginPath(); path(ring(ge));
        g.fillStyle = w.t.c + (f ? "55" : st.kind === "warn" ? "1e" : "38"); g.fill(); g.strokeStyle = w.t.c; g.globalAlpha = f ? (w.t.k === "tor" ? pulse + .1 : 1) : st.kind === "warn" ? .45 : .85;
        g.lineWidth = (f ? 3 : 1.6) / k; g.stroke(); g.globalAlpha = 1; } }
      for (const c of HY.storms) { for (const f of HY.cone[c.id] || []) if (f.geometry) { g.beginPath(); path(ring(f.geometry)); g.fillStyle = "rgba(255,255,255,.1)"; g.fill(); g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 1.5 / k; g.stroke(); }
        for (const f of HY.track[c.id] || []) if (f.geometry) { g.beginPath(); path(f.geometry); g.setLineDash([6 / k, 6 / k]); g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2 / k; g.stroke(); g.setLineDash([]); } }
      if (R.nation) { g.beginPath(); path(R.nation); g.strokeStyle = "rgba(220,230,250,.6)"; g.lineWidth = 1.4 / k; g.stroke(); }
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
      g.font = `800 26px ${FONT}`; g.textAlign = "left"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const s2 = `${st.title} · ${st.rep.city}`; g.strokeText(s2, x + 26, y - 22); g.fillStyle = "#fff"; g.fillText(s2, x + 26, y - 22); }
    g.font = `700 19px ${FONT}`; g.textAlign = "left";
    if (st.air) for (const o of st.air) { const [x, y] = at(o.lon, o.lat); g.beginPath(); g.arc(x, y, 7, 0, 7); g.fillStyle = /snow|sleet|ice|freezing/i.test(o.d) ? "#ffffff" : COL.air; g.fill();
      g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 1.5; g.stroke(); const s = `${o.city}: ${o.d.toLowerCase()}`;
      g.lineWidth = 4; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(s, x + 12, y + 6); g.fillStyle = "#fff"; g.fillText(s, x + 12, y + 6); }
    // the label over the warning on the card
    if (st.kind === "warn" && !moving) { const [x, y] = [(AREA[0] + AREA[2]) / 2, (AREA[1] + AREA[3]) / 2 - b.h * k / 1.5 / 2 - 18], s = st.place.split(" · ").pop() + " · " + st.label.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
      g.font = `800 26px ${FONT}`; g.textAlign = "center"; g.lineWidth = 5; g.strokeStyle = "rgba(0,0,0,.8)"; const yy = Math.max(AREA[1] + 20, y); g.strokeText(s, x, yy); g.fillStyle = "#fff"; g.fillText(s, x, yy); g.textAlign = "left"; }
    // the key, bottom left: only what is on the map now
    const on = {}; for (const w of HY.warn) on[w.t.k] = (on[w.t.k] || 0) + 1;
    const rows = [["#7fe07f", "Radar: rain and snow (NWS NEXRAD)"]].concat(W_TYPES.filter(t => on[t.k]).map(t => [t.c, t.n + "s"]));
    if (HY.gauges.length) rows.push(["#c33cff", "River gauge in flood (dot)"]);
    if (LSR.list.length) rows.push(["#ffd23a", "Storm report, past 6 h (dot; rings: past hour)"]);
    const kx = 52, kh = 28 * rows.length + 16, ky = 918 - kh;
    g.fillStyle = "rgba(5,8,15,.7)"; g.fillRect(kx, ky, 400, kh); g.font = `500 17px ${FONT}`;
    rows.forEach(([c, n], i) => { const y = ky + 26 + i * 28; g.fillStyle = c; g.fillRect(kx + 14, y - 13, 18, 14); g.fillStyle = "rgba(238,243,255,.92)"; g.fillText(n, kx + 42, y); });
    card(g, st, S.next && S.next !== st ? S.next : null, Math.max(0, t - MOVE) / HOLD);
  }
  // where the desk camera is now (for pages that show a satellite picture of the same place); null when the desk is not on screen
  function here(){ if (!S.cur || !S.on || Date.now() - S.on > 1500) return null; let ll = null; try { ll = proj().invert([S.cur.cx, S.cur.cy]); } catch(e) {}
    const us = usView(); return ll && { lon: ll[0], lat: ll[1], wide: S.cur.w > us.w * .45, kind: S.to && S.to.kind, moving: performance.now() - S.t0 < MOVE }; }
  return { here, view(o){ o = o || {}; return { secs: o.secs || 480, credit:"Map: NASA Blue Marble · radar NWS NEXRAD via Iowa Environmental Mesonet · warnings NWS · rivers NWS · tropics NOAA NHC · not an official warning source",
    label:"U.S. weather right now", draw }; } };
})();
