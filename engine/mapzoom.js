/* Earthlight: click a station's live map (#map) to see it large, on the website only (never in ?stream, OBS).
   The map opens in a window over the page, drawn at two to three times its usual resolution, with a soft glow and
   its caption underneath. Scroll or pinch to zoom, drag to pan, double-click to reset; Esc, the X or a click outside closes it.
   The station's own drawing code keeps running unchanged: the canvas still reports its usual size, and a scale is set on
   its context so everything is drawn sharper. */
(function(){
  "use strict";
  const Q = new URLSearchParams(location.search);
  if (Q.has("stream")) return;
  const css = document.createElement("style");
  css.textContent = `
#map.zoomable{cursor:zoom-in;transition:box-shadow .3s}
#map.zoomable:hover{box-shadow:0 0 0 1px rgba(200,220,255,.35),0 0 24px rgba(140,180,255,.25)}
#mapHint{font:600 11px/1 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:rgba(230,238,255,.55);margin:6px 0 2px}
#mapBig{position:fixed;inset:0;z-index:40;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(2,4,10,.72);
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transition:opacity .35s ease}
#mapBig.on{display:flex}#mapBig.show{opacity:1}
#mapFrame{position:relative;overflow:hidden;border-radius:18px;width:min(92vw,170vh);aspect-ratio:2/1;transform:scale(.86);transition:transform .45s cubic-bezier(.2,.8,.2,1);
  box-shadow:0 0 0 1px rgba(200,220,255,.22),0 0 60px rgba(120,170,255,.22),0 30px 80px rgba(0,0,0,.6);background:#050a14;cursor:grab}
#mapBig.show #mapFrame{transform:scale(1)}
#mapFrame.drag{cursor:grabbing}
#mapFrame canvas{position:absolute;left:0;top:0;width:100% !important;height:100% !important;border-radius:0 !important;transform-origin:0 0;will-change:transform}
#mapFrame::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:18px;box-shadow:inset 0 0 120px rgba(0,0,0,.45)}
#mapCap{max-width:min(92vw,170vh);margin-top:14px;color:#e8eefc;font:15px/1.45 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;text-align:center}
#mapCap b{font-size:19px;font-weight:600;display:block;margin-bottom:2px}
#mapCap small{display:block;color:rgba(220,230,250,.62);font-size:13px;margin-top:4px}
#mapX{position:fixed;top:22px;right:26px;z-index:41;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:rgba(10,14,26,.7);
  color:#eef3ff;font:400 26px/40px -apple-system,sans-serif;cursor:pointer}
#mapZoomTip{position:absolute;right:14px;bottom:12px;font:12px -apple-system,"Segoe UI",Roboto,sans-serif;color:rgba(230,238,255,.6);pointer-events:none}
body.portrait #mapHint{display:none}`;
  document.head.appendChild(css);

  const W0 = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "width"), H0 = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "height");
  let cv = null, home = null, next = null, base = null, k = 1, z = { s: 1, x: 0, y: 0 }, capT = null;
  const box = document.createElement("div"); box.id = "mapBig";
  box.innerHTML = `<button id="mapX" aria-label="Close the large map">×</button><div id="mapFrame"><div id="mapZoomTip">Scroll to zoom · drag to move · double-click to reset</div></div><div id="mapCap"></div>`;
  const frame = () => box.querySelector("#mapFrame");

  function sharpen(on){ // draw the same map at k times the pixels; the station's code still sees its usual size
    const w = base.w, h = base.h, snap = document.createElement("canvas"); W0.set.call(snap, W0.get.call(cv)); H0.set.call(snap, H0.get.call(cv)); snap.getContext("2d").drawImage(cv, 0, 0);   // resizing clears a canvas: keep what was on it
    if (on) { k = Math.min(3, Math.max(1, Math.ceil(frame().clientWidth * (devicePixelRatio || 1) / w)));
      W0.set.call(cv, w * k); H0.set.call(cv, h * k);
      Object.defineProperty(cv, "width", { configurable:true, get: () => w, set(v){ base.w = v; } });
      Object.defineProperty(cv, "height", { configurable:true, get: () => h, set(v){ base.h = v; } });
      cv.getContext("2d").setTransform(k, 0, 0, k, 0, 0);
    } else { delete cv.width; delete cv.height; W0.set.call(cv, base.w); H0.set.call(cv, base.h); }
    cv.getContext("2d").drawImage(snap, 0, 0, w, h);
    const once = window.EL_MAP_ONCE || window.EL_MAP_REDRAW; if (once) try { once(); } catch(e) {}
  }
  function caption(){ // the words of the card the map came from
    const q = sel => { const e = home && home.querySelector(sel); if (!e) return ""; const parts = e.children.length ? [...e.children].map(c => c.textContent.trim()).filter(Boolean) : [e.textContent];
      return parts.join(" · ").replace(/\s+/g, " ").trim(); };
    const head = q("small.k"), main = q("#sideMain") || q("#issOver"), src = q("#sideSrc") || q("#issStats");
    box.querySelector("#mapCap").innerHTML = `<b>${esc(head)}</b>${esc(main)}${src ? `<small>${esc(src)}</small>` : ""}`;
  }
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" })[c]);
  function apply(){ cv.style.transform = `translate(${z.x}px,${z.y}px) scale(${z.s})`; }
  function clampPan(){ const f = frame(), w = f.clientWidth, h = f.clientHeight; z.x = Math.min(0, Math.max(w - w * z.s, z.x)); z.y = Math.min(0, Math.max(h - h * z.s, z.y)); }

  function open(){
    if (!cv || box.classList.contains("on")) return;
    base = { w: cv.width, h: cv.height }; home = cv.parentNode; next = cv.nextSibling;
    box.classList.add("on"); frame().appendChild(cv); z = { s: 1, x: 0, y: 0 }; apply();
    sharpen(true); caption(); capT = setInterval(caption, 1000);
    requestAnimationFrame(() => box.classList.add("show")); document.body.classList.add("mapOpen");
    const tick = () => { if (!box.classList.contains("on")) return; if (window.EL_MAP_REDRAW) try { window.EL_MAP_REDRAW(); } catch(e) {} setTimeout(() => requestAnimationFrame(tick), 66); };   // stations can animate their map while it is large
    tick();
  }
  function close(){
    if (!box.classList.contains("on")) return;
    clearInterval(capT); sharpen(false); cv.style.transform = ""; home.insertBefore(cv, next);
    box.classList.remove("show"); setTimeout(() => box.classList.remove("on"), 350); document.body.classList.remove("mapOpen");
  }
  function zoomAt(f, cx, cy){ const s = Math.min(6, Math.max(1, z.s * f)), r = s / z.s; z.x = cx - (cx - z.x) * r; z.y = cy - (cy - z.y) * r; z.s = s; clampPan(); apply(); }

  function wire(){
    cv = document.getElementById("map"); if (!cv || cv.dataset.zoom) return; cv.dataset.zoom = 1;
    if (matchMedia("(pointer:coarse)").matches && innerWidth < 900) return;   // phones: the map stays in its card
    cv.classList.add("zoomable"); cv.title = "Click to see the map large";
    const hint = document.createElement("div"); hint.id = "mapHint"; hint.textContent = "Click the map to enlarge"; cv.insertAdjacentElement("afterend", hint);
    cv.addEventListener("click", e => { if (!box.classList.contains("on")) { e.stopPropagation(); open(); } });
  }
  function init(){
    document.body.appendChild(box);
    box.addEventListener("click", e => { if (e.target === box) close(); });
    box.querySelector("#mapX").onclick = e => { e.stopPropagation(); close(); };
    addEventListener("keydown", e => { if (e.key === "Escape") close(); }, true);
    const f = frame(); let drag = null;
    f.addEventListener("wheel", e => { e.preventDefault(); const r = f.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); }, { passive:false });
    f.addEventListener("pointerdown", e => { drag = { x: e.clientX - z.x, y: e.clientY - z.y }; f.classList.add("drag"); f.setPointerCapture(e.pointerId); });
    f.addEventListener("pointermove", e => { if (!drag) return; z.x = e.clientX - drag.x; z.y = e.clientY - drag.y; clampPan(); apply(); });
    f.addEventListener("pointerup", () => { drag = null; f.classList.remove("drag"); });
    f.addEventListener("dblclick", () => { z = { s: 1, x: 0, y: 0 }; apply(); });
    f.addEventListener("click", e => e.stopPropagation());
    wire(); new MutationObserver(wire).observe(document.body, { childList:true, subtree:true });
  }
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", init) : init();
})();
