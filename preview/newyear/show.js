/* The moving segments between map stops (12/23, Peter: "too boring. We need to add more movement and content"): fireworks video, 2026 in video, the
   2026 earthquake replay, the midnight board, traditions on a turning globe, and trivia. ny.js decides when each one runs; none runs near a midnight.
   Every clip is a fixed, frame-checked cut of NASA, USGS or National Park Service video (public domain). ?show=board opens one segment and keeps it. */
"use strict";
window.NYSHOW = (() => {
const $ = K.$, esc = K.esc, N = () => window.NY, el = document.createElement("section"); el.id = "seg"; document.body.appendChild(el);
let cur = null, t0 = 0, dead = [];
const secs = () => (performance.now() - t0) / 1000, set = (e, h) => { if (e && e._h !== h) { e._h = h; e.innerHTML = h; } };
const canvas = () => { const c = document.createElement("canvas"), w = el.clientWidth, h = el.clientHeight, d = K.STREAM ? 1 : Math.min(devicePixelRatio || 1, 1.5); c.width = w * d; c.height = h * d; const x = c.getContext("2d"); x.scale(d, d); el.appendChild(c); return { c, x, w, h, r: parseFloat(getComputedStyle(document.documentElement).fontSize) }; };
const div = (cls, h) => { const d = document.createElement("div"); d.className = cls; if (h) d.innerHTML = h; el.appendChild(d); return d; };
const font = (w, s) => `${w} ${s}px "Barlow C","Arial Narrow",Arial,sans-serif`;
const S = {};

/* ---- video, muted, one after another with a short crossfade ---- */
function clip(file, pos){ const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = `clips/${file}.mp4`; v.style.objectPosition = pos || "50% 50%"; el.prepend(v); v.play().catch(() => {}); return v; }
const drop = v => { if (!v) return; v.classList.remove("on"); setTimeout(() => { v.pause(); v.removeAttribute("src"); v.load(); v.remove(); }, 700); };
const YEAR = [["rollout", "Jan 17", "The Artemis II Moon rocket rolls out to its launch pad", "Kennedy Space Center, Florida · NASA", "50% 35%"],
  ["lava1", "Mar 10", "K\u012blauea sends up two lava fountains", "Episode 43, Hawaii · USGS", "50% 45%"],
  ["artemis2", "Apr 1", "Artemis II launches four astronauts toward the Moon", "Kennedy Space Center, Florida · NASA", "50% 30%"],
  ["earthset", "Apr 6", "The Artemis II crew films Earth setting behind the Moon", "From the Orion spacecraft · NASA", "50% 55%"],
  ["splashdown", "Apr 10", "Artemis II comes home under parachutes", "Camera on the Orion spacecraft · NASA", "50% 60%"],
  ["lava2", "Jun 1", "K\u012blauea erupts again, for the 48th time in this eruption", "Episode 48, Hawaii · USGS", "50% 50%"],
  ["eclipse", "Aug 12", "A total solar eclipse, seen from above 50,000 feet", "NASA WB-57 aircraft · NASA", "50% 45%"],
  ["roman", "Aug 30", "The Nancy Grace Roman Space Telescope launches", "Kennedy Space Center, Florida · NASA", "50% 45%"],
  ["crew13", "Oct 1", "Crew-13 lifts off for the International Space Station", "Cape Canaveral, Florida · NASA", "50% 60%"]];
function yearSeg(from, to){ const list = YEAR.slice(from, to), each = 8.2; return { secs: list.length * each, start(){ this.i = -1; this.v = null; this.cap = div("cap"); this.top = div("kick", "2026 in video"); this.bar = div("dots", list.map(() => "<i></i>").join("")); },
  tick(s){ const i = Math.min(list.length - 1, Math.floor(s / each)); [...this.bar.children].forEach((d, k) => { d.style.setProperty("--p", K.clamp(s / each - k, 0, 1)); }); if (i === this.i) return; this.i = i; const [f, d, tx, cr, pos] = list[i], old = this.v, v = this.v = clip(f, pos);
    const on = () => { if (this.v === v) { v.classList.add("on"); drop(old); } }; v.onplaying = on; v.onerror = on; this.cap.classList.remove("in"); void this.cap.offsetWidth; this.cap.innerHTML = `<b>${d}</b><p>${esc(tx)}</p><span>${esc(cr)}</span>`; this.cap.classList.add("in"); } }; }
S.year1 = yearSeg(0, 5); S.year2 = yearSeg(5, 9);
S.fireworks = { secs: 13.2, start(){ const v = clip("fireworks", "50% 38%"); v.onplaying = () => v.classList.add("on"); this.n = div("count"); div("credit", "Fireworks over the National Mall, Washington \u00b7 recorded \u00b7 National Park Service"); },
  tick(){ const { now, nextZone, C, parts, p2 } = N(), t = now(), ny = C.newyork, z = nextZone(t), g = t < ny.at ? ny : z && z.cities[0]; if (!g) return; const p = parts(g.at - t); set(this.n, `<p>2027 begins in ${esc(g.name.split(",")[0])} in</p><div>${[[p.d, "days"], [p.h, "hours"], [p.m, "min"], [p.s, "sec"]].filter((a, i) => i || a[0]).map(([v, k]) => `<b>${p2(v)}<i>${k}</i></b>`).join("")}</div>`); } };

/* ---- a turning Earth, made from the same picture as the map (gold where it is 2027) ---- */
const TW = 2048, TH = 1024, TILT = 18 * Math.PI / 180; let tex = null, texAt = 0;
function texture(){ if (tex && Date.now() - texAt < 60e3) return tex; const b = N().base, c = document.createElement("canvas"); c.width = TW; c.height = TH; const x = c.getContext("2d", { willReadFrequently: true }); x.filter = b.width > 3000 ? "brightness(1.9) saturate(1.1)" : "brightness(1.15) saturate(.7)"; x.drawImage(b, 0, 0, TW, TH); tex = new Uint32Array(x.getImageData(0, 0, TW, TH).data.buffer); texAt = Date.now(); return tex; }
let tab = null;
function table(D){ if (tab && tab.D === D) return tab; const row = new Int32Array(D * D).fill(-1), lo = new Int32Array(D * D), r = D / 2, st = Math.sin(TILT), ct = Math.cos(TILT);
  for (let y = 0, i = 0; y < D; y++) for (let x = 0; x < D; x++, i++) { const a = (x + .5 - r) / r, b = (r - y - .5) / r, q = a * a + b * b; if (q >= 1) continue; const z = Math.sqrt(1 - q), Y = b * ct + z * st, Zz = z * ct - b * st; row[i] = Math.min(TH - 1, Math.floor((.5 - Math.asin(Y) / Math.PI) * TH)) * TW; lo[i] = Math.round((Math.atan2(a, Zz) / (2 * Math.PI) + .5) * TW); }
  const c = document.createElement("canvas"); c.width = c.height = D; const x = c.getContext("2d"), im = x.createImageData(D, D); return tab = { D, row, lo, c, x, im, o: new Uint32Array(im.data.buffer) }; }
const STARS = Array.from({ length: 170 }, () => [Math.random(), Math.random(), Math.random() * 1.5 + .4, Math.random() * 6]);
function sky(k, s){ k.x.fillStyle = "#050a18"; k.x.fillRect(0, 0, k.w, k.h); k.x.fillStyle = "#dfe8ff"; for (const [x, y, z, p] of STARS) { k.x.globalAlpha = .25 + .45 * Math.abs(Math.sin(s * .9 + p)); k.x.fillRect((x * k.w + s * z * 5) % k.w, y * k.h, z, z); } k.x.globalAlpha = 1; }
function globe(k, cx, cy, R, lon, pin){ const T = table(Math.min(620, 2 * Math.round(R * .8))), tx = texture(), sh = Math.round(((lon % 360 + 360) % 360) / 360 * TW), n = T.row.length, o = T.o, row = T.row, lo = T.lo, m = TW - 1; for (let i = 0; i < n; i++) if (row[i] >= 0) o[i] = tx[row[i] + ((lo[i] + sh) & m)]; T.x.putImageData(T.im, 0, 0);
  const x = k.x, gl = x.createRadialGradient(cx, cy, R * .96, cx, cy, R * 1.16); gl.addColorStop(0, "rgba(110,165,255,.55)"); gl.addColorStop(1, "rgba(110,165,255,0)"); x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, R * 1.16, 0, 7); x.fill();
  x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip(); x.drawImage(T.c, cx - R, cy - R, 2 * R, 2 * R); const sd = x.createRadialGradient(cx - R * .25, cy - R * .25, R * .3, cx, cy, R); sd.addColorStop(0, "rgba(255,255,255,.06)"); sd.addColorStop(.75, "rgba(2,6,20,.12)"); sd.addColorStop(1, "rgba(2,6,20,.72)"); x.fillStyle = sd; x.fillRect(cx - R, cy - R, 2 * R, 2 * R); x.restore();
  if (pin) { const q = Math.PI / 180, la = pin.lat * q, dl = (pin.lon - lon) * q, X = Math.cos(la) * Math.sin(dl), Zz = Math.cos(la) * Math.cos(dl), Y = Math.sin(la), b = Y * Math.cos(TILT) - Zz * Math.sin(TILT), z = Zz * Math.cos(TILT) + Y * Math.sin(TILT); if (z > .05) { const px = cx + X * R, py = cy - b * R, u = performance.now() / 1300 % 1; x.strokeStyle = "#ffd366"; x.lineWidth = 3; x.globalAlpha = 1 - u; x.beginPath(); x.arc(px, py, 8 + 46 * u, 0, 7); x.stroke(); x.globalAlpha = 1; x.fillStyle = "#ffd366"; x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill(); } } }
const spot = k => K.portrait() ? [k.w * .5, k.h * .3, k.h * .25] : [k.w * .8, k.h * .53, Math.min(k.h * .46, k.w * .19)];

/* ---- traditions, each checked on the page named under it (12/23) ---- */
const TRAD = [["madrid", "Spain", "At midnight in Madrid\u2019s Puerta del Sol, people eat 12 grapes, one with each chime of the clock", "Spain\u2019s official tourism site"],
  ["kyoto", "Japan", "Temple bells ring 108 times as the new year arrives", "Kyoto City Official Travel Guide"], ["copenhagen", "Denmark", "Jumping off a sofa or chair at the stroke of midnight is said to bring good luck", "VisitDenmark"],
  ["edinburgh", "Scotland", "First-footing: the first visitor after midnight brings coal, shortbread or whisky for luck", "Scotland.org"], ["reykjavik", "Iceland", "After a family dinner, people gather at a neighborhood bonfire", "Visit Reykjav\u00edk"],
  ["athens", "Greece", "A coin is hidden in the New Year\u2019s Day cake. Finding it is said to bring a year of good fortune", "Visit Greece"], ["manila", "Philippines", "Families set out round fruit, shaped like coins, to invite prosperity", "Arab News"],
  ["riodejaneiro", "Brazil", "On Copacabana beach, many wear white and offer flowers to Iemanj\u00e1, goddess of the sea", "The Rio Times"]];
const PLACE = { madrid: [40.4, -3.7, 60], kyoto: [35, 135.8, 540], copenhagen: [55.7, 12.6, 60], edinburgh: [55.95, -3.2, 0], reykjavik: [64.1, -21.9, 0], athens: [38, 23.7, 120], manila: [14.6, 121, 480], riodejaneiro: [-22.9, -43.2, -180] };
let ti = Math.floor(Math.random() * TRAD.length), glon = -40;
S.traditions = { secs: 22, start(){ this.k = canvas(); div("kick", "New Year traditions"); this.b = div("say"); this.i = -1; },
  tick(s){ const i = s < 11 ? 0 : 1; if (i !== this.i) { this.i = i; const [id, c, tx, src] = TRAD[ti++ % TRAD.length], [lat, lon, off] = PLACE[id]; this.pin = { lat, lon }; this.from = glon; this.to = lon + 10; while (this.to - this.from < 90) this.to += 360; while (this.to - this.from > 450) this.to -= 360; this.s0 = s; const at = NYDATA.T0 - off * 6e4, n = N();
      this.b.className = "say" + (tx.length > 84 ? " long" : ""); void this.b.offsetWidth; this.b.innerHTML = `<h3>${c}</h3><p>${esc(tx)}</p><span>${esc(src)}</span><em>${n.now() < at ? `2027 begins there ${n.ET(at, { weekday: "short" })} ET` : "It is already 2027 there"}</em>`; this.b.classList.add("in"); }
    const u = K.ease((s - this.s0) / 3.6); glon = K.mix(this.from, this.to, u) - Math.max(0, s - this.s0 - 3.6) * 1.6; },
  draw(s){ if (this.i < 0) return; sky(this.k, s); const [x, y, r] = spot(this.k); globe(this.k, x, y, r, glon, s - this.s0 > 2.4 ? this.pin : null); } };

/* ---- trivia; every answer is in the sourced facts or traditions ---- */
const QUIZ = [["Which country is the first to reach 2027?", ["Japan", "New Zealand", "Kiribati", "Australia"], 2, "Kiritimati, in Kiribati, is 14 hours ahead of UTC", "IANA time zone database"],
  ["How many time zones does China officially use?", ["One", "Three", "Four", "Five"], 0, "The whole country starts 2027 at the same moment", "IANA time zone database"],
  ["When was the first ball drop in Times Square?", ["1888", "1907", "1925", "1946"], 1, "December 31, 1907", "Times Square Alliance"],
  ["Which day did Samoa skip in 2011?", ["January 1", "February 28", "July 4", "December 30"], 3, "It moved to the other side of the date line", "IANA time zone database"],
  ["How long does midnight take to cross every time zone?", ["12 hours", "20 hours", "24 hours", "26 hours"], 3, "From UTC+14 to UTC\u221212", "IANA time zone database"],
  ["Who sent \u201cAuld Lang Syne\u201d to a music collection in 1788?", ["Robert Burns", "Walter Scott", "Lord Byron", "William Blake"], 0, "He sent the words to the Scots Musical Museum", "National Trust for Scotland"],
  ["How many times do temple bells ring at New Year in Japan?", ["12", "24", "108", "365"], 2, "They ring as the new year arrives", "Kyoto City Official Travel Guide"],
  ["In Spain, how many grapes do people eat at midnight?", ["7", "12", "24", "31"], 1, "One with each chime of the clock", "Spain\u2019s official tourism site"]];
let qi = Math.floor(Math.random() * QUIZ.length);
S.trivia = { secs: 19, start(){ this.k = canvas(); this.q = QUIZ[qi++ % QUIZ.length]; this.done = false; div("kick", "New Year trivia"); this.b = div("say quiz in", `<h4>${esc(this.q[0])}</h4><ol>${this.q[1].map((a, i) => `<li style="--i:${i}"><b>${"ABCD"[i]}</b>${esc(a)}</li>`).join("")}</ol><div class="bar"><i></i></div><p></p>`); },
  tick(s){ if (s > 11.5 && !this.done) { this.done = true; this.b.classList.add("done"); this.b.querySelectorAll("li")[this.q[2]].className = "yes"; this.b.querySelector("p").innerHTML = `${esc(this.q[3])}<span>${esc(this.q[4])}</span>`; NYHOST.say(NYHOST.pick("ans1", "ans2"), { cool: 6 }); if (K.audio.on) { K.audio.bell(784, .14, .9, "triangle"); setTimeout(() => K.audio.bell(1046, .14, 1.3, "triangle"), 160); } } },
  draw(s){ glon += .5; sky(this.k, s); const [x, y, r] = spot(this.k); globe(this.k, x, y, r, glon); } };

/* ---- the midnight board: letters flip like an old airport board ---- */
const AB = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:. ", BOARD = [["sydney", "tokyo", "hongkong", "delhi", "dubai"], ["moscow", "cairo", "paris", "london", "rio"], ["newyork", "toronto", "miami", "chicago", "houston"], ["denver", "losangeles", "lasvegas", "anchorage", "honolulu"]];
S.board = { secs: 26, start(){ this.k = canvas(); this.pg = -1; div("kick", "When 2027 begins, in New York time"); },
  rows(){ const { C, now, ET } = N(), t = now(), clean = s => s.toUpperCase().normalize("NFD").replace(/[^A-Z0-9:. ]/g, ""); return (BOARD[this.pg] || []).map(id => C[id]).map(c => ({ on: t >= c.at, a: clean(c.name).slice(0, 12).padEnd(12), b: (t >= c.at ? "2027" : clean(ET(c.at, { weekday: "short" }))).padStart(12) })); },
  tick(s){ const p = Math.min(BOARD.length - 1, Math.floor(s / 6.5)); if (p !== this.pg) { this.pg = p; this.t = performance.now(); } this.r = this.rows(); },
  draw(s){ if (!this.r) return; const { x, w, h, r } = this.k, P = K.portrait(), el0 = (performance.now() - this.t) / 1000, x0 = P ? r * 2 : r * 3.2, top = r * (P ? 9 : 13.4), gap = r * (P ? 1.4 : 5), cw = (w - 2 * x0 - gap) / 24, rh = (h - top - r * 3) / 5, ch = Math.min(rh * .9, cw * 1.75); x.fillStyle = "#070d20"; x.fillRect(0, 0, w, h); x.textAlign = "center"; x.textBaseline = "middle"; x.font = font(800, ch * .92);
    this.r.forEach((o, j) => { let k = 0; const y = top + j * rh; [o.a, o.b].forEach((str, i) => { for (let q = 0; q < 12; q++, k++) { const d = .25 + j * .13 + k * .028 - el0, cx = x0 + i * (12 * cw + gap) + q * cw, real = str[q] || " ", c = d > 0 ? AB[Math.floor(el0 * 22 + q * 7 + j * 3) % AB.length] : real, f = d > 0 ? Math.abs(Math.cos(el0 * 34 + k)) : 1;
        x.fillStyle = "#18254e"; x.fillRect(cx + 1, y, cw - 2, ch); if (c !== " ") { x.fillStyle = i || o.on ? "#ffcf4d" : "#fff"; if (f < 1) { x.save(); x.translate(cx + cw / 2, y + ch / 2); x.scale(1, Math.max(.12, f)); x.fillText(c, 0, 0); x.restore(); } else x.fillText(c, cx + cw / 2, y + ch * .54); } x.fillStyle = "#070d20"; x.fillRect(cx, y + ch / 2 - .5, cw, 1); } }); }); } };

/* ---- 2026 replayed: every magnitude 5+ earthquake, day by day (USGS catalog) ---- */
let QK = null; const DAY = 864e5, Y0 = Date.UTC(2026, 0, 1);
(async () => { const q = window.NYQUAKES; if (!q) return; QK = []; for (let i = 0; i < q.d.length; i += 4) QK.push([q.d[i], q.d[i + 1], q.d[i + 2], q.d[i + 3], q.names[i / 4] || ""]);
  K.every(36e5, async () => { const j = await K.json("https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=5&orderby=time-asc&endtime=2027-01-01&starttime=" + encodeURIComponent(q.to.slice(0, 19))); const add = j.features.filter(f => f.properties.type === "earthquake" && f.properties.time > Date.parse(q.to + "Z")).map(f => [(f.properties.time - Y0) / DAY, f.geometry.coordinates[1], f.geometry.coordinates[0], Math.round(f.properties.mag * 10) / 10, f.properties.mag >= 7 ? f.properties.place : ""]); QK = QK.filter(e => e[0] <= (Date.parse(q.to + "Z") - Y0) / DAY + 1e-6).concat(add); }); })();
S.quakes = { secs: 40, start(){ const k = this.k = canvas(); this.i = 0; this.live = []; this.tags = []; this.max = [0, 0, 0, 0, ""]; const b = N().base; this.s = Math.max(k.w / 360, k.h / 150); this.bgc = document.createElement("canvas"); this.bgc.width = k.w; this.bgc.height = k.h; const x = this.x = this.bgc.getContext("2d"), s = this.s, W = 360 * s; this.x0 = k.w / 2 - 150 * s; x.fillStyle = "#050a18"; x.fillRect(0, 0, k.w, k.h); for (let q = -1; q < 2; q++) x.drawImage(b, this.x0 - 180 * s + q * W, k.h / 2 - 82 * s, W, 180 * s); x.fillStyle = "rgba(4,9,26,.45)"; x.fillRect(0, 0, k.w, k.h); div("kick", "2026 earthquake replay"); div("sub", "Every magnitude 5+ earthquake this year \u00b7 USGS"); this.d = div("date"); this.m = div("most"); },
  at(e){ const W = 360 * this.s; return [((this.x0 + e[2] * this.s) % W + W) % W, this.k.h / 2 + (8 - e[1]) * this.s]; },
  tick(s){ if (!QK) return; const end = (Math.min(N().now(), NYDATA.T0) - Y0) / DAY, d = Math.min(end, Math.max(0, s - 1) / 32 * end); this.day = d; while (this.i < QK.length && QK[this.i][0] <= d) { const e = QK[this.i++], [x, y] = this.at(e), g = this.x; g.fillStyle = e[3] >= 7 ? "#ff6f61" : e[3] >= 6 ? "#ffc94d" : "#9fc0ff"; g.globalAlpha = .75; g.beginPath(); g.arc(x, y, Math.max(2, (e[3] - 4.4) * (e[3] - 4.4) * this.s * .32), 0, 7); g.fill(); g.globalAlpha = 1; if (e[3] >= 5.8) this.live.push([x, y, e[3], s]); if (e[4] && e[3] >= 7.3) this.tags.push([x, y, `${e[3].toFixed(1)}  ${e[4].split(",").pop().trim()}`, s]); if (e[3] > this.max[3]) this.max = e; }
    set(this.d, `<b>${new Date(Y0 + d * DAY).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}</b><span>${K.nf(this.i)} earthquakes</span>`); if (this.max[3]) set(this.m, `<span>Strongest so far</span><b>${this.max[3].toFixed(1)}</b><p>${esc(this.max[4].split(",").slice(-1)[0].trim())}, ${new Date(Y0 + this.max[0] * DAY).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" })}</p>`); },
  draw(s){ const g = this.k.x, r = this.k.r; g.drawImage(this.bgc, 0, 0); this.live = this.live.filter(([x, y, m, a]) => { const u = (s - a) / 1.8; if (u > 1) return false; g.strokeStyle = m >= 7 ? "#ff6f61" : "#ffc94d"; g.lineWidth = m >= 7 ? 4 : 2; g.globalAlpha = 1 - u; g.beginPath(); g.arc(x, y, u * (m - 4.8) * this.s * 6, 0, 7); g.stroke(); g.globalAlpha = 1; return true; });
    g.font = font(800, r * (K.portrait() ? 2.8 : 5.4)); g.textBaseline = "middle"; g.lineJoin = "round"; this.tags = this.tags.filter(([x, y, t, a]) => { const u = s - a; if (u > 3.2) return false; g.globalAlpha = Math.min(1, u * 4, (3.2 - u) * 2); const w = g.measureText(t).width, lx = K.clamp(x + 16, 8, this.k.w - w - 10); g.strokeStyle = "rgba(3,8,22,.92)"; g.lineWidth = r; g.strokeText(t, lx, y - 14); g.fillStyle = "#fff"; g.fillText(t, lx, y - 14); g.globalAlpha = 1; return true; }); } };

/* ---- start, stop ---- */
function stop(){ if (!cur) return; cur = null; el.classList.remove("on"); document.body.classList.remove("inseg"); clearTimeout(stop.t); stop.t = setTimeout(() => { if (!cur) clear(); }, 600); }
function clear(){ el.querySelectorAll("video").forEach(v => { v.pause(); v.removeAttribute("src"); v.load(); }); el.innerHTML = ""; }
function start(id){ const s = S[id]; if (!s || !N() || !N().ready()) return 0; clearTimeout(stop.t); clear(); cur = s; el.dataset.s = id; t0 = performance.now(); s.start(); NYHOST.segment(id); s.tick(0); el.classList.add("on"); document.body.classList.add("inseg"); return s.secs; }
return { S, div, clip, drop, canvas, set, sky, start, stop, get on(){ return cur; }, covers: () => !!cur && performance.now() - t0 > 800, secsOf: id => (S[id] || {}).secs || 0,
  tick(){ if (cur) cur.tick(secs()); }, draw(){ if (cur && cur.draw) cur.draw(secs()); } };
})();
