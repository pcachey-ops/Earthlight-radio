/* Earthlight: on phones (portrait), swipe a card sideways to put it away; one small button brings them all back.
   Does nothing in ?stream (OBS) or in landscape. Used by every station page. */
(function(){
  "use strict";
  if (new URLSearchParams(location.search).has("stream")) return;
  const css = document.createElement("style");
  css.textContent = `
body.portrait .card{touch-action:pan-y}
body.portrait .card.swiped{display:none!important}
body.portrait .card.dragging{transition:none!important}
#cardsBack{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:12;display:none;
  font:600 15px/1 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff;background:rgba(8,12,24,.72);
  border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:12px 16px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
body.portrait.hasSwiped #cardsBack{display:block}
body.portrait .swipeHint{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:12;
  font:500 14px/1.3 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#a9b6d3;background:rgba(8,12,24,.7);
  padding:10px 16px;border-radius:999px;transition:opacity 1s;pointer-events:none;white-space:nowrap}`;
  document.head.appendChild(css);

  const btn = document.createElement("button"); btn.id = "cardsBack"; btn.type = "button"; btn.textContent = "Show cards";
  btn.onclick = () => { document.querySelectorAll(".card.swiped").forEach(c => { c.classList.remove("swiped"); c.style.transform = ""; c.style.opacity = ""; }); update(); };
  const ready = () => document.body.appendChild(btn);
  if (document.body) ready(); else addEventListener("DOMContentLoaded", ready);

  function update(){ document.body.classList.toggle("hasSwiped", !!document.querySelector(".card.swiped")); }
  let el = null, x0 = 0, y0 = 0, dx = 0, horiz = null;
  addEventListener("touchstart", e => {
    if (!document.body.classList.contains("portrait")) return;
    const c = e.target.closest && e.target.closest(".card"); if (!c) return;
    el = c; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = null;
  }, { passive:true });
  addEventListener("touchmove", e => {
    if (!el) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (horiz === null && Math.abs(mx) + Math.abs(my) > 10) horiz = Math.abs(mx) > Math.abs(my);
    if (!horiz) return;
    dx = mx; el.classList.add("dragging");
    el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(Math.max(.15, 1 - Math.abs(dx) / 400));
  }, { passive:true });
  addEventListener("touchend", () => {
    if (!el) return; const c = el; el = null; c.classList.remove("dragging");
    if (horiz && Math.abs(dx) > 90) {
      c.style.transition = "transform .25s ease, opacity .25s ease";
      c.style.transform = `translateX(${dx > 0 ? 800 : -800}px)`; c.style.opacity = "0";
      setTimeout(() => { c.style.transition = ""; c.style.transform = ""; c.style.opacity = "";
        if (c.id === "feature") { c.classList.remove("show"); document.body.classList.remove("featureOn"); } else c.classList.add("swiped");
        update(); }, 260);
    } else { c.style.transform = ""; c.style.opacity = ""; }
  });

  // a one-time tip the first time a phone visitor sees the cards
  const tip = () => {
    const g = document.getElementById("gate"); if (g && !g.classList.contains("gone")) return setTimeout(tip, 2000);
    if (!document.body.classList.contains("portrait")) return;
    try { if (localStorage.getItem("elSwipeTip")) return; localStorage.setItem("elSwipeTip", "1"); } catch(e) { return; }
    const t = document.createElement("div"); t.className = "swipeHint"; t.textContent = "Swipe a card sideways to hide it";
    document.body.appendChild(t); setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 1200); }, 6000);
  };
  if (document.readyState === "complete") setTimeout(tip, 4000); else addEventListener("load", () => setTimeout(tip, 4000));
})();
