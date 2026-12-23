/* Shared helpers for the private test stations in /lab/ (12/23). Nothing on the live streams loads this file.
   ?stream = what a streaming server would show: no buttons, sound on, 24 frames a second.
   ?seg = shown inside another station (engine/whitexmas.js): like ?stream but silent, and drawing stops while K.paused. */
"use strict";
window.K = (() => {
  const Q = new URLSearchParams(location.search), SEG = Q.has("seg"), STREAM = SEG || Q.has("stream");
  const K = { Q, STREAM, SEG, paused: SEG, $: id => document.getElementById(id),
    esc: s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])),
    nf: x => Number(x).toLocaleString("en-US"), clamp: (v, a, b) => Math.max(a, Math.min(b, v)), mix: (a, b, t) => a + (b - a) * t,
    ease: t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t), portrait: () => innerHeight > innerWidth,
    // a named time zone's clock text, for example 5:34 PM
    time: (d, tz, sec) => d.toLocaleTimeString("en-US", { timeZone: tz || "America/New_York", hour: "numeric", minute: "2-digit", second: sec ? "2-digit" : undefined }),
    zone: (d, tz) => (new Intl.DateTimeFormat("en-US", { timeZone: tz || "America/New_York", timeZoneName: "short" }).formatToParts(d).find(p => p.type === "timeZoneName") || {}).value || "",
    async json(u, o){ const c = new AbortController(), t = setTimeout(() => c.abort(), (o && o.ms) || 25000);
      try { const r = await fetch(u, Object.assign({ signal: c.signal }, o || {})); if (!r.ok) throw new Error(r.status + " " + u); return await r.json(); } finally { clearTimeout(t); } },
    img: (u, cors) => new Promise((ok, no) => { const i = new Image(); if (cors) i.crossOrigin = "anonymous"; i.decoding = "async"; i.onload = () => ok(i); i.onerror = () => no(new Error("image " + u)); i.src = u; }),
    // run fn now and every ms; a failed run is retried after a minute
    every(ms, fn){ const go = async () => { let w = ms; try { await fn(); } catch(e) { console.warn("[lab]", e.message || e); w = Math.min(ms, 60e3); } setTimeout(go, w); }; go(); } };
  document.documentElement.classList.toggle("stream", STREAM); document.body.classList.toggle("stream", STREAM);
  if (!STREAM) { const b = document.createElement("div"); b.className = "k-priv"; b.textContent = "Private test · not on any stream"; document.body.appendChild(b); }

  /* ---- one drawing loop, capped ---- */
  K.loop = fn => { const min = 1000 / (STREAM ? 24 : 60) - 3; let last = 0, t0 = performance.now(); const one = n => { if (!K.paused && n - last >= min) { const dt = Math.min(.1, (n - last) / 1000); last = n; fn(dt, (n - t0) / 1000); } };
    if (STREAM) setInterval(() => one(performance.now()), 1000 / 24); else { const f = n => { one(n); requestAnimationFrame(f); }; requestAnimationFrame(f); } };
  K.size = (cv, max) => { const d = STREAM ? 1 : Math.min(devicePixelRatio || 1, max || 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = innerWidth + "px"; cv.style.height = innerHeight + "px"; } return d; };

  /* ---- sound: starts only after a tap on the website, by itself in ?stream ---- */
  const A = K.audio = { on: false, ctx: null, out: null, el: null, vol: .5, list: [], i: 0, onstart: null, ontrack: null };
  A.start = () => { if (A.on) return; try { A.ctx = A.ctx || new (window.AudioContext || window.webkitAudioContext)(); A.ctx.resume(); if (!A.out) { A.out = A.ctx.createDynamicsCompressor(); A.out.connect(A.ctx.destination); } } catch(e) {}
    A.on = true; label(); if (A.list.length) A.play(); if (A.onstart) A.onstart(); };
  A.stop = () => { A.on = false; if (A.el) A.el.pause(); if (A.ctx) A.ctx.suspend(); label(); };
  A.play = () => { if (!A.on || !A.list.length) return; const t = A.list[A.i % A.list.length]; if (!A.el) { A.el = new Audio(); A.el.onended = () => { A.i++; A.play(); }; A.el.onerror = () => { A.bad = (A.bad || 0) + 1; if (A.bad > A.list.length * 2) return; A.i++; setTimeout(A.play, 1500); }; }
    A.el.volume = t.vol || A.vol; A.el.src = t.src; A.el.play().then(() => { A.bad = 0; }).catch(() => {}); if (A.ontrack) A.ontrack(t); };
  A.music = list => { A.list = list.slice(); A.i = Math.floor(Math.random() * Math.max(1, A.list.length)); if (A.on) A.play(); };
  // a soft bell: f in Hz, v 0..1, d seconds
  A.bell = (f, v, d, type) => { if (!A.on || !A.ctx) return; const t = A.ctx.currentTime, o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.type = type || "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(A.out); o.start(t); o.stop(t + d + .05); };
  A.boom = (v, d) => { if (!A.on || !A.ctx) return; const t = A.ctx.currentTime, o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(34, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(A.out); o.start(t); o.stop(t + d + .05); };
  let btn; const label = () => { if (btn) { btn.classList.toggle("on", A.on); btn.textContent = A.on ? "Sound off" : "Turn on sound"; } };
  if (!STREAM) { btn = document.createElement("button"); btn.className = "k-sound"; btn.onclick = () => A.on ? A.stop() : A.start(); document.body.appendChild(btn); label(); } else if (!SEG) setTimeout(A.start, 400);

  /* ---- what the National Weather Service has in effect right now (every page carries something live) ---- */
  K.nws = { at: null, tor: 0, svr: 0, ff: 0, win: 0, wind: 0, all: [] };
  K.watchNWS = cb => K.every(SEG ? 240e3 : 120e3, async () => { const j = await K.json("https://api.weather.gov/alerts/active?status=actual&message_type=alert,update", { headers: { Accept: "application/geo+json" }, cache: "no-store" });
    const n = {}, F = j.features || []; F.forEach(f => { const e = f.properties.event; n[e] = (n[e] || 0) + 1; });
    Object.assign(K.nws, { at: new Date(), tor: n["Tornado Warning"] || 0, svr: n["Severe Thunderstorm Warning"] || 0, ff: n["Flash Flood Warning"] || 0, bliz: n["Blizzard Warning"] || 0, win: n["Winter Storm Warning"] || 0, ice: n["Ice Storm Warning"] || 0, wwa: n["Winter Weather Advisory"] || 0, wind: n["High Wind Warning"] || 0, all: F }); if (cb) cb(K.nws); });
  return K;
})();
