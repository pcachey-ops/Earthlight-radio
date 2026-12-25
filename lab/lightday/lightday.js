/* One Light-Day. Light leaving Earth spreads out as a growing sphere. Cut through the middle, everything that happened here in the past day is a ring:
   the older, the farther out. Voyager 1 is a little more than one light-day away, so it marks the edge. A needle plays the rings from the edge (a day ago) to the
   center (now), the way the Golden Record on Voyager is played, from the outside in.
   Scenes: day (24 hours) > hello (greetings) > years (100 light-years) > dot (Voyager 1's picture of Earth) and round again.
   ?scene=years starts there, &hold stays, &skip=40 starts 40 seconds in, ?stream = no buttons. */
"use strict";
(() => {
const A = Astronomy, $ = K.$, esc = K.esc, nf = K.nf, mix = K.mix, clamp = K.clamp, ease = K.ease;
const AU = 149597870.7, C = 299792.458, MI = .621371, RAD = Math.PI / 180, HR = 36e5, YR = 365.25 * 864e5, ET = "America/New_York", TAU = Math.PI * 2;
const INK = { sun: "#fff3cf", quake: "#3a1206", wx: "#0d3b4a", launch: "#9c1c0c", year: "#3a1206", you: "#fff" };
const LIST = { sun: "sunrise", quake: "earthquake", wx: "weather report", launch: "rocket launch" };

/* ---------- where the spacecraft and planets are ---------- */
const memo = {}, keep = (k, ms, f) => { const c = memo[k], n = Date.now(); if (c && n - c.t < ms) return c.v; const v = f(); memo[k] = { t: n, v }; return v; };
const unit = (ra, de) => [Math.cos(de * RAD) * Math.cos(ra * RAD), Math.cos(de * RAD) * Math.sin(ra * RAD), Math.sin(de * RAD)];
const sunFrom = t => { const s = A.GeoVector("Sun", new Date(t), false); return [s.x, s.y, s.z]; };          // au, seen from Earth
const hyp = v => Math.hypot(v[0], v[1], v[2]), EPS = 23.4393 * RAD;
const lonOf = v => Math.atan2(v[1] * Math.cos(EPS) + v[2] * Math.sin(EPS), v[0]);                             // direction seen from above the solar system
/* Voyager 1: exactly one light-day from Earth at 10:16:07 UTC on Nov 18, 2026, moving away from the Sun at 61,155 km/h (NASA/JPL).
   Voyager 2 and New Horizons: distance from the Sun and speed on Dec 10, 2026 (JPL ephemerides). Earth's own movement is computed. */
const T1 = Date.parse("2026-11-18T10:16:07Z"), T2 = Date.UTC(2026, 11, 10, 21, 3);
const V1 = (() => { const u = unit(258.8, 12.4), s = sunFrom(T1), b = -(u[0] * s[0] + u[1] * s[1] + u[2] * s[2]), D = 86400 * C / AU; return { u, t: T1, r: b + Math.sqrt(b * b - hyp(s) ** 2 + D * D), v: 61155 / 3600 }; })();
const CRAFT = { v1: V1, v2: { u: unit(301.5, -59.62), t: T2, r: 144.656, v: 15.255 }, nh: { u: unit(289.25, -20.27), t: T2, r: 66.25, v: 13.558 } };
const at = (c, t) => { const s = sunFrom(t), r = c.r + c.v * (t - c.t) / 1000 / AU; return c.u.map((x, i) => x * r + s[i]); };
const craft = k => keep(k, 6e4, () => { const p = at(CRAFT[k], Date.now()); return { h: hyp(p) * AU / C / 3600, lon: lonOf(p) }; });
const v1km = () => { const c = keep("v1km", 6e4, () => { const n = Date.now(), a = hyp(at(V1, n)) * AU, b = hyp(at(V1, n + 6e4)) * AU; return { n, a, k: (b - a) / 6e4 }; }); return c.a + c.k * (Date.now() - c.n); };
const planet = b => keep(b, 6e5, () => { const g = A.GeoVector(b, new Date(), false), v = [g.x, g.y, g.z]; return { h: hyp(v) * AU / C / 3600, lon: lonOf(v) }; });

/* ---------- the day's events ---------- */
const RAW = "https://raw.githubusercontent.com/pcachey-ops/earthlight-radio/data/";
const F = { quakes: [], wx: [], launches: [], dsn: null };
const DIR = { N: "north", S: "south", E: "east", W: "west", NE: "northeast", NW: "northwest", SE: "southeast", SW: "southwest", NNE: "north-northeast", NNW: "north-northwest", ENE: "east-northeast", ESE: "east-southeast", WNW: "west-northwest", WSW: "west-southwest", SSE: "south-southeast", SSW: "south-southwest" };
const place = p => String(p || "").replace(/^(\d+) km ([NSEW]{1,3}) of /, (_, k, d) => `${Math.max(1, Math.round(k * MI))} mi ${DIR[d] || d} of `);
const ST = { AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming" };
K.every(5 * 6e4, async () => { const j = await K.json("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson", { cache: "no-store" });
  F.quakes = j.features.filter(f => f.properties.type === "earthquake" && Date.now() - f.properties.time < 26 * HR).sort((a, b) => b.properties.mag - a.properties.mag).slice(0, 18)
    .map(f => ({ kind: "quake", t: f.properties.time, mag: f.properties.mag, title: `Magnitude ${f.properties.mag.toFixed(1)} earthquake`, where: place(f.properties.place) })); build(); });
/* National Weather Service local storm reports: from each third of the day the deepest snow, the strongest wind gust and the heaviest rain, each state at most twice */
K.every(10 * 6e4, async () => { const j = await K.json("https://mesonet.agron.iastate.edu/geojson/lsr.geojson?hours=25"), out = [], used = {}, n = Date.now();
  const R = j.features.map(f => f.properties).map(p => ({ p, t: Date.parse(p.valid), m: +p.magnitude })).filter(r => r.m > 0 && ST[r.p.st] && r.t < n);
  const kinds = [[/^SNOW$/, r => r.m <= 60, 3, r => `${+r.m.toFixed(1)} ${r.m === 1 ? "inch" : "inches"} of snow reported`], [/WND GST$/, r => r.m <= 150, 50, r => `${Math.round(r.m)} mph wind gust`], [/^RAIN$|HEAVY RAIN/, r => r.m <= 25, 2, r => `${+r.m.toFixed(1)} inches of rain reported`], [/^HAIL$/, r => r.m <= 6, 1, r => `${+r.m.toFixed(2)}-inch hail`]];
  for (let k = 0; k < 3; k++) for (const [re, ok, min, say] of kinds) { const l = R.filter(r => re.test(r.p.typetext) && ok(r) && r.m >= min && n - r.t >= k * 8 * HR && n - r.t < (k + 1) * 8 * HR && (used[r.p.st] || 0) < 2).sort((a, b) => b.m - a.m)[0]; if (!l) continue; used[l.p.st] = (used[l.p.st] || 0) + 1;
    out.push({ kind: "wx", t: l.t, title: say(l), where: `${/^\d+(\.\d+)?\s+[NSEW]{1,3}\s/.test(l.p.city) ? "Near " : ""}${l.p.city.replace(/^\d+(\.\d+)?\s+[NSEW]{1,3}\s+/, "")}, ${ST[l.p.st]}` }); }
  F.wx = out; build(); });
/* Launch Library 2 allows few calls an hour: at most one per 30 minutes, kept in the browser */
K.every(30 * 6e4, async () => { const key = "el_ll_lightday"; let c = null; try { c = JSON.parse(localStorage.getItem(key)); } catch(e) {}
  if (!c || Date.now() - c.t > 29 * 6e4) { let l = c ? c.l : []; try { l = (await K.json("https://ll.thespacedevs.com/2.2.0/launch/previous/?limit=8&mode=list")).results.map(r => ({ name: r.name, net: r.net, st: (r.status || {}).id, loc: r.location || "" })); } catch(e) {} c = { t: Date.now(), l }; try { localStorage.setItem(key, JSON.stringify(c)); } catch(e) {} }
  F.launches = c.l.filter(r => (r.st === 3 || r.st === 4 || r.st === 7) && Date.now() - Date.parse(r.net) < 26 * HR).map(r => ({ kind: "launch", t: Date.parse(r.net), title: r.name.split("|")[0].trim() + " rocket launch", where: String(r.loc || r.name.split("|")[1] || "").replace(/, USA$/, "").trim() })); build(); });
K.every(10 * 6e4, async () => { const j = await K.json(RAW + "space/now.json", { cache: "no-store" }); F.dsn = Date.now() - Date.parse(j.at) < 3 * HR ? { at: new Date(j.at), l: [...new Set((j.dsn || []).filter(d => d.up || d.down).flatMap(d => d.targets.map(t => t.name)))] } : null; });
function sunrises(){ const n = Date.now(); return keep("suns", 10 * 6e4, () => WORDS.CITIES.map(([name, la, lo, tz]) => { try { const e = A.SearchRiseSet("Sun", new A.Observer(la, lo, 0), 1, new Date(n - 24.2 * HR), 1.1); if (!e || +e.date > n) return null;
  return { kind: "sun", t: +e.date, lat: la, title: "Sunrise in " + name, where: `${K.time(e.date, tz)} local time` }; } catch(x) { return null; } }).filter(Boolean)); }
let DAY = [], RIM = 24.06;
function build(){ RIM = craft("v1").h; const n = Date.now(); DAY = [...sunrises(), ...F.quakes, ...F.wx, ...F.launches].filter(e => n - e.t > 0 && n - e.t < RIM * HR).sort((a, b) => a.t - b.t); inkDirty = true; }

/* ---------- the century ---------- */
const STARS = WORDS.STARS.map(([n, con, ly, ra, de]) => ({ n, con, ly, lon: lonOf(unit(ra * 15, de)) }));
const YEARS = WORDS.YEARS.map(([d, title], i) => { const t = Date.parse(d + "T12:00:00Z"); return { kind: "year", i, t, date: d, title }; });
let mine = null;
const lyOf = e => (Date.now() - e.t) / YR, starNear = ly => { const s = STARS.reduce((a, b) => Math.abs(b.ly - ly) < Math.abs(a.ly - ly) ? b : a); return Math.abs(s.ly - ly) <= 2.6 ? s : null; };
const years = () => (mine && lyOf(mine) < 100 ? [...YEARS, mine] : YEARS).filter(e => lyOf(e) < 100).sort((a, b) => a.t - b.t);
const longDate = s => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/* ---------- layout ---------- */
const cv = $("c"), g = cv.getContext("2d", { alpha: false }); let W = 0, H = 0, R = 1, CX = 0, CY = 0, rem = 10, inkDirty = true, rec = null, sheen = null, ink = {};
function fit(){ const d = K.size(cv, 1.5); rem = parseFloat(getComputedStyle(document.documentElement).fontSize) * d; W = cv.width; H = cv.height;
  if (K.portrait()) { R = 26.5 * rem; CX = W / 2 - rem; CY = 32 * rem; } else if (innerHeight <= 520) { R = 30.5 * rem; CX = 33.8 * rem; CY = H / 2; } else { R = 48.5 * rem; CX = W / 2 - 42 * rem; CY = H / 2; }
  paintRecord(); inkDirty = true; }
/* the gold record itself: colours read from NASA's photo of the Golden Record (PIA14113) */
function paintRecord(){ const S = Math.ceil(R * 2) + 4, m = S / 2, mk = () => { const c = document.createElement("canvas"); c.width = c.height = S; return c; };
  rec = mk(); let x = rec.getContext("2d"); const b = x.createRadialGradient(m, m, 0, m, m, R); b.addColorStop(0, "#d9ab38"); b.addColorStop(.5, "#c98f22"); b.addColorStop(.97, "#b67a18"); b.addColorStop(1, "#7c4e0d"); x.fillStyle = b; x.beginPath(); x.arc(m, m, R, 0, TAU); x.fill();
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let r = R * .01; r < R - 2; r += Math.max(1.15, R / 420)) { const q = rnd(); x.strokeStyle = q < .5 ? `rgba(70,32,2,${.05 + q * .16})` : `rgba(255,228,140,${(q - .5) * .2})`; x.lineWidth = 1; x.beginPath(); x.arc(m, m, r, 0, TAU); x.stroke(); }
  x.strokeStyle = "rgba(255,232,160,.55)"; x.lineWidth = Math.max(1, R * .004); x.beginPath(); x.arc(m, m, R - x.lineWidth, 0, TAU); x.stroke();
  sheen = mk(); x = sheen.getContext("2d"); const c = x.createConicGradient(-.62, m, m), st = [[0, "255,250,190", .62], [.035, "255,236,130", .3], [.1, "255,214,90", .05], [.2, "70,22,0", .3], [.31, "60,18,0", .5], [.4, "120,50,0", .22], [.47, "255,220,100", .16], [.5, "255,246,170", .5], [.53, "255,220,100", .2], [.63, "150,60,0", .16], [.74, "60,16,0", .38], [.86, "110,46,0", .2], [.95, "255,226,110", .16], [1, "255,250,190", .62]];
  st.forEach(([p, col, a]) => c.addColorStop(p, `rgba(${col},${a})`)); x.fillStyle = c; x.beginPath(); x.arc(m, m, R - 1, 0, TAU); x.fill(); }
const rough = (e, r) => e.kind === "quake" ? (e.mag - 3.6) * R * .0016 : e.kind === "wx" ? R * .0016 : 0;
/* one ring; an earthquake's groove is shaken, more for a stronger one (the shaking is a drawing of its size, the distance is real) */
function ring(x, m, e, r, a, w, col){ x.strokeStyle = col || INK[e.kind]; x.globalAlpha = a; x.lineWidth = w; x.beginPath(); const amp = Math.min(rough(e, r), r * .06);
  if (!amp) x.arc(m, m, r, 0, TAU); else { const n = Math.max(120, Math.round(r * .9)), s = e.t % 1000; for (let i = 0; i <= n; i++) { const th = i / n * TAU, k = e.kind === "quake" ? Math.exp(-3.2 * ((th / TAU + s / 1000) % 1)) + .12 : .8, q = r + amp * k * Math.sin(th * 97 + s) * Math.cos(th * 41 + s * .3); i ? x.lineTo(m + q * Math.cos(th), m + q * Math.sin(th)) : x.moveTo(m + q, m); } }
  x.stroke(); x.globalAlpha = 1; }
const width = e => rem * (e.kind === "quake" ? .1 + (e.mag - 4) * .13 : e.kind === "sun" ? .17 : e.kind === "year" ? .22 : e.kind === "you" ? .4 : .17);
const rho = (e, side) => side === "day" ? (Date.now() - e.t) / HR / RIM : lyOf(e) / 100;
function paintInk(side){ const S = rec.width, m = S / 2, c = document.createElement("canvas"); c.width = c.height = S; const x = c.getContext("2d");
  const lab = (s, px, py, al, sz, w) => { x.font = `${w || 700} ${sz * rem}px "Barlow C","Arial Narrow",sans-serif`; x.textAlign = al || "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.strokeStyle = "rgba(214,164,54,.92)"; x.lineWidth = .7 * rem; x.strokeText(s, px, py); x.fillStyle = "#2b0f03"; x.fillText(s, px, py); };
  const dot = (h, lon, rad, col) => { const px = m + h * R * Math.cos(-lon), py = m + h * R * Math.sin(-lon); x.fillStyle = col || "#2b0f03"; x.beginPath(); x.arc(px, py, rad * rem, 0, TAU); x.fill(); return [px, py]; };
  const big = R > 44 * rem ? 1 : .95;
  (side === "day" ? DAY : years()).forEach(e => { const r = rho(e, side) * R; if (r > 2 && r < R - 1) ring(x, m, e, r, e.kind === "sun" ? .8 : .78, width(e)); });
  if (side === "day") { for (const h of [6, 12, 18]) lab(h === 18 && big === 1 ? "18 hours ago" : `${h} h`, m - h / RIM * R, m, "center", 2.3 * big);
    for (const [b, n] of [["Jupiter"], ["Saturn"], ["Uranus", 1], ["Neptune", 1]]) { const p = planet(b), q = dot(p.h / RIM, p.lon, n ? .5 : .4); if (n) { const right = Math.cos(p.lon) >= 0; lab(b, q[0] + (right ? 1 : -1) * rem, q[1], right ? "left" : "right", 2.1 * big); } }
    for (const [k, n] of [["v2", "Voyager 2"], ["nh", "New Horizons"]]) { const p = craft(k), q = dot(p.h / RIM, p.lon, .75); lab(n, q[0] + 1.5 * rem, q[1], "left", 2.3 * big); }
    const p = craft("v1"), q = dot(.985, p.lon, .95, "#9c1c0c"); lab("Voyager 1", q[0] - 1.4 * rem, q[1] - 2.6 * rem, "right", 2.7 * big, 800); }
  else { for (const y of [25, 50, 75]) lab(y === 75 && big === 1 ? "75 light-years" : String(y), m - y / 100 * R, m, "center", 2.3 * big); for (const s of STARS) dot(s.ly / 100, s.lon, .42, "#fffbe6"); }
  x.fillStyle = "#0f1d28"; x.beginPath(); x.arc(m, m, .75 * rem, 0, TAU); x.fill(); x.strokeStyle = "#2b0f03"; x.lineWidth = .2 * rem; x.stroke();
  ink[side] = c; }

/* ---------- drawing ---------- */
let glow = [];   // rings that were just played
function armTip(p){ // the needle at distance p from the center: where a fixed-length arm on a fixed pivot meets that circle
  const px = CX + R * 1.075, py = CY - R * .86, D = Math.hypot(px - CX, py - CY), L = D - R * .004, r = Math.max(p * R, R * .005), a = Math.atan2(py - CY, px - CX), k = clamp((D * D + r * r - L * L) / (2 * D * r), -1, 1), th = a + Math.acos(k); return { x: CX + r * Math.cos(th), y: CY + r * Math.sin(th), px, py, th }; }
function arm(p, a){ const q = armTip(p), an = Math.atan2(q.y - q.py, q.x - q.px), len = Math.hypot(q.x - q.px, q.y - q.py); g.save(); g.globalAlpha = a; g.translate(q.px, q.py); g.rotate(an);
  g.shadowColor = "rgba(20,6,0,.55)"; g.shadowBlur = 1.4 * rem; g.shadowOffsetY = .9 * rem; g.strokeStyle = "#dfe4e2"; g.lineWidth = .62 * rem; g.lineCap = "round"; g.beginPath(); g.moveTo(-3.4 * rem, 0); g.lineTo(len - 5 * rem, 0); g.stroke();
  g.fillStyle = "#eef0ea"; g.beginPath(); g.moveTo(len - 6.2 * rem, -.75 * rem); g.lineTo(len - 1.2 * rem, -1.15 * rem); g.lineTo(len - .2 * rem, 0); g.lineTo(len - 1.2 * rem, 1.15 * rem); g.lineTo(len - 6.2 * rem, .75 * rem); g.fill(); g.shadowColor = "transparent";
  g.fillStyle = "#6f828c"; g.fillRect(-4.6 * rem, -1 * rem, 2.6 * rem, 2 * rem); g.fillStyle = "#2b3d49"; g.beginPath(); g.arc(0, 0, 2.1 * rem, 0, TAU); g.fill(); g.fillStyle = "#dfe4e2"; g.beginPath(); g.arc(0, 0, .9 * rem, 0, TAU); g.fill(); g.restore();
  g.fillStyle = "#fff"; g.globalAlpha = a; g.beginPath(); g.arc(q.x, q.y, .42 * rem, 0, TAU); g.fill(); g.globalAlpha = 1; }
function record(side, k, a, T){ if (a <= 0 || k <= 0) return; if (!ink[side]) paintInk(side); const s = rec.width * k; g.globalAlpha = a; g.drawImage(rec, CX - s / 2, CY - s / 2, s, s);
  g.save(); g.translate(CX, CY); g.rotate(Math.sin(T * .16) * .075 + Math.sin(T * 1.745) * .006); g.drawImage(sheen, -s / 2, -s / 2, s, s); g.restore(); g.globalAlpha = a; g.drawImage(ink[side], CX - s / 2, CY - s / 2, s, s); g.globalAlpha = 1; }
function glows(side, T){ glow = glow.filter(q => T - q.T < 9 && T >= q.T); for (const q of glow) { const s = T - q.T, r = rho(q.e, side) * R, span = ease(s / 2.4) * Math.PI, a = s < 2.4 ? 1 : 1 - (s - 2.4) / 6.6; if (r < 2) continue;
    g.lineCap = "round"; g.strokeStyle = "#fffbe0"; g.globalAlpha = .28 * a; g.lineWidth = 1.5 * rem; g.beginPath(); g.arc(CX, CY, r, q.th - span, q.th + span); g.stroke(); g.globalAlpha = a; g.lineWidth = .38 * rem; g.beginPath(); g.arc(CX, CY, r, q.th - span, q.th + span); g.stroke(); }
  g.globalAlpha = 1; }
function starTag(){ const s = cur.star; if (!s) return; const x = CX + s.ly / 100 * R * Math.cos(-s.lon), y = CY + s.ly / 100 * R * Math.sin(-s.lon); g.strokeStyle = "#0f1d28"; g.fillStyle = "#fff"; g.lineWidth = .3 * rem; g.beginPath(); g.arc(x, y, .85 * rem, 0, TAU); g.fill(); g.stroke();
  g.font = `800 ${2.7 * rem}px "Barlow C","Arial Narrow",sans-serif`; const w = g.measureText(s.n).width, left = x + w + 3.4 * rem > CX + R * .93; const bx = left ? x - w - 3 * rem : x + 1.6 * rem; g.fillStyle = "#0f1d28"; g.beginPath(); g.roundRect(bx, y - 1.8 * rem, w + 1.4 * rem, 3.6 * rem, .4 * rem); g.fill(); g.fillStyle = "#eef0ea"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(s.n, bx + .7 * rem, y + .15 * rem); }

/* ---------- words beside the record ---------- */
const hm = h => { const m = Math.max(0, Math.floor(h * 60)), a = Math.floor(m / 60); return `${a ? `${a} ${a === 1 ? "hour" : "hours"} ` : ""}${m % 60} min`; };
const bil = km => { const m = km * MI; return m >= 1e9 ? `${(m / 1e9).toFixed(1)} billion miles` : `${nf(Math.round(m / 1e6))} million miles`; };
/* 132 million births in 2025 (UN World Population Prospects, via Our World in Data) = about 4.2 a second */
const births = ms => { const n = ms / 1000 * 132e6 / (365 * 86400); return n > 2e4 ? nf(Math.round(n / 1000) * 1000) : nf(Math.round(n / 100) * 100); };
let cur = { e: null, star: null }, hist = [];
function dayText(e){ const ms = Date.now() - e.t, far = ["Neptune", "Uranus", "Saturn", "Jupiter"].find(b => planet(b).h < ms / HR);
  return `<div class="d">That light has been traveling for <b>${hm(ms / HR)}</b>. It is ${bil(ms / 1000 * C)} from Earth${far ? `, farther than ${far}` : ""}. About ${births(ms)} babies have been born since.</div>`; }
const when = e => e.kind === "sun" ? "" : `, ${K.time(new Date(e.t), ET)} ET`;
function yearText(e){ const ly = lyOf(e), s = starNear(ly); return `<div class="d">That light is now <b>${ly < 1 ? `${Math.max(1, Math.round(ly * 365.25))} light-days` : `${ly.toFixed(1)} light-years`}</b> from Earth${s ? `, about as far as the star ${esc(s.n)}` : ""}.</div>`; }
function show(e, side){ const day = side === "day"; if (cur.e) hist.unshift(cur.e); hist = hist.slice(0, 4); cur = { e, star: day ? null : starNear(lyOf(e)) };
  const el = $(day ? "dNow" : "yNow"); el.classList.remove("new"); void el.offsetWidth; el.innerHTML = `<div class="t">${esc(e.title)}</div><div class="w">${esc(day ? e.where + when(e) : e.kind === "you" ? "" : longDate(e.date))}</div><div class="x"></div>`; el.classList.add("new"); tick(side);
  $(day ? "dPast" : "yPast").innerHTML = hist.map(h => `<li><span>${day ? K.time(new Date(h.t), ET) : h.date.slice(0, 4)}</span><em>${esc(h.title)}${day && h.kind !== "sun" ? ", " + esc(h.where.replace(/^.* mi \S+ of /, "near ").replace(/^Near /, "near ")) : ""}</em></li>`).join(""); }
function tick(side){ const x = cur.e && $(side === "day" ? "dNow" : "yNow").querySelector(".x"), h = x && (side === "day" ? dayText(cur.e) : yearText(cur.e)); if (x && x._h !== h) x.innerHTML = x._h = h; }
function reset(side){ cur = { e: null, star: null }; hist = []; glow = []; $("dPast").innerHTML = $("yPast").innerHTML = "";
  if (side === "day") { const n = {}; DAY.forEach(e => n[e.kind] = (n[e.kind] || 0) + 1); const l = Object.keys(LIST).filter(k => n[k]).map(k => `${n[k]} ${LIST[k]}${n[k] > 1 ? (k === "launch" ? "es" : "s") : ""}`); const ago = K.time(new Date(Date.now() - RIM * HR), ET);
    $("dNow").innerHTML = `<div class="t">${l.length > 1 ? l.slice(0, -1).join(", ") + " and " + l[l.length - 1] : l[0] || ""}</div><div class="d">The needle starts at the edge, at ${ago} ET yesterday, and reaches the center at the present moment.</div>`; }
  else if (side === "years") $("yNow").innerHTML = `<div class="t">A light-year is how far light travels in a year: 5.9 trillion miles</div><div class="d">The white dots are stars at their distance from Earth.</div>`; }

let altN = 0; function bar(){ const km = v1km(), s = km / C; $("vgKm").textContent = `${(km * MI / 1e9).toFixed(3)} billion`; $("dotKm").textContent = `${(km * MI / 1e9).toFixed(1)} billion`; const mph = memo.v1km.v.k * HR * MI;
  const arr = new Date(Date.now() + s * 1000), p = [`It is getting about ${nf(Math.round(Math.abs(mph) / 1000) * 1000)} miles ${mph > 0 ? "farther from" : "closer to"} Earth every hour${mph > 0 ? "" : ", because Earth’s own orbit is carrying it that way"}.`, `At the speed of light, a message sent to it now arrives ${arr.toLocaleDateString("en-US", { timeZone: ET, weekday: "long" })} at ${K.time(arr, ET)} ET.`];
  if (F.dsn && F.dsn.l.length) p.push(`NASA’s Deep Space Network at ${K.time(F.dsn.at, ET)} ET: in contact with ${F.dsn.l.slice(0, 3).map(n => esc(n.replace(/ \(Curiosity\)/, "").replace(/^Mars Science Laboratory$/, "Curiosity"))).join(", ")}${F.dsn.l.length > 3 ? ` and ${F.dsn.l.length - 3} more` : ""}.`);
  const h = p[Math.floor(altN / 14) % p.length]; if ($("alt")._h !== h) $("alt").innerHTML = $("alt")._h = h; altN++; }
setInterval(() => { if (!K.paused) { bar(); if (cur.e) tick(SC[si].id); } }, 1000);
const SRC = { day: "Data: USGS, National Weather Service, Launch Library 2, NASA/JPL, UN population estimates. Sunrises and planets computed. Directions as seen from above the solar system.", hello: "Greetings: NASA/JPL, Voyager Golden Record.", years: "Star distances: Hipparcos catalogue (HYG database). Directions as seen from above the solar system.", dot: "Picture: NASA/JPL-Caltech (PIA23645), Voyager 1, 1990, processed again in 2020." };

/* ---------- scenes ---------- */
const LEAD = 7, SC = [{ id: "day", s: 172 }, { id: "hello", s: 58 }, { id: "years", s: 112 }, { id: "dot", s: 26 }]; let si = 0, t0 = null, lastP = 1, hi = -1, hb = Math.floor(Date.now() / 6e5) * 5;
const needle = (s, t) => 1 - clamp((t - LEAD) / (SC[s].s - LEAD - 7), 0, 1);
function enter(i, T, skip){ si = i; t0 = T - (skip || 0); const id = SC[i].id; if (id === "day") build(); lastP = needle(i, skip || 0); hi = -1; ["day", "hello", "years", "dot"].forEach(k => { $(k).classList.toggle("on", k === id); document.body.classList.toggle("on-" + k, k === id); }); $("src").textContent = SRC[id]; if (id === "day" || id === "years") { ink[id] = null; reset(id); } bar(); }
function greet(k){ const G = WORDS.GREETINGS, last = k === 6, w = last ? WORDS.HELLO : G[(hb + k) % G.length], el = $("hello"); el.classList.add("sw"); setTimeout(() => { $("hLang").textContent = w[0]; const o = $("hOrig"); o.textContent = last ? "" : w[1]; o.dir = w[3] || "ltr"; o.className = "orig" + (w[1].length < 26 ? " s" : w[1].length > 62 ? " l" : ""); o.style.fontFamily = w[0] === "Japanese" ? '"Greet JP","Greet",serif' : ""; $("hEng").textContent = last ? w[1] : w[2]; el.classList.remove("sw"); TONE.play({ kind: "hello", i: k }); }, k ? 750 : 0); if (last) hb += 6; }
function photo(t){ // slow move toward the speck that is Earth (59.5% across, 51.9% down the picture)
  const box = $("photo"); if (!box.firstChild) box.innerHTML = "<i></i>"; const w = innerWidth, h = innerHeight, i = box.firstChild, base = Math.max(w / 1600, h / 1582) * 1.02, z = base * mix(1, 1.45, ease(t / 26)), pw = 1600 * z, ph = 1582 * z, fx = K.portrait() ? .5 : .68, fy = K.portrait() ? .36 : .46;
  i.style.cssText = `width:${pw}px;height:${ph}px;left:${clamp(w * fx - pw * .595, w - pw, 0)}px;top:${clamp(h * fy - ph * .519, h - ph, 0)}px`; }
function frame(dt, T){ if (t0 === null) { const id = K.Q.get("scene"), i = Math.max(0, SC.findIndex(s => s.id === id)); enter(i, T, +(K.Q.get("skip") || 0)); }
  let t = T - t0; if (t > SC[si].s) { enter(K.Q.has("hold") ? si : (si + 1) % SC.length, T); t = 0; }
  const id = SC[si].id, end = SC[si].s - t; if (inkDirty) { ink = {}; inkDirty = false; } if (Date.now() - (ink.at || 0) > 6e4) { ink = { at: Date.now() }; }
  g.globalAlpha = 1; g.fillStyle = "#0f1d28"; g.fillRect(0, 0, W, H);
  if (id === "day" || id === "years") { const p = needle(si, t), a = clamp((t - LEAD + 4) / 2, 0, 1) * clamp(end / 2, 0, 1);
    // the day record shrinks into the middle of the century record: one light-day is 1/36,500 of its width
    if (id === "years" && t < 5) { const q = ease(t / 4.2); record("day", Math.pow(.004, q), 1 - ease((t - 3) / 1.2), T); record("years", mix(1.2, 1, ease(t / 4.6)), ease((t - 1.2) / 2.4), T); } else record(id, 1, id === "day" ? ease(t / 1.6) : 1, T);
    const L = id === "day" ? DAY : years(), hit = L.filter(e => { const r = rho(e, id); return r <= lastP && r > p; }); if (t > LEAD && hit.length) { const th = armTip(p).th; hit.forEach(e => { glow.push({ e, T, th }); TONE.play(e); }); const own = hit.find(e => e.kind === "you"); if (own || T > holdTo) show(own || hit[hit.length - 1], id); if (own) holdTo = T + 14; }
    if (t > LEAD) lastP = p; if (K.audio.on) TONE.chord(Math.floor((1 - p) * 3.999)); glows(id, T); if (id === "years") starTag(); arm(p, a); }
  else if (id === "hello") { record("day", 1 + .05 * ease(t / 58), 1, T); const k = Math.min(6, Math.floor(t / 8.2)); if (k !== hi) { hi = k; greet(k); if (K.audio.on) TONE.chord(k); } }
  else photo(t); }

/* ---------- the visitor's own ring (website only; nothing is stored or sent) ---------- */
$("bd").max = new Date().toISOString().slice(0, 10);
$("bday").addEventListener("submit", ev => { ev.preventDefault(); const v = $("bd").value; if (!v) return; const t = Date.parse(v + "T12:00:00Z"); if (!(t < Date.now())) return; mine = { kind: "you", i: 4, t, date: v, title: `Light from ${longDate(v)}` }; inkDirty = true; $("bd").blur();
  const p = Math.min(1, lyOf(mine) / 100), s = SC[2].s; pending = LEAD + (1 - p) * (s - LEAD - 7) - 3; });
let pending = null, holdTo = 0;
K.audio.onstart = () => TONE.build();
addEventListener("resize", fit); fit(); build(); document.fonts && document.fonts.load('700 20px "Barlow C"').then(() => inkDirty = true);
K.loop((dt, T) => { if (pending !== null) { const q = Math.max(LEAD - 1, pending); pending = null; enter(2, T, q); lastP = needle(2, q); if (lyOf(mine) >= 100) { show(mine, "years"); holdTo = T + 14; } } frame(dt, T); });
window.LIGHTDAY = { jump: (id, s) => { K.Q.set("scene", id); K.Q.set("skip", s); t0 = null; }, get day(){ return DAY; }, get state(){ return { id: SC[si].id, cur, RIM, dsn: F.dsn }; } };
})();
