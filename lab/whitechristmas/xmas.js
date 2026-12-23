/* White Christmas Tracker (private test, 12/23/2026).
   Measured: NWS daily climate reports (via the Iowa Environmental Mesonet). Forecast: NWS gridpoint snowfall.
   History: snow depth on each December 25 since 1950 (data.js). Nothing on this page is estimated between cities. */
"use strict";
(() => {
  const { $, esc, Q, STREAM } = K, C = XM.cities, YEAR = 2026, DAY = "2026-12-25";
  const now = () => Q.has("now") ? new Date(Q.get("now")) : new Date();
  const ST = { AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming",DC:"District of Columbia" };
  const num = v => v === "T" ? .01 : v === "M" || v == null || v === "" ? null : +v, inch = v => v >= .95 ? (Math.round(v * 10) / 10 >= 10 ? Math.round(v) : Math.round(v * 10) / 10) : Math.round(v * 10) / 10;
  const dstr = d => d.toISOString().slice(0, 10), nice = s => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  // 7 AM on December 25 on that city's own clock
  const xmas7 = c => { const g = new Date(DAY + "T12:00:00Z"), off = (new Date(g.toLocaleString("en-US", { timeZone: c.tz })) - new Date(g.toLocaleString("en-US", { timeZone: "UTC" }))); return new Date(Date.parse(DAY + "T07:00:00Z") - off); };
  C.forEach(c => { c.depth = null; c.fc = null; c.r = 0; c.last0 = 1949 + c.h.replace(/-+$/, "").length; });
  let day = null, recs = [], shown = null, mode = "now";

  /* ---- measured snow depth and yesterday's record highs ---- */
  async function measured(){ const base = Math.min(now().getTime() - 5 * 3600e3, Date.parse(DAY + "T12:00:00Z"));
    for (let back = 0; back < 3; back++) { const ds = dstr(new Date(base - back * 864e5)), j = await K.json("https://mesonet.agron.iastate.edu/geojson/cli.py?dt=" + ds), by = {}; (j.features || []).forEach(f => by[f.properties.station] = f.properties);
      const got = C.filter(c => by[c.id] && num(by[c.id].snowdepth) != null).length; if (got < 38 && back < 2 || !got) continue;
      day = ds; C.forEach(c => { c.depth = by[c.id] ? num(by[c.id].snowdepth) : null; });
      recs = Object.values(by).map(p => ({ n: String(p.name).replace(/\s+[A-Z]{2}$/, "").toLowerCase().replace(/(^|[\s.\-\/])([a-z])/g, (m, a, b) => a + b.toUpperCase()), s: p.state, hi: num(p.high), old: num(p.high_record), yr: [].concat(p.high_record_years || []) }))
        .filter(r => r.hi != null && r.old != null && r.yr.length && r.hi >= r.old && r.old > 0 && +r.yr[0] < YEAR && ST[r.s]).sort((a, b) => (b.hi - b.old) - (a.hi - a.old) || a.yr[0] - b.yr[0]);
      return; } throw new Error("no daily reports"); }

  /* ---- forecast snowfall from now to 7 AM on December 25 ---- */
  async function forecast(){ const q = C.slice(), go = async () => { for (let c; (c = q.shift());) { const end = xmas7(c), t0 = now(); if (t0 >= end) { c.fc = 0; continue; }
      try { const p = (await K.json("https://api.weather.gov/gridpoints/" + c.g)).properties; let mm = 0;
        for (const v of p.snowfallAmount.values) { const [a, d] = v.validTime.split("/"), m = d.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/), s = Date.parse(a), h = ((+m[1] || 0) * 24 + (+m[2] || 0)) * 36e5, e = s + h, o = Math.min(e, +end) - Math.max(s, +t0); if (o > 0 && h) mm += v.value * o / h; }
        c.fc = mm / 25.4; if (shown === c) panel(true); } catch(e) {} } };
    await Promise.all([go(), go(), go(), go()]); foot(); if (!C.some(c => c.fc != null)) throw new Error("no forecasts"); }

  /* ---- the map: dark land, white discs where snow is measured, red where it is forecast ---- */
  const cv = $("map"), g = cv.getContext("2d"), land = new Path2D(XM.land), inner = new Path2D(XM.inner); let W, H, S, OX, OY, D; const base = document.createElement("canvas");
  function size(){ const r = cv.getBoundingClientRect(); D = STREAM && !Q.has("hd") ? 1 : Math.min(2, devicePixelRatio || 1); W = cv.width = base.width = Math.round(r.width * D); H = cv.height = base.height = Math.round(r.height * D); S = Math.min(W / 935, H / 590); OX = (W - 935 * S) / 2 - 52 * S; OY = (H - 590 * S) / 2 - 5 * S;
    const b = base.getContext("2d"); b.setTransform(S, 0, 0, S, OX, OY); b.fillStyle = "#164536"; b.fill(land); b.strokeStyle = "rgba(244,236,220,.3)"; b.lineWidth = .8; b.lineJoin = "round"; b.stroke(inner); }
  addEventListener("resize", size); size();
  const flakes = Array.from({ length: STREAM ? 150 : 260 }, () => ({ x: Math.random(), y: Math.random(), z: .35 + Math.random() * .65, p: Math.random() * 6 }));
  const val = c => mode === "fc" ? c.fc : mode === "past" ? (c.of ? c.w / c.of : null) : c.depth;
  K.loop((dt, t) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.drawImage(base, 0, 0);
    // snowflakes show only over the land
    g.globalCompositeOperation = "source-atop"; g.fillStyle = "#fff"; for (const f of flakes) { f.y += dt * .035 * f.z; if (f.y > 1.02) { f.y = -.02; f.x = Math.random(); } g.globalAlpha = .5 * f.z; g.beginPath(); g.arc((f.x + Math.sin(t * .5 + f.p) * .006) * W, f.y * H, 2.6 * f.z * S * (K.portrait() ? 1.2 : 1), 0, 7); g.fill(); } g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    const u = K.portrait() ? 1.55 : 1.12, dots = [];
    for (const c of C) { const v = val(c), on = v != null && (mode === "past" ? v >= .005 : v >= .95), want = on ? (mode === "past" ? 5 + 13 * Math.sqrt(v) : 11 + Math.min(11, Math.sqrt(v) * 2.4)) : 2.3; c.r += (want - c.r) * Math.min(1, dt * 5); dots.push([c, on, v]); }
    dots.sort((a, b) => a[0].r - b[0].r);
    for (const [c, on, v] of dots) { const x = OX + c.x * S, y = OY + c.y * S, r = c.r * u * S; g.beginPath(); g.arc(x, y, r, 0, 7); if (on && r > 5 * S) { g.fillStyle = mode === "fc" ? "#a51c30" : "#fff"; g.fill(); g.lineWidth = 1.2 * S; g.strokeStyle = mode === "fc" ? "#f4ecdc" : "#164536"; g.stroke();
        const s = mode === "past" ? Math.round(v * 100) + "" : String(inch(v)); g.fillStyle = mode === "fc" ? "#fff" : "#12362b"; g.font = `650 ${Math.max(6, r * (s.length > 2 ? .82 : 1.05))}px Fraunces,Georgia,serif`; g.textAlign = "center"; g.textBaseline = "middle"; if (mode !== "past" || r > 8 * S) g.fillText(s, x, y + r * .06); }
      else { g.fillStyle = v == null ? "rgba(244,236,220,.3)" : "rgba(244,236,220,.8)"; g.fill(); } }
    if (shown) { const x = OX + shown.x * S, y = OY + shown.y * S, k = (t * .6) % 1, r = Math.max(8 * S, shown.r * u * S + 3 * S); g.strokeStyle = "#f2b632"; g.lineWidth = 2.6 * S; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.globalAlpha = 1 - k; g.beginPath(); g.arc(x, y, r + k * 22 * S, 0, 7); g.stroke(); g.globalAlpha = 1;
      const fs = 15 * u * S; g.font = `650 ${fs}px Fraunces,Georgia,serif`; g.textBaseline = "middle"; const w = g.measureText(shown.n).width, tx = K.clamp(x - w / 2, 6 * S, W - w - 6 * S), ty = y - r - fs * .95; g.textAlign = "left"; g.fillStyle = "#f2b632"; g.fillRect(tx - 4 * S, ty - fs * .68, w + 8 * S, fs * 1.32); g.fillStyle = "#12362b"; g.fillText(shown.n, tx, ty + fs * .04); } });

  /* ---- the panel ---- */
  const legend = () => { $("legend").innerHTML = mode === "past" ? '<span><i class="a"></i>Percent of Christmases since 1950 that were white</span>' : mode === "fc" ? '<span><i class="b"></i>1 in or more forecast, in inches</span><span><i class="c"></i>less than 1 in</span>' : '<span><i class="a"></i>1 in or more on the ground, in inches</span><span><i class="c"></i>less than 1 in</span>'; };
  const over = () => now() >= Date.parse(DAY + "T12:00:00Z");
  const whiteNow = () => C.filter(c => c.depth != null && c.depth >= .95), snowComing = () => C.filter(c => c.fc != null && c.fc >= .95);
  function city(c){ const d = c.depth, f = c.fc, done = day === DAY; let big, tail, line;
    if (done) { big = d == null ? "No report" : d >= .95 ? inch(d) + '<i>in on the ground</i>' : "Not white"; line = d == null ? "No snow depth was reported for December 25." : d >= .95 ? "A white Christmas, measured December 25." : d > 0 ? "Less than an inch on the ground on December 25." : "No snow on the ground on December 25."; }
    else { const F = f == null ? "" : f >= .1 ? `The forecast adds ${inch(f)} in by 7 AM Christmas morning.` : over() ? "" : "No measurable snow in the forecast before 7 AM Christmas morning.";
      if (d != null && d >= .95) { big = inch(d) + "<i>in on the ground</i>"; line = F; }
      else if (f != null && f >= .95) { big = inch(f) + "<i>in forecast</i>"; line = (d == null ? "" : d > 0 ? "Less than an inch on the ground now. " : "Bare ground now. ") + "Snow forecast by 7 AM Christmas morning."; }
      else { big = d == null ? "—" : d > 0 ? "&lt;1<i>in on the ground</i>" : "0<i>in on the ground</i>"; line = F; } }
    let cal = ""; for (let dec = 1950; dec <= 2020; dec += 10) { cal += `<span>${dec}s</span>`; for (let y = dec; y < dec + 10; y++) { const k = c.h[y - 1950]; cal += y === YEAR ? '<i class="now"></i>' : `<i class="${k === "1" ? "w" : k === "0" ? "" : "n"}"></i>`; } }
    return `<h2>${esc(c.n)}, ${ST[c.s] || c.s}</h2><div class="big">${big}</div><p>${line}</p><div class="cal">${cal}</div><div class="key"><span><i class="w"></i>White Christmas</span><span><i></i>Not white</span></div><p>${c.w} of ${c.of} Christmases on record since 1950 were white.${c.last ? c.last0 >= 2024 ? ` The last one was ${c.last}.` : "" : ""}</p><p class="s">${c.w ? `Deepest: ${c.mx[1]} in, ${c.mx[0]}.` : ""}${c.last0 < 2024 ? ` This station's record ends in ${c.last0}.` : ""}</p>`; }
  const rows = l => `<table>${l.map(([a, s, b]) => `<tr><td>${a}${s ? `<small>${s}</small>` : ""}</td><td>${b}</td></tr>`).join("")}</table>`;
  const SC = {
    now: () => { const w = whiteNow(), n = C.filter(c => c.depth != null).length; mode = "now";
      return `<h2>${day === DAY ? "Christmas Day, measured" : "On the ground, " + nice(day)}</h2><div class="big">${w.length}<i>of ${n} cities</i></div><p>${w.length === 1 ? "has" : "have"} at least 1 inch of snow on the ground.</p>` + rows(w.sort((a, b) => b.depth - a.depth).slice(0, 6).map(c => [esc(c.n) + ", " + c.s, "", inch(c.depth) + " in"])); },
    fc: () => { const w = snowComing(); if (!w.length || over() || C.filter(c => c.fc != null).length < 60) return null; mode = "fc";
      return `<h2>Snow forecast before Christmas morning</h2><div class="big">${w.length}<i>of ${C.filter(c => c.fc != null).length} cities</i></div><p>have at least 1 inch in the forecast between now and 7 AM December 25.</p>` + rows(w.sort((a, b) => b.fc - a.fc).slice(0, 6).map(c => [esc(c.n) + ", " + c.s, "", inch(c.fc) + " in"])); },
    rec: () => { if (recs.length < 4) return null; mode = "now"; return `<h2>Record highs, ${nice(day)}</h2><div class="big">${recs.length}<i>cities</i></div><p>tied or broke the record high for the date.</p>` + rows(recs.slice(0, 5).map(r => [esc(r.n) + ", " + r.s, `old record ${r.old}°, ${r.yr[0]}`, `<em>${r.hi}°F</em>`])); },
    sure: () => { mode = "past"; return `<h2>Most white Christmases since 1950</h2>` + rows(C.filter(c => c.of > 60).sort((a, b) => b.w / b.of - a.w / a.of).slice(0, 10).map(c => [esc(c.n) + ", " + c.s, "", `${c.w} of ${c.of}`])); },
    rare: () => { mode = "past"; return `<h2>Fewest white Christmases since 1950</h2>` + rows(C.filter(c => c.of > 60 && c.w && c.w < 9).sort((a, b) => a.w / a.of - b.w / b.of).slice(0, 7).map(c => [esc(c.n) + ", " + c.s, c.w < 4 ? [...c.h].map((k, i) => k === "1" ? 1950 + i : 0).filter(Boolean).join(", ") : "last in " + c.last, `${c.w} of ${c.of}`])); },
    warn: () => { const n = {}; K.nws.all.forEach(f => { const p = f.properties; if (!/^(Blizzard|Winter Storm|Ice Storm|Lake Effect Snow) Warning$/.test(p.event)) return; new Set((p.geocode && p.geocode.UGC || []).map(u => u.slice(0, 2))).forEach(s => { if (!ST[s]) return; const o = n[s] = n[s] || {}; o[p.event] = (o[p.event] || 0) + 1; }); }); const l = Object.entries(n).map(([s, o]) => [s, o, Object.values(o).reduce((a, b) => a + b, 0)]).sort((a, b) => b[2] - a[2]); if (!l.length) return null; mode = snowComing().length && !over() ? "fc" : "now";
      return `<h2>Winter warnings in effect now</h2><div class="big">${K.nws.bliz + K.nws.win + K.nws.ice}<i>warnings</i></div><p>${K.nws.bliz ? K.nws.bliz + " of them for blizzards. " : ""}National Weather Service, ${K.time(K.nws.at)} ${K.zone(K.nws.at)}.</p>` + rows(l.slice(0, 5).map(([s, o, t]) => [ST[s], Object.entries(o).map(([e, k]) => k + " " + e.replace(" Warning", "").toLowerCase()).join(", "), t])); } };
  // cities people see first: Grand Rapids, then the big and the most interesting ones
  const ORDER = () => { const lead = ["Grand Rapids", "Chicago", "Minneapolis", "New York", "Denver", "Detroit", "Boston", "Buffalo", "Dallas", "Seattle", "Anchorage", "Salt Lake City", "Philadelphia", "Des Moines", "Atlanta", "Cleveland"].map(n => C.find(c => c.n === n)), hot = snowComing().sort((a, b) => b.fc - a.fc), all = []; for (let i = 0; i < Math.max(lead.length, hot.length); i++) { if (lead[i]) all.push(lead[i]); if (hot[i]) all.push(hot[i]); } return [...new Set(all.concat(C))]; };
  const SHOW = ["now", "city", "fc", "city", "warn", "city", "rec", "city", "sure", "city", "rare", "city"]; let si = -1, ci = 0, cur = null, timer, seen = new Set();
  function panel(quiet){ const h = cur === "city" ? city(shown) : SC[cur](); if (h == null) return false; legend(); const p = $("panel"); if (quiet) { p.innerHTML = h; return true; } p.classList.add("out"); setTimeout(() => { p.innerHTML = h; p.classList.remove("out"); }, 460); return true; }
  function next(){ clearTimeout(timer); for (let k = 0; k < SHOW.length; k++) { si = (si + 1) % SHOW.length; cur = SHOW[si]; if (cur === "city") { if (seen.size >= C.length) seen.clear(); shown = ORDER().find(c => !seen.has(c)); seen.add(shown); if (mode === "past") mode = "now"; if (shown.fc >= .95 && !(shown.depth >= .95) && !over()) mode = "fc"; else mode = "now"; } else shown = null; if (panel()) break; }
    if (K.audio.on) K.audio.bell(cur === "city" ? 1318.5 : 1046.5, .035, 1.6); timer = setTimeout(next, cur === "city" ? 12e3 : 14e3); }
  function go(c){ clearTimeout(timer); shown = c; seen.add(c); cur = "city"; mode = c.fc >= .95 && !(c.depth >= .95) && !over() ? "fc" : "now"; panel(); timer = setTimeout(next, 30e3); }
  cv.addEventListener("click", e => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * D, y = (e.clientY - r.top) * D; let b = null, m = 40 * S; for (const c of C) { const d = Math.hypot(OX + c.x * S - x, OY + c.y * S - y); if (d < m) { m = d; b = c; } } if (b) go(b); });
  $("pick").innerHTML = "<option value=''>Pick a city</option>" + C.map((c, i) => [c.n + ", " + c.s, i]).sort().map(([n, i]) => `<option value="${i}">${esc(n)}</option>`).join(""); $("pick").onchange = e => { if (e.target.value !== "") go(C[+e.target.value]); };

  /* ---- countdown and footer ---- */
  function tick(){ const t = now(), end = Date.parse(DAY + "T05:00:00Z"), s = Math.max(0, Math.floor((end - t) / 1000)), b = $("count").children; if (s > 0) { const h = Math.floor(s / 3600), z = x => String(x).padStart(2, "0"); b[0].textContent = `${h}:${z(Math.floor(s / 60) % 60)}:${z(s % 60)}`; b[1].textContent = "until Christmas Day, Eastern time"; } else if (t < end + 864e5) { b[0].textContent = "Merry Christmas"; b[1].textContent = "December 25, " + YEAR; } else { b[0].textContent = "Christmas " + YEAR; b[1].textContent = "December 25"; } if (t >= end + 864e5) document.querySelector("h1").textContent = "Was it a white Christmas?"; }
  setInterval(tick, 1000); tick();
  function foot(){ const n = K.nws; if (n.at) $("f1").innerHTML = `In effect now: <b>${n.bliz}</b> blizzard warnings, <b>${n.win}</b> winter storm warnings, <b>${n.wwa}</b> winter weather advisories`; }
  let begun = false; const begin = () => { if (!begun && day) { begun = true; if (K.SEG) return; const w = Q.get("scene"); if (w && w !== "city") { si = SHOW.indexOf(w) - 1; } next(); if (Q.get("city")) go(C.find(c => c.n === Q.get("city")) || C[0]); } };
  K.every(20 * 60e3, async () => { await measured(); foot(); begin(); }); K.every(60 * 60e3, forecast); K.watchNWS(foot);
  if (K.SEG) $("foot").lastElementChild.textContent = "Earthlight · National Weather Service data · not an official warning service";
  if (!K.SEG) setTimeout(() => LABMUSIC("christmas"), 4000);

  /* ---- ?seg: one short run of screens, started by the station that holds this page (engine/whitexmas.js) ---- */
  const RUNS = [["now", "city", "fc", "city", "warn"], ["now", "city", "sure", "city", "rec"], ["fc", "city", "now", "city", "rare"]]; let run = 0;
  const ready = () => !!day && !!K.nws.at && (over() || C.filter(c => c.fc != null).length >= 60);
  function pickCity(){ if (seen.size >= C.length) seen.clear(); shown = ORDER().find(c => !seen.has(c)); seen.add(shown); mode = shown.fc >= .95 && !(shown.depth >= .95) && !over() ? "fc" : "now"; }
  function play(done){ clearTimeout(timer); K.paused = false; const list = RUNS[run++ % RUNS.length].slice(); let first = true;
    const step = () => { while (list.length) { cur = list.shift(); if (cur === "city") pickCity(); else shown = null; if (panel(first)) { if (first) $("panel").classList.remove("out"); first = false; timer = setTimeout(step, cur === "city" ? 12e3 : 14e3); return; } } done(); }; step(); }
  const stop = () => { clearTimeout(timer); K.paused = true; };
  window.XT = { C, SC, next, go, ready, play, stop, get recs(){ return recs; } };
})();
