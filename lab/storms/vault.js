/* Storm Vault (private test, 12/23): historic U.S. storms replayed on the real radar.
   Radar: NEXRAD composites archived by the Iowa Environmental Mesonet, one frame every 5 to 15 minutes. The motion between two real frames is
   filled in by moving the echoes along their measured drift (d/<id>/flow.png), and the page says so.
   Warnings: National Weather Service polygons as issued. Reports: NWS local storm reports. Facts: episodes.js, each with its source. */
"use strict";
(() => {
  const $ = K.$, esc = K.esc, cv = $("gl"), ov = $("ov"), g = ov.getContext("2d");
  const gl = cv.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: K.Q.has("shot") });
  if (!gl) { document.body.innerHTML = '<p style="padding:4rem;font-size:3rem">This page needs WebGL, which is turned off in this browser.</p>'; return; }
  /* ---------- shaders ---------- */
  const prog = (v, f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }); gl.linkProgram(p); return p; };
  const PR = prog("attribute vec2 a;varying vec2 p;uniform vec2 c,s;void main(){p=c+a*s;gl_Position=vec4(a.x,-a.y,0.,1.);}", `
precision highp float; varying vec2 p; uniform sampler2D A,B,L; uniform sampler2D W; uniform float t,row,rows,fs,snow; 
vec3 ramp(float d){ // d in dBZ: the usual radar order (blue, green, yellow, red, magenta) on a dark map
  vec3 c=vec3(.10,.26,.36);
  c=mix(c,vec3(.12,.50,.56),smoothstep(12.,20.,d)); c=mix(c,vec3(.10,.60,.30),smoothstep(20.,27.,d)); c=mix(c,vec3(.10,.42,.16),smoothstep(28.,34.,d));
  c=mix(c,vec3(.98,.84,.22),smoothstep(34.,38.,d)); c=mix(c,vec3(.98,.52,.12),smoothstep(42.,47.,d)); c=mix(c,vec3(.90,.12,.10),smoothstep(48.,52.,d));
  c=mix(c,vec3(.58,.03,.10),smoothstep(55.,60.,d)); c=mix(c,vec3(.94,.35,.85),smoothstep(61.,65.,d)); c=mix(c,vec3(1.),smoothstep(68.,74.,d)); return c; }
vec3 sramp(float d){ vec3 c=vec3(.16,.26,.44); c=mix(c,vec3(.36,.56,.86),smoothstep(10.,18.,d)); c=mix(c,vec3(.78,.90,1.),smoothstep(18.,28.,d)); c=mix(c,vec3(1.),smoothstep(28.,36.,d)); return c; }
float val(vec2 q){ vec2 f=(texture2D(W,vec2(q.x,(clamp(q.y,.011,.989)+row)/rows)).rg*255.-128.)/fs/1024.; 
  float a=texture2D(A,q-f*t).r,b=texture2D(B,q+f*(1.-t)).r; return mix(a,b,t)*75.; }
void main(){ float land=texture2D(L,clamp(p,0.,1.)).r; vec3 c=mix(vec3(.030,.052,.082),vec3(.066,.070,.078),land);
  vec2 e=vec2(.0016,0.); float ed=smoothstep(0.,.03,p.x)*smoothstep(0.,.03,p.y)*smoothstep(0.,.03,1.-p.x)*smoothstep(0.,.03,1.-p.y);
  if(ed>0.){ float d=val(p),dx=val(p+e.xy)-val(p-e.xy),dy=val(p+e.yx)-val(p-e.yx); float sh=clamp(1.+(dx+dy)*-.028,.55,1.5);
    float th=mix(11.,5.,snow); float al=smoothstep(th,th+7.,d)*ed; vec3 r=mix(ramp(d),sramp(d),snow)*sh; c=mix(c,r,al*.94); }
  gl_FragColor=vec4(c,1.); }`);
  const PL = prog("attribute vec2 a;uniform vec2 c,s;uniform vec2 o;void main(){vec2 q=(a/4000.-c)/s;gl_Position=vec4(q.x+o.x,-q.y+o.y,0.,1.);}", "precision mediump float;uniform vec4 k;void main(){gl_FragColor=k;}");
  const U = (p, n) => gl.getUniformLocation(p, n), quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const tex = im => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; };
  const lines = ls => { let n = 0; ls.forEach(l => n += l.length - 2); const b = new Float32Array(n * 2); let i = 0; ls.forEach(l => { for (let k = 0; k + 3 < l.length; k += 2) { b[i++] = l[k]; b[i++] = l[k+1]; b[i++] = l[k+2]; b[i++] = l[k+3]; } }); const o = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); return { o, n: i / 2 }; };

  /* ---------- one episode ---------- */
  const EPS = window.EPISODES; let E = null, idx = -1, T = 0, phase = "load", hold = 0, paused = false, seen = 0, factI = -1, factAt = 0, wFlash = [];
  const RR = 6378137;
  function project(e){ const [x0, y0, x1, y1] = e.d.bbox, sp = x1 - x0; return (la, lo) => [(RR * lo * Math.PI / 180 - x0) / sp, (y1 - RR * Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360))) / sp]; }
  async function load(i){ const m = EPS[i], b = "d/" + m.id + "/"; const e = { m, tx: new Map(), im: new Map(), b };
    [e.d, e.g] = await Promise.all([K.json(b + "ep.json?v=1"), K.json(b + "geo.json?v=1")]);
    const [land, flow] = await Promise.all([K.img(b + "land.webp?v=1"), K.img(b + "flow.png?v=1")]);
    e.land = tex(land); e.flow = tex(flow); e.rows = e.d.f.length - 1; e.ls = lines(e.g.s.concat(e.g.n)); e.lc = lines(e.g.c); e.t0 = new Date(e.d.t0);
    const pj = project(e); e.cam = m.cam.map(c => { const [x, y] = pj(c[1], c[2]); return [c[0], x, y, 1 + (c[3] - 1) * .5]; }); e.mark = m.mark.map(k => { const [x, y] = pj(k[2], k[3]); return { t: k[0], text: k[1], x, y }; });
    e.reps = e.d.l.filter(r => m.reports ? m.reports.test(r.k.replace("TSTM WND GST", "GST")) || m.reports.test(r.k) : /TORNADO|GST|HAIL/.test(r.k)).filter(r => r.k !== "TSTM WND GST" || parseFloat(r.m) >= 58);
    e.reps = e.reps.filter((r, j, a) => a.findIndex(q => q.c === r.c && q.k === r.k && Math.abs(q.t - r.t) < 6) === j);
    e.first = e.d.f.findIndex((f, j) => (e.d.f[j + 1] == null ? 1e9 : e.d.f[j + 1]) > m.from); await need(e, e.first, 3); return e; }
  // load radar frames a little ahead of the clock, drop old ones
  function one(e, i){ if (i < 0 || i >= e.d.f.length || e.im.has(i)) return e.im.get(i); const p = K.img(e.b + i + ".webp?v=1").then(im => { e.tx.set(i, tex(im)); }).catch(() => { e.im.delete(i); }); e.im.set(i, p); return p; }
  const need = (e, i, n) => Promise.all(Array.from({ length: n }, (_, k) => one(e, i + k)));
  const nice = s => String(s || "").toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(Ne|Nw|Se|Sw|Nne|Nnw|Sse|Ssw|Ene|Ese|Wnw|Wsw|N|S|E|W)\b(?= )/g, x => x.toUpperCase()).replace(/^(\d+) ([NSEW]+) (.+)$/, (m, d, r, c) => `${c}, ${d} mi ${r}`);
  const kind = r => /TORNADO/.test(r.k) ? "Tornado reported" : /GST/.test(r.k) ? `${Math.round(parseFloat(r.m))} mph gust` : /HAIL/.test(r.k) ? `${r.m}-inch hail` : /SURGE/.test(r.k) ? "Storm surge" : /SNOW/.test(r.k) ? `${parseFloat(r.m)} inches of snow` : nice(r.k);
  const col = r => /TORNADO/.test(r.k) ? "#ff5a36" : /GST/.test(r.k) ? "#ffd23f" : /SURGE/.test(r.k) ? "#59b7ff" : "#ffffff";
  // a report's own words, only when short and plain; capitals turned into a normal sentence
  const words = r => { let s = String(r.r || "").replace(/\*\*\*.*?\*\*\*/g, "").replace(/\s+/g, " ").trim(); if (s.length < 24 || /^REPORTED|SHAVE|PROJECT|TIME ESTIMATED|CORRECTS|UPDATES|SURVEY|EF-?\d|RATED|RATING|FATAL|PATH/i.test(s)) return ""; s = s.split(/(?<=[.!?])\s|\.\.\.|;/)[0]; if (s.length > 120 || s.length < 20) return ""; if (s === s.toUpperCase()) s = s.charAt(0) + s.slice(1).toLowerCase(); return s.replace(/\.$/, "") + "."; };

  let gen = 0;
  async function show(i, skipHook){ const my = ++gen; idx = (i + EPS.length) % EPS.length; const m = EPS[idx]; phase = "load"; paused = false; $("bPause").textContent = "Pause";
    const h = $("hook"); h.querySelector("b").innerHTML = `${esc(m.hook[0])}<i>${esc(m.hook[1])}</i>`; h.querySelector("p").textContent = m.tag; h.querySelector("span").textContent = `${m.place} · ${m.date} · replayed on the real radar`; h.classList.add("on"); const t0 = performance.now();
    let e; try { e = await load(idx); } catch(x) { console.warn(x); if (my === gen) setTimeout(() => show(idx + 1), 4000); return; }
    if (my !== gen) return; const wait = skipHook ? 0 : Math.max(0, 5200 - (performance.now() - t0)); await new Promise(r => setTimeout(r, wait)); if (my !== gen) return;
    if (E) { E.tx.forEach(x => gl.deleteTexture(x)); [E.land, E.flow].forEach(x => gl.deleteTexture(x)); } E = e; T = m.from; seen = e.reps.findIndex(r => r.t >= T); if (seen < 0) seen = e.reps.length; factI = -1; factAt = 0; hold = 0; wFlash = [];
    $("place").textContent = m.place; $("date").textContent = m.date; $("src").textContent = `Facts: ${m.src} · Radar: NEXRAD, Iowa Environmental Mesonet`; document.querySelectorAll(".rep").forEach(x => x.remove()); $("fact").style.opacity = 0; h.classList.remove("on"); phase = "play"; if (K.audio.on) K.audio.boom(.5, 2.4);
    if (window.EL_BLOCK_LOG) console.log("LAB_EPISODE", m.id); }
  const rate = m => (m.to - m.from) / 62; // minutes of storm per second on screen: about a minute for the whole storm
  function cam(e){ const C = e.cam; let i = 0; while (i < C.length - 2 && T > C[i + 1][0]) i++; const a = C[i], b = C[i + 1] || a, u = K.ease((T - a[0]) / Math.max(1, b[0] - a[0])); return { x: K.mix(a[1], b[1], u), y: K.mix(a[2], b[2], u), z: Math.exp(K.mix(Math.log(a[3]), Math.log(b[3]), u)) }; }
  function view(e){ const c = cam(e), W = innerWidth, H = innerHeight, P = K.portrait(), S = Math.max(W, H) * c.z * (P ? .8 : 1); // S = screen pixels across the whole map square
    let ox = P ? 0 : W * .10, oy = P ? H * -.06 : 0; // the storm sits clear of the text
    let x = c.x - ox / S, y = c.y - oy / S; const hx = W / S / 2, hy = H / S / 2; x = hx > .5 ? .5 : K.clamp(x, hx, 1 - hx); y = hy > .5 ? .5 : K.clamp(y, hy, 1 - hy); return { x, y, hx, hy, S, px: u => (u - x) * S + W / 2, py: v => (v - y) * S + H / 2 }; }

  function facts(now){ const F = E.m.facts; if (now - factAt < 9 && factI >= 0) return; if (factI >= 0 && now - factAt < 9.6) return; const el = $("fact"); el.style.opacity = 0; factAt = now; const i = ++factI; setTimeout(() => { if (!E) return; const f = F[i % F.length]; el.querySelector("b").innerHTML = `${esc(f[0])}${f[1] ? `<i>${esc(f[1])}</i>` : ""}`; el.querySelector("span").textContent = f[2]; el.style.opacity = 1; }, factI ? 520 : 60); }
  function addRep(r){ const d = document.createElement("div"); d.className = "rep"; const at = new Date(+E.t0 + r.t * 6e4), w = words(r); d.style.borderTop = `.5rem solid ${col(r)}`;
    d.innerHTML = `<u><span>${K.time(at, E.m.tz)}</span><span>${esc(r.o.toLowerCase().replace(/^nws.*/, "NWS survey").replace(/^./, c => c.toUpperCase()))}</span></u>${esc(kind(r))}, ${esc(nice(r.c))}, ${esc(r.s)}${w ? `<q>${esc(w)}</q>` : ""}`; const c = $("cnt"); c.after(d); const all = document.querySelectorAll(".rep"); for (let i = 3; i < all.length; i++) all[i].remove(); }

  let lastCnt = "", lastW = 0;
  function overlay(v, dpr, now){ const W = innerWidth, H = innerHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); const P = K.portrait();
    // warnings in effect at this minute
    const act = new Set(); const path = w => { g.beginPath(); for (const r of w.p) { r.forEach((q, i) => i ? g.lineTo(v.px(q[0]), v.py(q[1])) : g.moveTo(v.px(q[0]), v.py(q[1]))); g.closePath(); } };
    for (const w of E.d.w) { if (T < w.a || T > w.b) continue; const to = w.k === "TO"; if (to) act.add(w.i); const age = T - w.a, fresh = K.clamp(1 - age / (rate(E.m) * 2.4), 0, 1); path(w);
      if (to) { g.fillStyle = `rgba(255,60,40,${.05 + .3 * fresh})`; g.fill(); } g.lineWidth = (to ? .34 : .2) * rem * (1 + fresh); g.strokeStyle = to ? "#ff4a33" : w.k === "SV" ? "rgba(255,210,63,.8)" : "rgba(90,220,120,.55)"; g.stroke(); }
    const tor = act.size; if (tor > lastW && K.audio.on) K.audio.bell(415, .05, 1.1, "triangle"); lastW = tor;
    // town names
    g.textBaseline = "middle"; g.lineJoin = "round"; const boxes = [], hit = b => boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]); const L = P ? 0 : 62 * rem;
    for (const m of E.mark) if (T >= m.t && T < m.t + rate(E.m) * 9) { const x = v.px(m.x), y = v.py(m.y), u = K.ease((T - m.t) / (rate(E.m) * .6)); g.font = `700 ${(P ? 3.2 : 3.3) * rem}px "Barlow C",sans-serif`; const tw = g.measureText(m.text).width, ph = 5.4 * rem, bx = K.clamp(x + 3 * rem, 1.5 * rem, W - tw - 5 * rem), by = y - 7.4 * rem;
      g.globalAlpha = u; g.strokeStyle = "#fff"; g.lineWidth = .3 * rem; for (let k = 0; k < 2; k++) { const r = ((now * .7 + k * .5) % 1); g.globalAlpha = u * (1 - r); g.beginPath(); g.arc(x, y, (1 + r * 5) * rem, 0, 7); g.stroke(); } g.globalAlpha = u; g.beginPath(); g.moveTo(x, y); g.lineTo(bx + 1.5 * rem, by + ph / 2); g.stroke(); g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y, .8 * rem, 0, 7); g.fill(); g.fillRect(bx, by - ph / 2, tw + 3 * rem, ph); g.fillStyle = "#111"; g.fillText(m.text, bx + 1.5 * rem, by + .1 * rem); g.globalAlpha = 1; boxes.push([bx, by - ph / 2, bx + tw + 3 * rem, by + ph / 2]); }
    let n = 0; const maxN = P ? 9 : 16; for (const c of E.g.p) { if (n >= maxN) break; const x = v.px(c[2]), y = v.py(c[3]); if (x < (P ? 10 : L * .82) || x > W - 6 * rem || y < (P ? 26 * rem : 5 * rem) || y > H - (P ? 50 : 20) * rem || (!P && x > W - 50 * rem && y < 34 * rem)) continue; const big = c[1] > 150000, fs = (big ? 3 : 2.4) * rem; g.font = `${big ? 700 : 600} ${fs}px "Barlow C",sans-serif`; const tw = g.measureText(c[0]).width, b = [x - rem, y - fs * .7, x + tw + 1.6 * rem, y + fs * .7]; if (hit(b)) continue; boxes.push(b); n++;
      g.fillStyle = "#fff"; g.strokeStyle = "rgba(5,6,8,.85)"; g.lineWidth = .7 * rem; g.beginPath(); g.arc(x, y, .42 * rem, 0, 7); g.stroke(); g.fill(); g.strokeText(c[0], x + 1.1 * rem, y); g.fillText(c[0], x + 1.1 * rem, y); }
    // reports: a ring when it comes in, then a small dot that stays
    for (const r of E.reps) { if (r.t > T) break; const age = (T - r.t) / rate(E.m), x = v.px(r.x), y = v.py(r.y); g.fillStyle = col(r); if (age < 1.6) { g.globalAlpha = 1 - age / 1.6; g.strokeStyle = col(r); g.lineWidth = .3 * rem; g.beginPath(); g.arc(x, y, (.6 + age * 3) * rem, 0, 7); g.stroke(); g.globalAlpha = 1; } g.globalAlpha = age < 6 ? 1 : .6; g.beginPath(); g.arc(x, y, (age < 6 ? .62 : .42) * rem, 0, 7); g.fill(); g.globalAlpha = 1; }
    while (seen < E.reps.length && E.reps[seen].t <= T) { const batch = E.reps[seen]; seen++; if (now - (addRep.at || 0) > 1.5 || seen >= E.reps.length) { addRep.at = now; addRep(batch); if (K.audio.on) K.audio.bell(/TORNADO/.test(batch.k) ? 196 : 523, .05, .9); } }
    // counters
    const issued = new Set(E.d.w.filter(w => w.k === "TO" && w.a <= T).map(w => w.i)).size, gust = E.reps.slice(0, seen).filter(r => /GST/.test(r.k)), C = E.m.snow || /ian|katrina/.test(E.m.id) ? [] : E.m.id === "derecho" ? [[gust.length, "wind reports<br>so far"], [Math.max(0, ...gust.map(r => Math.round(parseFloat(r.m)) || 0)), "mph, highest<br>so far"]] : [[tor, "tornado warnings<br>on this map"], [issued, "issued<br>so far"]]; const cs = JSON.stringify(C); if (cs !== lastCnt) { lastCnt = cs; $("cnt").innerHTML = C.map(([a, b]) => `<div><b style="color:${a && /^tornado/.test(b) ? "#ff6a4d" : "inherit"}">${a}</b>${b}</div>`).join(""); } }

  /* ---------- timeline ---------- */
  const tc = $("tlc"), tg = tc.getContext("2d");
  function timeline(){ const r = tc.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (!w) return; if (tc.width !== w || tc.height !== h) { tc.width = w; tc.height = h; } const m = E.m, X = t => (t - m.from) / (m.to - m.from) * w; tg.clearRect(0, 0, w, h);
    if (E.hist == null) { const n = 150; E.hist = Array.from({ length: n }, (_, i) => { const t = m.from + (i + .5) / n * (m.to - m.from); return E.d.w.filter(q => q.k === "TO" && q.a <= t && q.b >= t).length || E.reps.filter(q => Math.abs(q.t - t) < (m.to - m.from) / n).length * .5; }); E.hm = Math.max(1, ...E.hist); }
    const n = E.hist.length, bw = w / n; for (let i = 0; i < n; i++) { const t = m.from + (i + .5) / n * (m.to - m.from), hh = Math.max(h * .1, E.hist[i] / E.hm * h * .92); tg.fillStyle = t <= T ? "#ff5a36" : "rgba(243,239,230,.34)"; tg.fillRect(i * bw, h - hh, Math.max(1, bw - d), hh); }
    tg.fillStyle = "#fff"; for (const k of E.mark) tg.fillRect(X(k.t) - d, 0, 2 * d, h); tg.fillRect(X(T) - 2 * d, 0, 4 * d, h); }
  const seek = ev => { if (!E || phase !== "play") return; const r = tc.getBoundingClientRect(), u = K.clamp((ev.clientX - r.left) / r.width, 0, .995); T = K.mix(E.m.from, E.m.to, u); hold = 0; seen = E.reps.findIndex(q => q.t > T); if (seen < 0) seen = E.reps.length; };
  $("tl").addEventListener("pointerdown", e => { seek(e); $("tl").setPointerCapture(e.pointerId); $("tl").onpointermove = seek; }); $("tl").addEventListener("pointerup", () => { $("tl").onpointermove = null; });

  let ckTxt = "";
  function frame(dt, now){ if (!E) return; const d = K.size(cv, 1.5); K.size(ov, 1.5); const m = E.m; let i = E.d.f.length - 2; while (i > 0 && E.d.f[i] > T) i--; const f0 = E.d.f[i], f1 = E.d.f[i + 1], ready = E.tx.has(i) && E.tx.has(i + 1);
    need(E, i, K.STREAM ? 5 : 8); if (E.tx.size > 14) for (const k of E.tx.keys()) if (k < i - 1 || k > i + 10) { gl.deleteTexture(E.tx.get(k)); E.tx.delete(k); E.im.delete(k); }
    if (phase === "play" && !paused && ready) { const slow = m.slow && T > m.slow[0] && T < m.slow[1] ? .55 : 1; T = Math.min(m.to, T + dt * rate(m) * slow * (+K.Q.get("speed") || 1)); if (T >= m.to) { hold += dt; if (hold > 5) { hold = -1e9; show(idx + 1); } } facts(now); }
    const v = view(E); if (ready) { gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(PR); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.bindAttribLocation(PR, 0, "a"); const la = gl.getAttribLocation(PR, "a"); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 2, gl.FLOAT, false, 0, 0);
      [[E.tx.get(i), "A"], [E.tx.get(i + 1), "B"], [E.land, "L"], [E.flow, "W"]].forEach(([x, n], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(U(PR, n), k); });
      gl.activeTexture(gl.TEXTURE0 + 7); gl.uniform2f(U(PR, "c"), v.x, v.y); gl.uniform2f(U(PR, "s"), v.hx, v.hy); gl.uniform1f(U(PR, "t"), K.clamp((T - f0) / (f1 - f0), 0, 1)); gl.uniform1f(U(PR, "row"), i); gl.uniform1f(U(PR, "rows"), E.rows); gl.uniform1f(U(PR, "fs"), E.d.flowScale); gl.uniform1f(U(PR, "snow"), m.snow ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(PL); gl.uniform2f(U(PL, "c"), v.x, v.y); gl.uniform2f(U(PL, "s"), v.hx, v.hy); const al = gl.getAttribLocation(PL, "a"), px = 1 / cv.width, py = 1 / cv.height;
      const draw = (l, k, o) => { gl.bindBuffer(gl.ARRAY_BUFFER, l.o); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0); gl.uniform4f(U(PL, "k"), ...k); for (const [a, b] of o) { gl.uniform2f(U(PL, "o"), a * px, b * py); gl.drawArrays(gl.LINES, 0, l.n); } };
      draw(E.lc, [.95, .93, .88, m.id === "derecho" ? .10 : .17], [[0, 0]]); draw(E.ls, [.97, .95, .9, .5], [[0, 0], [1.6, 0], [0, 1.6]]); gl.disable(gl.BLEND); }
    overlay(v, d, now); timeline(); const at = new Date(+E.t0 + T * 6e4), s = K.time(at, m.tz); if (s !== ckTxt) { ckTxt = s; $("ck").textContent = s; $("cz").textContent = K.zone(at, m.tz) + (K.portrait() ? "" : new Intl.DateTimeFormat("en-US", { timeZone: m.tz, month: "short", day: "numeric" }).format(at).replace(/^/, " · ")); } }
  K.loop(frame);

  /* ---------- live line, buttons ---------- */
  K.watchNWS(n => { const p = (x, s) => `<b>${x}</b> ${s}${x === 1 ? "" : "s"}`; const L = [p(n.tor, "tornado warning"), p(n.svr, "severe thunderstorm warning")]; if (n.bliz) L.push(p(n.bliz, "blizzard warning")); if (n.win) L.push(p(n.win, "winter storm warning")); $("now").innerHTML = "Right now in the United States: " + L.slice(0, 3).join(", "); });
  $("list").innerHTML = EPS.map((m, i) => `<button data-i="${i}"><b>${esc(m.hook[0].replace(" miles", ""))}<i>${esc(m.id === "elreno" ? "miles wide" : m.hook[1])}</i></b><span>${esc(m.place)}<small>${esc(m.date)}</small></span></button>`).join("");
  $("list").onclick = e => { const b = e.target.closest("button"); if (b) { $("pick").classList.remove("on"); show(+b.dataset.i); } }; $("bPick").onclick = () => $("pick").classList.add("on"); $("x").onclick = () => $("pick").classList.remove("on");
  const pause = () => { paused = !paused; $("bPause").textContent = paused ? "Play" : "Pause"; }; $("bPause").onclick = pause;
  addEventListener("keydown", e => { if (e.key === "Escape") $("pick").classList.remove("on"); else if (e.key === " " && e.target === document.body) { e.preventDefault(); pause(); } else if (e.key === "ArrowRight") show(idx + 1); else if (e.key === "ArrowLeft") show(idx - 1); });
  window.VAULT = { get T(){ return T; }, set T(v){ T = v; if (E) { seen = E.reps.findIndex(q => q.t > T - rate(E.m) * 4); if (seen < 0) seen = E.reps.length; } }, get phase(){ return phase; }, get id(){ return E && E.m.id; }, pause, show };
  const want = EPS.findIndex(m => m.id === K.Q.get("storm")); show(want >= 0 ? want : 0);
})();
