/* White Christmas segment (Peter 12/23/2026): the White Christmas Tracker (/lab/whitechristmas/) comes up full screen on the
   Winter Storm Tracker for about a minute, every few minutes, then the storm map returns. It ends by itself Friday,
   December 25 at 9 PM Eastern. The page is loaded once, stays silent and only draws while it is on screen.
   Nothing is shown unless its measurements and forecasts have loaded. ?wc opens it right away (for checking); ?nowc turns it off. */
"use strict";
(() => {
  const Q = new URLSearchParams(location.search), END = Date.parse("2026-12-26T02:00:00Z");
  const FIRST = Q.has("wc") ? 0 : 150e3, GAP = 6 * 60e3, FADE = 900, LONGEST = 90e3;
  if (Q.has("nowc") || Date.now() >= END) return;
  const page = new URL("../lab/whitechristmas/index.html?seg" + (Q.has("stream") ? "" : "&hd"), document.currentScript.src).href;
  let box, frame, on = false, guard;
  const seg = () => { try { return frame.contentWindow.XT; } catch(e) { return null; } };
  // a warning takeover always comes first
  const busy = () => document.body.classList.contains("takeoverOn");
  function load(){
    box = document.createElement("div"); box.id = "wcSeg";
    box.style.cssText = `position:fixed;inset:0;z-index:90;opacity:0;visibility:hidden;transition:opacity ${FADE}ms;background:#f4ecdc`;
    frame = document.createElement("iframe"); frame.title = "White Christmas Tracker"; frame.tabIndex = -1; frame.src = page;
    frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none";
    box.appendChild(frame); box.onclick = hide; document.body.appendChild(box);
  }
  function hide(){ if (!on) return; on = false; clearTimeout(guard); document.body.classList.remove("wcOn"); box.style.opacity = 0;
    setTimeout(() => { box.style.visibility = "hidden"; const s = seg(); if (s) s.stop(); }, FADE);
    if (Date.now() < END) setTimeout(show, GAP); }
  function show(){
    if (Date.now() >= END) { box.remove(); return; }
    const s = seg(); if (!s || !s.ready() || busy()) { setTimeout(show, 5000); return; }
    on = true; s.play(hide); box.style.visibility = "visible"; box.style.opacity = 1; guard = setTimeout(hide, LONGEST);
    setTimeout(() => { if (on) document.body.classList.add("wcOn"); }, FADE);   // the map underneath stops drawing (wxwinter.js)
  }
  setInterval(() => { if (on && busy()) hide(); }, 1000);
  setTimeout(() => { load(); setTimeout(show, FIRST); }, Q.has("wc") ? 1000 : 30e3);
})();
