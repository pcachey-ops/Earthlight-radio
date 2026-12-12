/* Earthlight: on phones (portrait and landscape), swipe a card sideways to put it away; one small button brings them all back.
   Does nothing in ?stream (OBS). Uses the CSS translate property, so cards that are scaled up in landscape keep their scale while dragged. Used by every station page. */
(function(){
  "use strict";
  if (new URLSearchParams(location.search).has("stream")) return;
  const css = document.createElement("style");
  css.textContent = `
body.portrait .card,body.land .card{touch-action:pan-y}
body.portrait .card.swiped,body.land .card.swiped{display:none!important}
body.portrait .card.dragging,body.land .card.dragging{transition:none!important}
#cardsBack{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:12;display:none;
  font:600 15px/1 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff;background:rgba(8,12,24,.72);
  border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:12px 16px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
body.portrait.hasSwiped #cardsBack,body.land.hasSwiped #cardsBack{display:block}
body.land #cardsBack{right:auto;left:16px}
body.portrait .swipeHint{position:fixed;left:50%;bottom:calc(70px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:12;
  font:500 14px/1.3 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#a9b6d3;background:rgba(8,12,24,.7);
  padding:10px 16px;border-radius:999px;transition:opacity 1s;pointer-events:none;white-space:nowrap}`;
  css.textContent += `
#watchBtn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:12;display:none;
  font:600 14px/1 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#eef3ff;background:rgba(8,12,24,.55);
  border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:10px 14px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px)}
body.started #watchBtn{display:block}
body.portrait.started #watchBtn{left:16px;right:auto}
body.watch #watchBtn{opacity:.45}
body.watch .ui,body.watch .card,body.watch #upnext,body.watch #feature,body.watch #below,body.watch #chat,body.watch #ctrl,body.watch #cardsBack,body.watch .swipeHint{display:none!important}
body.watch .shade{opacity:.25}
body.watch #stage{display:block!important}`;
  document.head.appendChild(css);

  const btn = document.createElement("button"); btn.id = "cardsBack"; btn.type = "button"; btn.textContent = "Show cards";
  btn.onclick = () => { document.querySelectorAll(".card.swiped").forEach(c => { c.classList.remove("swiped"); c.style.translate = ""; c.style.opacity = ""; }); update(); };
  // full-screen viewing: footage only, one small button brings everything back
  const wbtn = document.createElement("button"); wbtn.id = "watchBtn"; wbtn.type = "button"; wbtn.textContent = "Full screen";
  function cover(){ // fill the screen in landscape (crop instead of black bars)
    if (!document.body.classList.contains("watch") || document.body.classList.contains("portrait")) return;
    document.documentElement.style.setProperty("--s", Math.max(innerWidth / 1920, innerHeight / 1080));
  }
  addEventListener("resize", () => setTimeout(cover, 50));
  wbtn.onclick = () => {
    const on = !document.body.classList.contains("watch");
    document.body.classList.toggle("watch", on); wbtn.textContent = on ? "Show info" : "Full screen";
    try {
      if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    } catch(e) {}
    if (on) cover(); else dispatchEvent(new Event("resize"));
  };
  // show the button once the start screen is gone
  const watchGate = () => { const g = document.getElementById("gate"); if (g && !g.classList.contains("gone")) return setTimeout(watchGate, 1000); document.body.classList.add("started"); };
  const ready = () => { document.body.appendChild(btn); document.body.appendChild(wbtn); watchGate(); };
  if (document.body) ready(); else addEventListener("DOMContentLoaded", ready);

  const phone = () => document.body.classList.contains("portrait") || document.body.classList.contains("land");
  function update(){ document.body.classList.toggle("hasSwiped", !!document.querySelector(".card.swiped")); }
  let el = null, x0 = 0, y0 = 0, dx = 0, horiz = null;
  addEventListener("touchstart", e => {
    if (!phone()) return;
    const c = e.target.closest && e.target.closest(".card"); if (!c) return;
    el = c; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = null;
  }, { passive:true });
  addEventListener("touchmove", e => {
    if (!el) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (horiz === null && Math.abs(mx) + Math.abs(my) > 10) horiz = Math.abs(mx) > Math.abs(my);
    if (!horiz) return;
    dx = mx; el.classList.add("dragging");
    el.style.translate = `${dx}px 0`; el.style.opacity = String(Math.max(.15, 1 - Math.abs(dx) / 400));
  }, { passive:true });
  addEventListener("touchend", () => {
    if (!el) return; const c = el; el = null; c.classList.remove("dragging");
    if (horiz && Math.abs(dx) > 90) {
      c.style.transition = "translate .25s ease, opacity .25s ease";
      c.style.translate = `${dx > 0 ? 1600 : -1600}px 0`; c.style.opacity = "0";
      setTimeout(() => { c.style.transition = ""; c.style.translate = ""; c.style.opacity = "";
        if (c.id === "feature") { c.classList.remove("show"); document.body.classList.remove("featureOn"); } else c.classList.add("swiped");
        update(); }, 260);
    } else { c.style.translate = ""; c.style.opacity = ""; }
  });

  // a one-time tip the first time a phone visitor sees the cards
  const tip = () => {
    const g = document.getElementById("gate"); if (g && !g.classList.contains("gone")) return setTimeout(tip, 2000);
    if (!phone()) return;
    try { if (localStorage.getItem("elSwipeTip")) return; localStorage.setItem("elSwipeTip", "1"); } catch(e) { return; }
    const t = document.createElement("div"); t.className = "swipeHint"; t.textContent = "Swipe a card sideways to hide it";
    document.body.appendChild(t); setTimeout(() => { t.style.opacity = "0"; setTimeout(() => t.remove(), 1200); }, 6000);
  };
  if (document.readyState === "complete") setTimeout(tip, 4000); else addEventListener("load", () => setTimeout(tip, 4000));
})();
