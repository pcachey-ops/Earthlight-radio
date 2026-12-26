/* The big stage (12/25, Peter: the stream "still needs to be made better"; viewers from search stayed about 14 seconds). Three things a visitor gets at once:
   how long until 2027 in New York (hero), how long in their own time zone (zones), and something about to happen (drop: a practice ball drop on every
   fifth minute of the clock, with a timer in the corner, until an hour before the first real midnight). ny.js decides when each one runs.
   The skyline, the sign and the ball are drawings. */
"use strict";
(() => { const { S, div, clip, canvas, set, ball, pole } = NYSHOW, flag = c => NYDATA.FLAG[c.id] ? `<img class="fl" src="flags/${NYDATA.FLAG[c.id]}.svg" alt="">` : "", esc = K.esc, N = () => window.NY, P2 = n => String(n).padStart(2, "0");

/* ---- the stage: a night skyline with a lit 2027 sign under the ball. Drawn once, then only the ball and the sign's lamps change ---- */
let stage = null;
function build(k){ const { w, h } = k, P = K.portrait(); if (stage && stage.w === w && stage.h === h) return stage; const mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const bg = mk(), x = bg.getContext("2d"), g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#0b0f3a"); g.addColorStop(.55, "#3a1a6b"); g.addColorStop(1, "#a83a6e"); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (const [base, tall, col, lit] of [[.62, .34, "#2a1658", .25], [.8, .42, "#150d38", .5]]) for (let a = -10; a < w;) { const bw = w * (.03 + rnd() * .05), top = h * (base - rnd() * tall); x.fillStyle = col; x.fillRect(a, top, bw + 1, h); if (rnd() < .25) x.fillRect(a + bw * .45, top - h * .07, bw * .1, h * .07);
    const s = Math.max(3, h * .011); for (let yy = top + s * 2; yy < h; yy += s * 2.6) for (let xx = a + s; xx < a + bw - s; xx += s * 2.1) if (rnd() < lit) { x.fillStyle = ["#ffd98a", "#ffc15e", "#9fc4ff", "#ff9ec7"][Math.floor(rnd() * 4)]; x.globalAlpha = .35 + rnd() * .5; x.fillRect(xx, yy, s, s * 1.3); } x.globalAlpha = 1; a += bw + w * .004; }
  const px = P ? w * .72 : w * .8, tw = P ? w * .5 : w * .33, ty = P ? h * .33 : h * .66, sh = P ? h * .3 : h - ty;   // the tower that carries the sign
  x.fillStyle = "#0a0826"; x.fillRect(px - tw / 2, ty, tw, h - ty); x.fillStyle = "#ffcf4d"; x.fillRect(px - tw / 2, ty, tw, h * .008);
  // the sign, in three lamp patterns that take turns
  const fs = Math.min(tw * .5, sh * .98), m = mk(), q = m.getContext("2d", { willReadFrequently: true }); q.font = `800 ${fs}px "Barlow C","Arial Narrow",Arial,sans-serif`; q.textAlign = "center"; q.textBaseline = "middle"; q.fillStyle = "#fff"; q.fillText("2027", px, ty + sh * .54); const d = q.getImageData(0, 0, w, h).data, st = Math.max(4, fs * .062);
  const signs = [0, 1, 2].map(f => { const c = mk(), y = c.getContext("2d"); y.globalAlpha = .32; y.drawImage(m, 0, 0); y.globalAlpha = 1; let i = 0; for (let yy = ty; yy < h; yy += st) for (let xx = px - tw / 2; xx < px + tw / 2; xx += st, i++) if (d[(Math.round(yy) * w + Math.round(xx)) * 4 + 3] > 120) { const on = (Math.round(xx / st) + Math.round(yy / st)) % 3 !== f; y.fillStyle = on ? "#fff3c4" : "#ff9d2e"; y.beginPath(); y.arc(xx, yy, st * (on ? .42 : .3), 0, 7); y.fill(); } return c; });
  return stage = { w, h, bg, signs, px, ty, R: P ? h * .085 : h * .175 }; }
/* u: how far the ball is down the pole, 0 to 1 */
function paint(k, s, u, shade, top){ const T = build(k), { x, w, h } = k, P = K.portrait(), y0 = T.R * (top || (P ? 1.7 : 1.95)), y1 = T.ty - T.R * 1.02; x.drawImage(T.bg, 0, 0); if (shade) { x.fillStyle = shade; x.fillRect(0, 0, w, h); } x.drawImage(T.signs[Math.floor(s * 4) % 3], 0, 0); pole(x, T.px, 0, T.ty, k.r * .9); ball(x, T.px, K.mix(y0, y1, u), T.R, "now", s * (1 + u)); }
const slow = me => { me.f = (me.f || 0) + 1; return K.STREAM && me.f % 2; };   // on the server: 12 frames a second is plenty for the stage

/* the place the big numbers are for: New York, then (after New York's midnight) whoever is next */
const goal = t => { const { C, nextZone } = N(), z = nextZone(t); return t < C.newyork.at ? C.newyork : z && z.cities[0]; }, nm = c => c.name.split(",")[0], pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
let hn = 0;
S.hero = { secs: 13, start(){ this.k = canvas(); this.v = hn++ % 3; N().sparkle(); div("kick", "Countdown to 2027"); this.b = div("say hero in", "<h3></h3><p></p>"); },
  tick(){ const t = N().now(), c = goal(t); if (!c) return; const s = Math.max(0, Math.ceil((c.at - t) / 1000)), D = Math.floor(s / 86400), H = Math.floor(s / 3600) % 24, ny = c.id === "newyork"; const [h, p] = this.b.children;
    const o = this.v === 1 && s > 7200 ? [K.nf(Math.floor(s / 60)), `minutes until 2027 in ${esc(nm(c))}`] : this.v === 2 && s > 7200 && ny ? [t > N().C.newyork.at - 864e5 ? "Tonight" : "Thursday", "Midnight in New York is 9 PM in Los Angeles and 5 AM Friday in London"] : [D ? `${pl(D, "day")}<br>${pl(H, "hour")}` : s >= 3600 ? `${pl(H, "hour")}<br>${Math.floor(s / 60) % 60} min` : `${Math.floor(s / 60)}:${P2(s % 60)}`, ny ? "until the ball drops in Times Square" : `until 2027 in ${esc(nm(c))}`];
    set(h, o[0]); set(p, o[1]); },
  draw(s){ if (slow(this)) return; paint(this.k, s, .12 + .05 * Math.sin(s * .8)); } };

/* ---- every second that is left, over real fireworks ---- */
S.fireworks = { secs: 13.2, start(){ const v = clip("fireworks", "50% 38%"); v.onplaying = () => v.classList.add("on"); this.n = div("count secs"); div("credit", "Fireworks over the National Mall, Washington \u00b7 recorded \u00b7 National Park Service"); },
  tick(){ const t = N().now(), c = goal(t); if (c) set(this.n, `<b>${K.nf(Math.ceil((c.at - t) / 1000))}</b><p>seconds until 2027 in ${esc(nm(c))}</p>`); } };

/* ---- the four big United States time zones ---- */
const PAGES = [["2027 in your time zone", [["newyork", "Eastern"], ["chicago", "Central"], ["denver", "Mountain"], ["losangeles", "Pacific"]]]];
S.zones = { secs: 12, start(){ this.pg = -1; this.kk = div("kick", PAGES[0][0]); this.b = div("zones"); },
  tick(s){ const pg = 0, { C, now } = N(), t = now(); if (pg !== this.pg) { this.pg = pg; this.b.innerHTML = PAGES[pg][1].map(([id, n], i) => `<div class="z" style="--i:${i}"><h4>${n}</h4><b></b><i></i><span></span></div>`).join(""); }
    PAGES[pg][1].forEach(([id], i) => { const e = this.b.children[i], c = C[id], q = Math.max(0, Math.ceil((c.at - t) / 1000)), on = t >= c.at, D = Math.floor(q / 86400), H = Math.floor(q / 3600) % 24, M = Math.floor(q / 60) % 60; e.classList.toggle("done", on); set(e.children[1], on ? "2027" : D ? `${D}d ${H}h` : `${H}h ${P2(M)}m`); set(e.children[2], on ? "is here" : D ? `${P2(M)}m ${P2(q % 60)}s` : `${P2(q % 60)}s`); set(e.children[3], ["New York, Miami", "Chicago, Houston", "Denver, Phoenix", "Los Angeles, Seattle"][i]); }); } };

/* ---- the wall: eighteen places with their flags, six at a time, every one counting ---- */
const WALL = [["mexicocity", "bogota", "buenosaires", "saopaulo", "lima", "toronto"], ["london", "madrid", "paris", "berlin", "rome", "lagos"], ["delhi", "manila", "tokyo", "seoul", "jakarta", "sydney"]];
let wn = 0;
S.wall = { secs: 21, start(){ this.pg = -1; this.k = canvas(); const T = build(this.k); this.k.x.drawImage(T.bg, 0, 0); div("kick", "2027 around the world"); this.b = div("wall"); this.w0 = wn++; N().sparkle(); },
  tick(s){ const pg = Math.min(2, Math.floor(s / 7)), ids = WALL[(pg + this.w0) % 3], { C, now } = N(), t = now(); if (pg !== this.pg) { this.pg = pg; this.b.innerHTML = ids.map((id, i) => `<div class="z" style="--i:${i}"><h4>${flag(C[id])}${esc(nm(C[id]))}</h4><b></b></div>`).join(""); }
    ids.forEach((id, i) => { const e = this.b.children[i], q = Math.max(0, Math.ceil((C[id].at - t) / 1000)), D = Math.floor(q / 86400), on = q <= 0; e.classList.toggle("done", on); set(e.children[1], on ? "2027!" : `${D ? `<em>${D}d</em> ` : ""}${P2(Math.floor(q / 3600) % 24)}:${P2(Math.floor(q / 60) % 60)}:${P2(q % 60)}`); }); } };

/* ---- the practice drop. Everything runs from the clock (NYSHOW.dropAt), so it lands on the minute however late it started ---- */
const FOR = ["chicago", "losangeles", "newyork", "london", "delhi", "denver", "manila", "houston", "toronto", "miami", "sydney", "lasvegas"];
S.drop = { secs: 60, start(){ this.at = NYSHOW.dropAt; this.k = canvas(); this.c = N().C[FOR[Math.round(this.at / 3e5) % FOR.length]]; div("kick", "Practice ball drop"); this.n = div("prac"); this.cr = div("credit"); this.last = 99; this.go = false; this.bits = []; NYHOST.say("soon", { now: true, cool: 9 }); },
  left(){ return (this.at - N().now()) / 1000; },
  tick(){ const l = this.left(), c = Math.ceil(l), who = esc(nm(this.c)); if (l < 17.5 && l > 11 && !this.said) { this.said = this.at; NYHOST.say("practice", { now: true, cool: 9 }); } if (this.said !== this.at) this.said = 0;
    if (c !== this.last && c <= 10 && c > 0) NYHOST.say("n" + c, { now: true, cool: 0 }), K.audio.bell(c <= 3 ? 1046 : 784, .1, .5, "triangle"); this.last = c;
    if (l <= 0 && !this.go) { this.go = true; const v = clip("fireworks", "50% 38%"); v.onplaying = () => v.classList.add("on"); N().party(11); NYHOST.setMood("party", 11); this.cr.textContent = "Fireworks over the National Mall, Washington \u00b7 recorded \u00b7 National Park Service"; setTimeout(() => NYHOST.say("practiced", { now: true, cool: 0 }), 1500);
      const { w, h } = this.k, R = Math.random; for (let i = 0; i < 110; i++) this.bits.push([R() * w, -R() * h * 1.3, h * (.16 + R() * .2), R() * 6, ["#ffd45e", "#ff6f61", "#7fb2ff", "#fff", "#8df0c0", "#ff9edb"][i % 6]]); }
    set(this.n, l > 10 ? `<p>Counting down with</p><h3>${flag(this.c)}${who}</h3><b class="t">0:${P2(c)}</b>` : c > 0 ? `<b>${c}</b>` : `<b class="yr">2027</b><p>${who} gets the real one in ${N().left(this.c.at - N().now()).replace(/ \d+m$/, "")}</p>`); },
  draw(s){ const l = this.left(), { x, w, h } = this.k; if (slow(this)) return; if (l > 0) return paint(this.k, s, K.clamp(1 - l / 30, 0, 1), "rgba(5,8,30,.28)", 1.08);
    x.clearRect(0, 0, w, h); x.fillStyle = "rgba(5,10,24,.25)"; x.fillRect(0, 0, w, h); const z = Math.max(5, h * .02); for (const [bx, by, v, a, c] of this.bits) { const y = by + v * -l; if (y < -20 || y > h + 20) continue; x.fillStyle = c; x.fillRect(bx + Math.sin(-l * 2 + a) * 18, y, z * (.3 + .7 * Math.abs(Math.sin(-l * 4 + a))), z * .7); } } };
S.drop.secs = 46;   // 32 seconds before, 14 after
})();
