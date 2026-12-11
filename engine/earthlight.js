/* ============================================================
   Earthlight shared station engine
   Used by the Earthlight stations at /night/, /abyss/, /storm/ and /wild/.
   (The main station at / keeps its own copy and is not affected.)

   Rule for every station: on-screen text is factual only. Labels, live data
   with its source, sourced facts and the footage's own published titles and
   captions. No invented or poetic wording.

   A station page loads this file and calls EL.start(config).
   ============================================================ */
"use strict";
window.EL = (function(){
const Q = new URLSearchParams(location.search);
const STREAM = Q.has("stream");
// light mode for OBS and other always-on hosts: no blur, no video filters, slower redraws (?full turns it off, ?lite turns it on anywhere)
const LITE = (STREAM || Q.has("lite")) && !Q.has("full");
const TZ = Q.get("tz") || "America/New_York";
const $ = id => document.getElementById(id);
const rand = (a,b) => a + Math.random()*(b-a);
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const fmtTime = (d, tz) => new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:tz||TZ}).format(d);
let CFG = null;
if (STREAM) document.body.classList.add("stream");
if (LITE) document.body.classList.add("lite");

function fit(){
  const w = innerWidth, h = innerHeight, portrait = h > w * 1.15 && !STREAM, de = document.documentElement;
  if (!document.body) return;
  document.body.classList.toggle("portrait", portrait);
  document.body.classList.toggle("land", !portrait && !STREAM && h < 520 && w > h);   // phone held sideways
  if (portrait) { // a 720px-wide stage as tall as the screen, so nothing is letterboxed
    const ph = Math.round(720 * h / w); de.style.setProperty("--ph", ph + "px"); de.style.setProperty("--s", w / 720);
    document.body.classList.toggle("short", ph < 1450); document.body.classList.toggle("tiny", ph < 1300);
  } else de.style.setProperty("--s", Math.min(w/1920, h/1080));
}
addEventListener("resize", fit); addEventListener("orientationchange", () => setTimeout(fit, 300)); addEventListener("load", fit);
if (window.visualViewport) visualViewport.addEventListener("resize", fit);
fit(); setTimeout(fit, 500); setTimeout(fit, 2000); // some in-app browsers report the screen size late

async function getJSON(url, opts){ const r = await fetch(url, opts); if (!r.ok) throw new Error(r.status); return r.json(); }

/* ---------- programs ---------- */
const MODES = {
  lydian:[0,2,4,6,7,9,11], ionian:[0,2,4,5,7,9,11], dorian:[0,2,3,5,7,9,10],
  mixolydian:[0,2,4,5,7,9,10], aeolian:[0,2,3,5,7,8,10], phrygian:[0,1,3,5,7,8,10]
};
function tzAbbr(){ const p = new Intl.DateTimeFormat("en-US",{timeZone:TZ,timeZoneName:"short"}).formatToParts(new Date()).find(x=>x.type==="timeZoneName"); return p ? p.value : ""; }
const KEYS = ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"];
let progOverride = Q.get("program") || "auto";
function hourIn(tz){ return +new Intl.DateTimeFormat("en-US",{hour:"numeric",hourCycle:"h23",timeZone:tz}).format(new Date()); }
function currentProgramKey(){
  const PR = CFG.programs;
  if (progOverride !== "auto" && PR[progOverride]) return progOverride;
  const h = hourIn(TZ);
  for (const [k,p] of Object.entries(PR)) {
    if (p.from === p.to) return k;
    if (p.from < p.to ? (h >= p.from && h < p.to) : (h >= p.from || h < p.to)) return k;
  }
  return Object.keys(PR)[0];
}
const hourLabel = h => { const d = new Date(2000,0,1,h); return d.toLocaleTimeString("en-US",{hour:"numeric"}); };

/* ============================================================
   MUSIC: pads, drone, bells, plus nature textures (all generated here)
   ============================================================ */
const M = { ctx:null, on:false, vol:Math.min(1, Math.max(0, +(Q.get("vol")||0.8) || 0)), tex:{} };
const mhz = m => 440*Math.pow(2,(m-69)/12);
function impulse(ctx, secs, decay){
  const len = Math.floor(ctx.sampleRate*secs), b = ctx.createBuffer(2,len,ctx.sampleRate);
  for (let c=0;c<2;c++){ const d=b.getChannelData(c); for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,decay); }
  return b;
}
function noiseBuf(ctx, secs, kind){
  const len = Math.floor(ctx.sampleRate*secs), b = ctx.createBuffer(2,len,ctx.sampleRate);
  for (let c=0;c<2;c++){ const d=b.getChannelData(c); let last=0, b0=0,b1=0,b2=0;
    for(let i=0;i<len;i++){ const w = Math.random()*2-1;
      if (kind==="brown"){ last=(last+0.02*w)/1.02; d[i]=last*3.2; }
      else if (kind==="pink"){ b0=.99765*b0+w*.099046; b1=.963*b1+w*.2965164; b2=.57*b2+w*1.0526913; d[i]=(b0+b1+b2+w*.1848)*.18; }
      else d[i]=w*.5; } }
  return b;
}
function loopNoise(kind, secs){ const n = M.ctx.createBufferSource(); n.buffer = noiseBuf(M.ctx, secs||8, kind); n.loop = true; n.start(); return n; }
function initAudio(){
  const ctx = M.ctx = new (window.AudioContext||window.webkitAudioContext)();
  M.master = ctx.createGain(); M.master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value=-20; comp.ratio.value=3; comp.attack.value=.05; comp.release.value=.6;
  M.analyser = ctx.createAnalyser(); M.analyser.fftSize = 256;
  // after the gentle compressor: +6 dB of make-up gain (the stations were quiet next to other streams) and a limiter so peaks never clip
  const makeup = ctx.createGain(); makeup.gain.value = 2;
  const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .002; lim.release.value = .25;
  M.master.connect(comp); comp.connect(makeup).connect(lim).connect(M.analyser); M.analyser.connect(ctx.destination);
  const rev = ctx.createConvolver(); rev.buffer = impulse(ctx, 7, 2.4);
  const revOut = ctx.createGain(); revOut.gain.value = .62; rev.connect(revOut).connect(M.master);
  const dry = ctx.createGain(); dry.gain.value = .55; dry.connect(M.master);
  M.bus = ctx.createGain(); M.bus.connect(dry); M.bus.connect(rev); M.rev = rev;
  M.padF = ctx.createBiquadFilter(); M.padF.type="lowpass"; M.padF.Q.value=.6; M.padF.frequency.value=900; M.padF.connect(M.bus);
  const lfo = ctx.createOscillator(); lfo.frequency.value = .03; const lfoG = ctx.createGain(); lfoG.gain.value = 300;
  lfo.connect(lfoG).connect(M.padF.frequency); lfo.start();
  M.bell = ctx.createGain(); M.bell.connect(M.bus);
  const dl = ctx.createDelay(2); dl.delayTime.value = .47; const fb = ctx.createGain(); fb.gain.value=.38;
  const dlOut = ctx.createGain(); dlOut.gain.value=.5;
  M.bell.connect(dl); dl.connect(fb).connect(dl); dl.connect(dlOut).connect(M.bus);
  M.droneG = ctx.createGain(); M.droneG.gain.value = 0; M.droneG.connect(M.bus);
  M.d1 = ctx.createOscillator(); M.d1.type="sine"; M.d2 = ctx.createOscillator(); M.d2.type="triangle";
  const d2g = ctx.createGain(); d2g.gain.value=.25;
  M.d1.connect(M.droneG); M.d2.connect(d2g).connect(M.droneG); M.d1.start(); M.d2.start();

  // textures, each with its own gain (0 until a station turns it up)
  const T = M.tex;
  { const n = loopNoise("brown"); const f = ctx.createBiquadFilter(); f.type="lowpass"; f.frequency.value=320;
    T.hum = ctx.createGain(); T.hum.gain.value = 0; n.connect(f).connect(T.hum).connect(M.master); }
  { // rain: white noise shaped high, plus random drops
    // pink noise, gently band-limited, so it reads as rain on a roof rather than radio static
    const n = loopNoise("pink", 6); const hp = ctx.createBiquadFilter(); hp.type="highpass"; hp.frequency.value=400;
    const lp = ctx.createBiquadFilter(); lp.type="lowpass"; lp.frequency.value=2600;
    T.rain = ctx.createGain(); T.rain.gain.value = 0; n.connect(hp).connect(lp).connect(T.rain).connect(M.master);
    const n2 = loopNoise("pink", 6); const lp2 = ctx.createBiquadFilter(); lp2.type="lowpass"; lp2.frequency.value=900;
    T.rainLow = ctx.createGain(); T.rainLow.gain.value = 0; n2.connect(lp2).connect(T.rainLow).connect(M.master); }
  { // ocean: low noise with a slow swell
    const n = loopNoise("brown", 10); const lp = ctx.createBiquadFilter(); lp.type="lowpass"; lp.frequency.value=520;
    const sw = ctx.createGain(); sw.gain.value = .6; const l = ctx.createOscillator(); l.frequency.value = .075; const lg = ctx.createGain(); lg.gain.value = .4;
    l.connect(lg).connect(sw.gain); l.start();
    T.ocean = ctx.createGain(); T.ocean.gain.value = 0; n.connect(lp).connect(sw).connect(T.ocean).connect(M.master); }
  { // wind: pink noise through a slowly moving band-pass
    const n = loopNoise("pink", 8); const bp = ctx.createBiquadFilter(); bp.type="bandpass"; bp.frequency.value=500; bp.Q.value=.9;
    const l = ctx.createOscillator(); l.frequency.value = .05; const lg = ctx.createGain(); lg.gain.value = 260; l.connect(lg).connect(bp.frequency); l.start();
    T.wind = ctx.createGain(); T.wind.gain.value = 0; n.connect(bp).connect(T.wind).connect(M.master); }
  { // water: bright trickle (streams, rivers)
    const n = loopNoise("pink", 5); const bp = ctx.createBiquadFilter(); bp.type="bandpass"; bp.frequency.value=900; bp.Q.value=.7;
    const l = ctx.createOscillator(); l.frequency.value = .4; const lg = ctx.createGain(); lg.gain.value = 250; l.connect(lg).connect(bp.frequency); l.start();
    T.water = ctx.createGain(); T.water.gain.value = 0; n.connect(bp).connect(T.water).connect(M.master); }
  setInterval(dropTick, 90);
}
function texture(name, level, secs){
  M.texLevel = M.texLevel || {}; M.texLevel[name] = level;
  if (!M.ctx || !M.tex[name]) return;
  M.tex[name].gain.setTargetAtTime(level, M.ctx.currentTime, secs || 4);
  if (name === "rain" && M.tex.rainLow) M.tex.rainLow.gain.setTargetAtTime(level*.8, M.ctx.currentTime, secs || 4);
}
function dropTick(){ // individual rain drops, more of them in heavier rain
  const lv = (M.texLevel||{}).rain || 0; if (!M.on || lv <= 0.001) return;
  const n = Math.random() < lv*4 ? 1 + Math.floor(Math.random()*lv*6) : 0;
  for (let i=0;i<n;i++){
    const ctx = M.ctx, t = ctx.currentTime + Math.random()*.09, o = ctx.createOscillator(), g = ctx.createGain();
    o.type="sine"; o.frequency.setValueAtTime(rand(1800,4200), t); o.frequency.exponentialRampToValueAtTime(rand(500,1200), t+.03);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(rand(.004,.014)*Math.min(1,lv*2),t+.003); g.gain.exponentialRampToValueAtTime(.0001,t+.05);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p){ p.pan.value = rand(-.9,.9); o.connect(g).connect(p).connect(M.master); } else o.connect(g).connect(M.master);
    o.start(t); o.stop(t+.07);
  }
}
function thunder(strength){ // distant rumble
  if (!M.ctx || !M.on) return;
  if (M.lastThunder && Date.now() - M.lastThunder < 12000) return; M.lastThunder = Date.now(); // never stack rumbles
  const ctx = M.ctx, t = ctx.currentTime + .1, s = Math.max(.2, Math.min(1, strength||.6));
  const n = ctx.createBufferSource(); n.buffer = noiseBuf(ctx, 9, "brown");
  const lp = ctx.createBiquadFilter(); lp.type="lowpass"; lp.frequency.setValueAtTime(rand(260,420), t); lp.frequency.exponentialRampToValueAtTime(80, t+7);
  const g = ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.45*s, t+rand(2,3));   // a slow swell, not a jump
  g.gain.setTargetAtTime(.18*s, t+3.2, .9); g.gain.exponentialRampToValueAtTime(.0001, t+9);
  n.connect(lp).connect(g); g.connect(M.master); g.connect(M.rev); n.start(t); n.stop(t+9);
}
function ping(){ // sonar-style ping
  if (!M.ctx || !M.on) return;
  const ctx = M.ctx, t = ctx.currentTime + .05, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine"; o.frequency.value = pick([880, 988, 1046]);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.05,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+2.6);
  o.connect(g); g.connect(M.bell); o.start(t); o.stop(t+2.8);
}

const P = { key:null, prog:null, root:0, start:0, len:0, n:0, chordIdx:0, nextChord:0, nextBell:0 };
function newPiece(){
  const key = currentProgramKey(), pr = CFG.programs[key];
  P.key = key; P.prog = pick(pr.progs); P.root = pr.root + pick([0,0,2,-2,3,-3,5]);
  P.n++; P.chordIdx = 0; P.start = Date.now(); P.len = rand(6,10)*60*1000;
  const keyName = KEYS[(P.root%12+12)%12];
  $("pieceTitle").textContent = "Ambient music, generated live";
  $("pieceSub").textContent = "Key of " + keyName + " · started " + fmtTime(new Date()) + " " + tzAbbr();
  $("musicLine").textContent = "Ambient music generated live · key of " + keyName;
  $("block").textContent = pr.name + " schedule" + (pr.from === pr.to ? "" : " · " + hourLabel(pr.from) + " to " + hourLabel(pr.to) + " " + tzAbbr());
  document.body.classList.toggle("dim", !!pr.dim);
  if (M.ctx) {
    const t = M.ctx.currentTime;
    texture("hum", pr.hum || 0);
    for (const [k,v] of Object.entries(pr.textures || {})) if (!(CFG.liveTextures||[]).includes(k)) texture(k, v);
    M.droneG.gain.setTargetAtTime(pr.drone == null ? .05 : pr.drone, t, 6);
    P.nextChord = Math.max(P.nextChord, t + .2);
  }
  setVideoBrightness(pr.video);
  if (CFG.onPiece) CFG.onPiece(pr, key);
}
function chordNotes(deg){
  const sc = MODES[CFG.programs[P.key].mode], out = [];
  const steps = [0,2,4,6]; if (Math.random()<.45) steps.push(8);
  for (const s of steps){ const d = deg + s; out.push(P.root + 12 + sc[d%7] + 12*Math.floor(d/7)); }
  return out.map(m => { while (m > P.root+30) m -= 12; while (m < P.root+9) m += 12; return m; }).sort((a,b)=>a-b);
}
function playChord(t, dur){
  const ctx = M.ctx, pr = CFG.programs[P.key], deg = P.prog[P.chordIdx % P.prog.length];
  const notes = chordNotes(deg), atk = Math.min(7, dur*.35), rel = 10, padLvl = pr.pad == null ? 1 : pr.pad;
  M.padF.frequency.setTargetAtTime(rand(pr.cut[0], pr.cut[1]), t, 6);
  const r = notes[0]; M.d1.frequency.setTargetAtTime(mhz(r-24), t, 3); M.d2.frequency.setTargetAtTime(mhz(r-12+7), t, 3);
  notes.forEach((m, i) => {
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = (i/(notes.length-1||1) - .5) * .9; g.connect(pan).connect(M.padF); } else g.connect(M.padF);
    const lvl = .055 * padLvl / Math.sqrt(notes.length) * (m > P.root+24 ? .8 : 1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t+atk);
    g.gain.setValueAtTime(lvl, t+dur); g.gain.linearRampToValueAtTime(0, t+dur+rel);
    const oscs = [];
    for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = pr.wave || "sawtooth"; o.frequency.value=mhz(m); o.detune.value=det+rand(-2,2); o.connect(g); oscs.push(o); }
    const tri = ctx.createOscillator(); tri.type="triangle"; tri.frequency.value=mhz(m+12); const tg=ctx.createGain(); tg.gain.value=.35; tri.connect(tg).connect(g); oscs.push(tri);
    oscs.forEach(o => { o.start(t); o.stop(t+dur+rel+.2); });
  });
  P.chordIdx++;
}
function playBell(t){
  const ctx = M.ctx, pr = CFG.programs[P.key], sc = MODES[pr.mode];
  const penta = [0,1,2,4,5].map(i=>sc[i]);
  const m = P.root + 24 + pick(penta) + pick([0,12,12,24]);
  const g = ctx.createGain(); const peak = pr.bellVol * rand(.6,1);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(peak,t+.015); g.gain.exponentialRampToValueAtTime(.0001,t+rand(4,7));
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  if (pan){ pan.pan.value = rand(-.7,.7); g.connect(pan).connect(M.bell);} else g.connect(M.bell);
  const o1 = ctx.createOscillator(); o1.type="sine"; o1.frequency.value = mhz(m);
  const o2 = ctx.createOscillator(); o2.type="sine"; o2.frequency.value = mhz(m)*2.756; const g2=ctx.createGain(); g2.gain.value=.12;
  o1.connect(g); o2.connect(g2).connect(g);
  [o1,o2].forEach(o=>{o.start(t); o.stop(t+8);});
}
function scheduler(){
  if (CFG.records) return recTick();
  if (!M.ctx || !P.key) return;
  const t = M.ctx.currentTime, pr = CFG.programs[P.key];
  if (Date.now() - P.start > P.len || (progOverride==="auto" && currentProgramKey() !== P.key)) newPiece();
  if (t + .5 >= P.nextChord) { const dur = rand(pr.chord[0], pr.chord[1]); playChord(P.nextChord, dur); P.nextChord += dur * .82; }
  if (pr.bellVol > 0 && t + .5 >= P.nextBell) { if (P.nextBell > 0) playBell(P.nextBell); P.nextBell = Math.max(t,P.nextBell) + rand(pr.bell[0], pr.bell[1]); }
  if (pr.ping && Math.random() < 250/(pr.ping*1000)) ping();
  $("pieceBar").style.width = Math.min(100,(Date.now()-P.start)/P.len*100).toFixed(1)+"%";
}
function soundOn(){
  if (!M.ctx) initAudio();
  M.ctx.resume(); M.on = true;
  M.master.gain.setTargetAtTime(M.vol*.9, M.ctx.currentTime, 2.5);
  $("bSound").textContent = "Sound on";
  for (const [k,v] of Object.entries(M.texLevel||{})) texture(k, v);
  if (CFG.records) recPlay(); else newPiece();
}
function soundOff(){ if (!M.ctx) return; M.on=false; M.master.gain.setTargetAtTime(0, M.ctx.currentTime, .6); $("bSound").textContent = "Sound off"; if (REC.el) REC.el.pause(); }

/* ---------- records mode: a station plays real recordings (CFG.records) instead of generated music ----------
   CFG.records(): async → [{ src, alt:[...], title, sub, credit }] */
const REC = { el:null, list:null, bag:[], item:null, tries:0, gain:null, played:false, cf:0 };
const REC_LEVEL = .3; // recordings are mastered far louder than the generated music; this brings them to the same level
function recLoad(){ REC.list = null; REC.load = Promise.resolve().then(() => CFG.records()).then(l => { REC.list = l || []; }, () => { REC.list = []; }); return REC.load; }
function recElement(routed){ // the audio element; routed through the station's mixer (filter, level, limiter) when the browser allows it
  const el = new Audio(); el.preload = "auto"; el.onended = () => recNext(); el.onerror = () => recFail();
  el.onplaying = () => { REC.played = true; REC.cf = 0; };
  if (routed && M.ctx) { try {
    el.crossOrigin = "anonymous";
    const src = M.ctx.createMediaElementSource(el), lp = M.ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6000; lp.Q.value = .5;
    const hp = M.ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 70;
    REC.gain = M.ctx.createGain(); REC.gain.gain.value = 0; src.connect(hp).connect(lp).connect(REC.gain).connect(M.master);
  } catch(e) { REC.gain = null; el.removeAttribute("crossorigin"); } } else REC.gain = null;
  return el;
}
async function recPlay(){ // called from the Start tap: create and start the audio element before any await (phones)
  if (!REC.el) { REC.el = recElement(true);
    addEventListener("click", () => { if (M.on && REC.el.src && REC.el.paused) REC.el.play().catch(()=>{}); }); }
  if (REC.item && REC.el.src) { recVol(); REC.el.play().catch(()=>{}); return; }
  if (!REC.list) { REC.el.play().catch(()=>{}); await (REC.load || recLoad()); }
  recNext();
}
function recVol(fade){ // routed: the mixer sets the level, faded in; not routed: the element's own volume
  if (REC.gain) { REC.el.volume = 1; const t = M.ctx.currentTime; if (fade) { REC.gain.gain.cancelScheduledValues(t); REC.gain.gain.setValueAtTime(0, t); }
    REC.gain.gain.setTargetAtTime(REC_LEVEL, t, fade ? 1.2 : .3); }
  else REC.el.volume = Math.min(1, M.vol * .45);
}
function recNext(){
  if (!REC.list || !REC.list.length) { $("pieceTitle").textContent = "Loading recordings"; $("pieceSub").textContent = ""; setTimeout(() => recLoad().then(() => { if (M.on) recNext(); }), 60000); return; }
  if (!REC.bag.length) REC.bag = REC.list.filter(r => !r.dead).sort(() => Math.random() - .5);
  if (!REC.bag.length) { // every recording failed: try them all again in a minute rather than going quiet for good
    REC.list.forEach(r => { r.dead = false; }); $("pieceTitle").textContent = "Loading recordings"; $("pieceSub").textContent = ""; $("block").textContent = "";
    setTimeout(() => { if (M.on) recNext(); }, 60000); return; }
  const r = REC.bag.pop(); REC.item = r; REC.k = 0;
  REC.el.src = r.src; recVol(true); if (M.on) REC.el.play().catch(()=>{});
  $("pieceTitle").textContent = r.title; $("pieceSub").textContent = r.sub || ""; $("block").textContent = r.credit || "";
  if (CFG.onRecord) CFG.onRecord(r);
}
function recFail(){ const r = REC.item; if (!r) return; const alt = r.alt || [];
  if (REC.k < alt.length) { REC.el.src = alt[REC.k++]; if (M.on) REC.el.play().catch(()=>{}); return; }
  r.dead = true;
  // if nothing has played through the mixer after three recordings, this browser or server refuses it: play them directly instead
  if (REC.gain && !REC.played && ++REC.cf >= 3) { const old = REC.el; old.onerror = old.onended = null; old.removeAttribute("src"); old.load(); REC.el = recElement(false); }
  setTimeout(recNext, 800); }
function recTick(){ const a = REC.el; if (!a || !a.duration) return;
  $("pieceBar").style.width = Math.min(100, a.currentTime / a.duration * 100).toFixed(1) + "%"; if (M.on && !REC.gain) a.volume = Math.min(1, M.vol * .45); }

function buildMeter(){
  const meter = $("meter"); for (let i=0;i<28;i++) meter.appendChild(document.createElement("i"));
  const bars = [...meter.children]; let fbuf = null;
  setInterval(() => {
    if (!M.analyser) return; fbuf = fbuf || new Uint8Array(M.analyser.frequencyBinCount);
    M.analyser.getByteFrequencyData(fbuf);
    bars.forEach((b,i) => { const v = fbuf[2+i*3]/255; b.style.height = Math.max(8, Math.min(100, v*140))+"%"; });
  }, 200);
}

/* ============================================================
   FOOTAGE: a shuffled playlist of public domain clips (and images)
   item: { src, alt:[fallback srcs], img:true, label, credit, caption, title, secs }
   ============================================================ */
const V = { els:[], cur:0, list:[], bag:[], item:null, timer:null, guard:null, fails:0 };
function setVideoBrightness(b){ b = b == null ? 1 : b; // in light mode a plain black layer dims the video, which costs far less than a CSS filter
  document.documentElement.style.setProperty("--vb", b); document.documentElement.style.setProperty("--vdim", Math.max(0, 1 - b).toFixed(3)); }
function nextFromBag(){
  if (!V.bag.length) { V.bag = V.list.map((_,i)=>i).filter(i => !V.list[i].dead).sort(()=>Math.random()-.5); }
  if (!V.bag.length) return null;
  let i = V.bag.pop(); if (V.list[i] === V.item && V.bag.length) i = V.bag.pop();
  return V.list[i];
}
function showClip(item){
  V.item = item; V.fails = 0;
  $("footage").textContent = item.credit + (item.label ? " · " + item.label : "");
  if (CFG.onClip) CFG.onClip(item);
}
function nextView(){
  clearTimeout(V.timer); clearTimeout(V.guard);
  const item = (CFG.pickNext && CFG.pickNext()) || nextFromBag();
  if (!item) { $("stars").classList.add("on"); V.timer = setTimeout(nextView, 30000); return; }
  if (item.img) return showImage(item);
  const el = V.els[1 - V.cur], old = V.els[V.cur], img = $("bgImg");
  const srcs = [item.src, ...(item.alt||[])]; let k = 0, done = false;
  const fail = () => { if (done) return; if (++k < srcs.length) { el.src = srcs[k]; el.load(); return; }
    done = true; item.fails = (item.fails||0)+1; if (item.fails >= 2) item.dead = true; V.timer = setTimeout(nextView, 1500); };
  el.onerror = fail;
  el.onloadedmetadata = () => {
    const minW = item.minWidth || CFG.minVideoWidth || 0; // skip clips below the station's minimum resolution
    if (minW && el.videoWidth && el.videoWidth < minW) { done = true; item.dead = true; el.removeAttribute("src"); el.load(); V.timer = setTimeout(nextView, 500); return; }
    // light mode decodes at most 1080p: a 4K original costs about four times as much to decode, so use the next copy if there is one
    if (LITE && el.videoWidth > 1920 && k < srcs.length - 1) { el.src = srcs[++k]; el.load(); return; }
    const d = el.duration || 0; item.dur = d;
    const maxV = (item.maxView || CFG.maxView || 6) * 60;
    if (d > maxV + 120) { try { el.currentTime = rand(30, d - maxV - 30); } catch(e){} }
    else if (item.skip && d > item.skip + 20) { try { el.currentTime = item.skip; } catch(e){} }
  };
  el.oncanplay = () => {
    if (done) return; done = true; el.oncanplay = null;
    el.play().catch(()=>{});
    el.classList.add("on"); old.classList.remove("on"); img.classList.remove("on");
    setTimeout(() => { if (!old.classList.contains("on")) old.pause(); }, 6000);
    V.cur = 1 - V.cur; $("stars").classList.remove("on");
    showClip(item);
    const left = (el.duration || 60) - (el.currentTime || 0) - (item.tail || 0);
    const maxV = (item.maxView || CFG.maxView || 6) * 60;
    const minV = CFG.minView || 0;
    let secs = Math.min(left - 2.5, rand(Math.min(maxV, CFG.viewMin || maxV*.6), maxV));
    if (secs < minV && left > 5 && !item.skip) { el.loop = true; secs = minV; } else el.loop = false;
    V.timer = setTimeout(nextView, Math.max(8, secs) * 1000);
  };
  V.guard = setTimeout(() => { if (!done) { k = srcs.length; fail(); } }, 25000);
  el.loop = false; el.src = srcs[0]; el.load();
}
function showImage(item){
  const img = $("bgImg"), probe = new Image(); let done = false;
  probe.onload = () => { if (done) return; done = true;
    img.style.backgroundImage = `url("${item.src}")`;
    img.style.setProperty("--kb", (item.secs||90) + "s"); img.style.setProperty("--kx", rand(-2.5,2.5).toFixed(2)+"%"); img.style.setProperty("--ky", rand(-1.5,1.5).toFixed(2)+"%");
    img.classList.remove("on"); void img.offsetWidth; img.classList.add("on");
    V.els.forEach(e => e.classList.remove("on")); setTimeout(() => V.els.forEach(e => { if (!e.classList.contains("on")) e.pause(); }), 6000);
    $("stars").classList.remove("on"); showClip(item);
    V.timer = setTimeout(nextView, (item.secs||90) * 1000);
  };
  probe.onerror = () => { if (done) return; done = true; item.dead = true; V.timer = setTimeout(nextView, 1500); };
  setTimeout(() => { if (!done) probe.onerror(); }, 25000);
  probe.src = item.src;
}

function stars(){
  const c = $("stars"), g = c.getContext("2d"), S = [];
  for (let i=0;i<380;i++) S.push({x:Math.random()*1920,y:Math.random()*1080,z:Math.random()});
  function draw(){
    g.fillStyle="#02040a"; g.fillRect(0,0,1920,1080);
    for (const s of S){ s.x -= .05 + s.z*.25; if (s.x<0) s.x=1920; g.fillStyle=`rgba(255,255,255,${.25+s.z*.6})`; g.fillRect(s.x,s.y,1+s.z*1.4,1+s.z*1.4); }
    if (!c.classList.contains("on")) setTimeout(draw, 1000); else if (LITE) setTimeout(draw, 66); else requestAnimationFrame(draw);
  }
  draw();
}

/* ============================================================
   CLOCK
   ============================================================ */
function tickClock(){
  const d = new Date();
  $("utc").textContent = d.toISOString().slice(11,16);
  $("local").textContent = new Intl.DateTimeFormat("en-US",{hour:"numeric",minute:"2-digit",timeZone:TZ,timeZoneName:"short"}).format(d);
}

/* ============================================================
   CARDS: sourced facts and live-data cards, one at a time
   ============================================================ */
const F = { bag:[], idx:0, shownAt:0 };
function showFeature(html, secs){
  if (document.body.classList.contains("clean")) return;
  const el = $("feature"); el.innerHTML = html; el.classList.add("show"); F.shownAt = Date.now(); document.body.classList.add("featureOn");
  clearTimeout(F.hide); F.hide = setTimeout(()=>{ el.classList.remove("show"); document.body.classList.remove("featureOn"); }, (secs||24)*1000);
}
function factCard(){
  const facts = CFG.facts || []; if (!facts.length) return null;
  if (!F.bag.length) F.bag = facts.map((_,i)=>i).sort(()=>Math.random()-.5);
  const [h, p, src] = facts[F.bag.pop()];
  return `<small class="k">${esc(CFG.factLabel || "Fact")}</small><h3>${esc(h)}</h3><p>${esc(p)}</p>${src ? `<div class="src">Source: ${esc(src)}</div>` : ""}`;
}
async function rotateFeature(){
  if (Date.now() - F.shownAt < 40000) return;
  const live = CFG.cards || [];
  const k = F.idx++;
  let html = null;
  if (live.length && k % 2 === 1) { try { html = await live[Math.floor(k/2) % live.length](); } catch(e) { html = null; } }
  if (!html) html = factCard();
  if (html) showFeature(html, 26);
}

/* ============================================================
   LIVE CHAT (optional): ?yt=VIDEO_ID&key=API_KEY, or ?chat=demo
   Shows viewers' own messages. Nothing is added by the station.
   ============================================================ */
function chatLine(who, text){
  const box = $("chat"), el = document.createElement("div"); el.className = "msg";
  if (who) { const b = document.createElement("b"); b.textContent = who; el.appendChild(b); }
  el.appendChild(document.createTextNode(text));
  box.insertBefore(el, $("chatLabel"));
  const msgs = box.querySelectorAll(".msg"); if (msgs.length > 7) msgs[0].remove();
  setTimeout(() => { el.classList.add("old"); setTimeout(() => el.remove(), 1600); }, 150000);
}
function startChat(){
  const mode = Q.get("yt") && Q.get("key") ? "live" : (Q.get("chat") === "demo" ? "demo" : null);
  if (!mode) { $("chat").remove(); return; }
  const lab = document.createElement("div"); lab.id = "chatLabel";
  lab.textContent = mode === "demo" ? "Live chat · demo" : "Live chat";
  $("chat").appendChild(lab);
  if (mode === "demo") {
    const people = ["Maya","Leo","Aiko","Sam","Priya","Jonas","Ana","Kofi"], lines = ["hello from Chicago","listening from Lisbon","good night everyone","first time here","this helps me sleep","what was that clip?"];
    const tick = () => { chatLine(pick(people), pick(lines)); setTimeout(tick, rand(9000, 22000)); }; setTimeout(tick, 4000);
    return;
  }
  const vid = Q.get("yt"), key = Q.get("key"); let chatId = null, page = null, first = true;
  const poll = async () => {
    let wait = 45000;
    try {
      if (!chatId) { const j = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(key)}`);
        chatId = j.items && j.items[0] && j.items[0].liveStreamingDetails && j.items[0].liveStreamingDetails.activeLiveChatId || null; }
      if (chatId) {
        const r = await fetch(`https://www.googleapis.com/youtube/v3/liveChat/messages?liveChatId=${encodeURIComponent(chatId)}&part=snippet,authorDetails&maxResults=200&key=${encodeURIComponent(key)}` + (page ? "&pageToken=" + encodeURIComponent(page) : ""));
        const j = await r.json();
        if (j.error) { chatId = null; wait = 120000; }
        else { page = j.nextPageToken; wait = Math.max(wait, j.pollingIntervalMillis || 0);
          let items = (j.items || []).filter(m => m.snippet && m.snippet.type === "textMessageEvent"); if (first) items = items.slice(-4); first = false;
          items.forEach((m, i) => setTimeout(() => chatLine(m.authorDetails.displayName.replace(/^@/, ""), m.snippet.displayMessage || ""), i * Math.min(4000, wait / Math.max(1, items.length)))); }
      } else wait = 120000;
    } catch(e) { wait = 90000; }
    setTimeout(poll, wait);
  };
  poll();
}

/* ============================================================
   AUTO-UPDATE: reload in ?stream mode when a new version is deployed
   (checks this page and the shared engine files)
   ============================================================ */
const UPD = { base:null, pending:null };
async function versionText(){
  const urls = [location.pathname, "../engine/earthlight.js", "../engine/earthlight.css", "../engine/swipe.js", "../engine/stations.js", "../engine/feeds.js", ...(CFG.watchFiles||[])];
  const parts = await Promise.all(urls.map(u => fetch(u + (u.includes("?")?"&":"?") + "check=" + Date.now(), { cache:"no-store" }).then(r => r.ok ? r.text() : "").catch(()=>"")));
  return parts.map(t => t.length + ":" + t.slice(-400)).join("|");
}
async function checkUpdate(){
  try {
    const t = await versionText();
    if (UPD.base === null) { UPD.base = t; return; }
    if (t === UPD.base) { UPD.pending = null; return; }
    if (UPD.pending !== t) { UPD.pending = t; setTimeout(checkUpdate, 60000); return; }
    if (STREAM) { if (M.ctx && M.on) M.master.gain.setTargetAtTime(0, M.ctx.currentTime, .5); setTimeout(() => location.reload(), 2500); }
    else { const h = $("hint"); h.textContent = "A new version of this station is ready. Tap to refresh."; h.style.display = "block"; h.onclick = () => location.reload(); }
  } catch(e) {}
}

/* ============================================================
   PAGE: build the shared layout
   ============================================================ */
const STATIONS = [["Home","/"],["Space Station","/iss/"],["Night","/night/"],["Abyss","/abyss/"],["Storm","/storm/"],["Wild","/wild/"],["Sun","/sun/"],["Aurora","/aurora/"],["Moon","/moon/"],["Mars","/mars/"],["Pulse","/pulse/"],["Vintage","/vintage/"]];
function layout(){
  const progOpts = Object.entries(CFG.programs).map(([k,p]) => `<option value="${k}">${esc(p.name)}</option>`).join("");
  const here = location.pathname.replace(/index\.html$/,"");
  const nav = STATIONS.map(([n,u]) => `<a href="..${u === "/" ? "/" : u}"${here.endsWith(u) && u !== "/" ? ' class="here"' : ""}>${n}</a>`).join("");
  document.body.insertAdjacentHTML("afterbegin", `
<div id="wrap"><div id="stage">
  <canvas id="stars" width="1920" height="1080"></canvas>
  <div class="bg bgimg" id="bgImg"></div>
  <video class="bg" id="vA" muted playsinline preload="auto"></video>
  <video class="bg" id="vB" muted playsinline preload="auto"></video>
  <div id="vdim"></div>
  <div class="shade"></div>
  <header id="brand" class="ui">
    <div class="logo"><span class="orb"></span><span>EARTHLIGHT</span><b>${esc(CFG.name)}</b></div>
    <div class="live"><i></i>${esc(CFG.tagline)}</div>
  </header>
  <div id="clock" class="ui">${esc(CFG.clockLabel || "Station time")}<br><b id="utc">--:--</b> UTC<br><span id="local"></span><br><span id="musicLine"></span></div>
  <section id="now" class="card ui">
    <small class="k">Music</small>
    <h2 id="pieceTitle">Ambient music, generated live</h2>
    <p id="pieceSub"></p>
    <div class="meter" id="meter"></div>
    <div class="prog"><div id="pieceBar"></div></div>
    <div id="block"></div>
    <div id="panel"></div>
  </section>
  ${CFG.sideHTML ? `<section id="side" class="card ui">${CFG.sideHTML}</section>` : `<section id="side" class="ui" hidden></section>`}
  <div id="sunglow"></div>
  <div id="upnext" class="ui"></div>
  <section id="chat" class="ui" aria-live="polite"></section>
  <section id="below" class="card ui"></section>
  <section id="feature" class="card"></section>
  <footer id="credit" class="ui"><span id="footage"></span><span id="rights">${esc(CFG.footer)} · © 2026 Earthlight Radio · All rights reserved</span></footer>
  <div id="ctrl">
    <button id="bSound" title="Sound on/off (M)">Sound</button>
    <input id="vol" type="range" min="0" max="1" step="0.01" value="${M.vol}" title="Volume">
    <button id="bNext" title="Next piece (N)">Next piece</button>
    <button id="bView" title="Next clip (V)">Next clip</button>
    <select id="selProg" title="Program"><option value="auto">Auto schedule</option>${progOpts}</select>
    <button id="bClean" title="Hide overlays (I)">Hide info</button>
    <button id="bFull" title="Full screen (F)">Full screen</button>
  </div>
</div></div>
  <div id="gate">
    <div class="logo"><span class="orb"></span><span>EARTHLIGHT</span><b>${esc(CFG.name)}</b></div>
    ${(CFG.gateLines || [CFG.gateText]).map(t => `<p>${esc(t)}</p>`).join("")}
    <button id="tune">Start</button>
    <nav>${nav}</nav>
  </div>
  <div id="hint">Click anywhere to turn the sound on</div>`);
  if (CFG.orb) { document.documentElement.style.setProperty("--orb1", CFG.orb[0]); document.documentElement.style.setProperty("--orb2", CFG.orb[1]); }
  if (CFG.accent) { document.documentElement.style.setProperty("--glow", CFG.accent); }
  if (CFG.flip) document.body.classList.add("flip");     // mirrored layout: data cards on the right, chart on the left
  document.body.dataset.station = CFG.id || "";
  V.els = [$("vA"), $("vB")];
  V.els.forEach(el => el.addEventListener("ended", () => { if (!el.loop && el.classList.contains("on")) nextView(); }));
}

function controls(){
  const start = () => { $("gate").classList.add("gone"); soundOn(); };
  $("tune").onclick = start;
  $("bSound").onclick = () => M.on ? soundOff() : soundOn();
  $("vol").oninput = e => { M.vol = +e.target.value; if (M.on && M.ctx) M.master.gain.setTargetAtTime(M.vol*.9, M.ctx.currentTime, .3); };
  $("bNext").onclick = () => newPiece();
  $("bView").onclick = () => nextView();
  $("selProg").onchange = e => { progOverride = e.target.value; newPiece(); };
  $("bClean").onclick = () => document.body.classList.toggle("clean");
  $("bFull").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(()=>{});
  addEventListener("keydown", e => {
    const k = e.key.toLowerCase();
    if (k === "n") newPiece(); else if (k === "v") nextView(); else if (k === "i") document.body.classList.toggle("clean");
    else if (k === "f") $("bFull").onclick(); else if (k === "m" || k === " ") { e.preventDefault(); M.on ? soundOff() : soundOn(); }
  });
  let wakeT; addEventListener("mousemove", () => { document.body.classList.add("awake"); clearTimeout(wakeT); wakeT = setTimeout(()=>document.body.classList.remove("awake"), 3000); });
  if (Q.has("clean")) document.body.classList.add("clean");
}

/* ---------- small shared helpers for stations ---------- */
function sunTimes(date, lat, lon){ // NOAA solar calculator (simplified); returns Date objects or null
  const rad = Math.PI/180, J = date.getTime()/864e5 + 2440587.5, n = Math.round(J - 2451545.0 - 0.0009 - (-lon)/360);
  const Js = 2451545.0 + 0.0009 + (-lon)/360 + n, Mz = (357.5291 + 0.98560028*(Js-2451545)) % 360;
  const C = 1.9148*Math.sin(Mz*rad) + 0.02*Math.sin(2*Mz*rad) + 0.0003*Math.sin(3*Mz*rad);
  const L = (Mz + 102.9372 + C + 180) % 360, Jt = Js + 0.0053*Math.sin(Mz*rad) - 0.0069*Math.sin(2*L*rad);
  const dec = Math.asin(Math.sin(L*rad)*Math.sin(23.44*rad));
  const cosH = (Math.sin(-0.833*rad) - Math.sin(lat*rad)*Math.sin(dec)) / (Math.cos(lat*rad)*Math.cos(dec));
  if (cosH < -1 || cosH > 1) return null;
  const H = Math.acos(cosH)/rad/360, toD = j => new Date((j - 2440587.5)*864e5);
  return { rise: toD(Jt - H), set: toD(Jt + H) };
}
function phaseName(el){ // principal phases only within about a day (12° of elongation) of the exact moment
  const near = a => Math.abs(((el - a + 540) % 360) - 180) < 12;
  return near(0) ? "New moon" : near(90) ? "First quarter" : near(180) ? "Full moon" : near(270) ? "Last quarter"
    : el < 90 ? "Waxing crescent" : el < 180 ? "Waxing gibbous" : el < 270 ? "Waning gibbous" : "Waning crescent";
}
function moonPhase(date){ // Moon-Sun elongation from low-precision ephemerides (within a few tenths of a degree)
  const R = Math.PI/180, S = x => Math.sin(x*R), C = x => Math.cos(x*R), norm = x => ((x % 360) + 360) % 360;
  const n = date.getTime()/864e5 + 2440587.5 - 2451545, T = n/36525;
  const mlon = 218.32 + 481267.881*T + 6.29*S(135.0 + 477198.87*T) - 1.27*S(259.3 - 413335.36*T) + 0.66*S(235.7 + 890534.22*T)
    + 0.21*S(269.9 + 954397.74*T) - 0.19*S(357.5 + 35999.05*T) - 0.11*S(186.5 + 966404.03*T);
  const mlat = 5.13*S(93.3 + 483202.02*T), g = 357.528 + 0.9856003*n, slon = 280.46 + 0.9856474*n + 1.915*S(g) + 0.020*S(2*g);
  const el = norm(mlon - slon), illum = (1 - C(mlat)*C(el))/2;
  return { f: el/360, el, illum, name: phaseName(el) };
}
async function worldMap(){
  const world = await getJSON("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json");
  return { countries: topojson.feature(world, world.objects.countries).features, land: topojson.feature(world, world.objects.land) };
}
async function commonsCategory(cat, limit){ // files in a Wikimedia Commons category, with URL, size and duration
  const out = []; let cont = "";
  for (let k = 0; k < (limit||2); k++) {
    const u = "https://commons.wikimedia.org/w/api.php?origin=*&format=json&action=query&generator=categorymembers&gcmtype=file&gcmlimit=200&gcmsort=timestamp&gcmdir=desc&gcmtitle=" +
      encodeURIComponent("Category:" + cat) + "&prop=imageinfo&iiprop=url|size|mediatype" + cont;
    const j = await getJSON(u);
    for (const p of Object.values((j.query||{}).pages||{})) { const ii = (p.imageinfo||[])[0]; if (ii) out.push({ title:p.title.slice(5), url:ii.url.split("?")[0], w:ii.width, h:ii.height, dur:ii.duration||0, type:ii.mediatype }); }
    if (j.continue && j.continue.gcmcontinue) cont = "&gcmcontinue=" + encodeURIComponent(j.continue.gcmcontinue); else break;
  }
  return out;
}

/* ---------- live data panels: one card slot (where the music card was) rotates through CFG.panels ----------
   each panel: async () => html (or null to skip it this time). Dots show how many panels the station has. */
const PN = { i:-1, busy:false };
async function showPanel(){
  if (PN.busy) return; PN.busy = true;
  const list = CFG.panels, el = $("panel");
  try {
    for (let n = 0; n < list.length; n++) {
      PN.i = (PN.i + 1) % list.length; let h = null;
      try { h = await list[PN.i](api); } catch(e) {}
      if (!h || /\bNaN\b|undefined|Invalid Date/.test(h.replace(/<[^>]*>/g, " "))) continue;   // skip a panel whose data came back incomplete
      PN.empty = 0;
      el.classList.add("fade"); await new Promise(r => setTimeout(r, 500));
      el.innerHTML = h + `<div class="dots">${list.map((_, k) => `<i${k === PN.i ? ' class="on"' : ""}></i>`).join("")}</div>`;
      el.classList.remove("fade"); document.body.classList.add("hasPanel"); return;
    }
    // nothing loaded on two full passes: take the old panel down rather than leave stale numbers up
    if (!el.innerHTML || ++PN.empty >= 2) { el.innerHTML = ""; document.body.classList.remove("hasPanel"); }
  } finally { PN.busy = false; }
}
function startPanels(){ document.body.classList.add("panels"); setTimeout(showPanel, 1500); setInterval(showPanel, (CFG.panelEvery || 20) * 1000); }

/* ============================================================
   START
   ============================================================ */
const ENGINE_SRC = document.currentScript && document.currentScript.src || "";
const ENGINE_DIR = ENGINE_SRC.replace(/[?#].*$/, "").replace(/[^/]*$/, ""), ENGINE_Q = (ENGINE_SRC.match(/\?[^#]*/) || [""])[0];
async function start(cfg){
  CFG = cfg;
  { const sw = document.createElement("script"); sw.src = ENGINE_DIR + "swipe.js" + ENGINE_Q; document.head.appendChild(sw); }
  { const st = document.createElement("script"); st.src = ENGINE_DIR + "stations.js" + ENGINE_Q; document.head.appendChild(st); }
  layout(); fit(); controls(); buildMeter(); stars();
  tickClock(); setInterval(tickClock, 1000);
  P.key = currentProgramKey(); const pr = CFG.programs[P.key];
  $("block").textContent = CFG.records ? "" : pr.name + " schedule";
  if (CFG.records) { document.body.classList.add("records"); $("pieceTitle").textContent = "Recordings"; recLoad(); }
  setVideoBrightness(pr.video);
  document.body.classList.toggle("dim", !!pr.dim);
  setInterval(scheduler, 250);
  startChat();
  try { V.list = await CFG.playlist(); } catch(e) { V.list = []; }
  if (CFG.boot) { try { await CFG.boot(api); } catch(e) { console.warn(e); } }
  if (CFG.below) { const ub = async () => { try { const h = await CFG.below(); const b = $("below"); if (h) { b.innerHTML = h; b.classList.add("on"); } else b.classList.remove("on"); } catch(e) {} };
    setTimeout(ub, 3000); setInterval(ub, (CFG.belowEvery || 60) * 1000); }
  if (CFG.panels && CFG.panels.length && !CFG.records) startPanels();
  setTimeout(rotateFeature, CFG.firstCard || 50000); setInterval(rotateFeature, (CFG.cardEvery || 180) * 1000);
  if (location.protocol.startsWith("http")) { checkUpdate(); setInterval(checkUpdate, 5*60*1000); }
  nextView();
  if (STREAM) {
    $("gate").classList.add("gone"); soundOn();
    setTimeout(() => { if (M.ctx && M.ctx.state !== "running") $("hint").style.display="block"; }, 1500);
    addEventListener("click", () => { if (M.ctx) M.ctx.resume(); $("hint").style.display="none"; }, { once:true });
  }
}

window.EL_showPanel = () => showPanel();
const api = { start, Q, STREAM, LITE, TZ, $, rand, pick, esc, fmtTime, getJSON, texture, thunder, ping, showFeature, nextView, V, M, P,
  sunTimes, moonPhase, phaseName, worldMap, commonsCategory, setVideoBrightness, get cfg(){ return CFG; } };
return api;
})();
