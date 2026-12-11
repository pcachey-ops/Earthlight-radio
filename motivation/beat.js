/* Earthlight Motivation: a drum machine generated live in the browser, on top of the shared engine's music.
   Each program can name a beat: "dnb" (drum and bass, 172 BPM), "lofi" (laid-back hip hop, 84 BPM) or "drive" (four on
   the floor, 122 BPM). No beat in the calm program. Every sound is synthesized here: no samples, nothing to license.
   MOTIVATION_BEAT.duck(true) lowers all music while a speech plays. */
(function(){
  "use strict";
  const STYLES = {
    dnb:   { bpm:172, label:"drum and bass", lvl:.065, kick:[0,10], snare:[4,12], ghost:[7,15], hat:"8", bass:[0,10,11], swing:0 },
    lofi:  { bpm:84,  label:"lo-fi hip hop",  lvl:.055, kick:[0,7,10], snare:[4,12], ghost:[], hat:"8", bass:[0,7,10], swing:.12 },
    drive: { bpm:122, label:"four on the floor", lvl:.05, kick:[0,4,8,12], snare:[4,12], ghost:[], hat:"off", bass:[2,6,10,14], swing:0 }
  };
  const B = { bus:null, noise:null, next:0, step:0, bar:0, style:null, ducked:false, started:false };
  const EL = () => window.EL;

  function setup(){
    const M = EL().M, ctx = M.ctx; if (!ctx || B.bus) return !!B.bus;
    B.bus = ctx.createGain(); B.bus.gain.value = 0;
    const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 28;   // keep sub rumble off the limiter
    B.bus.connect(hp).connect(M.master);
    const len = ctx.sampleRate, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    B.noise = buf; return true;
  }
  const mhz = m => 440 * Math.pow(2, (m - 69) / 12);
  function kick(t, v){ const ctx = EL().M.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(44, t + .11);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.9 * v, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + .38);
    o.connect(g).connect(B.bus); o.start(t); o.stop(t + .4); }
  function noiseHit(t, v, f, dur, type){ const ctx = EL().M.ctx, n = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = B.noise; fl.type = type || "highpass"; fl.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    n.connect(fl).connect(g).connect(B.bus); n.start(t, Math.random() * .5); n.stop(t + dur + .02); }
  function snare(t, v){ const ctx = EL().M.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + .08);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.32 * v, t + .003); g.gain.exponentialRampToValueAtTime(.001, t + .14);
    o.connect(g).connect(B.bus); o.start(t); o.stop(t + .16);
    noiseHit(t, .38 * v, 1400, .17, "highpass"); }
  function hat(t, v, open){ noiseHit(t, (open ? .13 : .1) * v, 7500, open ? .2 : .045, "highpass"); }
  function bass(t, dur, v){ const ctx = EL().M.ctx, P = EL().P, root = ((P.chord && P.chord[0]) || (P.root || 40) + 12) - 24;
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = "sine"; o.frequency.value = mhz(Math.max(28, root));
    lp.type = "lowpass"; lp.frequency.value = 180;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.5 * v, t + .012); g.gain.setTargetAtTime(0, t + dur * .7, .05);
    o.connect(lp).connect(g).connect(B.bus); o.start(t); o.stop(t + dur + .3); }

  function current(){ const e = EL(), cfg = e && e.cfg; if (!cfg || !e.P.key) return null; const pr = cfg.programs[e.P.key]; return pr && pr.beat ? STYLES[pr.beat] : null; }
  function level(){ const s = B.style; return s ? s.lvl * (B.ducked ? .12 : 1) : 0; }
  function tick(){
    const e = EL(); if (!e || !e.M.ctx || !e.M.on) return; if (!setup()) return;
    const ctx = e.M.ctx, now = ctx.currentTime, s = current();
    if (s !== B.style) { B.style = s; B.bus.gain.setTargetAtTime(level(), now, 1.5); B.next = Math.max(B.next, now + .1); B.step = 0; B.bar = 0; label(); }
    if (!s) return;
    const sp = 60 / s.bpm / 4;                                   // one sixteenth note
    if (B.next < now) B.next = now + .05;
    while (B.next < now + .25) {
      const st = B.step % 16, t = B.next + (st % 2 ? s.swing * sp * 2 : 0), phrase = B.bar % 16;
      const brk = phrase >= 14;                                   // every 16 bars, two bars without kick and bass
      const fill = phrase === 15 && st >= 12;
      if (!brk && s.kick.includes(st)) kick(t, st === 0 ? 1 : .85);
      if (s.snare.includes(st) && !(brk && phrase === 14)) snare(t, 1);
      if (fill) snare(t, .5 + (st - 12) * .12);
      if (!brk && s.ghost.includes(st) && Math.random() < .6) snare(t, .28);
      if (s.hat === "8" ? st % 2 === 0 : st % 4 === 2) hat(t, st % 4 === 0 ? .7 : 1, s.hat === "off");
      if (s.hat === "8" && s.bpm > 150 && st % 2 === 1 && Math.random() < .35) hat(t, .45);
      if (!brk && s.bass.includes(st)) bass(t, sp * (s.bpm > 150 ? 3 : 2.5), 1);
      B.next += sp; B.step++; if (B.step % 16 === 0) B.bar++;
    }
  }
  function label(){ const el = document.getElementById("musicLine"); if (!el) return;
    const base = el.textContent.replace(/ · beat: .*$/, "");
    el.textContent = base + (B.style ? ` · beat: ${B.style.label}, ${B.style.bpm} BPM` : ""); }
  function duck(on){ B.ducked = !!on; const e = EL(); if (!e || !e.M.ctx) return; const t = e.M.ctx.currentTime;
    if (B.bus) B.bus.gain.setTargetAtTime(level(), t, on ? .4 : 2);
    if (e.M.bus) e.M.bus.gain.setTargetAtTime(on ? .18 : 1, t, on ? .4 : 2); }
  setInterval(tick, 60);
  setInterval(() => { const el = document.getElementById("musicLine"); if (el && B.style && !/ · beat: .*BPM$/.test(el.textContent)) label(); else if (el && !B.style && / · beat: .*BPM$/.test(el.textContent)) label(); }, 2000);
  window.MOTIVATION_BEAT = { duck, get style(){ return B.style; }, STYLES };
})();
