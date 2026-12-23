/* Earthlight New Year 2027 world countdown (preview, 12/23). Peter 12/23: "Start building the New years one now", to run in the rotation slot through New Year.
   Gold spreads over the map as January 1, 2027 reaches each time zone. The big clock always counts to the next midnight. The camera visits cities;
   in the last 90 seconds it goes to the place whose midnight is next, then counts down, then fireworks (drawn in the page) and "Auld Lang Syne".
   ?stream        what the streaming server shows (no buttons, 24 frames a second)
   ?at=2026-12-31T14:59:30Z   starts the clock at that moment, to rehearse (the page says so on screen)
   ?lead=12       runs the clock 12 seconds early, to make up for YouTube's delay (never used unless set)
   ?city=tokyo    stays on one city
   ?show=board    repeats one segment (fireworks, year1, year2, traditions, board, trivia, quakes, film1, film2, ball, jan1, practice)
   ?chat=demo     fills the chat panel with made-up names (website only)      ?yt=VIDEO&key=KEY   reads the YouTube chat (chat.js) */
"use strict";
(() => {
const SHOW = NYSHOW, D = NYDATA, $ = K.$, esc = K.esc, Q = K.Q, MIN = 60e3, HR = 36e5, DAY = 864e5, Y = D.YEAR;
let shift = 0, rehearsal = false;
const AT = Date.parse(Q.get("at") || ""); if (!isNaN(AT)) { shift = AT - Date.now(); rehearsal = true; }
const LEAD = K.clamp(+Q.get("lead") || 0, 0, 60) * 1000;
const now = () => Date.now() + shift + LEAD;

/* ---- places and time zones ---- */
const C = {}; for (const [id, a] of Object.entries(D.CITIES)) C[id] = { id, name: a[0], country: a[1], lat: a[2], lon: a[3], off: a[4], net: a[5], photo: a[6], greet: a[7] || "Happy New Year", at: D.T0 - a[4] * MIN };
const Z = Object.values(Object.values(C).reduce((o, c) => { (o[c.off] = o[c.off] || { off: c.off, at: c.at, cities: [] }).cities.push(c); return o; }, {})).sort((a, b) => a.at - b.at);
const FIRST = Z[0], LAST = Z[Z.length - 1];
const nextZone = t => Z.find(z => z.at > t), doneN = t => Z.filter(z => z.at <= t).length;
const full = c => c.country && c.country !== c.name && c.name !== "Tahiti" ? `${c.name}, ${c.country}` : c.name;
const utcTime = (ms, o) => new Date(ms).toLocaleString("en-US", Object.assign({ timeZone: "UTC", hour: "numeric", minute: "2-digit" }, o || {}));
const localClock = (c, t) => utcTime(t + c.off * MIN, { weekday: "short", month: "short", day: "numeric" });
const ET = (t, o) => new Date(t).toLocaleString("en-US", Object.assign({ timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }, o || {}));
const p2 = n => String(n).padStart(2, "0");
const parts = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }; };
const left = ms => { const p = parts(ms); return p.d ? `${p.d}d ${p.h}h ${p.m}m` : p.h ? `${p.h}h ${p2(p.m)}m` : `${p.m}m ${p2(p.s)}s`; };
const ago = ms => { const m = Math.floor(ms / MIN); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`; };
const esc0 = c => c.name.split(",")[0], set = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };

/* ---- the map picture: NASA night lights, a trace of daylight, gold where it is 2027 ---- */
const MW = innerWidth * (devicePixelRatio || 1) > 1400 ? 4096 : 2048, MH = MW / 2;
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const base = mk(MW, MH), bg = base.getContext("2d"), ZW = 2160, ZH = 1080, IMG = {};
let zi = null, water = null, baseKey = "", ver = 0, freshMask = null, freshAt = -1e9, nextMask = null, nextOff = null;
const zpx = off => (off + 720) / 15 + 20;
async function loadMaps(){ const G = "../../engine/globe/";
  const [n, d, w, z] = await Promise.all([K.img(G + (MW > 3000 ? "ew-night-4k.jpg" : "globe-night.jpg"), true), K.img(G + (MW > 3000 ? "ew-day-4k.jpg" : "globe-day.jpg"), true), K.img(G + "ew-water.png", true), K.img("zones.png?v=3", true)]);
  IMG.night = n; IMG.day = d; const c = mk(ZW, ZH), x = c.getContext("2d", { willReadFrequently: true });
  const read = im => { x.clearRect(0, 0, ZW, ZH); x.drawImage(im, 0, 0, ZW, ZH); const a = x.getImageData(0, 0, ZW, ZH).data, o = new Uint8Array(ZW * ZH); for (let i = 0; i < o.length; i++) o[i] = a[i * 4]; return o; };
  zi = read(z); water = read(w); }
// a picture of some time zones in one color; land strong, sea light
function mask(test, rgb, land, sea, edge){ const c = mk(ZW, ZH), x = c.getContext("2d"), im = x.createImageData(ZW, ZH), o = im.data, hit = new Uint8Array(256); for (let v = 0; v < 256; v++) hit[v] = test((v - 20) * 15 - 720) ? 1 : 0;
  for (let y = 0, i = 0; y < ZH; y++) for (let k = 0; k < ZW; k++, i++) { const v = zi[i], w = water[i] / 255, j = i * 4;
    const line = edge && (v !== zi[k + 1 < ZW ? i + 1 : i] || (y + 1 < ZH && v !== zi[i + ZW]));
    if (line) { o[j] = 190; o[j + 1] = 210; o[j + 2] = 255; o[j + 3] = edge; }
    if (hit[v] && !(line && edge > 60)) { o[j] = rgb[0]; o[j + 1] = rgb[1]; o[j + 2] = rgb[2]; o[j + 3] = 255 * (land * (1 - w) + sea * w); } }
  x.putImageData(im, 0, 0); return c; }
function sun(t){ const n = t / DAY + 2440587.5 - 2451545, R = Math.PI / 180, g = (357.528 + .9856003 * n) * R, lam = (280.46 + .9856474 * n + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R;
  const ra = Math.atan2(Math.cos(23.439 * R) * Math.sin(lam), Math.cos(lam)) / R, gm = 280.46061837 + 360.98564736629 * n; return { lon: ((ra - gm) % 360 + 540) % 360 - 180, lat: Math.asin(Math.sin(23.439 * R) * Math.sin(lam)) / R }; }
function dayMask(t){ const w = 360, h = 180, c = mk(w, h), x = c.getContext("2d"), im = x.createImageData(w, h), s = sun(t), R = Math.PI / 180;
  for (let y = 0; y < h; y++) { const la = (89.5 - y) * R, a = Math.sin(la) * Math.sin(s.lat * R), b = Math.cos(la) * Math.cos(s.lat * R);
    for (let k = 0; k < w; k++) im.data[(y * w + k) * 4 + 3] = 255 * K.ease((a + b * Math.cos((k - 179.5 - s.lon) * R) + .14) / .34); }
  x.putImageData(im, 0, 0); return c; }
function drawBase(t){ const n = doneN(t), key = n + ":" + Math.floor(t / (5 * MIN)); if (!zi || key === baseKey) return; const grew = baseKey && +baseKey.split(":")[0] < n; baseKey = key;
  bg.globalCompositeOperation = "source-over"; bg.globalAlpha = 1; bg.drawImage(IMG.night, 0, 0, MW, MH);
  bg.globalCompositeOperation = "lighter"; bg.globalAlpha = 1; bg.drawImage(IMG.night, 0, 0, MW, MH);
  const d = mk(MW / 2, MH / 2), dx = d.getContext("2d"); dx.drawImage(dayMask(t), 0, 0, d.width, d.height); dx.globalCompositeOperation = "source-in"; dx.drawImage(IMG.day, 0, 0, d.width, d.height);
  bg.globalCompositeOperation = "source-over"; bg.globalAlpha = .5; bg.drawImage(d, 0, 0, MW, MH); bg.globalAlpha = 1;
  bg.fillStyle = "rgba(6,16,46,.16)"; bg.fillRect(0, 0, MW, MH);
  const last = Z[n - 1]; bg.drawImage(mask(o => last && o >= last.off && !(grew && o === last.off), [255, 190, 60], .5, .15, 34), 0, 0, MW, MH);
  if (grew) { freshMask = mask(o => o === last.off, [255, 190, 60], .5, .15, 0); freshAt = t; setTimeout(() => { bg.drawImage(freshMask, 0, 0, MW, MH); freshMask = null; ver++; }, 9000); }
  ver++; }

/* ---- camera ---- */
const cv = $("map"), g = cv.getContext("2d", { alpha: false }); let W = 0, H = 0, dpr = 1, layer = null, lkey = "";
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
let R1 = 10;
function size(){ dpr = K.STREAM ? 1 : Math.min(devicePixelRatio || 1, 2); R1 = rem(); const side = $("side"); W = K.portrait() ? innerWidth : innerWidth - side.offsetWidth; H = innerHeight - $("band").offsetHeight; NYHOST.size(); SHOW.dropSize(); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px"; layer = mk(cv.width, cv.height); lkey = "";
  FW.w = K.portrait() ? 540 : 960; FW.h = Math.round(FW.w * H / W); fc.width = FW.w; fc.height = FW.h; }
const wideS = () => Math.max(W / 360, H / 140);
const wide = t => { const z = nextZone(t) || LAST, open = 360 - W / wideS(); return { lon: open > 20 ? z.cities[0].lon : 10, lat: 13, s: wideS() }; };
const near = c => { const s = wideS() * 3.1, card = !K.portrait() ? 21 * R1 / s : 0; return { lon: c.lon - card, lat: K.clamp(c.lat - 1, -58, 66), s }; };
let cam = null, from = null, to = null, ct0 = 0, ct = 1;
function fly(v, secs){ from = Object.assign({}, cam); to = v; let d = to.lon - from.lon; d = ((d + 540) % 360 + 360) % 360 - 180; to.lon = from.lon + d; ct0 = performance.now(); ct = secs * 1000; }
function moveCam(dt){ if (!to) { if (focus) { cam.s *= 1 + .006 * dt; } else cam.lon += .9 * dt; return; } const u = K.ease(Math.min(1, (performance.now() - ct0) / ct)); cam = { lon: K.mix(from.lon, to.lon, u), lat: K.mix(from.lat, to.lat, u), s: Math.exp(K.mix(Math.log(from.s), Math.log(to.s), u)) }; if (u >= 1) { cam = to; to = null; } }
const XY = (lon, lat) => { let d = lon - cam.lon; d = ((d + 540) % 360 + 360) % 360 - 180; return [W / 2 + d * cam.s, H / 2 - (lat - cam.lat) * cam.s]; };
function put(x, img, a){ x.globalAlpha = a; const w = 360 * cam.s, h = 180 * cam.s, y = H / 2 - (90 - cam.lat) * cam.s; for (let k = -2; k <= 2; k++) { const l = W / 2 + (-180 + 360 * k - cam.lon) * cam.s; if (l < W && l + w > 0) x.drawImage(img, l, y, w + .5, h); } x.globalAlpha = 1; }
const FONT = s => `600 ${s}px "Barlow C","Arial Narrow",Arial,sans-serif`;
let focus = null; const big = $("big");
function draw(dt){ if (!cam) return; const t = now(); drawBase(t); if (SHOW.covers()) return; moveCam(dt);
  const k = `${ver}|${cam.lon.toFixed(3)}|${cam.lat.toFixed(3)}|${cam.s.toFixed(4)}`, still = !to;
  const paint = x => { x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = "#050a18"; x.fillRect(0, 0, W, H); if (zi) put(x, base, 1); };
  if (still) { if (k !== lkey) { paint(layer.getContext("2d")); lkey = k; } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(layer, 0, 0); g.setTransform(dpr, 0, 0, dpr, 0, 0); } else { lkey = ""; paint(g); }
  if (!zi) return;
  const nz = nextZone(t); if (nz && nextOff !== nz.off) { nextOff = nz.off; nextMask = mask(o => o === nz.off, [255, 111, 97], .55, .2, 0); } if (!nz) nextMask = null;
  if (nextMask) put(g, nextMask, .55 + .35 * Math.sin(performance.now() / 900));
  if (freshMask) put(g, freshMask, K.ease((t - freshAt) / 6000));
  // people who checked in from the chat
  for (const { p } of NYCHAT.pins) { const [x, y] = XY(p.lon, p.lat); if (x < 0 || x > W || y < 0 || y > H) continue; g.fillStyle = "#062a2a"; g.beginPath(); g.arc(x, y, .75 * R1, 0, 7); g.fill(); g.fillStyle = "#7ff0dc"; g.beginPath(); g.arc(x, y, .55 * R1, 0, 7); g.fill(); }
  // cities
  const near1 = cam.s > wideS() * 1.7, fs = Math.max(11, (K.portrait() ? 2.2 : 2.1) * R1 * (near1 ? 1.35 : 1)), list = near1 ? Object.values(C).filter(c => c.id !== "baker").map(c => [c.id, (D.LABELS.find(l => l[0] === c.id) || [0, "r"])[1]]) : D.LABELS;
  g.font = FONT(fs); g.textBaseline = "middle"; g.lineJoin = "round";
  const boxes = [], order = focus ? [[focus.id, "r"], ...list.filter(l => l[0] !== focus.id)] : list;
  for (const [id, side] of order) { const c = C[id] || focus, [x, y] = XY(c.lon, c.lat); if (x < -20 || x > W + 20 || y < 11.5 * R1 || y > H + 5) continue;
    const quiet = big.classList.contains("on"), on = t >= c.at, nx = nz && c.off === nz.off, col = on ? "#ffd366" : nx ? "#ff9a8f" : "#e3ebff", hot = focus === c;
    const s1 = c.name.split(",")[0], w = g.measureText(s1).width; let sd = side; if (x + w + 14 > W) sd = "l"; if (x - w - 14 < 0) sd = "r";
    const bx = sd === "r" ? x + 9 : x - 9 - w, b = [bx - 3, y - fs * .55, bx + w + 3, y + fs * .55];
    if (hot) { const u = (performance.now() / 1600) % 1; g.strokeStyle = col; g.lineWidth = 2; g.globalAlpha = 1 - u; g.beginPath(); g.arc(x, y, 6 + 30 * u, 0, 7); g.stroke(); g.globalAlpha = 1; }
    g.fillStyle = col; g.beginPath(); g.arc(x, y, hot ? 5.5 : Math.max(2.2, .3 * R1), 0, 7); g.fill();
    if (quiet) continue; if (!hot && K.portrait() && !nx && !on && c.off % 180) continue;
    if (boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue; boxes.push(b);
    g.strokeStyle = "rgba(3,8,22,.85)"; g.lineWidth = 4; g.strokeText(s1, bx, y); g.fillText(s1, bx, y); }
}

/* ---- fireworks, drawn at half size over everything ---- */
const fc = $("fw"), fx = fc.getContext("2d"), FW = { w: 960, h: 540, on: 0, small: 0, p: [], r: [], next: 0, dirty: false };
const HUES = ["#ffd45e", "#ff6f61", "#7fb2ff", "#ffffff", "#8df0c0", "#ff9edb"];
function burst(x, y){ const c = HUES[Math.floor(Math.random() * HUES.length)], c2 = Math.random() < .35 ? "#ffffff" : c, n = K.STREAM ? 60 : 84, v = FW.h * (.24 + Math.random() * .2), ring = Math.random() < .3;
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, q = ring ? .92 + Math.random() * .08 : Math.sqrt(Math.random()); FW.p.push({ x, y, vx: Math.cos(a) * v * q, vy: Math.sin(a) * v * q, l: 0, m: 1.3 + Math.random() * 1.1, c: i % 3 ? c : c2 }); }
  if (performance.now() < FW.on) K.audio.boom(.35 + Math.random() * .25, .9); }
const sparkle = () => { setTimeout(() => { FW.small = performance.now() + 3200; FW.next = 0; }, 2000); };
function fireworks(dt){ const live = performance.now() < FW.on, small = !live && performance.now() < FW.small; if (!live && !small && !FW.p.length && !FW.r.length) { if (FW.dirty) { fx.clearRect(0, 0, FW.w, FW.h); FW.dirty = false; } return; } FW.dirty = true;
  if ((live || small) && performance.now() > FW.next && FW.p.length < 900) { FW.next = performance.now() + (small ? 700 : 220) + Math.random() * 620; const x = FW.w * (.1 + Math.random() * .8); FW.r.push({ x, y: FW.h, ty: FW.h * (.12 + Math.random() * .4), vx: (Math.random() - .5) * 30 }); }
  fx.globalCompositeOperation = "destination-out"; fx.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 5.5)})`; fx.fillRect(0, 0, FW.w, FW.h); fx.globalCompositeOperation = "lighter"; fx.lineCap = "round";
  FW.r = FW.r.filter(r => { const y0 = r.y; r.y -= FW.h * .85 * dt; r.x += r.vx * dt; fx.strokeStyle = "#ffe9b0"; fx.lineWidth = 1.6; fx.beginPath(); fx.moveTo(r.x, y0); fx.lineTo(r.x, r.y); fx.stroke(); if (r.y > r.ty) return true; burst(r.x, r.y); return false; });
  const drag = Math.exp(-1.7 * dt); FW.p = FW.p.filter(p => { p.l += dt; if (p.l > p.m) return false; const x = p.x, y = p.y; p.vx *= drag; p.vy = p.vy * drag + FW.h * .16 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const u = 1 - p.l / p.m;
    fx.globalAlpha = Math.min(1, u * 1.6) * (u < .35 && Math.random() < .4 ? .25 : 1); fx.strokeStyle = p.c; fx.lineWidth = 1.2 + 1.2 * u; fx.beginPath(); fx.moveTo(x, y); fx.lineTo(p.x, p.y); fx.stroke(); return true; }); fx.globalAlpha = 1; }

/* ---- sound ---- */
const A = K.audio; let LIST = [], tuneUntil = 0;
const TUNE = [[-5,1],[0,1.5],[0,.5],[0,1],[4,1],[2,1.5],[0,.5],[2,1],[4,1],[0,1.5],[0,.5],[4,1],[7,1],[9,3],[9,1],[7,1.5],[4,.5],[4,1],[0,1],[2,1.5],[0,.5],[2,1],[4,1],[0,1.5],[-3,.5],[-3,1],[-5,1],[0,3]];   // "Auld Lang Syne", verse (traditional), semitones from F and beats
function tune(){ if (!A.on || !A.ctx) return; const b = .62; let t = 0; tuneUntil = Date.now() + 26e3; if (A.el) fade(0, 1200);
  for (const [n, d] of TUNE) { const f = 349.23 * Math.pow(2, n / 12); setTimeout(() => { A.bell(f, .2, 2.2, "triangle"); A.bell(f * 2, .06, 1.6); A.bell(f / 2, .1, 2.6); }, t * 1000); t += d * b; }
  setTimeout(() => { if (A.el) fade(1, 2500); }, t * 1000 + 1500); }
const LV = { tune: 1, talk: 1 }; let fadeT = 0, fadeEnd = 0;
function duck(){ const k = NYHOST.speaking ? .3 : 1; if (k !== LV.talk) { LV.talk = k; if (A.el) fade(LV.tune, k < 1 ? 250 : 1400); } else if (A.el && A.on && performance.now() > fadeEnd) { const v = LV.tune * LV.talk * (A.vol || .5); if (Math.abs(A.el.volume - v) > .02) A.el.volume = v; } }   // the music steps back while Tick talks
function fade(k, ms){ LV.tune = k; clearInterval(fadeT); const el = A.el; k *= LV.talk; const v0 = el.volume, v1 = k * (A.vol || .5), t0 = performance.now(); fadeEnd = t0 + ms + 100; fadeT = setInterval(() => { const u = Math.min(1, (performance.now() - t0) / ms); el.volume = K.clamp(K.mix(v0, v1, u), 0, 1); if (u >= 1) clearInterval(fadeT); }, 60); }
A.vol = .42;
NYMUSIC().then(l => { LIST = l || []; window.NYLIST = LIST; if (LIST.length) A.music(LIST.sort(() => Math.random() - .5)); }).catch(() => {});
setInterval(() => { if (!LIST.length && Date.now() > tuneUntil + 20e3) tune(); }, 5000);   // no recordings found: the bells play now and then, so the stream is never silent for long

/* ---- live weather from the nearest airport ---- */
const NET = {}, SKY = { CLR:"clear", SKC:"clear", CAVOK:"clear", NCD:"clear", NSC:"no low cloud", FEW:"few clouds", SCT:"partly cloudy", BKN:"mostly cloudy", OVC:"overcast", VV:"sky hidden" };
async function weather(c){ if (!c.net) return null; const n = NET[c.net]; let d = n && Date.now() - n.at < 15 * MIN ? n.d : null;
  if (!d) { d = (await K.json("https://mesonet.agron.iastate.edu/api/1/currents.json?network=" + c.net, { ms: 12000 })).data || []; NET[c.net] = { at: Date.now(), d }; }
  let best = null; for (const s of d) { if (s.tmpf == null || s.lat == null || !s.utc_valid) continue; const m = (Date.now() - Date.parse(s.utc_valid)) / MIN; if (m > 150 || m < -10) continue; const e = Math.hypot(s.lat - c.lat, (s.lon - c.lon) * Math.cos(c.lat * Math.PI / 180)); if (e < .75 && (!best || e < best.e)) best = { e, s, m }; }
  if (!best) return null; const s = best.s, wx = s.wxcodes || "", word = /TS/.test(wx) ? "thunderstorm" : /SN/.test(wx) ? "snow" : /RA|DZ|SH/.test(wx) ? "rain" : /FG/.test(wx) ? "fog" : /BR/.test(wx) ? "mist" : /HZ|FU/.test(wx) ? "haze" : SKY[s.skyc1] || "";
  return `${Math.round(s.tmpf)}°F / ${Math.round((s.tmpf - 32) * 5 / 9)}°C${word ? ", " + word : ""}`; }

/* ---- the city card ---- */
const card = $("card"); let cardT = 0;
function fillCard(){ const c = focus; if (!c) return; const t = now(), on = t >= c.at, ev = D.EVENTS[c.id], ph = c.photo && D.PHOTOS[c.photo]; card.classList.toggle("done", on);
  set(card, (ph ? `<img src="photos/${c.photo}.jpg" alt=""><div class="cr">From the Space Station · ${esc(ph)} · NASA</div>` : "") + `<div class="in">${c.who ? `<div class="who">${c.who === "You" ? "Your city" : esc(c.who) + " checked in from"}</div>` : ""}<h2>${esc(c.name)}${c.country && c.country !== c.name ? `<small>${esc(c.country)}</small>` : ""}</h2><dl><dt>Time there</dt><dd>${localClock(c, t)}</dd>${c.wx ? `<dt>Weather now</dt><dd>${esc(c.wx)}</dd>` : ""}` +
    (on ? `<dt>2027 began</dt><dd>${ago(t - c.at)}</dd>` : `<dt>2027 begins in</dt><dd>${left(c.at - t)}</dd><dt>In New York time</dt><dd>${ET(c.at, { month: "short", day: "numeric" })}</dd>`) + `</dl>${ev && t < c.at + HR ? `<div class="ev">${esc(ev[0])}<i>${esc(ev[1])}</i></div>` : ""}</div>`); }
async function open(c, secs){ focus = c; fly(near(c), secs || 3); weather(c).then(w => { c.wx = w; if (focus === c) fillCard(); }).catch(() => {}); if (c.photo) { const i = new Image(); i.src = `photos/${c.photo}.jpg`; } const my = ++cardT; setTimeout(() => { if (my === cardT) { fillCard(); card.classList.add("on"); } }, (secs || 3) * 700); }
function close(){ cardT++; card.classList.remove("on"); focus = null; fly(wide(now()), 3); }

/* ---- what happens when ---- */
const HOLD = C[Q.get("city")]; const ORDER = ["wide", "city", "film1", "city", "practice", "traditions", "city", "jan1", "wide", "city", "trivia", "fireworks", "city", "ball", "city", "board", "year1", "wide", "city", "film2", "traditions", "city", "quakes", "trivia", "wide", "city", "year2", "practice", "city", "trivia"], ONLY = Q.get("show"); let tourN = 0;
let cityN = 0, partyAt = -1e15, step = 0, stepAt = 0, mode = "tour", zone = null, lastSec = -1, manual = 0, lastDone = doneN(now());
function tourNext(t){ let ids = D.TOUR; const nz = nextZone(t);
  if (t > FIRST.at - 2 * HR && nz) ids = D.TOUR.filter(id => { const d = C[id].at - t; return d > -3 * HR && d < 5 * HR; });   // on the night itself: places that just celebrated or are about to
  if (HOLD) ids = [HOLD.id]; if (!ids.length) ids = D.TOUR; const c = C[ids[tourN++ % ids.length]]; c.who = ""; return c; }
const NAMES = { wide: "The world map", city: "Around the world", film1: "From the film vault", film2: "Times Square in the 1940s", practice: "Practice ball drop", traditions: "New Year traditions", jan1: "January 1 in history", trivia: "New Year trivia", fireworks: "Fireworks", ball: "The story of the ball", board: "The midnight board", year1: "2026 in video", year2: "2026 in video", quakes: "2026 earthquake replay" };
const upNext = () => { for (let i = 0; i < ORDER.length; i++) { const id = ORDER[(step + i) % ORDER.length]; if (id !== "wide" && id !== "city") return NAMES[id]; } };
// someone checked in: go to their city, say whose it is
function visit(c, name, own){ const t = now(), nz = nextZone(t); if (mode !== "tour" || (nz && nz.at - t < 125e3)) return; SHOW.stop(); SHOW.pipOff(); card.classList.remove("on"); c.who = name; open(c, 2.4); if (own) manual = performance.now() + 26e3; else { stepAt = performance.now() + 12e3; NYHOST.say("thanks", { cool: 1 }); } }
function show(k, n, s, hny){ big.className = "on" + (hny ? " hny" : ""); set(big.children[0], k); set(big.children[1], n); set(big.children[2], s); }
function direct(){ const t = now(), nz = nextZone(t), dl = nz ? nz.at - t : Infinity, dn = doneN(t);
  if (dn > lastDone) { const z = Z[dn - 1]; lastDone = dn; SHOW.stop(); if (t - z.at < 30e3) { mode = "party"; SHOW.pipOff(); partyAt = t; zone = z; stepAt = performance.now(); card.classList.remove("on"); const c = z.cities[0], party = c.id !== "baker";
      const names = z.cities.map(x => x.name.split(",")[0]); if (party) { FW.on = performance.now() + 38e3; FW.next = 0; tune(); SHOW.gala(12); NYHOST.setMood("party", 30); }
      setTimeout(() => NYHOST.say(z === LAST ? "last" : c.id === "newyork" ? "hny1" : NYHOST.pick("hny1", "hny2"), { now: true, cool: 0 }), 900);
      show(party && c.greet !== "Happy New Year" ? esc(c.greet) : "", party ? "Happy New Year" : "2027 everywhere", party ? `It is 2027 in ${esc(names.slice(0, 4).join(", "))}` : "The last time zone on Earth, UTC\u221212, has reached January 1", true);
      try { console.log("EL_MIDNIGHT " + JSON.stringify({ at: new Date(t).toISOString(), off: z.off, city: c.name })); } catch(e) {}
      setTimeout(() => fly(wide(now()), 7), 11000); } }
  if (dn < lastDone) { lastDone = dn; baseKey = ""; }   // rehearsal clock moved back
  if (mode === "party") { if (performance.now() - stepAt > 24e3) big.className = ""; if (performance.now() - stepAt > 40e3) { mode = "tour"; stepAt = 0; } return; }
  if (nz && dl <= 90e3) { if (mode !== "final" || zone !== nz) { mode = "final"; zone = nz; manual = 0; SHOW.stop(); SHOW.pipOff(); nz.cities[0].who = ""; open(nz.cities[0], 3); NYHOST.say(nz.cities.some(c => c.id === "newyork") ? "newyork" : "final", { now: true, cool: 0 }); }
    const s = Math.ceil(dl / 1000); if (s <= 20) { card.classList.remove("on"); show(`Midnight in ${esc(nz.cities[0].name.split(",")[0])}`, s, ""); if (s !== lastSec && s <= 10) { A.bell(s <= 3 ? 1046 : 784, .1, .5, "triangle"); if (s > 0) NYHOST.say("n" + s, { now: true, cool: 0 }); } lastSec = s; } return; }
  if (mode === "final") { mode = "tour"; stepAt = 0; big.className = ""; }
  if (performance.now() < manual) { SHOW.stop(); return; } if (manual) { manual = 0; stepAt = 0; }
  if (HOLD) { SHOW.stop(); if (focus !== HOLD) open(HOLD, 2); return; }
  if (performance.now() > stepAt) { const v = !ONLY && ORDER[step % ORDER.length] === "city" && NYCHAT.nextVisit(); if (v) { step++; visit(v.p, v.name); return; }
    let id = ONLY || ORDER[step++ % ORDER.length], secs = 0; if (id === "practice" && !ONLY && t > FIRST.at - 3 * HR) id = "city";
    if (id !== "wide" && id !== "city") { if (dl > SHOW.secsOf(id) * 1000 + 100e3) secs = SHOW.start(id); if (secs) { SHOW.pipOff(); cardT++; card.classList.remove("on"); focus = null; cam = wide(t); to = null; } else id = "city"; }
    if (id === "wide") { SHOW.stop(); if (focus) close(); NYHOST.wide(); SHOW.pip(10.5); secs = 11; } if (id === "city") { SHOW.stop(); open(tourNext(t), 2.4); sparkle(); NYHOST.city(); if (++cityN % 2) SHOW.pip(10.5); secs = 11; } stepAt = performance.now() + secs * 1000; }
}

/* ---- the clock panel, the timeline and the words ---- */
const T1 = FIRST.at, T2 = LAST.at, pos = t => (t - T1) / (T2 - T1) * 100;
function buildLine(){ let h = `<div class="ax"></div><div class="fill"></div>`; Z.forEach((z, i) => { h += `<div class="z" data-i="${i}" style="left:${pos(z.at)}%"></div>`; });
  for (const [off, name, r] of D.RIBBON) { const small = innerHeight <= 520 && innerWidth > innerHeight, top = small ? .4 + r * 3.4 : .2 + r * 3.4; h += `<div class="c r${r}" data-off="${off}" style="left:${pos(D.T0 - off * MIN)}%;top:${top}rem;--h:${(small ? 5.4 : 9) - r * 3.4}rem">${name}</div>`; }
  const small = innerHeight <= 520; for (let t = T1 + HR; t < T2; t += (small ? 6 : 3) * HR) h += `<div class="t" style="left:${pos(t)}%">${ET(t, { minute: undefined })}</div>`;
  h += `<div class="cap">When January 1 begins in each time zone, in New York time</div><div class="now"></div>`; $("line").innerHTML = h; paintLine.k = ""; }
function paintLine(t){ const nz = nextZone(t), n = doneN(t), k = n + ":" + Math.floor(t / 1e4); if (paintLine.k === k) return; paintLine.k = k; const L = $("line");
  L.querySelectorAll(".z").forEach((e, i) => { e.className = "z" + (i < n ? " done" : i === n ? " next" : ""); }); L.querySelectorAll(".c").forEach(e => { const o = +e.dataset.off; e.classList.toggle("done", D.T0 - o * MIN <= t); e.classList.toggle("next", !!nz && nz.off === o); });
  const p = K.clamp(pos(t), 0, 100); L.querySelector(".fill").style.width = p + "%"; const nw = L.querySelector(".now"); nw.style.display = t >= T1 && t <= T2 ? "block" : "none"; nw.style.left = p + "%"; }
function panel(){ const t = now(), nz = nextZone(t), n = doneN(t);
  if (nz) { const p = parts(nz.at - t), D0 = n === 0; set($("hLead"), D0 ? "2027 begins first in" : `Next to reach 2027, at ${ET(nz.at)} in New York`); set($("hPlace"), esc(D0 ? full(nz.cities[0]) : nz.cities.slice(0, 3).map(c => c.name).join(", ")));
    set($("hDigits"), [[p.d, "days"], [p.h, "hours"], [p.m, "minutes"], [p.s, "seconds"]].slice(D0 && p.d ? 0 : 1).map(([v, k]) => `<div><b>${p2(v)}</b><i>${k}</i></div>`).join(""));
  } else { set($("hLead"), "January 1 has reached every time zone"); set($("hPlace"), "It is 2027 everywhere on Earth"); set($("hDigits"), `<div><b>${Y}</b></div>`); }
  const ny = C.newyork; set($("tally"), n === 0 ? `<b>${left(ny.at - t)}</b><span>until midnight in New York</span>` : `<b>${n} of ${Z.length}</b><span>time zones are in 2027</span>`);
  set($("ckET"), ET(t, { second: "2-digit" }) + " ET"); set($("ckUTC"), (rehearsal ? "Rehearsal clock · " : "") + new Date(t).toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" }) + " · " + new Date(t).toISOString().slice(11, 16) + " UTC");
  paintLine(t);
  if (card.classList.contains("on")) fillCard();
  NYHOST.idle(nz ? `${esc0(nz.cities[0])} is next, in ${left(nz.at - t)}` : "It is 2027 everywhere on Earth!"); set($("next"), mode === "tour" && !ONLY ? `Coming up: ${upNext()}` : mode === "final" ? "Midnight is almost here" : mode === "party" ? "Happy New Year" : ""); }
function ticker(){ const ev = Object.entries(D.EVENTS).map(([id, e]) => [`${C[id].name}: ${e[0]}`, e[1]]), f = D.FACTS.slice().sort(() => Math.random() - .5), l = []; f.forEach((x, i) => { l.push(x); if (ev[i]) l.push(ev[i]); }); const s = $("fact").firstElementChild; s.className = "run"; s.innerHTML = l.map(x => `${esc(x[0])}<em>${esc(x[1])}</em>`).join(""); s.style.setProperty("--t", Math.round((s.offsetWidth) / (R1 * 13)) + "s"); }

/* ---- website only: rehearse a midnight (typing a city is in chat.js) ---- */
const zoneAt = (la, lo) => zi ? (zi[Math.floor((90 - la) / 180 * ZH) * ZW + Math.floor((lo + 180) / 360 * ZW)] - 20) * 15 - 720 : null;
if (!K.STREAM) {
  const reh = $("reh"), jump = t => { shift = t == null ? 0 : t - Date.now() - LEAD; rehearsal = t != null; mode = "tour"; stepAt = 0; partyAt = -1e15; big.className = ""; FW.on = 0; lastDone = doneN(now()); baseKey = ""; nextOff = null; card.classList.remove("on"); manual = 0; back.hidden = !rehearsal; };
  reh.append("Rehearse midnight:"); for (const id of ["kiritimati", "sydney", "tokyo", "london", "newyork", "losangeles"]) { const b = document.createElement("button"); b.textContent = C[id].name; b.onclick = () => jump(C[id].at - 25e3); reh.appendChild(b); }
  const back = document.createElement("button"); back.className = "bk0"; back.textContent = "Back to now"; back.hidden = !rehearsal; back.onclick = () => jump(null); reh.appendChild(back);
}

window.NY = { now, Z, C, nextZone, doneN, parts, p2, left, ET, utcTime, localClock, base, zoneAt, visit, party: secs => { FW.on = performance.now() + secs * 1000; FW.next = 0; }, ready: () => !!baseKey };

/* ---- start; in ?stream mode take a new version of the page when there is one, never within 12 minutes of a midnight ---- */
if (K.STREAM) { let was = null; const files = ["", "ny.js", "show.js", "data.js", "ny.css", "show2.js", "host.js", "chat.js"]; setInterval(async () => { const nz = nextZone(now()); if (nz && nz.at - now() < 12 * MIN) return; if (mode !== "tour") return;
  try { const s = (await Promise.all(files.map(f => fetch((f || location.pathname) + "?check=" + Date.now(), { cache: "no-store" }).then(r => { if (!r.ok) throw 0; return r.text(); })))).join("|"); if (was && s !== was) { const u = new URL(location.href); u.searchParams.set("r", Date.now().toString(36)); location.replace(u.href); } was = s; } catch(e) {} }, 5 * MIN); }
addEventListener("resize", () => { size(); buildLine(); cam = wide(now()); to = null; stepAt = 0; step = 0; });
size(); buildLine(); cam = wide(now()); step = 0; stepAt = performance.now() + (ONLY ? 1500 : 4e3);
panel(); setInterval(() => { panel(); direct(); SHOW.tick(); NYHOST.tick(); duck(); }, 100); setInterval(() => NYCHAT.paint(), 1000); NYCHAT.paint(); ticker(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(ticker);
loadMaps().catch(e => console.warn("[newyear] map", e)); (document.fonts ? document.fonts.load('600 20px "Barlow C"') : Promise.resolve()).then(() => { lkey = ""; });
K.loop((dt, s) => { draw(dt); SHOW.draw(); fireworks(dt); NYHOST.draw(s, dt); const t = now(), nz = nextZone(t); SHOW.dropDraw(nz ? nz.at - t : Infinity, t - partyAt, s); });

})();
