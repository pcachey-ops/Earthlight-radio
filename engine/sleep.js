/* Earthlight: sleep timer and sleep mode, for people who fall asleep to a station.
   A "Sleep" button in the control bar opens a menu:
     - a timer (15 to 120 minutes): sleep mode now, then the music fades out over the last 10 minutes
       (or the last half, for short timers) and the screen goes black; at the end the music and the footage stop;
     - sleep mode with no timer: the screen dims, the cards hide and the music plays at 60%.
   Tap anywhere (or press any key) to wake. Never in ?stream (OBS / the stream server) or on the home page.
   Station pages on the engine use EL.M; the Space Station page sets window.EL_SLEEP_AUDIO to its own music object. */
(function(){
  "use strict";
  const Q = new URLSearchParams(location.search);
  if (Q.has("stream") || document.getElementById("homeGrid") || window.EL_SLEEP_LOADED) return;
  window.EL_SLEEP_LOADED = true;
  const $ = id => document.getElementById(id);
  const audio = () => window.EL_SLEEP_AUDIO || (window.EL && window.EL.M) || null;
  const S = { on:false, end:0, fadeFrom:0, k:1, dim:0, timer:null, ended:false };

  const css = document.createElement("style");
  css.textContent = `
#sleepDim{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:50;transition:opacity 4s linear}
body.sleepMode #sleepDim{pointer-events:auto;cursor:pointer}
body.sleepMode .ui,body.sleepMode .card,body.sleepMode #ctrl,body.sleepMode #chatBtn,body.sleepMode #stationsBtn,body.sleepMode #fsBtn,
body.sleepMode #showCards,body.sleepMode #pin,body.sleepMode #watchBtn,body.sleepMode #cardsBack,body.sleepMode .swipeHint,body.sleepMode #chat{opacity:0!important;pointer-events:none!important;transition:opacity 2s}
#sleepChip{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:51;display:none;
  font:500 15px/1.3 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:rgba(220,228,245,.55);background:rgba(10,14,24,.5);
  border:1px solid rgba(255,255,255,.08);border-radius:999px;padding:9px 16px;cursor:pointer;white-space:nowrap}
body.sleepMode #sleepChip{display:block}
#sleepMenu{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:62;display:none;width:min(420px,calc(100vw - 32px));
  font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff;background:rgba(6,10,20,.96);
  border:1px solid rgba(255,255,255,.14);border-radius:22px;padding:22px 22px 18px;box-shadow:0 20px 60px rgba(0,0,0,.6)}
#sleepMenu.on{display:block}
#sleepMenu h2{font-size:22px;font-weight:600;margin:0 0 6px}
#sleepMenu p{font-size:15px;line-height:1.4;color:rgba(220,228,245,.7);margin:0 0 14px}
#sleepMenu .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px}
#sleepMenu button{font:600 16px/1 inherit;font-family:inherit;color:#eef3ff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);
  border-radius:14px;padding:14px 8px;cursor:pointer}
#sleepMenu button:hover,#sleepMenu button:focus-visible{background:rgba(255,255,255,.16)}
#sleepMenu .wide{width:100%;margin-top:8px}
#sleepMenu .row{display:flex;gap:8px}
#sleepMenu .row button{flex:1;background:none}
#bSleep{white-space:nowrap}`;
  document.head.appendChild(css);

  function build(){
    if ($("sleepMenu")) return;
    const dim = document.createElement("div"); dim.id = "sleepDim"; document.body.appendChild(dim);
    const chip = document.createElement("div"); chip.id = "sleepChip"; chip.setAttribute("role", "button"); document.body.appendChild(chip);
    const menu = document.createElement("div"); menu.id = "sleepMenu"; menu.setAttribute("role", "dialog"); menu.setAttribute("aria-label", "Sleep timer");
    menu.innerHTML = `<h2>Sleep timer</h2><p>The screen dims and the cards hide. The music fades out over the last 10 minutes, then the music and the footage stop.</p>
      <div class="grid">${[15, 30, 45, 60, 90, 120].map(m => `<button type="button" data-min="${m}">${m < 60 ? m + " min" : m / 60 + (m === 60 ? " hour" : " hours")}</button>`).join("")}</div>
      <button type="button" class="wide" data-min="0">Sleep mode, no timer</button>
      <div class="row"><button type="button" class="wide" data-off>Timer off</button><button type="button" class="wide" data-close>Close</button></div>`;
    document.body.appendChild(menu);
    menu.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; e.stopPropagation();
      if (b.hasAttribute("data-close")) return menu.classList.remove("on");
      if (b.hasAttribute("data-off")) { wake(); return menu.classList.remove("on"); }
      menu.classList.remove("on"); sleep(+b.dataset.min); });
    const wakeEv = e => { if (!S.on) return; e.preventDefault(); e.stopPropagation(); wake(); };
    dim.addEventListener("click", wakeEv); chip.addEventListener("click", wakeEv);
    addEventListener("keydown", e => { if (S.on && !e.metaKey && !e.ctrlKey) { e.stopPropagation(); wake(); } }, true);
    // the Sleep button sits in the control bar, before Full screen
    const ctrl = $("ctrl"); if (ctrl && !$("bSleep")) { const b = document.createElement("button"); b.id = "bSleep"; b.type = "button"; b.title = "Sleep timer";
      b.textContent = "Sleep"; b.onclick = e => { e.stopPropagation(); menu.classList.toggle("on"); }; ctrl.insertBefore(b, $("bFull") || null); }
  }
  function setGain(k){ const M = audio(); if (!M || !M.ctx || !M.master || !M.on) return;
    M.master.gain.setTargetAtTime((M.vol == null ? .8 : M.vol) * .8 * k, M.ctx.currentTime, 1.2); }
  function fmt(ms){ const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; }
  function tick(){
    if (!S.on) return;
    const now = Date.now(), chip = $("sleepChip"), dim = $("sleepDim");
    if (!S.end) { S.k = .6; S.dim = .55; chip.textContent = "Sleep mode · tap to wake"; }
    else if (now >= S.end) { if (!S.ended) end(); return; }
    else { const left = S.end - now, f = now < S.fadeFrom ? 0 : (now - S.fadeFrom) / (S.end - S.fadeFrom);
      S.k = .6 * (1 - f); S.dim = .55 + .44 * f; chip.textContent = `Sleep timer · ${fmt(left)} left${f > 0 ? " · music fading" : ""} · tap to wake`; }
    dim.style.opacity = S.dim.toFixed(3); setGain(S.k);
  }
  function sleep(min){
    build(); S.on = true; S.ended = false; $("sleepMenu").classList.remove("on");
    S.end = min ? Date.now() + min * 60000 : 0;
    S.fadeFrom = min ? S.end - Math.min(10, min / 2) * 60000 : 0;
    document.body.classList.add("sleepMode");
    clearInterval(S.timer); S.timer = setInterval(tick, 2000); tick();
  }
  function end(){
    S.ended = true; const M = audio();
    $("sleepDim").style.opacity = "1"; $("sleepChip").textContent = "Sleep timer ended · tap to wake";
    if (M && M.ctx && M.master) { M.master.gain.setTargetAtTime(0, M.ctx.currentTime, .5); setTimeout(() => { try { if (S.ended) M.ctx.suspend(); } catch(e) {} }, 3000); }
    S.paused = [...document.querySelectorAll("video,audio")].filter(v => !v.paused);
    S.paused.forEach(v => { try { v.pause(); } catch(e) {} });
  }
  function wake(){
    if (!S.on) return; const wasEnded = S.ended;
    S.on = false; S.ended = false; clearInterval(S.timer);
    document.body.classList.remove("sleepMode"); const d = $("sleepDim"); if (d) d.style.opacity = "0";
    const M = audio();
    if (M && M.ctx) { try { M.ctx.resume(); } catch(e) {} setGain(1); }
    if (wasEnded) (S.paused || []).forEach(v => v.play().catch(() => {}));
    S.paused = [];
  }
  window.EL_SLEEP = { sleep, wake, get state(){ return { on:S.on, end:S.end, ended:S.ended }; } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
  // ?sleep=30 starts a 30-minute timer (for a bookmark or the home-screen app), after the Start button
  const auto = +Q.get("sleep");
  if (auto > 0) { const go = () => { const g = $("gate"); if (g && !g.classList.contains("gone")) return setTimeout(go, 1000); sleep(Math.min(480, auto)); }; setTimeout(go, 1500); }
})();
