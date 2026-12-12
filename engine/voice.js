/* Earthlight hourly spoken update.
   At the top of every hour (UTC :00, a few seconds in) the station reads a short update built only from its own live
   data: the time, the station's name, and two or three facts from the cards and the bottom roll. Music is turned down
   underneath, and the words are shown on screen while they are read, marked as read by a synthetic voice.

   Voice, in order:
     1. the stream computer's local Piper voice service (cloud/tts.py, http://127.0.0.1:5005; ?tts=URL to change it),
        played inside the page so the stream's sound capture records it with the music;
     2. else the browser's own speech (fine for a viewer's tab; not recorded by OBS);
     3. else the words alone.
   Text: the station's CFG.voice() (window.EL_VOICE on the Space Station page), or else the first lines of its bottom roll.
   ?voice previews (?voice=now reads one at once), ?novoice turns it off. */
(function(){
"use strict";
const Q = new URLSearchParams(location.search), STREAM = Q.has("stream");
if (Q.has("novoice") || window.EL_voice) return;
const TTS = (Q.get("tts") || "http://127.0.0.1:5005").replace(/\/$/, "");
const VO = { busy: false, last: -1, ttsOK: null };
const ENG = () => window.EL && window.EL.cfg ? window.EL : null;

/* ---------- the words ---------- */
const tzName = () => { const n = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", timeZoneName: "long" }).formatToParts(new Date()).find(p => p.type === "timeZoneName");
  return n && /Daylight/.test(n.value) ? "Eastern Daylight Time" : "Eastern Time"; };
function hourWords(at){ const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(at);
  const h = +p.find(x => x.type === "hour").value, m = +p.find(x => x.type === "minute").value, ap = p.find(x => x.type === "dayPeriod").value.toUpperCase();
  if (m === 0) return h === 12 && ap === "PM" ? "noon" : h === 12 ? "midnight" : `${h} ${ap}`;
  return `${h}:${String(m).padStart(2, "0")} ${ap}`; }
function stationName(){ const e = ENG(); const n = e ? e.cfg.name : (window.EL_STATION_NAME || "Space Station");
  return String(n || "").toLowerCase().replace(/(^|\s)\w/g, c => c.toUpperCase()).replace(/\bIss\b/, "ISS"); }
async function rollLines(n){   // the bottom roll's live lines: { k, t }
  const e = ENG(), src = e && e.cfg.ticker ? [e.cfg.ticker] : [];
  if (!src.length && window.EL_ticker && window.EL_ticker.sources) src.push(...window.EL_ticker.sources);
  const out = []; for (const f of src) { try { out.push(...((await f(e)) || [])); } catch(x) {} }
  return out.filter(x => x && x.t).slice(0, n); }
async function sentences(){
  const e = ENG(); let body = null;
  try { body = e && e.cfg.voice ? await e.cfg.voice(e) : window.EL_VOICE ? await window.EL_VOICE() : null; } catch(x) {}
  if (!body || !body.length) body = (await rollLines(3)).map(x => `${String(x.k || "").split("·")[0].trim()}: ${String(x.t).replace(/<[^>]+>/g, "")}.`);
  body = (body || []).filter(Boolean).slice(0, 4);
  if (!body.length) return null;
  return [`It's ${hourWords(new Date())}, ${tzName()}. This is Earthlight ${stationName()}.`, ...body];
}
/* how a line is read: units and symbols as words (the screen keeps the symbols) */
function speakable(t){
  return String(t)
    .replace(/<[^>]+>/g, "").replace(/\s*·\s*/g, ", ").replace(/\s+—\s+/g, ", ")
    .replace(/\bM(\d+(?:\.\d)?)\b/g, "magnitude $1").replace(/\bKp\b/g, "K P").replace(/\bISS\b/g, "I S S").replace(/\bNOAA\b/g, "Noah").replace(/\bUSGS\b/g, "U S G S")
    .replace(/(\d)\s*km\/h\b/g, "$1 kilometers per hour").replace(/(\d)\s*km\/s\b/g, "$1 kilometers per second").replace(/(\d)\s*mph\b/g, "$1 miles per hour")
    .replace(/\b([NSEW]{1,3})(?= of )/g, d => d.split("").map(c => ({ N:"north", S:"south", E:"east", W:"west" })[c]).join(d.length === 3 ? "-" : "").replace(/^(\w+)-(\w+)-(\w+)$/, "$1-$2$3"))
    .replace(/(\d)\s*km\b/g, "$1 kilometers").replace(/(\d)\s*mi\b/g, "$1 miles").replace(/(\d)\s*AU\b/g, "$1 astronomical units")
    .replace(/(\d)\s*°\s*F\b/g, "$1 degrees Fahrenheit").replace(/(\d)\s*°\s*C\b/g, "$1 degrees Celsius").replace(/(\d)\s*°/g, "$1 degrees")
    .replace(/(\d)\s*%/g, "$1 percent").replace(/\b1 h\b/g, "1 hour").replace(/(\d) h\b/g, "$1 hours").replace(/\b1 min\b/g, "1 minute").replace(/(\d) min\b/g, "$1 minutes").replace(/\bUTC\b/g, "U T C").replace(/\s*\/\s*/g, " per ").replace(/&/g, " and ").replace(/\s+/g, " ").trim(); }

/* ---------- on screen ---------- */
function caption(lines){
  let el = document.getElementById("voiceCap");
  if (!el) { el = document.createElement("div"); el.id = "voiceCap"; document.body.appendChild(el);
    const st = document.createElement("style"); st.textContent = `#voiceCap{position:fixed;left:50%;top:22%;transform:translate(-50%,8px);width:min(1100px,86vw);z-index:60;opacity:0;transition:opacity 1.2s,transform 1.2s;pointer-events:none;
      background:rgba(6,10,18,.92);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:26px 34px 22px;color:#eef3ff;font:500 30px/1.38 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.45)}
      #voiceCap.on{opacity:1;transform:translate(-50%,0)} #voiceCap small{display:block;font:600 15px/1.2 -apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#9fb6da;margin-bottom:12px}
      #voiceCap p{margin:0 0 6px} #voiceCap p.now{color:#fff} #voiceCap p:not(.now){color:rgba(238,243,255,.62)} #voiceCap .src{font-size:15px;color:#8a9bb8;margin-top:12px;letter-spacing:.02em}
      body.vsafe #voiceCap{width:600px;font-size:26px;padding:22px 26px 18px} body.portrait #voiceCap{top:auto;bottom:22%;font-size:20px;padding:16px 20px} body.portrait #voiceCap small{font-size:12px}`; document.head.appendChild(st); }
  if (!lines) { el.classList.remove("on"); return null; }
  el.innerHTML = `<small>Top of the hour · live update</small>${lines.map((l, i) => `<p data-i="${i}">${l.replace(/[&<>]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;" }[c]))}</p>`).join("")}` +
    `<div class="src">Written from this station's live data · read by a synthetic voice${VO.ttsOK ? " (Piper, LibriTTS voice, CC BY 4.0)" : ""}</div>`;
  el.classList.add("on"); return el;
}
const hi = (el, i) => el && el.querySelectorAll("p").forEach(p => p.classList.toggle("now", +p.dataset.i === i));

/* ---------- sound ---------- */
function duck(on){
  if (window.EL_DUCK) { try { window.EL_DUCK(on); } catch(x) {} return; }
  const e = ENG(), M = e && e.M; if (!M || !M.ctx || !M.master || !M.on) return;
  M.master.gain.setTargetAtTime((M.vol || .8) * .8 * (on ? .28 : 1), M.ctx.currentTime, on ? .6 : 1.5);
}
async function ttsAudio(text){   // a WAV from the local voice service, or null
  if (VO.ttsOK === false && Math.random() > .1) return null;   // not there last time: ask again now and then
  try { const r = await fetch(`${TTS}/tts?text=${encodeURIComponent(text)}`, { cache: "no-store" });
    if (!r.ok) throw 0; const b = await r.blob(); if (b.size < 2000) throw 0; VO.ttsOK = true; return URL.createObjectURL(b); }
  catch(x) { VO.ttsOK = false; return null; } }
function playURL(url){ return new Promise(res => { const a = new Audio(url); a.volume = 1; a.onended = a.onerror = () => { URL.revokeObjectURL(url); res(); }; a.play().catch(() => res()); setTimeout(res, 60000); }); }
function browserSay(text){ return new Promise(res => { if (!("speechSynthesis" in window)) return res(false);
  const vs = speechSynthesis.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang)); if (!vs.length) return res(false);
  const v = vs.find(v => /Samantha|Ava|Allison|Google US English|Jenny|Aria/i.test(v.name)) || vs.find(v => /en-US/i.test(v.lang)) || vs[0];
  const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = .95; u.onend = u.onerror = () => res(true); speechSynthesis.speak(u); setTimeout(() => res(true), 60000); }); }

async function speak(){
  if (VO.busy) return; VO.busy = true;
  try {
    const lines = await sentences(); if (!lines) return;
    const parts = await Promise.all(lines.map(l => ttsAudio(speakable(l))));   // made before anything is shown, so the reading starts at once
    const el = caption(lines); duck(true); await new Promise(r => setTimeout(r, 1200));
    for (let i = 0; i < lines.length; i++) { hi(el, i);
      if (parts[i]) await playURL(parts[i]);
      else if (!(await browserSay(speakable(lines[i])))) await new Promise(r => setTimeout(r, 2200 + lines[i].length * 55));
      await new Promise(r => setTimeout(r, 350)); }
    await new Promise(r => setTimeout(r, 1500));
    try { console.log("EL_MARK " + JSON.stringify({ at: new Date().toISOString(), station: (ENG() && ENG().cfg.id) || "iss", kind: "Hourly update", title: lines.slice(1).join(" "), id: "voice-" + new Date().toISOString().slice(0, 13) })); } catch(x) {}
  } finally { caption(null); duck(false); VO.busy = false; }
}
function tick(){ const d = new Date(), h = Math.floor(d / 3600e3);
  if (d.getUTCMinutes() === 0 && d.getUTCSeconds() >= 8 && VO.last !== h) { VO.last = h; speak(); } }
window.EL_voice = { speak, sentences, speakable };
setInterval(tick, 2000);
if (Q.get("voice") === "now") setTimeout(speak, 12000);
})();
