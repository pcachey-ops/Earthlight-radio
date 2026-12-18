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
/* a card's hidden "more" block: links to the record itself ([[text, https url], ...]) and longer text (html, already escaped),
   shown when a visitor taps the card (engine/more.js). Returns "" in ?stream, so the stream's cards are unchanged. */
function more(links, body){ if (STREAM) return ""; const l = (links || []).filter(x => x && /^https:\/\//.test(x[1] || "")); if (!l.length && !body) return "";
  return `<div class="more" hidden>${l.map(([t, u]) => `<a href="${esc(u)}">${esc(t)}</a>`).join("")}${body ? `<div class="mbody">${body}</div>` : ""}</div>`; }
window.EL_MORE = more;
/* the page of the footage on screen: the NASA library item or the Commons file it comes from */
function pageOf(item){
  if (!item) return "";
  if (/^https:\/\//.test(item.page || "")) return item.page;
  const s = String(item.src || "");
  let m = s.match(/images-assets\.nasa\.gov\/(?:video|image|audio)\/([^/]+)\//); if (m) return "https://images.nasa.gov/details/" + m[1];
  m = s.match(/upload\.wikimedia\.org\/wikipedia\/commons\/(?:transcoded\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?#]+)/); if (m) return "https://commons.wikimedia.org/wiki/File:" + m[1];
  return "";
}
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
  if (STREAM && CFG && CFG.streamNoTextures) level = 0;   // a station can keep noise beds (rain, wind, water, hum) off its YouTube stream: music only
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
  const g = ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.3*s, t+rand(2.5,3.5));   // a slow swell, not a jump
  g.gain.setTargetAtTime(.12*s, t+3.6, .9); g.gain.exponentialRampToValueAtTime(.0001, t+9);
  n.connect(lp).connect(g); g.connect(M.master); g.connect(M.rev); n.start(t); n.stop(t+9);
}
function ping(){ // sonar-style ping
  if (!M.ctx || !M.on) return;
  const ctx = M.ctx, t = ctx.currentTime + .05, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = "sine"; o.frequency.value = pick([880, 988, 1046]);
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.05,t+.01); g.gain.exponentialRampToValueAtTime(.0001,t+2.6);
  o.connect(g); g.connect(M.bell); o.start(t); o.stop(t+2.8);
}

const P = { key:null, prog:null, root:0, start:0, len:0, n:0, chordIdx:0, nextChord:0, nextBell:0, nextPluck:0 };
/* each piece takes a different voice, tempo and amount of space, so a station never sits on one texture for long */
const STYLES = [
  { id:"pads",    label:"soft pads",       pad:.8,  wave:null,       bells:1,   pluck:0,  gap:.15, oct:0,   drone:1,  atk:1 },
  { id:"glass",   label:"glass bells",     pad:.3,  wave:"sine",     bells:1.9, pluck:0,  gap:.35, oct:0,   drone:.5, atk:1.2 },
  { id:"keys",    label:"soft keys",       pad:.28, wave:"sine",     bells:.35, pluck:1,  gap:.3,  oct:0,   drone:.45, atk:1 },
  { id:"strings", label:"low strings",     pad:.72, wave:"triangle", bells:.5,  pluck:0,  gap:.2,  oct:-12, drone:.8, atk:1.5 },
  { id:"sparse",  label:"sparse",          pad:.4,  wave:"sine",     bells:.8,  pluck:.5, gap:.55, oct:0,   drone:.35, atk:1.3 }
];
const SB = { bag:[], last:null };
function nextStyle(){ if (!SB.bag.length) SB.bag = STYLES.filter(x => x !== SB.last).sort(() => Math.random() - .5); SB.last = SB.bag.pop(); return SB.last; }
function newPiece(){
  const key = currentProgramKey(), pr = CFG.programs[key];
  P.key = key; P.prog = pick(pr.progs);
  const lv = M.mood ? M.mood.level : null;   // live data steers the key and mode when the station supplies it (CFG.mood)
  P.root = pr.root + (lv == null ? pick([0,0,2,-2,3,-3,5]) : [-3,-2,0,2,3,5][Math.max(0, Math.min(5, Math.round(lv * 5)))] + pick([0,0,5,-5,7]));
  P.mode = lv == null ? pr.mode : lv > .72 ? (pr.darkMode || "aeolian") : lv < .18 ? (pr.brightMode || "lydian") : pr.mode;
  P.n++; P.chordIdx = 0; P.start = Date.now(); P.len = rand(6,10)*60*1000;
  P.style = (CFG.programs[key].style && STYLES.find(x => x.id === CFG.programs[key].style)) || nextStyle(); P.tempo = rand(.85, 1.2);
  const keyName = KEYS[(P.root%12+12)%12];
  $("pieceTitle").textContent = "Ambient music, generated live";
  $("pieceSub").textContent = "Key of " + keyName + " · started " + fmtTime(new Date()) + " " + tzAbbr();
  P.keyName = keyName; musicLabel();
  $("block").textContent = pr.name + " schedule" + (pr.from === pr.to ? "" : " · " + hourLabel(pr.from) + " to " + hourLabel(pr.to) + " " + tzAbbr());
  document.body.classList.toggle("dim", !!pr.dim);
  if (M.ctx) {
    const t = M.ctx.currentTime;
    texture("hum", pr.hum || 0);
    for (const [k,v] of Object.entries(pr.textures || {})) if (!(CFG.liveTextures||[]).includes(k)) texture(k, v);
    M.droneG.gain.setTargetAtTime((pr.drone == null ? .05 : pr.drone) * P.style.drone * .7, t, 8);
    P.nextChord = Math.max(P.nextChord, t + .2);
  }
  setVideoBrightness(pr.video);
  if (CFG.onPiece) CFG.onPiece(pr, key);
}
function chordNotes(deg){
  const sc = MODES[P.mode || CFG.programs[P.key].mode], out = [];
  const steps = [0,2,4,6]; if (Math.random()<.45) steps.push(8);
  for (const s of steps){ const d = deg + s; out.push(P.root + 12 + sc[d%7] + 12*Math.floor(d/7)); }
  return out.map(m => { while (m > P.root+30) m -= 12; while (m < P.root+9) m += 12; return m; }).sort((a,b)=>a-b);
}
function playChord(t, dur){
  const ctx = M.ctx, pr = CFG.programs[P.key], deg = P.prog[P.chordIdx % P.prog.length], st = P.style || STYLES[0];
  const notes = chordNotes(deg).map(m => m + st.oct), atk = Math.min(9, dur*.35*st.atk), rel = 12, padLvl = (pr.pad == null ? 1 : pr.pad) * st.pad;
  P.chord = notes;
  M.padF.frequency.setTargetAtTime(rand(pr.cut[0], pr.cut[1]) * .85 * (M.mood ? .88 + M.mood.level * .25 : 1), t, 8);   // a little brighter when the data runs high
  const r = notes[0]; M.d1.frequency.setTargetAtTime(mhz(r-24), t, 3); M.d2.frequency.setTargetAtTime(mhz(r-12+7), t, 3);
  notes.forEach((m, i) => {
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = (i/(notes.length-1||1) - .5) * .9; g.connect(pan).connect(M.padF); } else g.connect(M.padF);
    const lvl = .042 * padLvl / Math.sqrt(notes.length) * (m > P.root+24 ? .75 : 1);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t+atk);
    g.gain.setValueAtTime(lvl, t+dur); g.gain.linearRampToValueAtTime(0, t+dur+rel);
    const oscs = [];
    for (const det of [-7, 6]) { const o = ctx.createOscillator(); o.type = st.wave || pr.wave || "sawtooth"; o.frequency.value=mhz(m); o.detune.value=det+rand(-2,2); o.connect(g); oscs.push(o); }
    const tri = ctx.createOscillator(); tri.type="triangle"; tri.frequency.value=mhz(m+12); const tg=ctx.createGain(); tg.gain.value=.35; tri.connect(tg).connect(g); oscs.push(tri);
    oscs.forEach(o => { o.start(t); o.stop(t+dur+rel+.2); });
  });
  P.chordIdx++;
}
function playBell(t){
  const ctx = M.ctx, pr = CFG.programs[P.key], sc = MODES[P.mode || pr.mode];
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
function playPluck(t){ // a soft, felt-piano-like note from the current chord
  const ctx = M.ctx, n = P.chord || []; if (!n.length) return;
  const m = pick(n) + 12, g = ctx.createGain(), peak = rand(.018, .03), dec = rand(2.5, 4.5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dec);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = rand(1200, 2200);
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  const o1 = ctx.createOscillator(); o1.type = "triangle"; o1.frequency.value = mhz(m);
  const o2 = ctx.createOscillator(); o2.type = "sine"; o2.frequency.value = mhz(m) * 2; const g2 = ctx.createGain(); g2.gain.value = .18;
  o1.connect(g); o2.connect(g2).connect(g); g.connect(lp);
  if (pan) { pan.pan.value = rand(-.5, .5); lp.connect(pan).connect(M.bus); } else lp.connect(M.bus);
  [o1, o2].forEach(o => { o.start(t); o.stop(t + dec + .2); });
}
function scheduler(){
  if (CFG.records) return recTick();
  if (!M.ctx || !P.key) return;
  const t = M.ctx.currentTime, pr = CFG.programs[P.key];
  if (Date.now() - P.start > P.len || (progOverride==="auto" && currentProgramKey() !== P.key)) newPiece();
  const st = P.style || STYLES[0], pace = (M.mood ? 1.08 - M.mood.level * .16 : 1) * (P.tempo || 1);   // a slightly quicker pulse when the data is busy
  if (t + .5 >= P.nextChord) { const dur = rand(pr.chord[0], pr.chord[1]) * pace; playChord(P.nextChord, dur);
    P.nextChord += dur * .82 + (Math.random() < st.gap ? rand(8, 22) : 0); }                    // sometimes a rest: space and near-silence
  if (pr.bellVol > 0 && t + .5 >= P.nextBell) { if (P.nextBell > 0) playBell(P.nextBell); P.nextBell = Math.max(t,P.nextBell) + rand(pr.bell[0], pr.bell[1]) * pace / st.bells; }
  if (st.pluck && t + .5 >= P.nextPluck) { if (P.nextPluck > 0 && Math.random() < .8) playPluck(P.nextPluck);
    P.nextPluck = Math.max(t, P.nextPluck) + (Math.random() < .15 ? rand(8, 14) : rand(1.8, 4.5) / st.pluck); }   // short phrases with pauses
  if (pr.ping && Math.random() < 250/(pr.ping*1000)) ping();
  { const pw = Math.min(100,(Date.now()-P.start)/P.len*100).toFixed(LITE ? 0 : 1)+"%"; if ($("pieceBar").style.width !== pw) $("pieceBar").style.width = pw; }
}
function soundOn(){
  if (!M.ctx) initAudio();
  M.ctx.resume(); M.on = true;
  M.master.gain.setTargetAtTime(M.vol*.8, M.ctx.currentTime, 2.5);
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
  $("musicLine").textContent = [r.title, r.sub].filter(Boolean).join(" · ");
  if (CFG.onRecord) CFG.onRecord(r);
}
function recFail(){ const r = REC.item; if (!r) return; const alt = r.alt || [];
  if (REC.k < alt.length) { REC.el.src = alt[REC.k++]; if (M.on) REC.el.play().catch(()=>{}); return; }
  r.dead = true;
  // if nothing has played through the mixer after three recordings, this browser or server refuses it: play them directly instead
  if (REC.gain && !REC.played && ++REC.cf >= 3) { const old = REC.el; old.onerror = old.onended = null; old.removeAttribute("src"); old.load(); REC.el = recElement(false); }
  setTimeout(recNext, 800); }
function recTick(){ const a = REC.el; if (!a || !a.duration) return;
  { const pw = Math.min(100, a.currentTime / a.duration * 100).toFixed(LITE ? 0 : 1) + "%"; if ($("pieceBar").style.width !== pw) $("pieceBar").style.width = pw; } if (M.on && !REC.gain) a.volume = Math.min(1, M.vol * .45); }

function buildMeter(){
  const meter = $("meter"); for (let i=0;i<28;i++) meter.appendChild(document.createElement("i"));
  const bars = [...meter.children]; let fbuf = null;
  setInterval(() => {
    if (!M.analyser) return; fbuf = fbuf || new Uint8Array(M.analyser.frequencyBinCount);
    M.analyser.getByteFrequencyData(fbuf);
    bars.forEach((b,i) => { const v = fbuf[2+i*3]/255; b.style.height = Math.max(8, Math.min(100, v*140))+"%"; });
  }, LITE ? 1000 : 200);   // ?stream: once a second
}

/* ============================================================
   FOOTAGE: a shuffled playlist of public domain clips (and images)
   item: { src, alt:[fallback srcs], img:true, label, credit, caption, title, secs }
   ============================================================ */
const V = { els:[], cur:0, list:[], bag:[], item:null, timer:null, guard:null, fails:0 };
function setVideoBrightness(b){ b = b == null ? 1 : b; // in light mode a plain black layer dims the video, which costs far less than a CSS filter
  document.documentElement.style.setProperty("--vb", b); document.documentElement.style.setProperty("--vdim", Math.max(0, 1 - b).toFixed(3)); }
const PHONE = Math.min(screen.width, screen.height) < 600 || innerWidth < 700;
const isLight = s => /\.720p\.|\.480p\.|~large\.mp4|~medium\.mp4|1280x720/.test(s);
/* the playlist of the last visit, kept for a day, so footage starts at once while the new one loads */
const PL_KEY = () => "el_pl_" + (CFG.id || location.pathname);
function plSave(list){ try { const keep = [];   // plain copies only: whatever cannot be saved as JSON is left out
  for (const i of list) { if (keep.length >= 40) break; if (!i || i.draw || i.dead || typeof i.src !== "string" || !/^https:/.test(i.src)) continue;
    try { const c = JSON.parse(JSON.stringify(i)); delete c.fails; delete c.shownAt; delete c.played; keep.push(c); } catch(e) {} }
  if (keep.length) localStorage.setItem(PL_KEY(), JSON.stringify({ at: Date.now(), list: keep })); } catch(e) {} }
function plLoad(){ try { const c = JSON.parse(localStorage.getItem(PL_KEY()) || "null"); if (c && Date.now() - c.at < 864e5 && c.list && c.list.length) return c.list; } catch(e) {} return null; }
/* never on air, from any source: editing copies (slates, timecode, editor watermarks), news programs and talking heads */
const OFF_AIR = /Lakes_Glacier|m12449_IceBridge\b|rough[ _-]?cut|b[ _-]?roll|\d+[ _-]shot[ _-]sequence|\bslate\b|\bTRT\b|kinemaster|watermark|3d[ _-]model|this week @ ?nasa|this week at nasa|inside ksc|administrator|press conference|news conference|interview|Madeira_New_Year%27s_Fireworks_2017|Madeira_New_Year's_Fireworks_2017|Beach_cleanup_Schiermonnikoog|launch[ _-]coverage|live[ _-]coverage|sonifi|spectrogram|waveform|oscillo|audio[ _-]?visuali[sz]|audio[ _-]?only|radio[ _-]?echo|meteor[ _-]?scatter|\bgraves\b|\.(ogg|oga|mp3|flac|wav)\b/i;   // Peter 12/12: no clips that are only a picture of sound
const onAir = list => (list || []).filter(i => !i || i.draw || !OFF_AIR.test(String(i.label || "") + " " + String(i.src || "")));
function nextFromBag(){
  if (!V.opened) { V.opened = true; const o = V.list.filter(c => c && c.open && !c.dead); if (o.length) return o[Math.floor(Math.random() * o.length)]; }   // a station's chosen opening clips (item.open) go first
  if (!V.bag.length) { const now = Date.now(), recent = i => now - (V.list[i].shownAt || 0) < 3600e3;   // anything shown in the past hour goes last
    V.bag = V.list.map((_,i)=>i).filter(i => !V.list[i].dead).sort(()=>Math.random()-.5).sort((a, b) => recent(b) - recent(a)); }
  if (!V.bag.length) return null;
  let i = V.bag.pop(); if (V.list[i] === V.item && V.bag.length) i = V.bag.pop();
  return V.list[i];
}
function showClip(item){
  if (!V.shown) { V.shown = true; setTimeout(() => document.body.classList.add("shown"), 2000); }   // only the first picture fades in quickly
  V.item = item; V.fails = 0; item.shownAt = Date.now(); if (!item.draw) dvOff();
  const tag = liveTag(item);
  $("footage").innerHTML = (tag ? `<b class="ftag ${tag.c}">${esc(tag.t)}</b> ` : "") + esc((item.credit || "") + (item.label ? " · " + item.label : ""));
  if (!STREAM) { const pg = pageOf(item), f = $("footage"); if (pg) { f.dataset.more = pg; f.dataset.moreLabel = /nasa\.gov/.test(pg) ? "This video at the NASA Image and Video Library" : "This file on Wikimedia Commons"; } else { delete f.dataset.more; delete f.dataset.moreLabel; } }
  document.body.classList.toggle("isLive", !!(tag && tag.c !== "rec"));
  if (STREAM) try { console.log("EL_CLIP " + JSON.stringify({ at: new Date().toISOString(), station: CFG.id, credit: item.credit || "", label: item.label || "", tag: tag ? tag.t : "" })); } catch(e) {} // credits for video descriptions
  if (CFG.onClip) try { CFG.onClip(item); } catch(e) { console.warn(e); }
}
/* what a picture is, said before its credit: live, the newest image, live data, or recorded footage.
   item.live: "video" (live video), "cam" (newest webcam still), "still" (newest satellite image), "loop" (rolling loop
   of the newest images), "movie" (an agency's rolling movie of its newest images); item.at: when it was taken. */
function liveTag(item){
  if (!item || CFG.noLiveTags) return null;
  let k = item.live;
  if (!k && item.img && /\blatest\b/i.test(String(item.label || ""))) k = "still";   // pages that show an agency's "latest" image
  const age = item.at instanceof Date && !isNaN(item.at) ? Math.round((Date.now() - item.at) / 60000) : null;
  const ago = age == null ? "" : age < 90 ? ` · ${Math.max(1, age)} min ago` : age < 2880 ? ` · ${Math.round(age / 60)} h ago` : ` · ${Math.round(age / 1440)} days ago`;
  if (k === "video") return { t:"LIVE", c:"on" };
  if (k === "cam") return { t:"LATEST WEBCAM IMAGE" + ago, c:"new" };
  if (k === "still") return { t:"LATEST IMAGE" + ago, c:"new" };
  if (k === "loop") return { t:"LATEST LOOP" + ago, c:"new" };
  if (k === "movie") return { t:"LATEST " + (item.span || "IMAGES"), c:"new" };
  if (item.draw) return item.liveData === false ? null : { t:"LIVE DATA", c:"data" };
  return { t:"RECORDED", c:"rec" };
}
/* ---------- website only: live video from an official YouTube channel (item.yt = channel id), in YouTube's own
   player. Never in ?stream (livecams.js leaves these out there too). Shown only while the channel is live. */
const YTL = { api:null, player:null };
function ytApi(){
  return YTL.api || (YTL.api = new Promise(res => {
    if (window.YT && YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; s.onerror = () => { YTL.api = null; res(); };
    document.head.appendChild(s); setTimeout(res, 20000);
  }));
}
function ytStop(){
  if (YTL.player) { try { YTL.player.destroy(); } catch(e) {} YTL.player = null; }
  document.body.classList.remove("ytOn"); const b = $("ytLive"); if (b) b.innerHTML = "";
}
async function showYT(item, viaList){
  let done = false, hops = 0; const n = V.n;
  const skip = () => { if (done) return; done = true; item.notBefore = Date.now() + 20 * 60000; ytStop(); if (V.n === n) V.timer = setTimeout(nextView, 300); };
  const retry = () => { if (done) return; if (viaList) return skip(); done = true; clearTimeout(V.guard); ytStop(); showYT(item, true); };   // embed of the channel's live stream refused: try its live playlist
  await ytApi(); if (V.n !== n) return;
  if (!(window.YT && YT.Player)) return skip();
  let box = $("ytLive"); if (!box) { box = document.createElement("div"); box.id = "ytLive"; box.setAttribute("aria-hidden", "true"); $("stage").insertBefore(box, $("vdim")); }
  box.innerHTML = '<div id="ytPl"></div>';
  const base = { autoplay:1, mute:1, controls:0, disablekb:1, fs:0, rel:0, iv_load_policy:3, playsinline:1 };
  YTL.player = new YT.Player("ytPl", Object.assign({ width:1920, height:1080 }, viaList
    ? { playerVars: Object.assign({ listType:"playlist", list:"UULV" + item.yt.slice(2) }, base) }   // the channel's live videos, newest first
    : { videoId:"live_stream", playerVars: Object.assign({ channel:item.yt }, base) }, {
    events:{ onReady: e => { try { e.target.mute(); e.target.playVideo(); } catch(x) {} },
      onError: () => viaList ? (++hops < 5 ? (() => { try { YTL.player.nextVideo(); } catch(x) { skip(); } })() : skip()) : retry(),
      onStateChange: e => { if (done || e.data !== 1 || V.n !== n) return;
        let d = {}; try { d = YTL.player.getVideoData() || {}; } catch(x) {}
        if (d.isLive === false || (item.match && !item.match.test(d.title || ""))) {
          if (viaList && ++hops < 5) { try { YTL.player.nextVideo(); return; } catch(x) {} }
          return skip(); }
        done = true; clearTimeout(V.guard);
        item.label = String(d.title || "").slice(0, 110);
        document.body.classList.add("ytOn"); dvOff();
        setTimeout(() => { if (document.body.classList.contains("ytOn")) V.els.forEach(el => el.pause()); }, 4500);
        showClip(item);
        V.timer = setTimeout(nextView, (item.secs || 360) * 1000); } } }));
  clearTimeout(V.guard); V.guard = setTimeout(skip, 30000);
}

/* ---------- map block: the first minute of every hour (:00) the station's own live maps and charts
   fill the screen and the footage stops. Stations with no full-screen views show their live side map full size.
   On in ?stream (and with ?mapblock); ?mapblock=now holds it on for a preview; ?nomapblock turns it off. */
const MB = { on: !Q.has("nomapblock") && (STREAM || Q.has("mapblock")), now: Q.get("mapblock") === "now", mins: 1, was: false, i: 0 };
function inMapBlock(t){ if (!MB.on) return false; if (MB.now) return true; const d = t || new Date(); return d.getUTCMinutes() < MB.mins; }
function mapBlockLeft(){ const d = new Date(); return MB.now ? 9e9 : ((MB.mins - d.getUTCMinutes()) * 60 - d.getUTCSeconds()) * 1000; }
const SIDE_VIEW = { secs: 60, credit: "Live map drawn in this page", label: "", draw(g, W, H){
  const c = document.getElementById("map"); if (!c || !c.width) return false;
  g.fillStyle = "#04070d"; g.fillRect(0, 0, W, H);
  const k = Math.min(W / c.width, (H - 260) / c.height), w = c.width * k, h = c.height * k;
  g.imageSmoothingQuality = "high"; g.drawImage(c, (W - w) / 2, 150 + (H - 260 - h) / 2, w, h);
  const t = (document.querySelector("#side small.k") || {}).textContent || ""; if (t) mapTitle(g, W, H, t.replace(/\s+/g, " ").trim(), "Drawn in this page from live data"); } };
function mapViews(){ const v = (CFG.mapViews || CFG.views || []).filter(x => !x.off && x.draw); return v.length ? v : document.getElementById("map") ? [SIDE_VIEW] : []; }
function mapBlockTick(){ const on = inMapBlock() && mapViews().length > 0;
  document.body.classList.toggle("mapBlock", on);
  if (on && !MB.was) { MB.was = true; nextView(); }
  else if (!on && MB.was) { MB.was = false; nextView(); } }
function nextView(){
  clearTimeout(V.timer); clearTimeout(V.guard); V.n = (V.n || 0) + 1;
  if (YTL.player || document.body.classList.contains("ytOn")) ytStop();
  if (inMapBlock()) { const mv = mapViews(); if (mv.length) {   // the hourly map block: the station's own maps only
    const item = mv[MB.i++ % mv.length]; showDraw(item); clearTimeout(V.timer);
    V.timer = setTimeout(nextView, Math.max(5000, Math.min((item.secs || 45) * 1000, mapBlockLeft()))); return; } }
  const views = (CFG.views || []).filter(v => !v.off);
  let picked = null; try { picked = CFG.pickNext && CFG.pickNext(); } catch(e) {}   // may run before the station's data has loaded
  let live = null; if (!picked && window.LIVECAMS) try { live = LIVECAMS.next(CFG); } catch(e) { console.warn(e); }
  if (live && live.yt && STREAM) live = null;
  if (V.n === 1 && CFG.firstView && views.length && !picked) { V.vi = 0; return showDraw(views[0]); }   // stations that open on their live map
  let item = picked || live || (views.length && V.n % (CFG.viewEvery || 4) === 0 && views[(V.vi = ((V.vi || 0) + 1)) % views.length]) || nextFromBag();
  if (!item && views.length) item = views[(V.vi = ((V.vi || 0) + 1)) % views.length];   // no footage: show a live data view rather than an empty screen
  if (!item) { $("stars").classList.add("on"); V.timer = setTimeout(nextView, 30000); return; }
  if (item.yt) return showYT(item);
  if (item.draw) return showDraw(item);
  if (item.img) return showImage(item);
  const el = V.els[1 - V.cur], old = V.els[V.cur], imgs = [$("bgImg"), $("bgImg2")];
  let srcs = [item.src, ...(item.alt||[])]; let k = 0, done = false;
  if (PHONE && srcs.length > 1) srcs = [...srcs.filter(isLight), ...srcs.filter(s => !isLight(s))];   // phones: the 720p copy first, it starts much sooner
  const fail = () => { if (done) return; if (++k < srcs.length) { el.src = srcs[k]; el.load(); return; }
    done = true; item.fails = (item.fails||0)+1; if (item.fails >= 2) item.dead = true; V.timer = setTimeout(nextView, 1500); };
  el.onerror = fail;
  el.onloadedmetadata = () => {
    // a file the browser can only play the sound of (Ogg Theora in Chrome) has no picture: try the next copy
    if (!el.videoWidth && !item.audioOnly) { fail(); return; }
    const minW = item.minWidth || CFG.minVideoWidth || 0; // skip clips below the station's minimum resolution
    if (minW && el.videoWidth && el.videoWidth < minW) { done = true; item.dead = true; el.removeAttribute("src"); el.load(); V.timer = setTimeout(nextView, 500); return; }
    // portrait (phone) clips look wrong on a 16:9 stream: skip any clip taller than it is wide, on every station
    if (el.videoWidth && el.videoHeight > el.videoWidth) { done = true; item.dead = true; el.removeAttribute("src"); el.load(); V.timer = setTimeout(nextView, 500); return; }
    // light mode decodes at most 1080p: a 4K original costs about four times as much to decode, so use the next copy if there is one
    if (LITE && el.videoWidth > 1920 && k < srcs.length - 1) { el.src = srcs[++k]; el.load(); return; }
    const d = el.duration || 0; item.dur = d;
    const maxV = (item.maxView || CFG.maxView || 6) * 60;
    if (d > maxV + 120 && !item.pin) { try { el.currentTime = rand(30, d - maxV - 30); } catch(e){} }   // item.pin: always start at item.skip (a hand-checked stretch)
    else { const sk = item.skip != null ? item.skip : d > 90 ? 6 : 0;   // past an opening title card when the clip has time to spare
      if (sk && d > sk + 20) { try { el.currentTime = sk; } catch(e){} } }
  };
  el.oncanplay = () => {
    if (done) return; done = true; el.oncanplay = null;
    el.playbackRate = item.rate || 1;   // a short loop (e.g. a 4-second GOES loop) can ask to play slower
    el.play().catch(()=>{});
    el.classList.add("on"); old.classList.remove("on"); imgs.forEach(i => i.classList.remove("on"));
    setTimeout(() => imgs.forEach(i => { if (!i.classList.contains("on")) i.classList.remove("kb"); }), 6000);
    setTimeout(() => { if (!old.classList.contains("on")) old.pause(); }, 6000);
    V.cur = 1 - V.cur; $("stars").classList.remove("on");
    if (CS.on) { el.muted = false; el.volume = M.vol; old.muted = true; }   // clip sound follows the new clip
    showClip(item);
    const left = (el.duration || 60) - (el.currentTime || 0) - (item.tail || 0);
    const maxV = (item.maxView || CFG.maxView || 6) * 60;
    const minV = item.minView || CFG.minView || 0;
    let secs = Math.min(left - 2.5, rand(Math.min(maxV, CFG.viewMin || maxV*.6), maxV));
    if (secs < minV && left > 5 && !item.skip) { el.loop = true; secs = minV; } else el.loop = false;
    V.timer = setTimeout(nextView, Math.max(8, secs) * 1000);
  };
  V.guard = setTimeout(() => { if (!done) { k = srcs.length; fail(); } }, 25000);
  el.loop = false; el.src = srcs[0]; el.load();
}
/* ---------- live data views: full-screen animated maps and charts drawn in the page (CFG.views) ----------
   each: { draw(g, W, H, secondsSinceStart) → false if there is nothing to draw yet, secs, credit, label } */
const DV = { raf:null, item:null };
function dvOff(){ const c = $("dv"); if (c) c.classList.remove("on"); cancelAnimationFrame(DV.raf); DV.raf = null; DV.item = null; }
function showDraw(item){
  const c = $("dv"), g = c.getContext("2d"), t0 = performance.now(), fps = LITE ? 4 : 15; let last = 0;
  // A view that throws between save() and restore() used to leave the shared canvas zoomed for every later view
  // (12/16: the Weather radar loop left it at 2x, so the temperature globe showed blank with a giant label).
  // So each view starts on a clean context, and every frame starts with no transform and default drawing state.
  if (g.reset) g.reset(); else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); }
  const clean = () => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.setLineDash([]); g.shadowBlur = 0; g.filter = "none"; };
  try { clean(); if (item.draw(g, c.width, c.height, 0) === false) { V.timer = setTimeout(nextView, 500); return; } } catch(e) { item.off = true; V.timer = setTimeout(nextView, 500); return; }
  DV.item = item; cancelAnimationFrame(DV.raf);
  const loop = now => { if (DV.item !== item) return; DV.raf = requestAnimationFrame(loop);
    if (now - last < 1000 / fps) return; last = now; try { clean(); item.draw(g, c.width, c.height, (now - t0) / 1000); } catch(e) {} };
  DV.raf = requestAnimationFrame(loop);
  c.classList.add("on"); $("stars").classList.remove("on");
  V.els.forEach(e => e.classList.remove("on")); $("bgImg").classList.remove("on"); $("bgImg2").classList.remove("on");
  setTimeout(() => V.els.forEach(e => { if (!e.classList.contains("on")) e.pause(); }), 6000);
  showClip(item); V.timer = setTimeout(nextView, (item.secs || 45) * 1000);
}
/* world land outlines from world-atlas (TopoJSON), decoded here so no map library is needed */
let LAND = null;
async function land(){
  if (LAND) return LAND;
  const w = await getJSON("https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json"), tr = w.transform;
  const arcs = w.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return tr ? [x * tr.scale[0] + tr.translate[0], y * tr.scale[1] + tr.translate[1]] : [dx, dy]; }); });
  const ring = r => { const out = []; r.forEach((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; out.push(...(k ? a.slice(1) : a)); }); return out; };
  const geo = w.objects.land.geometries || [w.objects.land], rings = [];
  for (const gm of geo) { const polys = gm.type === "Polygon" ? [gm.arcs] : gm.type === "MultiPolygon" ? gm.arcs : []; for (const p of polys) for (const r of p) rings.push(ring(r)); }
  return LAND = rings;
}
/* a lon/lat box drawn to fill the canvas (equirectangular, widths scaled by the middle latitude) */
function mapProj(W, H, box){
  const [w, s, e, n] = box || [-180, -60, 180, 80], k = Math.cos((s + n) / 2 * Math.PI / 180), sx = W / ((e - w) * k), sy = H / (n - s), sc = Math.min(sx, sy);
  const ox = (W - (e - w) * k * sc) / 2, oy = (H - (n - s) * sc) / 2;
  return (lon, lat) => [ox + (lon - w) * k * sc, oy + (n - lat) * sc];
}
function drawLand(g, W, H, proj, fill, edge){
  g.fillStyle = "#05080f"; g.fillRect(0, 0, W, H);
  if (!LAND) { land().catch(() => {}); return; }
  g.beginPath();
  for (const r of LAND) {   // rings that cross the date line are unwrapped and drawn again one world-width over, so fills stay whole
    let off = 0, pl = null, lo0 = 0, hi0 = 0; const pts = r.map(([lo, la]) => { if (pl != null && Math.abs(lo - pl) > 180) off += lo < pl ? 360 : -360; pl = lo; const u = lo + off; lo0 = Math.min(lo0, u); hi0 = Math.max(hi0, u); return [u, la]; });
    for (const sh of [0, ...(hi0 > 180 ? [-360] : []), ...(lo0 < -180 ? [360] : [])]) pts.forEach(([lo, la], i) => { const [x, y] = proj(lo + sh, la); i ? g.lineTo(x, y) : g.moveTo(x, y); }); }
  g.fillStyle = fill || "#16202e"; g.fill(); g.strokeStyle = edge || "rgba(150,180,220,.25)"; g.lineWidth = 1.2; g.stroke();
}
function mapLabel(g, W, H, text, x, y) {   // keeps map labels out of the header, the title line and off the screen edges
  if (y < 250 || y > H - 160) return;
  const w = g.measureText(text).width; if (x + w > W - 40) x = W - 40 - w; x = Math.max(40, x);
  const now = performance.now(); if (!g.__lb || now - g.__lbT > 30) { g.__lb = []; } g.__lbT = now;   // labels drawn in the same frame never overlap
  if (g.__lb.some(b => x < b[0] + b[2] && b[0] < x + w && Math.abs(y - b[1]) < 22)) return;
  g.__lb.push([x, y, w]); g.fillText(text, x, y);
}
function mapTitle(g, W, H, text, sub){ // a small factual label in the lower middle of a data view
  g.textAlign = "center"; g.fillStyle = "rgba(238,243,255,.85)"; g.font = "600 26px -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"; const lift = document.body.classList.contains("tickerOn") ? 44 : 0, bc = document.body.classList;
  const y0 = H - 140 - lift;
  g.fillText(text, W / 2, y0);
  if (sub) { g.fillStyle = "rgba(238,243,255,.5)"; g.font = "18px -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif";
    // keep the line between the lower cards (about 42% of a wide screen): a longer one breaks at a " · " onto a second line
    const max = W >= 1200 ? W * .42 : W - 40, parts = sub.split(" · "); let l1 = sub, l2 = "";
    if (g.measureText(sub).width > max && parts.length > 1) { for (let i = parts.length - 1; i > 0; i--) { l1 = parts.slice(0, i).join(" · "); l2 = parts.slice(i).join(" · "); if (g.measureText(l1).width <= max) break; } }
    g.fillText(l1, W / 2, y0 + 30, max); if (l2) g.fillText(l2, W / 2, y0 + 52, max); }
  g.textAlign = "left";
}
function showImage(item){
  // two still layers take turns, so one picture crossfades into the next while both drift slowly (Ken Burns)
  V.imgCur = 1 - (V.imgCur || 0); const img = $(V.imgCur ? "bgImg2" : "bgImg"), other = $(V.imgCur ? "bgImg" : "bgImg2"), probe = new Image(); let done = false;
  probe.onload = () => { if (done) return; done = true;
    img.style.backgroundImage = `url("${item.src}")`;
    img.style.backgroundSize = item.whole ? "contain" : ""; img.style.backgroundRepeat = item.whole ? "no-repeat" : "";   // a round disk of the Earth or the Sun is shown whole, on black
    img.style.setProperty("--kb", (item.secs||90) + "s"); img.style.setProperty("--kx", rand(-2.5,2.5).toFixed(2)+"%"); img.style.setProperty("--ky", rand(-1.5,1.5).toFixed(2)+"%");
    img.classList.remove("on", "kb"); void img.offsetWidth; img.classList.add("on", "kb"); other.classList.remove("on");
    setTimeout(() => { if (!other.classList.contains("on")) other.classList.remove("kb"); }, 6000);
    V.els.forEach(e => e.classList.remove("on")); setTimeout(() => V.els.forEach(e => { if (!e.classList.contains("on")) e.pause(); }), 6000);
    $("stars").classList.remove("on"); dvOff(); showClip(item);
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
    for (const s of S){ s.x -= (.05 + s.z*.25) * (LITE ? 4 : 1); if (s.x<0) s.x=1920; g.fillStyle=`rgba(255,255,255,${.25+s.z*.6})`; g.fillRect(s.x,s.y,1+s.z*1.4,1+s.z*1.4); }
    if (!c.classList.contains("on")) setTimeout(draw, 1000); else if (LITE) setTimeout(draw, 250); else requestAnimationFrame(draw);   // ?stream: 4 fps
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
   LIVE CHAT (optional): ?yt=VIDEO_ID&key=API_KEY (a YouTube Data API key and the live video's id)
   Shows viewers' own messages. "hi from <city>" or "!city <city>" puts a pin on the station's map (where it has one),
   a check-in card with the local time there, and a "Listening from" panel. Cities come from GeoNames (engine/cities.js).
   ?chat=demo previews the look with made-up messages, and is refused in ?stream so it can never go out on air.
   ============================================================ */
const CHAT_EVERY = Math.max(30, +Q.get("chatEvery") || 90) * 1000;
const CHAT = { mode:null, pins:[], seen:new Set(), queue:[], lastCard:0, cities:null };
function chatLine(who, text, cls){
  const box = $("chatMsgs"); if (!box) return; const el = document.createElement("div"); el.className = "msg" + (cls ? " " + cls : "");
  if (who) { const b = document.createElement("b"); b.textContent = who; el.appendChild(b); }
  el.appendChild(document.createTextNode(text));
  box.appendChild(el);
  const msgs = box.querySelectorAll(".msg"); if (msgs.length > 7) msgs[0].remove();
  if (STREAM) { document.body.classList.add("chatPeek"); clearTimeout(CHAT.peek); CHAT.peek = setTimeout(() => document.body.classList.remove("chatPeek"), 40000); }
  else if (!document.body.classList.contains("chatOpen")) { CHAT.unread = (CHAT.unread || 0) + 1; const b = $("chatBtn"); if (b) { b.textContent = "Chat · " + CHAT.unread; b.classList.add("unread"); } }
  setTimeout(() => { el.classList.add("old"); setTimeout(() => el.remove(), 1600); }, 150000);
}
function cityFrom(text){
  const m = text.match(/^!city\s+(.{2,60})$/i) || text.match(/\b(?:from|in)\s+([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]{1,38}?(?:,\s*[A-Za-zÀ-ÿ .]{2,30}?)?)(?=\s*[!.?)]|\s+(?:and|with|here|today|tonight)\b|\s*$)/i);
  if (!m) return null; const c = m[1].trim();
  if (/^(the|a|my|bed|work|school|home|class|space|orbit|here|there|chat|love|bed now|my car|the car|the office)$/i.test(c)) return null;
  return c;
}
async function loadCities(){
  if (CHAT.cities) return CHAT.cities;
  if (!window.EL_CITIES) await new Promise(res => { const sc = document.createElement("script"); sc.src = ENGINE_DIR + "cities.js" + ENGINE_Q; sc.onload = sc.onerror = res; document.head.appendChild(sc); });
  const C = window.EL_CITIES; if (!C) return null;
  const norm = x => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const idx = new Map();
  for (const line of C.rows.split("\n")) { const [nm, cc, a1, la, lo, tz] = line.split("|"); const [name, ascii] = nm.split("~");
    const rec = { name, cc, a1, lat:+la, lon:+lo, tz: C.tz[+tz] };
    for (const k of new Set([norm(name), norm(ascii || name)])) { if (!idx.has(k)) idx.set(k, []); idx.get(k).push(rec); } }   // rows are sorted by population, largest first
  return CHAT.cities = { idx, norm };
}
const REGION = (() => { try { return new Intl.DisplayNames(["en"], { type:"region" }); } catch(e) { return null; } })();
async function findCity(q){
  const C = await loadCities(); if (!C) return null;
  const [place, hint] = q.split(/\s*,\s*/), list = C.idx.get(C.norm(place)); if (!list) return null;
  let r = list[0];
  if (hint) { const h = C.norm(hint); r = list.find(x => x.a1.toLowerCase() === h || x.cc.toLowerCase() === h || (REGION && C.norm(REGION.of(x.cc) || "") === h)) || r; }
  const country = REGION ? REGION.of(r.cc) : r.cc;
  return { ...r, label: r.cc === "US" ? `${r.name}, ${r.a1}` : `${r.name}, ${country}` };
}
function addPin(user, place, cmd){
  CHAT.pins = CHAT.pins.filter(p => p.user !== user);
  CHAT.pins.push({ user, ...place, t: Date.now(), cmd: !!cmd });
  if (CHAT.pins.length > 40) CHAT.pins.shift();
}
function drawPins(g, proj, max){ // for stations with a world map: a dot for every check-in, names for the newest
  const pins = CHAT.pins.filter(p => Date.now() - p.t < 12*3600e3); if (!pins.length || !proj) return;
  const recent = pins.slice(-(max || 4));
  for (const p of pins) { const xy = proj([p.lon, p.lat]); if (!xy || !isFinite(xy[0])) continue; const [x, y] = xy;
    g.beginPath(); g.arc(x, y, 6, 0, Math.PI*2); g.fillStyle = "#7ff0dc"; g.fill(); g.lineWidth = 2; g.strokeStyle = "#062a2a"; g.stroke();
    if (recent.includes(p)) { g.font = "600 20px Inter, -apple-system, sans-serif"; g.textBaseline = "middle"; const w = g.measureText(p.name).width, lx = x + w + 16 > g.canvas.width ? x - w - 12 : x + 12;
      g.lineWidth = 4; g.strokeStyle = "rgba(2,6,16,.85)"; g.strokeText(p.name, lx, y); g.fillStyle = "#d9fff8"; g.fillText(p.name, lx, y); } }
}
async function checkinCard(user, place){
  const now = new Date(), s = sunTimes(now, place.lat, place.lon), tz = place.tz;
  let extra = ""; try { extra = CFG.onCheckin ? (await CFG.onCheckin(place)) || "" : ""; } catch(e) {}
  return `<small class="k">Chat check-in</small><h3>${esc(user)} · ${esc(place.label)}</h3>` +
    `<div class="facts"><span>Local time <b>${fmtTime(now, tz)}</b></span>${s.rise ? `<span>Sunrise <b>${fmtTime(s.rise, tz)}</b></span>` : ""}${s.set ? `<span>Sunset <b>${fmtTime(s.set, tz)}</b></span>` : ""}</div>` +
    (extra ? `<p>${extra}</p>` : "") + `<div class="src">City: GeoNames · times computed in this page</div>`;
}
const COMMANDS = { // "!moon" and the like in chat: the answer is live or computed data, shown as a card
  async moon(){ const m = moonPhase(new Date()); return [`${m.name} · ${Math.round(m.illum * 100)}% illuminated`, "Computed in this page"]; },
  async kp(){ const k = await FEEDS.kpNow(); return k && [`Planetary K-index ${k.k.toFixed(2)}`, `NOAA SWPC · ${fmtTime(k.at, "UTC")} UTC`]; },
  async quake(){ const q = (await FEEDS.quakes("2.5_day"))[0]; return q && [`M${q.mag.toFixed(1)} · ${q.place}`, `USGS · ${fmtTime(q.time)} ${tzAbbr()}`]; },
  async time(){ return [`${fmtTime(new Date(), "UTC")} UTC`, "Station clock"]; }
};
async function onCommand(user, text){
  const name = text.slice(1).split(/\s/)[0].toLowerCase(), f = (CFG.commands || {})[name] || COMMANDS[name]; if (!f) return false;
  if (Date.now() - (CHAT.cmdAt || 0) < 20000) return true; CHAT.cmdAt = Date.now();   // one answer every 20 s at most
  try { const r = await f(api); if (r) CHAT.queue.unshift([`<small class="k">Chat asked: !${esc(name)}</small><h3>${esc(r[0])}</h3><div class="src">Asked by ${esc(user)} · ${esc(r[1] || "")}</div>`, 16]); } catch(e) {}
  return true;
}
async function onChat(user, text){
  CHAT.lastMsg = Date.now();
  const here = text.trim().match(/^!(?:here|hello|hi|city)\s+(.{2,60})$/i);   // "!here Paris": a pin, a check-in card, and on the world desks a zoom to the place
  if (here) { const place = await findCity(here[1].trim());
    if (place) { chatLine(user, text, "pin"); addPin(user, place, true); if (!CHAT.seen.has(user)) { CHAT.seen.add(user); CHAT.queue.push([await checkinCard(user, place), 20]); } }
    else chatLine(user, text);
    return; }
  if (/^![a-z]+/i.test(text.trim())) { chatLine(user, text); onCommand(user, text.trim()); return; }
  const q = cityFrom(text), place = q ? await findCity(q) : null;
  if (!place) { chatLine(user, text); return; }
  chatLine(user, text, "pin"); addPin(user, place);
  if (!CHAT.seen.has(user)) { CHAT.seen.add(user); CHAT.queue.push([await checkinCard(user, place), 20]); }
}
async function listeningPanel(){ // "Listening from": the latest check-ins, with the local time in each place
  const pins = CHAT.pins.filter(p => Date.now() - p.t < 6*3600e3).slice(-6).reverse(); if (!pins.length) return null;
  const now = new Date();
  return `<small class="k">Listening from · live chat</small><h3>${pins.length} place${pins.length === 1 ? "" : "s"} checked in</h3>` +
    `<table>${pins.map(p => `<tr><td>${esc(p.label)}</td><td>${fmtTime(now, p.tz)}</td></tr>`).join("")}</table><div class="src">Say "hi from" your city in the chat · city data: GeoNames</div>`;
}
function startChat(){
  const demo = Q.get("chat") === "demo" && !STREAM;    // made-up messages: preview only, never in the stream
  CHAT.mode = Q.get("yt") && Q.get("key") ? "live" : (demo ? "demo" : null);
  if (!CHAT.mode) { $("chat").remove(); return; }
  if (CFG.panels) CFG.panels.push(listeningPanel);
  // chat is its own window: a Chat button opens and closes it (in ?stream it shows for 40 s after each new message)
  $("chat").innerHTML = `<div id="chatHead"><b>${CHAT.mode === "demo" ? "Chat preview" : "Live chat"}</b><span id="chatLabel">${CHAT.mode === "demo" ? "made-up messages · " : ""}say "hi from" your city</span><button id="chatX" type="button">Close</button></div><div id="chatMsgs"></div>`;
  if (!STREAM) {
    const btn = document.createElement("button"); btn.id = "chatBtn"; btn.type = "button"; btn.textContent = "Chat"; document.body.appendChild(btn);
    const set = on => { document.body.classList.toggle("chatOpen", on); if (on) { CHAT.unread = 0; btn.textContent = "Chat"; btn.classList.remove("unread"); } };
    btn.onclick = () => set(!document.body.classList.contains("chatOpen")); $("chatX").onclick = () => set(false);
  }
  setInterval(() => { // at most one chat card a minute, so the station's own cards still get a turn
    if (!CHAT.queue.length || Date.now() - CHAT.lastCard < 60000 || Date.now() - (F.shownAt||0) < 30000 || TK.on) return;
    const [html, secs] = CHAT.queue.shift(); CHAT.lastCard = Date.now(); showFeature(html, secs);
  }, 3000);
  if (CHAT.mode === "demo") {
    const people = ["Maya","Leo","Aiko","Sam","Priya","Jonas","Ana","Kofi"], lines = ["!here Paris","hello from Chicago","!here Reykjavik","listening from Lisbon","!here Osaka","good night everyone","!here Nairobi","first time here","hi from Austin, TX","!here Buenos Aires"];
    const tick = () => { onChat(pick(people), pick(lines)); setTimeout(tick, rand(9000, 22000)); }; setTimeout(tick, 4000);
    return;
  }
  // Quota: each read of the chat costs 5 of the API key's 10,000 daily units, so the page reads it every 90 s by default
  // (960 reads, 4,800 units a day). The stream server sets ?chatEvery=<seconds> from how many stations show chat.
  const vid = Q.get("yt"), key = Q.get("key"); let chatId = null, page = null, first = true;
  const poll = async () => {
    let wait = CHAT_EVERY;
    try {
      if (!chatId) { const j = await getJSON(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(key)}`);
        chatId = j.items && j.items[0] && j.items[0].liveStreamingDetails && j.items[0].liveStreamingDetails.activeLiveChatId || null; }
      if (chatId) {
        const r = await fetch(`https://www.googleapis.com/youtube/v3/liveChat/messages?liveChatId=${encodeURIComponent(chatId)}&part=snippet,authorDetails&maxResults=200&key=${encodeURIComponent(key)}` + (page ? "&pageToken=" + encodeURIComponent(page) : ""));
        const j = await r.json();
        if (j.error) { chatId = null; wait = 120000; }
        else { page = j.nextPageToken; wait = Math.max(CHAT.lastMsg && Date.now() - CHAT.lastMsg < 10 * 60e3 ? 45000 : wait, j.pollingIntervalMillis || 0);   // a busy chat is read every 45 s, a quiet one every chatEvery
          let items = (j.items || []).filter(m => m.snippet && m.snippet.type === "textMessageEvent"); if (first) items = items.slice(-4); first = false;
          items.forEach((m, i) => setTimeout(() => onChat(m.authorDetails.displayName.replace(/^@/, ""), m.snippet.displayMessage || ""), i * Math.min(4000, wait / Math.max(1, items.length)))); }
      } else wait = 120000;
    } catch(e) { wait = 90000; }
    setTimeout(poll, wait);
  };
  poll();
}

/* ============================================================
   LIVE EVENT TAKEOVERS: a real event (a geomagnetic storm, a large earthquake, a solar flare, a full moon...)
   gets a large card and a sound cue. Stations call EL.takeover({ id, kind, title, html, secs, sound }).
   The same id is never shown twice, and takeovers are at least 3 minutes apart.
   Every takeover is logged as a moment worth clipping (see CLIP LOG).
   ============================================================ */
const TK = { on:false, seen:new Set(JSON.parse(sessionStorage.getItem("el_tk") || "[]")), last:0 };
function bloom(){ // a soft swelling chord in the current key, through the reverb
  if (!M.ctx || !M.on) return; const ctx = M.ctx, t = ctx.currentTime + .1, r = (P.root || 40) + 24;
  [0, 7, 12, 16].forEach((d, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.value = mhz(r + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.034 / (i + 1.5), t + 3.5); g.gain.setTargetAtTime(0, t + 6, 2.5);
    o.connect(g); g.connect(M.bus); o.start(t); o.stop(t + 16); });
}
function takeover(o){
  if (o && o.id && o.hold) pinEvent(o);
  if (!o || !o.id || TK.seen.has(o.id) || TK.on || Date.now() - TK.last < 180000 || document.body.classList.contains("clean")) return false;
  TK.seen.add(o.id); try { sessionStorage.setItem("el_tk", JSON.stringify([...TK.seen].slice(-100))); } catch(e) {}
  TK.on = true; TK.last = Date.now();
  if (o.sound === "thunder") thunder(o.strength || .7); else if (o.sound !== "none") bloom();
  const el = $("feature"); el.classList.add("takeover"); document.body.classList.add("takeoverOn");
  showFeature(`<small class="k">${esc(o.kind || "Live event")}</small>${o.html}${o.url ? more([["Open the event record", o.url]]) : ""}`, o.secs || 40);
  setTimeout(() => { el.classList.remove("takeover"); document.body.classList.remove("takeoverOn"); TK.on = false; }, (o.secs || 40) * 1000 + 1700);
  mark(o.kind || "Live event", o.title || "", o.id);
  return true;
}

/* ============================================================
   PINNED EVENT: while a real event is on, a one-line strip under the station title keeps it on screen after its
   takeover card has gone: what it is, its live value and the source. It stays for o.hold hours from the event's
   time (the same hold the stream's YouTube title uses, content/earthlight_content/daemon.py HOLD_HOURS), and
   o.live() can refresh the value every 2 minutes (a storm's wind, the K-index). A bigger later event replaces it.
   ============================================================ */
const PIN = { o:null, timer:null };
function pinEvent(o){
  const at = +(o.at || Date.now()), until = at + o.hold * 3600e3;
  if (Date.now() > until) return;
  if (PIN.o && PIN.o.id !== o.id && Date.now() < PIN.o.until && (PIN.o.rank || 0) > (o.rank || 0)) return;
  PIN.o = { id:o.id, kind:o.kind || "Live event", title:o.title || "", at, until, live:o.live, rank:o.rank || 0, url:o.url || "" };
  let el = $("pin"); if (!el) { el = document.createElement("div"); el.id = "pin"; el.className = "ui"; el.setAttribute("aria-live", "polite"); const s = $("stage") || document.body; s.appendChild(el); }
  const draw = () => {
    const p = PIN.o; if (!p || Date.now() > p.until) { el.classList.remove("on"); document.body.classList.remove("pinOn"); clearInterval(PIN.timer); PIN.o = null; return; }
    const [what, src] = p.kind.split(" · ");
    el.innerHTML = `<b>Live event</b><span class="t">${esc(p.title)}</span><span class="s">${esc(what)}${src ? " · " + esc(src) : ""} · since ${fmtTime(new Date(p.at), "UTC")} UTC</span>`;
    if (!STREAM) { if (p.url) { el.dataset.more = p.url; el.dataset.moreLabel = "Open the event record"; } else { delete el.dataset.more; delete el.dataset.moreLabel; } }
    el.classList.add("on"); document.body.classList.add("pinOn");
  };
  const refresh = async () => { const p = PIN.o; if (p && p.live) { try { const t = await p.live(); if (t && PIN.o === p) p.title = t; } catch(e) {} } draw(); };
  clearInterval(PIN.timer); draw(); PIN.timer = setInterval(refresh, 120000);
  if (STREAM) try { console.log("EL_PIN " + JSON.stringify({ at: new Date().toISOString(), station: CFG.id, id:o.id, kind:PIN.o.kind, title:PIN.o.title, until: new Date(until).toISOString() })); } catch(e) {}
}

/* ============================================================
   THUMBNAIL NUMBER: in ?stream, every 5 minutes the page prints the one live number that best describes it right
   now (CFG.stat → { big:"17,150 mph", label:"Space Station speed now" }), as an EL_STAT line in Chrome's log.
   The stream server puts it on the YouTube thumbnail (content/earthlight_content/daemon.py), so the number
   on the thumbnail is the same one the page showed. (During an event the stream's event thumbnail is used instead.)
   ============================================================ */
async function statTick(){
  let s = null;
  try { s = CFG.stat ? await CFG.stat(api) : null; } catch(e) { s = null; }
  if (s && s.big) try { console.log("EL_STAT " + JSON.stringify({ at: new Date().toISOString(), station: CFG.id, big: String(s.big), label: String(s.label || "") })); } catch(e) {}
}

/* ============================================================
   CLIP LOG: every takeover and station moment is saved with its time (UTC), in this browser, so Shorts can be
   cut from the stream recording later. Open any station with ?clips in the browser that runs the stream to see
   and copy the list. (A web page can't record its own screen without asking, so this logs times rather than video.)
   ============================================================ */
function mark(kind, title, id){
  const m = { at: new Date().toISOString(), station: CFG.id, kind, title, id: id || "" };
  try { const k = "el_clips", list = JSON.parse(localStorage.getItem(k) || "[]");
    list.push(m); localStorage.setItem(k, JSON.stringify(list.slice(-300))); } catch(e) {}
  // In ?stream the stream server reads this line from Chrome's log to cut clips and Shorts and to retitle the stream
  // (content/ in the repo). One line per moment; nothing is sent anywhere from the page.
  if (STREAM) try { console.log("EL_MARK " + JSON.stringify(m)); } catch(e) {}
}
function clipList(){
  let list = []; try { list = JSON.parse(localStorage.getItem("el_clips") || "[]"); } catch(e) {}
  const d = document.createElement("div"); d.id = "clips";
  const txt = list.map(c => `${c.at.replace("T", " ").slice(0, 19)} UTC · ${c.station} · ${c.kind}${c.title ? " · " + c.title : ""}`).reverse().join("\n");
  d.innerHTML = `<div class="top"><b>Moments to clip · ${list.length}</b><button type="button">Close</button></div><textarea readonly></textarea><p>Saved in this browser only. Times are UTC: match them to the stream recording.</p>`;
  d.querySelector("textarea").value = txt || "Nothing logged yet."; d.querySelector("button").onclick = () => d.remove();
  document.body.appendChild(d);
}

/* ============================================================
   MUSIC FOLLOWS THE DATA: CFG.mood() → { level: 0..1, label } every 5 minutes.
   Higher levels give a brighter filter, a quicker pulse and a darker mode at the top end; the key moves with it.
   ============================================================ */
function musicLabel(){ if (CFG.records) return; if (P.keyName) $("musicLine").textContent = "Ambient music generated live · " + (P.style ? P.style.label + " · " : "") + "key of " + P.keyName + (M.mood && M.mood.label ? " · follows " + M.mood.label : ""); }
async function moodTick(){
  try { const m = await CFG.mood(api); if (m && isFinite(m.level)) { M.mood = { level: Math.max(0, Math.min(1, m.level)), label: m.label || "" }; musicLabel(); } } catch(e) {}
}

/* ============================================================
   COUNTDOWNS: CFG.countdowns() → [{ label, at: Date }] of real upcoming events; shown as a rotating panel.
   ============================================================ */
function untilText(ms){ const m = Math.round(ms / 60000); if (m < 1) return "now"; if (m < 60) return `in ${m} min`;
  const h = Math.floor(m / 60), d = Math.floor(h / 24); return d >= 2 ? `in ${d} days` : d === 1 ? `in 1 day ${h - 24} h` : `in ${h} h ${m % 60} min`; }
async function countdownPanel(){
  const now = Date.now(), list = ((await CFG.countdowns(api)) || []).filter(x => x && x.at && x.at.getTime() > now).sort((a, b) => a.at - b.at).slice(0, 3);
  if (!list.length) return null;
  const day = d => d.toLocaleDateString("en-US", { weekday:"short", month:"short", day:"numeric", timeZone: TZ });
  return `<small class="k">Coming up</small><h3>${esc(list[0].label)} · ${untilText(list[0].at - now)}</h3>` +
    `<p>${day(list[0].at)}${list[0].dateOnly ? "" : `, ${list[0].approx ? "about " : ""}${fmtTime(list[0].at)} ${tzAbbr()}`}</p>` +
    `<table>${list.slice(1).map(x => `<tr><td>${esc(x.label)}</td><td>${day(x.at)}${x.dateOnly ? "" : `, ${x.approx ? "about " : ""}${fmtTime(x.at)} ${tzAbbr()}`}</td></tr>`).join("")}</table>` +
    `<div class="src">${esc(list[0].src || "Computed in this page")}</div>`;
}

/* ============================================================
   AUTO-UPDATE: reload in ?stream mode when a new version is deployed
   (checks this page and the shared engine files)
   ============================================================ */
const UPD = { base:null, pending:null };
function freshReload(){ const u = new URL(location.href); u.searchParams.set("r", Date.now().toString(36)); location.replace(u.href); }   // a new URL, so the browser can't hand back its cached copy of the old page (Pages caches 10 min)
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
    if (STREAM) { if (M.ctx && M.on) M.master.gain.setTargetAtTime(0, M.ctx.currentTime, .5); setTimeout(freshReload, 2500); }
    else { const h = $("hint"); h.textContent = "A new version of this station is ready. Tap to refresh."; h.style.display = "block"; h.onclick = () => location.reload(); }
  } catch(e) {}
}

/* ============================================================
   PAGE: build the shared layout
   ============================================================ */
const STATIONS = [["Home","/"],["Space Station","/iss/"],["Night","/night/"],["Abyss","/abyss/"],["Weather","/storm/"],["Space","/sun/"],["Earth Watch","/pulse/"],["Launch & Sky","/sky/"],["Wild","/wild/"],["Aurora","/aurora/"],["Moon","/moon/"],["Mars","/mars/"],["Volcano","/volcano/"],["Train","/train/"],["Ship","/ship/"],["Motivation","/motivation/"],["Sunrise","/sunrise/"],["Deep Space","/deepspace/"],["Christmas","/christmas/"],["New Year","/newyear/"],["Wildfire","/wildfire/"],["Rivers","/rivers/"],["Ice","/ice/"],["Snow","/snow/"],["Planets","/solarsystem/"],["Atlas","/atlas/"],["History","/history/"],["Spanish","/spanish/"],["Air","/air/"],["Launch","/launch/"],["Floods","/floods/"],["Hurricanes","/hurricanes/"],["Tornadoes","/tornadoes/"],["Vintage","/vintage/"]];   // the 7 on-air stations first
function layout(){
  const progOpts = Object.entries(CFG.programs).map(([k,p]) => `<option value="${k}">${esc(p.name)}</option>`).join("");
  const here = location.pathname.replace(/index\.html$/,"");
  const nav = STATIONS.map(([n,u]) => `<a href="..${u === "/" ? "/" : u}"${here.endsWith(u) && u !== "/" ? ' class="here"' : ""}>${n}</a>`).join("");
  document.body.insertAdjacentHTML("afterbegin", `
<div id="wrap"><div id="stage">
  <canvas id="stars" width="1920" height="1080"></canvas>
  <div class="bg bgimg" id="bgImg"></div>
  <div class="bg bgimg" id="bgImg2"></div>
  <canvas class="bg" id="dv" width="1920" height="1080"></canvas>
  <canvas id="vfill" width="48" height="27"></canvas>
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
  <footer id="credit" class="ui"><span id="footage"></span><span class="kofi">Support Earthlight Radio: ko-fi.com/earthlightradio</span><span id="rights">${esc(CFG.footer)} · music, data graphics and design © 2026 Earthlight Radio</span></footer>
  <div id="ctrl">
    <button id="bSound" title="Sound on/off (M)">Sound</button>
    <input id="vol" type="range" min="0" max="1" step="0.01" value="${M.vol}" title="Volume">
    <button id="bNext" title="Next piece (N)">Next piece</button>
    <button id="bView" title="Next clip (V)">Next clip</button>
    <button id="bClip" title="Hear the clip's own sound instead of the music (C)">Clip sound</button>
    <select id="selProg" title="Program"><option value="auto">Auto schedule</option>${progOpts}</select>
    <button id="bClean" title="Hide overlays (I)">Hide info</button>
    <button id="bFull" title="Full screen (F)">Full screen</button>
    <a id="bYT" href="https://www.youtube.com/@EarthlightRadio/streams" target="_blank" rel="noopener" title="Watch Earthlight Radio's live streams on YouTube">Watch live on YouTube</a>
  </div>
</div></div>
  <div id="gate">
    <div class="logo"><span class="orb"></span><span>EARTHLIGHT</span><b>${esc(CFG.name)}</b></div>
    ${(CFG.gateLines || [CFG.gateText]).map(t => `<p>${esc(t)}</p>`).join("")}
    <button id="tune">Start</button>
    <p class="ytgo"><a href="https://www.youtube.com/@EarthlightRadio/streams" target="_blank" rel="noopener">or watch Earthlight Radio live on YouTube</a></p>
    <nav>${nav}</nav>
  </div>
  <div id="hint">Click anywhere to turn the sound on</div>`);
  if (CFG.orb) { document.documentElement.style.setProperty("--orb1", CFG.orb[0]); document.documentElement.style.setProperty("--orb2", CFG.orb[1]); }
  if (CFG.accent) { document.documentElement.style.setProperty("--glow", CFG.accent); }
  if (CFG.flip) document.body.classList.add("flip");     // mirrored layout: data cards on the right, chart on the left
  document.body.dataset.station = CFG.id || "";
  V.els = [$("vA"), $("vB")];
  V.els.forEach(el => el.addEventListener("ended", () => { if (!el.loop && el.classList.contains("on")) nextView(); }));
  V.els.forEach(el => el.addEventListener("loadedmetadata", () => wholeFrame(el)));
  addEventListener("resize", () => setTimeout(() => V.els.forEach(wholeFrame), 350));
  fillLoop();
}

/* Whole frame: when the stage's shape differs from a clip's (a phone held upright, a 4:3 film), show the whole clip
   instead of a wide crop, so text in it is never cut off, over a soft, dimmed fill made from the clip itself. */
function wholeFrame(el){
  const vw = el.videoWidth, vh = el.videoHeight, st = $("stage"); if (!vw || !vh || !st) return;
  const va = vw / vh, sa = st.offsetWidth / st.offsetHeight;
  el.classList.toggle("whole", 1 - Math.min(va / sa, sa / va) > .06);   // more than 6% of the frame would be cut
}
function fillLoop(){
  if (LITE) { document.body.classList.remove("vfill"); return; }   // ?stream: no background copy of the clip (whole clip on black)
  const c = $("vfill"), el = V.els.find(e => e.classList.contains("on") && e.classList.contains("whole"));
  document.body.classList.toggle("vfill", !!el);
  if (el && c && el.readyState >= 2) try { c.getContext("2d").drawImage(el, 0, 0, c.width, c.height); } catch(e) {}
  setTimeout(fillLoop, LITE ? 1000 : 200);
}

/* website only: swap the station music for the clip's own sound, and back (button "Clip sound", key C) */
const CS = { on:false };
function clipSound(on){
  CS.on = on; const cur = V.els[V.cur];
  V.els.forEach(v => { v.muted = !(on && v === cur); v.volume = M.vol; });
  if (on) { if (M.on) { CS.music = true; soundOff(); } } else if (CS.music || !M.on) { CS.music = false; soundOn(); }
  $("bClip").textContent = on ? "Music" : "Clip sound"; $("bClip").title = on ? "Back to the station music (C)" : "Hear the clip's own sound instead of the music (C)";
}
function controls(){
  const start = () => { $("gate").classList.add("gone"); soundOn(); };
  $("tune").onclick = start;
  $("bSound").onclick = () => { if (CS.on) clipSound(false); else M.on ? soundOff() : soundOn(); };
  $("vol").oninput = e => { M.vol = +e.target.value; if (M.on && M.ctx) M.master.gain.setTargetAtTime(M.vol*.8, M.ctx.currentTime, .3); };
  $("bNext").onclick = () => newPiece();
  $("bView").onclick = () => nextView();
  $("bClip").onclick = () => clipSound(!CS.on);
  if (STREAM) $("bClip").remove();   // streams carry the station music only (clip audio isn't cleared for broadcast)
  $("selProg").onchange = e => { progOverride = e.target.value; newPiece(); };
  $("bClean").onclick = () => document.body.classList.toggle("clean");
  $("bFull").onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(()=>{});
  addEventListener("keydown", e => {
    const k = e.key.toLowerCase();
    if (k === "n") newPiece(); else if (k === "v") nextView(); else if (k === "c" && !STREAM) clipSound(!CS.on); else if (k === "i") document.body.classList.toggle("clean");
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
function nextPhase(target, from){ // next time the Moon-Sun elongation reaches target degrees (0 new, 90 first quarter, 180 full), to about 10 minutes
  const norm = x => ((x % 360) + 360) % 360, gap = t => norm(moonPhase(new Date(t)).el - target);
  let t = (from || new Date()).getTime(), prev = gap(t);
  for (let h = 1; h < 24*31; h++) { const e = gap(t + h*36e5);
    if (e < prev && e < 20 && prev > 340) { let a = t + (h-1)*36e5, b = t + h*36e5;   // the crossing is in this hour: halve it down
      for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (gap(m) > 180) a = m; else b = m; } return new Date(b); }
    prev = e; }
  return null;
}
function nextSeason(from){ // next equinox or solstice: the Sun's ecliptic longitude reaching a multiple of 90° (low precision, within about 15 minutes)
  const R = Math.PI/180, lon = t => { const n = t/864e5 + 2440587.5 - 2451545, g = 357.528 + .9856003*n; return (((280.46 + .9856474*n + 1.915*Math.sin(g*R) + .02*Math.sin(2*g*R)) % 360) + 360) % 360; };
  const names = ["March equinox", "June solstice", "September equinox", "December solstice"];
  let t = (from || new Date()).getTime(); const q = Math.floor(lon(t) / 90), target = ((q + 1) % 4) * 90;
  const gap = x => (((lon(x) - target) % 360) + 360) % 360;   // near 360 before the moment, near 0 after
  let a = t, b = t + 100 * 864e5; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (gap(m) > 180) a = m; else b = m; }
  return { name: names[(q + 1) % 4], at: new Date(b) };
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

/* ---------- automatic newsreel roll: for stations without their own CFG.ticker, each live card (panel) becomes one line:
   its label as the tag, its headline and first two rows as the text. Same words as the cards, so nothing new is invented. ---------- */
async function autoTicker(){
  const out = [], seen = new Set(), clean = x => String(x || "").replace(/\s+/g, " ").trim();
  const fns = [...(CFG.panels || []).filter(f => f !== listeningPanel && f !== countdownPanel), ...(CFG.below ? [CFG.below] : [])];
  for (const f of fns) { let h = null; try { h = await f(api); } catch(e) {} if (!h || /\bNaN\b|undefined|Invalid Date/.test(h.replace(/<[^>]*>/g, " "))) continue;
    const d = document.createElement("div"); d.innerHTML = h;
    const k = clean((d.querySelector("small.k") || {}).textContent).split(" · ")[0], head = clean((d.querySelector("h3") || {}).textContent);
    if (!head || seen.has(head)) continue; seen.add(head);
    const rows = [...d.querySelectorAll(".rows > div, tr")].slice(0, 2).map(r => clean([...r.children].map(c => c.textContent).join(" "))).filter(Boolean);
    let t = [head, ...rows].join(" · "); if (t.length > 160) t = t.slice(0, 157).replace(/\s\S*$/, "") + "…";
    out.push({ k, t }); }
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
function startPanels(){ document.body.classList.add("panels"); setTimeout(showPanel, 1500); setInterval(showPanel, Math.min(CFG.panelEvery || 12, 12) * 1000); }   // 12 s at most: Peter found 20+ s too slow

/* ============================================================
   START
   ============================================================ */
const ENGINE_SRC = document.currentScript && document.currentScript.src || "";
const ENGINE_DIR = ENGINE_SRC.replace(/[?#].*$/, "").replace(/[^/]*$/, ""), ENGINE_Q = (ENGINE_SRC.match(/\?[^#]*/) || [""])[0];
function vsafe(){   // vertical-safe: one slim line of station + time top centre, so YouTube's vertical crop keeps it
  document.body.classList.add("vsafe");
  const vl = document.createElement("div"); vl.className = "vLine"; document.body.appendChild(vl);
  const name = "Earthlight " + String(CFG.name || "").toLowerCase().replace(/(^|\s)\w/g, c => c.toUpperCase());
  const tick = () => { const d = new Date(); vl.innerHTML = `${esc(name)} · <b>${d.toISOString().slice(11, 16)}</b> UTC · ${esc(fmtTime(d))} ${esc(tzAbbr())}`; };
  tick(); setInterval(tick, 1000);
}
async function start(cfg){
  CFG = cfg;
  { const sw = document.createElement("script"); sw.src = ENGINE_DIR + "swipe.js" + ENGINE_Q; document.head.appendChild(sw); }
  { const st = document.createElement("script"); st.src = ENGINE_DIR + "stations.js" + ENGINE_Q; document.head.appendChild(st); }
  { const mz = document.createElement("script"); mz.src = ENGINE_DIR + "mapzoom.js" + ENGINE_Q; document.head.appendChild(mz); }
  if (!window.LIVECAMS) { const lc = document.createElement("script"); lc.src = ENGINE_DIR + "livecams.js" + ENGINE_Q; document.head.appendChild(lc); }   // newest webcam, buoy and satellite pictures; live YouTube video on the website only
  if (!CFG.ticker && !CFG.noAutoTicker && (CFG.panels && CFG.panels.length || CFG.below)) CFG.ticker = autoTicker;   // every station gets the bottom roll: its own live cards, one line each
  if (!CFG.tickerLabel) CFG.tickerLabel = String(CFG.name || "Live").toLowerCase().replace(/(^|\s)\w/g, c => c.toUpperCase()) + " now";
  if (CFG.ticker && !Q.has("noticker")) { const tk = document.createElement("script"); tk.src = ENGINE_DIR + "ticker.js" + ENGINE_Q; document.head.appendChild(tk); }   // newsreel line of live facts along the bottom
  if (STREAM || Q.has("extras")) { const ex = document.createElement("script"); ex.src = ENGINE_DIR + "extras.js" + ENGINE_Q; document.head.appendChild(ex); }   // schedule, also-live strip, next line, picture-in-picture, event sounds
  if (MB.on) setInterval(mapBlockTick, 5000);
  if ((STREAM || Q.has("voice")) && !Q.has("novoice")) { const vo = document.createElement("script"); vo.src = ENGINE_DIR + "voice.js" + ENGINE_Q; document.head.appendChild(vo); }   // the spoken update at the top of each hour
  layout(); fit(); controls(); buildMeter(); stars();
  if (Q.has("review")) { const rv = document.createElement("script"); rv.src = ENGINE_DIR + "review.js" + ENGINE_Q; document.head.appendChild(rv); }   // preview only (website, ?review): source chip and labeled fallback frame
  if ((STREAM && !Q.has("novsafe")) || Q.has("vsafe")) vsafe();
  tickClock(); setInterval(tickClock, 1000);
  P.key = currentProgramKey(); const pr = CFG.programs[P.key];
  $("block").textContent = CFG.records ? "" : pr.name + " schedule";
  if (CFG.records) { document.body.classList.add("records"); $("pieceTitle").textContent = "Recordings"; recLoad(); }
  setVideoBrightness(pr.video);
  document.body.classList.toggle("dim", !!pr.dim);
  setInterval(scheduler, 250);
  if (CFG.countdowns) { CFG.panels = CFG.panels || []; CFG.panels.push(countdownPanel); }
  startChat();
  if (CFG.mood) { moodTick(); setTimeout(moodTick, 25000); setInterval(moodTick, 5 * 60 * 1000); }   // again once the station's data has loaded
  if (Q.has("clips")) setTimeout(clipList, 500);
  if (STREAM) { setTimeout(statTick, 60000); setInterval(statTick, 5 * 60 * 1000); }
  { const sl = document.createElement("script"); sl.src = ENGINE_DIR + "sleep.js" + ENGINE_Q; document.head.appendChild(sl); }
  if (!STREAM) { const mo = document.createElement("script"); mo.src = ENGINE_DIR + "more.js" + ENGINE_Q; document.head.appendChild(mo); }   // tap a card for its full text and source links (website only)
  if (!$("stars").classList.contains("on")) $("stars").classList.add("on");   // never a plain black screen while the first clip loads
  const cached = !Q.has("clips") && onAir(plLoad()); if (cached && cached.length) { V.list = cached; nextView(); }
  try { const fresh = onAir(await CFG.playlist()); if (fresh && fresh.length) { V.list = fresh; V.bag = []; plSave(fresh); } else if (!cached) V.list = []; } catch(e) { if (!cached) V.list = []; }
  if (CFG.boot) { try { await CFG.boot(api); } catch(e) { console.warn(e); } }
  if (CFG.below) { const ub = async () => { try { const h = await CFG.below(); const b = $("below"); if (h) { b.innerHTML = h; b.classList.add("on"); } else b.classList.remove("on"); } catch(e) {} };
    setTimeout(ub, 3000); setInterval(ub, (CFG.belowEvery || 60) * 1000); }
  if (CFG.panels && CFG.panels.length) startPanels();
  if (CFG.sideHTML) setInterval(() => document.body.classList.toggle("altSide"), 20000);   // phones: the live card and the data panel take turns at the bottom
  setTimeout(rotateFeature, CFG.firstCard || 50000); setInterval(rotateFeature, (CFG.cardEvery || 180) * 1000);
  if (location.protocol.startsWith("http")) { checkUpdate(); setInterval(checkUpdate, 5*60*1000); }
  if (!(cached && cached.length)) nextView();
  if (STREAM) {
    $("gate").classList.add("gone"); soundOn();
    setTimeout(() => { if (M.ctx && M.ctx.state !== "running") $("hint").style.display="block"; }, 1500);
    addEventListener("click", () => { if (M.ctx) M.ctx.resume(); $("hint").style.display="none"; }, { once:true });
  }
}

window.EL_showPanel = () => showPanel();
window.EL_startPanels = () => { if (!document.body.classList.contains("panels") && CFG.panels && CFG.panels.length) startPanels(); };
const api = { start, Q, STREAM, LITE, TZ, $, rand, pick, esc, fmtTime, getJSON, texture, thunder, ping, showFeature, nextView, V, M, P,
  takeover, pinEvent, mark, drawPins, land, mapProj, drawLand, mapTitle, mapLabel, untilText, get pins(){ return CHAT.pins; },
  more, sunTimes, moonPhase, phaseName, nextPhase, nextSeason, worldMap, commonsCategory, setVideoBrightness, get cfg(){ return CFG; } };
return api;
})();
