/* Every Hurricane Since 1851 (private test, 12/23/2026). All tracks, winds and pressures are NOAA best-track data (HURDAT2). */
"use strict";
(() => {
  const { $, esc, nf, mix, clamp, ease, STREAM, Q } = K, DAY = 864e5, TAU = 6.2832;
  const my = la => -Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * 180 / Math.PI;
  const mph = kt => Math.round(kt * 1.15078 / 5) * 5, cat = w => w >= 137 ? 5 : w >= 113 ? 4 : w >= 96 ? 3 : w >= 83 ? 2 : w >= 64 ? 1 : 0;
  const date = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8));
  const S = HD.H.map(([id, n, d, w, p, tr, ex, lf]) => { const a = tr.split(",").map(Number), pts = []; let la = 0, lo = 0, h = 0; for (let i = 0, k = 0; i < a.length; i += 3, k++) { la += a[i]; lo += a[i + 1]; if (k) h += (ex && ex[k]) || 6; pts.push([lo / 10, my(la / 10), a[i + 2] * 5, h, la / 10]); }
    return { id, n, atl: id[0] === "A", y: +id.slice(4), t0: date(d), end: h, w, p, c: cat(w), pts, lf }; });
  const Y0 = 1851, Y1 = 2025, by = {}; for (let y = Y0; y <= Y1; y++) by[y] = []; S.forEach(s => by[s.y].push(s));
  const LABEL = { AL011900: "Galveston hurricane", AL031935: "Labor Day hurricane", AL061938: "New England hurricane" }, name = s => LABEL[s.id] || (s.n === "Unnamed" ? "Unnamed" : s.n);
  const ATL = S.filter(s => s.atl);

  /* storms that get their own close-up: every line is from the best-track file or the NHC history page */
  const STOP = {
    AL011900: "About 8,000 deaths in Galveston, Texas. Estimates range from 6,000 to 12,000 (National Hurricane Center).",
    AL031935: "Crossed the Florida Keys at 185 mph. No Atlantic hurricane has made landfall with stronger winds. Two later ones tied it.",
    AL061938: "Reached Long Island, New York, as a Category 3, moving at 60 to 70 mph (National Hurricane Center).",
    AL091969: "Hit Mississippi as a Category 5. It destroyed all the wind instruments in the landfall area (National Hurricane Center).",
    AL081988: "Its pressure fell to 888 millibars, the lowest measured in the Atlantic until 2005.",
    AL041992: "Hit south Florida at 165 mph, a Category 5.",
    AL131998: "An estimated 9,000 deaths in Central America, with another 9,000 people missing (National Hurricane Center).",
    AL122005: "Peaked at 175 mph over the Gulf, then hit Louisiana at 125 mph.",
    AL252005: "882 millibars: the lowest pressure of any Atlantic hurricane on record.",
    EP202015: "215 mph: the strongest winds of any hurricane in this record, in either ocean.",
    AL052019: "Hit the Bahamas at 185 mph, tied for the strongest landfall in the Atlantic record.",
    AL132025: "190 mph, tied with Allen in 1980 for the strongest winds in the Atlantic record. Hit Jamaica at 185 mph." };
  const CITY = [["Miami, Florida", 25.77, -80.19], ["New Orleans, Louisiana", 29.95, -90.07], ["Cape Hatteras, North Carolina", 35.25, -75.53], ["Havana, Cuba", 23.11, -82.37], ["New York City", 40.71, -74.0], ["Galveston, Texas", 29.3, -94.8], ["San Juan, Puerto Rico", 18.47, -66.1], ["Tampa, Florida", 27.95, -82.46], ["Charleston, South Carolina", 32.78, -79.93], ["Bermuda", 32.3, -64.78]];
  const near = (la, lo, mi) => S.filter(s => { const k = Math.cos(la * Math.PI / 180) * 69.17; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i]; if (Math.max(a[2], b[2]) < 64 || Math.min(Math.abs(a[4] - la), Math.abs(b[4] - la)) > 9) continue; for (let f = 0; f <= 1; f += .1) if (mix(a[2], b[2], f) >= 64 && Math.hypot((mix(a[0], b[0], f) - lo) * k, (mix(a[4], b[4], f) - la) * 69.1) <= mi) return true; } return false; });

  /* ---- camera and layers ---- */
  const cv = $("c"), g = cv.getContext("2d", { alpha: false }), P = { land: new Path2D(HD.land), bor: new Path2D(HD.bor), st: new Path2D(HD.st) }, layer = () => document.createElement("canvas");
  const map = layer(), acc = layer(), OV = 1.7, LW = () => map.width, LH = () => map.height, setL = (x, c) => { const k = c.s * D * LK; x.setTransform(k, 0, 0, k, map.width / 2 - c.x * k, map.height / 2 - c.y * k); }; let LK = 1; let D = 1, W, H, cam, to, from, ct = 1, drawnCam = null, done = [];
  const home = () => K.portrait() ? { x: -74, y: my(19), s: innerWidth / 54 } : { x: -73, y: my(23.5), s: innerWidth / 118 };
  const set = (x, c) => x.setTransform(D * c.s, 0, 0, D * c.s, W / 2 - c.x * c.s * D, H / 2 - c.y * c.s * D);
  const col = (w, a) => w >= 96 ? `rgba(255,111,78,${a})` : w >= 64 ? `rgba(255,226,168,${a})` : `rgba(95,183,180,${a})`, band = w => w >= 96 ? 2 : w >= 64 ? 1 : 0;
  function trail(x, s, upto, a, wd, c){ let i = 1, px = 1 / c.s; x.lineCap = "round"; x.lineJoin = "round"; for (; i < s.pts.length && s.pts[i - 1][3] < upto;) { const b = band(Math.max(s.pts[i - 1][2], s.pts[i][2])); x.beginPath(); x.moveTo(s.pts[i - 1][0], s.pts[i - 1][1]); while (i < s.pts.length && s.pts[i - 1][3] < upto && band(Math.max(s.pts[i - 1][2], s.pts[i][2])) === b) { const p = s.pts[i - 1], q = s.pts[i], f = Math.min(1, (upto - p[3]) / (q[3] - p[3] || 1)); x.lineTo(mix(p[0], q[0], f), mix(p[1], q[1], f)); i++; } x.strokeStyle = col(b === 2 ? 100 : b ? 70 : 0, b ? a : a * .55); x.lineWidth = px * wd * (b === 2 ? 1.5 : b ? 1.15 : .8); x.stroke(); } }
  function base(c){ const x = map.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#04262f"; x.fillRect(0, 0, LW(), LH()); setL(x, c); const px = 1 / c.s;
    x.strokeStyle = "rgba(233,243,238,.07)"; x.lineWidth = px; x.beginPath(); for (let lo = -170; lo <= 20; lo += 10) { x.moveTo(lo, my(-10)); x.lineTo(lo, my(72)); } for (let la = 0; la <= 70; la += 10) { x.moveTo(-175, my(la)); x.lineTo(25, my(la)); } x.stroke();
    x.fillStyle = "#0d4450"; x.fill(P.land); x.strokeStyle = "rgba(233,243,238,.42)"; x.lineWidth = px; x.stroke(P.land); x.strokeStyle = "rgba(233,243,238,.2)"; x.stroke(P.bor); x.strokeStyle = "rgba(233,243,238,.13)"; x.stroke(P.st);
    const y = acc.getContext("2d"); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, LW(), LH()); y.globalCompositeOperation = "lighter"; setL(y, c); done.forEach(s => trail(y, s, 1e9, .2, 1, c)); drawnCam = { ...c }; }
  function size(){ const o = cv.width + "x" + cv.height; D = K.size(cv, 1.6); W = cv.width; H = cv.height; if (o !== W + "x" + H) { LK = D > 1.2 ? .75 : 1; map.width = acc.width = Math.round(W * OV * LK); map.height = acc.height = Math.round(H * OV * LK); if (st === "run" || !cam) cam = home(); base(cam); bars(true); } }
  const fly = (c, t) => { from = { ...cam }; to = c; ct = 0; fly.t = t || 1.8; };

  /* ---- the year bars ---- */
  let bc = null; const mxY = Math.max(...Object.values(by).map(l => l.length));
  function bars(fresh){ const b = $("b"), r = b.getBoundingClientRect(), w = Math.round(r.width * D), h = Math.round(r.height * D); if (!w) return; if (fresh || !bc) { bc = 1; b.width = w; b.height = h; } const x = b.getContext("2d"); x.clearRect(0, 0, w, h); const n = Y1 - Y0 + 1, bw = w / n, top = h * .78;
    for (let y = Y0; y <= Y1; y++) { const l = by[y], past = y <= year, k = (y - Y0) * bw, u = top / mxY, tot = l.length * u, maj = l.filter(s => s.c >= 3).length * u; x.globalAlpha = y === year ? 1 : past ? .8 : .28; x.fillStyle = y === year ? "#fff" : "#ffe2a8"; x.fillRect(k, top - tot, Math.max(1, bw - 1.2 * D), tot - maj); x.fillStyle = "#ff6f4e"; x.fillRect(k, top - maj, Math.max(1, bw - 1.2 * D), maj); }
    x.globalAlpha = .75; x.fillStyle = "#e9f3ee"; x.font = `600 ${h * .19}px "Barlow C",sans-serif`; x.textAlign = "left"; for (const y of K.portrait() ? [1851, 1900, 1950, 2000] : [1851, 1875, 1900, 1925, 1950, 1975, 2000, 2025]) { const k = (y - Y0) * bw; x.textAlign = y > 2015 ? "right" : "left"; x.fillText(y, y > 2015 ? w : k, h * .985); } x.globalAlpha = 1; }

  /* ---- story ---- */
  let st = "", year = Y0, sim = 0, live = [], queue = [], shot = null, near1 = null, tEnd = 0, speed = 1, ci = 0, seenStops = new Set(), place = null, list = [], rings = [], after = null, lastMonth = "";
  const startYear = y => { year = y; queue = by[y].slice(); live = []; list = []; sim = queue.length ? queue[0].t0 - 2 * DAY : 0; $("yr").textContent = y; $("names").innerHTML = ""; bars(); head(); lastMonth = ""; yearHold = queue.length ? 0 : .8; };
  let yearHold = 0;
  function head(){ const f = done.filter(s => s.atl).length + live.filter(o => o.s.atl).length, p = done.length + live.length - f; $("f1").innerHTML = `Atlantic since 1851: <b>${nf(f)}</b> hurricanes`; $("f2").innerHTML = p ? `Eastern Pacific since 1949: <b>${nf(p)}</b>` : `<b>${nf([...done, ...live.map(o => o.s)].filter(s => s.c >= 3).length)}</b> at 111 mph or more`; }
  const NOTE = [523.25, 440, 392, 329.63, 261.63, 196]; // one note for each hurricane: the stronger the storm, the lower the note
  function born(s){ live.push({ s }); K.audio.bell(NOTE[s.c], .05 + s.c * .014, 1.8 + s.c * .5, "triangle"); const e = document.createElement("div"); e.innerHTML = `<span>${esc(name(s))}</span><b class="${s.c >= 3 ? "m" : ""}">${mph(s.w)} mph</b>`; $("names").prepend(e); while ($("names").children.length > 10) $("names").lastChild.remove(); head(); }
  function pos(s, h){ let i = 1; while (i < s.pts.length - 1 && s.pts[i][3] < h) i++; const p = s.pts[i - 1], q = s.pts[i] || p, f = clamp((h - p[3]) / (q[3] - p[3] || 1), 0, 1); return [mix(p[0], q[0], f), mix(p[1], q[1], f), f < .5 ? p[2] : q[2], mix(p[2], q[2], f)]; }
  function finish(s){ done.push(s); if (!drawnCam) return; const y = acc.getContext("2d"); setL(y, drawnCam); trail(y, s, 1e9, .2, 1, drawnCam); }
  const box = (pts, wide) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; pts.forEach(p => { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }); const port = K.portrait(), w = innerWidth, h = innerHeight, fw = port ? .8 : .52, fh = port ? .34 : .62, s = clamp(Math.min(w * fw / (b - a + 2), h * fh / (d - c + 2)), home().s, home().s * (wide || 3.2)); return { s, x: (a + b) / 2 - (port ? 0 : w * .14 / s), y: (c + d) / 2 + (port ? -h * .03 : h * .07) / s }; };
  function closeup(s, then){ st = "shot"; after = then || null; shot = { s, h: 0, dur: 9, t: 0 }; seenStops.add(s.id); const strong = s.pts.filter(p => p[2] >= 50); fly(box(strong.length > 2 ? strong : s.pts)); document.body.classList.add("card"); const d0 = new Date(s.t0), fd = d0.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    const days = Math.round(s.end / 24), L = s.lf.length ? `${s.lf.length} landfall${s.lf.length > 1 ? "s" : ""} at hurricane strength.` : "", txt = STOP[s.id] || `Top winds ${mph(s.w)} mph${s.p ? `, lowest pressure ${s.p} millibars` : ""}. Tracked for ${days} day${days === 1 ? "" : "s"}. ${L}`;
    $("card").innerHTML = `<h2>${esc(LABEL[s.id] || (s.n === "Unnamed" ? "Unnamed hurricane" : "Hurricane " + s.n))}</h2><div class="d">Formed ${fd}</div><div class="v"><span id="sv"></span><i>mph</i></div><div class="k" id="sk"></div><p>${esc(txt)}</p>`; K.audio.bell(130.8, .12, 4); }
  function city(c, then){ st = "city"; after = then || null; const [n, la, lo] = c, hits = near(la, lo, 75), sofar = hits.filter(s => s.y <= year || then === "free"); place = { la, lo, hits: sofar, t: 0 }; const s = home().s * (K.portrait() ? 3 : 3.4); fly({ s, x: lo - (K.portrait() ? 0 : innerWidth * .15 / s), y: my(la) + (K.portrait() ? -innerHeight * .02 : 0) / s }); document.body.classList.add("card");
    const maj = sofar.slice().sort((a, b) => b.y - a.y).slice(0, 5); $("card").innerHTML = `<h2>${esc(n)}</h2><div class="d">1851 to ${then === "free" ? Y1 : year}</div><div class="v">${sofar.length}</div><p>hurricanes passed within 75 miles at hurricane strength.</p><ol>${maj.map(s => `<li><span>${s.y} ${esc(name(s))}</span><b>${mph(s.w)} mph peak</b></li>`).join("")}</ol>`; place.end = 11; K.audio.bell(196, .1, 3); }
  function board(){ st = "board"; place = null; fly(home()); document.body.classList.add("card"); board.t = 0; head(); const top = ATL.slice().sort((a, b) => b.w - a.w || a.y - b.y).filter(s => s.w >= 160); $("card").innerHTML = `<h2>Strongest winds in the Atlantic since 1851</h2><ol>${top.map(s => `<li><span>${esc(name(s))}, ${s.y}</span><b>${mph(s.w)} mph</b></li>`).join("")}</ol><p>${nf(ATL.length)} hurricanes. ${ATL.filter(s => s.c === 5).length} reached Category 5.</p>`; }
  const resume = () => { document.body.classList.remove("card"); st = "run"; shot = null; place = null; fly(home(), 1.4); };
  // jump: everything before year y is already on the map
  function jump(y){ y = clamp(y, Y0, Y1); done = S.filter(s => s.y < y); live = []; CITY.at.forEach((v, i) => v.used = v.y < y); seenStops = new Set(Object.keys(STOP).filter(id => +id.slice(4) < y)); startYear(y); base(drawnCam || cam); resume(); }
  CITY.at = [1880, 1910, 1928, 1945, 1956, 1965, 1980, 1995, 2010, 2021].map(y => ({ y, used: false }));

  function step(dt){ if (st === "run") { if (yearHold > 0) { yearHold -= dt; if (yearHold <= 0) nextYear(); return; }
      const busy = live.length, v = (busy ? 40 : 400) * speed * DAY; sim += dt * v; if (!busy && queue.length && sim > queue[0].t0) sim = Math.max(queue[0].t0, sim - dt * v);
      while (queue.length && queue[0].t0 <= sim) { const s = queue.shift(); if (STOP[s.id] && !seenStops.has(s.id)) { born(s); closeup(s); live = live.filter(o => o.s !== s); return; } born(s); }
      for (const o of live.slice()) { const h = (sim - o.s.t0) / 36e5; for (const l of o.s.lf) { const k = o.s.id + l[3]; const lh = (date(String(l[3])) - o.s.t0) / 36e5 + 12; if (h >= lh && !o[k]) { o[k] = 1; rings.push({ x: l[1], y: my(l[0]), t: 0, w: l[2] }); if (o.s.c >= 3) K.audio.boom(.16, .9); } } if (h >= o.s.end) { live.splice(live.indexOf(o), 1); finish(o.s); } }
      const m = new Date(sim).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" }); if (m !== lastMonth) { lastMonth = m; const n = by[year].length; $("md").textContent = n ? `${m} · ${n} hurricane${n > 1 ? "s" : ""} this year` : ""; }
      if (!queue.length && !live.length) nextYear(); }
    else if (st === "shot") { shot.t += dt; const k = clamp((shot.t - 1.4) / shot.dur, 0, 1); shot.h = k * shot.s.end; const p = pos(shot.s, shot.h); $("sv").textContent = mph(p[2]); const c = cat(p[2]); $("sk").textContent = c ? "Category " + c : ""; for (const l of shot.s.lf) { const lh = (date(String(l[3])) - shot.s.t0) / 36e5 + 12; if (shot.h >= lh && !shot[l[3] + l[0]]) { shot[l[3] + l[0]] = 1; rings.push({ x: l[1], y: my(l[0]), t: 0, w: l[2] }); K.audio.boom(.3, 1.4); } }
      if (k >= 1 && !shot.held) { shot.held = shot.t; let pk = shot.s.w; $("sv").textContent = mph(pk); $("sk").textContent = "Peak: Category " + shot.s.c; } if (shot.held && shot.t > shot.held + 4) { if (!done.includes(shot.s)) finish(shot.s); after ? after() : resume(); } }
    else if (st === "city") { place.t += dt; if (place.t > place.end) resume(); }
    else if (st === "board") { board.t += dt; if (board.t > 14) { done = []; seenStops.clear(); CITY.at.forEach(v => v.used = false); startYear(Y0); base(cam); resume(); } } }
  function nextYear(){ const c = CITY.at.find(v => !v.used && v.y <= year); if (c) { c.used = true; city(CITY[CITY.at.indexOf(c) % CITY.length]); return; } if (year >= Y1) return board(); startYear(year + 1); }

  /* ---- drawing ---- */
  function swirl(x, y, w, t, c, big){ const r = (4 + Math.max(0, w - 30) * .085) * (big || 1) * (innerWidth / 1920 * .5 + .62), px = W / 2 + (x - c.x) * c.s * D, py = H / 2 + (y - c.y) * c.s * D; g.setTransform(D, 0, 0, D, px, py); g.rotate(-t * 5); g.strokeStyle = g.fillStyle = w >= 64 ? "#fff" : "#a9dcd9"; g.lineWidth = r * .34; g.lineCap = "round"; g.beginPath(); g.arc(0, 0, r * .62, 0, TAU); w >= 64 ? g.fill() : g.stroke(); if (w >= 34) for (let k = 0; k < 2; k++) { g.beginPath(); g.arc(r * (k ? -.62 : .62), 0, r * 1.0, k ? Math.PI * .02 : Math.PI * 1.02, k ? Math.PI * .56 : Math.PI * 1.56); g.stroke(); } if (w >= 64) { g.fillStyle = "#04262f"; g.beginPath(); g.arc(0, 0, r * .22, 0, TAU); g.fill(); } }
  function frame(dt, t){ size(); step(Math.min(dt, .06)); if (ct < 1) { ct = Math.min(1, ct + dt / fly.t); const e = ease(ct), z = Math.exp(mix(Math.log(from.s), Math.log(to.s), e)), q = Math.abs(from.s - to.s) < 1e-6 ? e : (1 / from.s - 1 / z) / (1 / from.s - 1 / to.s); cam = { s: z, x: mix(from.x, to.x, q), y: mix(from.y, to.y, q) }; if (ct >= 1) { cam = { ...to }; base(cam); } }
    const c = cam, k = c.s / drawnCam.s; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; if (k < 1 || ct < 1) { g.fillStyle = "#04262f"; g.fillRect(0, 0, W, H); } const ox = W / 2 + ((drawnCam.x - c.x) * c.s) * D - W * OV / 2 * k, oy = H / 2 + ((drawnCam.y - c.y) * c.s) * D - H * OV / 2 * k; g.drawImage(map, ox, oy, W * OV * k, H * OV * k); g.globalAlpha = st === "shot" ? .4 : st === "city" ? .3 : 1; g.globalCompositeOperation = "lighter"; g.drawImage(acc, ox, oy, W * OV * k, H * OV * k); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    if (st === "run") for (const o of live) { const h = (sim - o.s.t0) / 36e5; set(g, c); trail(g, o.s, h, .95, 2.1, c); const p = pos(o.s, h); swirl(p[0], p[1], p[3], t, c); }
    if (st === "shot") { const s = shot.s; set(g, c); trail(g, s, shot.h, 1, 4.2, c); if (!shot.held) { const p = pos(s, shot.h); swirl(p[0], p[1], p[3], t, c, 2.1); } }
    if (st === "city") { const n = Math.floor(clamp((place.t - 1.2) / 4, 0, 1) * place.hits.length); set(g, c); for (let i = 0; i < n; i++) trail(g, place.hits[i], 1e9, .75, 1.9, c); const px = W / 2 + (place.lo - c.x) * c.s * D, py = H / 2 + (my(place.la) - c.y) * c.s * D, r = 75 / 69.17 / Math.cos(place.la * Math.PI / 180) * c.s * D; g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = "#fff"; g.lineWidth = 3 * D; g.beginPath(); g.arc(px, py, r, 0, TAU); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(px, py, 5 * D, 0, TAU); g.fill(); }
    g.setTransform(1, 0, 0, 1, 0, 0); for (const r of rings) { r.t += dt; const u = r.t / 1.5; if (u > 1) continue; g.strokeStyle = r.w >= 96 ? "#ff6f4e" : "#fff"; g.globalAlpha = 1 - u; g.lineWidth = 3 * D; g.beginPath(); g.arc(W / 2 + (r.x - c.x) * c.s * D, H / 2 + (r.y - c.y) * c.s * D, (6 + u * 46) * D, 0, TAU); g.stroke(); } g.globalAlpha = 1; rings = rings.filter(r => r.t < 1.5); }

  /* ---- controls on the website ---- */
  $("bars").onclick = e => { const r = $("bars").getBoundingClientRect(); jump(Y0 + Math.floor((e.clientX - r.left) / r.width * (Y1 - Y0 + 1))); };
  const key = s => `${name(s)} ${s.y}`, idx = {}; S.filter(s => s.n !== "Unnamed" || LABEL[s.id]).forEach(s => idx[key(s).toLowerCase()] = s); $("dl").innerHTML = Object.values(idx).reverse().map(s => `<option value="${esc(key(s))}">`).join("");
  $("q").onchange = e => { const v = e.target.value.trim().toLowerCase(), s = idx[v] || Object.values(idx).reverse().find(s => name(s).toLowerCase().startsWith(v)); if (v && s) { closeup(s); e.target.value = ""; e.target.blur(); } };
  $("near").onclick = () => city(CITY[ci++ % CITY.length], "free"); $("sp").onclick = e => { speed = speed === 1 ? 4 : 1; e.target.textContent = speed === 1 ? "Faster" : "Normal speed"; };
  cv.addEventListener("click", e => { const lo = cam.x + (e.clientX - innerWidth / 2) / cam.s, yy = cam.y + (e.clientY - innerHeight / 2) / cam.s, la = (2 * Math.atan(Math.exp(-yy * Math.PI / 180)) - Math.PI / 2) * 180 / Math.PI; city([`${Math.abs(la).toFixed(1)}°${la >= 0 ? "N" : "S"}, ${Math.abs(lo).toFixed(1)}°${lo < 0 ? "W" : "E"}`, la, lo], "free"); });

  /* ---- live: storms NHC is tracking right now, or days to the next season ---- */
  K.every(15 * 60e3, async () => { let l = null; try { const j = await K.json("https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/nhc/CurrentStorms.json", { cache: "no-store" }); l = j.activeStorms; } catch(e) {} const n = new Date(), nx = Date.UTC(n.getUTCFullYear() + (n.getUTCMonth() > 4 ? 1 : 0), 5, 1), d = Math.ceil((nx - n) / DAY), off = n.getUTCMonth() < 5 || n.getUTCMonth() > 10; $("f3").innerHTML = l && l.length ? "Active now: <b>" + l.slice(0, 3).map(s => esc(s.name)).join(", ") + "</b>" : off ? `Next Atlantic season starts in <b>${d} days</b>` : l ? "No storms active now" : ""; });
  st = "run"; size(); startYear(Y0); if (Q.get("year")) jump(+Q.get("year")); if (Q.get("storm")) closeup(S.find(s => s.id === Q.get("storm"))); if (Q.get("city")) city(CITY[+Q.get("city")], "free"); if (Q.has("board")) { jump(Y1); done = S.slice(); base(cam); board(); }
  if (document.fonts) document.fonts.ready.then(() => bars(true)); K.loop(frame); window.HT = { S, jump, closeup, city, board, get st(){ return st; }, get year(){ return year; } };
})();
