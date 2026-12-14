/* Earthlight · outside-review upgrades, PREVIEW (website only, ?review). Streams never load this file until Peter approves.
   1. Source label: one clear chip at the start of the credit line that says what the picture is right now:
      RECORDED FOOTAGE · NOT LIVE, LIVE DATA, LIVE VIDEO or LATEST IMAGE. It reads the engine's own tag (liveTag) in #footage,
      or on the Space Station page the start of its footage line, so it never says more than the page already knows.
   2. Labeled fallback frame: until the first picture is on screen, and whenever a clip stalls with nothing else showing,
      a station card over the star field (station name, what it shows, UTC time) instead of a black or half-loaded frame. */
(function(){
"use strict";
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" })[c]);
const css = document.createElement("style"); css.textContent = `
#footage .srcChip{display:inline-flex;align-items:center;gap:8px;padding:3px 10px 2px;margin-right:10px;border-radius:4px;font-size:1.08em;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(4,8,16,.6);border:1px solid rgba(255,255,255,.3);vertical-align:1px;text-shadow:none}
#footage .srcChip i{width:.6em;height:.6em;border-radius:50%;background:#bbb;flex:none}
#footage .srcChip.rec{border-color:rgba(255,206,120,.6)} #footage .srcChip.rec i{background:#ffce78;border-radius:2px}
#footage .srcChip.data{border-color:rgba(110,180,255,.75)} #footage .srcChip.data i{background:#6eb4ff}
#footage .srcChip.live{border-color:rgba(255,80,80,.85);background:rgba(160,20,26,.55)} #footage .srcChip.live i{background:#fff;animation:elChip 2s ease-in-out infinite}
#footage .srcChip.new{border-color:rgba(255,140,120,.75)} #footage .srcChip.new i{background:#ff8c78}
@keyframes elChip{50%{opacity:.25}}
body.review #credit #footage{color:rgba(238,243,255,.8)}
#fallFrame{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;pointer-events:none;opacity:0;transition:opacity .6s}
#fallFrame.on{opacity:1}
#fallFrame .fc{text-align:center;padding:38px 60px;border-radius:14px;background:rgba(4,8,16,.62);border:1px solid rgba(160,190,255,.22);color:#eef3ff;max-width:1100px}
#fallFrame .fn{font-size:22px;letter-spacing:.42em;color:rgba(238,243,255,.75)}
#fallFrame .fs{font-size:46px;font-weight:700;letter-spacing:.12em;margin:10px 0 14px}
#fallFrame .fl{font-size:22px;color:rgba(238,243,255,.82);line-height:1.4}
#fallFrame .ft{margin-top:16px;font-size:18px;letter-spacing:.1em;color:rgba(185,212,255,.85)}`;
document.head.appendChild(css);

function kindOf(f){
  const tag = f.querySelector(".ftag"), t = (tag ? tag.textContent : "").trim().toUpperCase(), txt = f.textContent.trim();
  if (tag) { if (t === "RECORDED") return ["rec", "Recorded footage · not live"];
    if (t === "LIVE DATA") return ["data", "Live data"]; if (t === "LIVE") return ["live", "Live video"];
    if (/^LATEST/.test(t)) return ["new", t]; return null; }
  if (/^Live video/i.test(txt)) return ["live", "Live video"];      // Space Station page: no tag, the line says what it is
  if (/^Globe|^Map/i.test(txt)) return ["data", "Live data"];
  if (/^Image/i.test(txt)) return ["new", "Latest image"];
  if (/^Footage/i.test(txt)) return ["rec", "Recorded footage · not live"];
  return null;
}
let busy = false;
function updateChip(){   // the engine rewrites #footage for every picture; put the chip in front of the new line, in place of the small tag
  const f = $("footage"); if (!f || busy || (f.firstChild && f.firstChild.classList && f.firstChild.classList.contains("srcChip"))) return;
  busy = true;
  try { const k = kindOf(f); const old = f.querySelector(".ftag"); if (old) { old.remove(); if (f.firstChild && f.firstChild.nodeType === 3) f.firstChild.textContent = f.firstChild.textContent.replace(/^\s+/, ""); }
    if (k) { const c = document.createElement("b"); c.className = "srcChip " + k[0]; c.innerHTML = `<i></i>${esc(k[1])}`; f.insertBefore(c, f.firstChild); } }
  finally { busy = false; }
}

/* ---- fallback frame ---- */
let frame = null, seen = false, blankSince = 0;
function picture(){
  const b = document.body.classList;
  if (b.contains("globeOn") || b.contains("takeoverOn") || b.contains("ytOn")) return true;
  for (const v of document.querySelectorAll("#stage video.on")) if (v.readyState >= 2 && v.videoWidth) return true;
  for (const e of document.querySelectorAll("#stage #dv.on, #stage .bgimg.on, #stage canvas.on:not(#stars):not(#vfill), #stage img.on")) if (e.offsetWidth) return true;
  return false;
}
function stalled(){ const v = document.querySelector("#stage video.on"); return !!v && (v.readyState < 2 || !v.videoWidth); }
function tickFrame(){
  if (!frame) return; const now = Date.now(), pic = picture();
  if (pic) seen = true;
  const blank = !pic && (!seen || stalled());
  if (!blank) { blankSince = 0; frame.classList.remove("on"); return; }
  if (!blankSince) blankSince = now;
  if (now - blankSince > (seen ? 2000 : 0)) { frame.querySelector(".ft").textContent = new Date().toISOString().slice(11, 16) + " UTC";
    frame.classList.add("on"); }
}
function boot(){
  const stage = $("stage"); if (!stage) return setTimeout(boot, 300);
  const cfg = window.EL && EL.cfg, name = (cfg && cfg.name) || (document.querySelector("#brand b") || {}).textContent || "";
  const line = (cfg && cfg.tagline) || (document.querySelector("#brand .live") || {}).textContent || "";
  frame = document.createElement("div"); frame.id = "fallFrame";
  frame.innerHTML = `<div class="fc"><div class="fn">EARTHLIGHT</div><div class="fs">${esc(name)}</div><div class="fl">${esc(line.replace(/^Live · /, ""))}</div>` +
    `<div class="fl">Live data and recorded footage are loading</div><div class="ft"></div></div>`;
  stage.appendChild(frame);
  document.body.classList.add("review");
  const f = $("footage"); if (f) new MutationObserver(updateChip).observe(f, { childList:true, characterData:true, subtree:true });
  updateChip(); tickFrame(); setInterval(tickFrame, 500);
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
